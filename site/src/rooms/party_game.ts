// runs one real party dungeon on the server with the same surface.wasm as playing alone.
// Browsers send only keys; this class steps the party 20 times a second, sends each player their own state,
// and saves heroes to the database on every new floor and when each player finishes, leaves, or disconnects.
import { PARTY_HEARTBEAT_MS } from '../lib/party-lock'
import { PARTY_PLACES_AT } from '../shared/blood_numbers'
import { PLACE_DOWN, PLACE_HOME } from '../shared/game_exports'
import { CLOSE_BAD_MESSAGE, CLOSE_LOST, LOST_AFTER_MS, LOST_HOME_MS, STEP_MS } from '../shared/party_protocol'
import { type PartyHelperInput, type SkippedHelper, hire_helpers } from './hire_helpers'
import { send } from './lobby_messages'
import { type DungeonState, PartyDungeon } from './party_dungeon'
import { words_or_fresh } from './party_offers'
import { type PartyPlayerInput, type PartyPlayerState, new_player } from './party_player'
import { PartySaves } from './party_saves'
import { PARTY_FLOOR_OFFSET, decode_party_keys, encode_party_state } from './party_wire'
import { MAX_CATCHUP_STEPS, MAX_CLIENT_MSG_BYTES, type RoomSocket } from './room'

// input rate limit: up to 60 key messages/second with a short burst allowance
const RATE_WINDOW_MS = 1000
const MAX_MSGS_PER_WINDOW = 60

export interface PartyGameOptions {
  seed?: number
  now?: () => number
  on_empty?: () => void
  on_player_done?: () => void
  refresh_locks?: (account_ids: string[]) => Promise<void>
  helpers?: readonly PartyHelperInput[]
}

export class PartyGame {
  private readonly dungeon: PartyDungeon
  private readonly saves: PartySaves<PartyPlayerState>
  private readonly now_fn: () => number
  private readonly on_empty?: () => void
  private readonly on_player_done?: () => void
  private readonly refresh_locks?: (account_ids: string[]) => Promise<void>
  private readonly players_by_socket = new Map<RoomSocket, PartyPlayerState>()
  private readonly players: PartyPlayerState[] = []
  private last_time_ms: number
  private last_heartbeat_ms: number
  private accumulator_ms = 0
  private tick_count = 0
  private last_floor = 0
  private is_finished = false
  readonly skipped_helpers: readonly SkippedHelper[]

  constructor(module: WebAssembly.Module, inputs: readonly PartyPlayerInput[], options: PartyGameOptions = {}) {
    if (inputs.length === 0) {
      throw new Error('Cannot start an empty party')
    }
    this.now_fn = options.now ?? (() => performance.now())
    this.on_empty = options.on_empty
    this.on_player_done = options.on_player_done
    this.refresh_locks = options.refresh_locks
    this.last_time_ms = this.now_fn()
    this.last_heartbeat_ms = this.last_time_ms

    this.dungeon = new PartyDungeon(module, options.seed)
    this.saves = new PartySaves(this.now_fn, (player) => this.read_save_words(player.who))

    try {
      const sorted = [...inputs].sort((a, b) => a.seat - b.seat)
      for (const input of sorted) {
        const words = words_or_fresh(input.save_words)
        const who = this.dungeon.join(words, input.avatar_id)
        if (who < 0) {
          throw new Error(`Blood party refused save for seat ${input.seat}`)
        }
        const player = new_player(input, who, words, this.last_time_ms)
        this.players.push(player)
        this.players_by_socket.set(input.socket, player)
      }
      // hire placed helpers from freshly loaded saves before starting the dungeon
      const { paid_owners, skipped } = hire_helpers(module, this.dungeon, this.players, sorted, options.helpers ?? [])
      this.skipped_helpers = skipped
      // first step starts the trip on floor 1
      const alive = this.dungeon.step(0)
      if (!alive) {
        throw new Error('Blood party did not start')
      }
      this.broadcast_and_check_saves()
      // persist deducted gold immediately so a floor 1 crash cannot refund a hired helper
      for (const owner of paid_owners) {
        if (!owner.is_done) this.saves.queue(owner)
      }
    } catch (error) {
      this.dungeon.close()
      throw error
    }
  }

  get current_tick(): number {
    return this.tick_count
  }

  get current_floor(): number {
    return this.last_floor
  }

  // includes lost players still played by the computer
  get active_count(): number {
    return this.players.filter((p) => !p.is_done).length
  }

  get connected_count(): number {
    return this.players.filter((p) => !p.is_done && p.is_connected).length
  }

  has_account(account_id: string): boolean {
    if (this.dungeon.is_closed || this.is_finished) return false
    return this.players.some((p) => p.account_id === account_id && !p.is_done)
  }

  // true while the player is still inside the running dungeon (not home, dead, or watching)
  is_player_active(account_id: string): boolean {
    if (this.dungeon.is_closed || this.is_finished) return false
    return this.players.some((p) => p.account_id === account_id && !p.is_done && !p.is_watching)
  }

  get_seats() {
    return this.players.map((p) => ({
      seat: p.seat,
      name: p.name,
      hero: p.avatar_id,
      level: p.level,
      floor: p.deepest_floor,
      is_ready: true,
    }))
  }

  get has_pending_saves(): boolean {
    return this.players.some((p) => p.pending_save !== null || p.saving !== null)
  }

  get is_over(): boolean {
    return this.is_finished
  }

  get_who(socket: RoomSocket): number | null {
    return this.players_by_socket.get(socket)?.who ?? null
  }

  // returns false when the message is invalid or too frequent and the sender was closed
  handle_message(socket: RoomSocket, raw: Uint8Array | ArrayBuffer | string): boolean {
    const player = this.players_by_socket.get(socket)
    if (!player || this.dungeon.is_closed) {
      return false
    }
    if (player.is_done && !player.is_watching) {
      return false
    }
    const now = this.now_fn()
    if (now - player.rate_window_ms >= RATE_WINDOW_MS) {
      player.rate_window_ms = now
      player.rate_count = 0
    }
    player.rate_count += 1
    if (player.rate_count > MAX_MSGS_PER_WINDOW) {
      this.remove_player(socket)
      try {
        socket.close(1008, 'Too many messages')
      } catch {
        // already closed
      }
      return false
    }

    const decoded = decode_party_keys(raw)
    if (decoded === null) {
      const code =
        typeof raw !== 'string' && raw.byteLength > MAX_CLIENT_MSG_BYTES ? 1009 : CLOSE_BAD_MESSAGE
      this.remove_player(socket)
      try {
        socket.close(code, 'Invalid message')
      } catch {
        // already closed
      }
      return false
    }

    if (player.is_watching) {
      player.last_msg_ms = now
      return true
    }

    player.last_msg_ms = now
    this.dungeon.keys(player.who, decoded.dx, decoded.dy, decoded.held)
    player.last_seq = decoded.seq
    return true
  }

  // his browser answered a ping. a hidden tab does that too, but draws nothing and sends no keys
  heard(socket: RoomSocket): void {
    const player = this.players_by_socket.get(socket)
    if (player) player.last_msg_ms = this.now_fn()
  }

  // unexpected socket close: mark the player lost so the computer plays him for 60 s instead of sending him home
  remove_player(socket: RoomSocket): boolean {
    const player = this.players_by_socket.get(socket)
    if (!player) {
      return false
    }
    if (player.is_watching) {
      player.is_connected = false
      player.is_watching = false
      this.players_by_socket.delete(socket)
      return true
    }
    if (player.is_done) {
      player.is_connected = false
      this.players_by_socket.delete(socket)
      return true
    }
    this.mark_lost(player, this.now_fn(), false)
    return true
  }

  // explicit Leave button: go home right away (not a lost connection)
  leave_player(socket: RoomSocket): boolean {
    const player = this.players_by_socket.get(socket)
    if (!player) {
      return false
    }
    player.is_connected = false
    player.is_watching = false
    player.is_lost = false
    player.lost_since_ms = null
    this.players_by_socket.delete(socket)
    if (!player.is_done && !this.dungeon.is_closed) {
      this.send_home(player)
    }
    this.finish_if_empty()
    return true
  }

  // reattaches the same logged-in account (verified by server session) to its running hero
  rejoin_player(account_id: string, next_socket: RoomSocket): { seat: number; old_socket: RoomSocket | null } | null {
    if (this.dungeon.is_closed || this.is_finished) return null
    const player = this.players.find((p) => p.account_id === account_id && !p.is_done)
    if (!player) return null
    const old_socket = player.is_connected && player.socket !== next_socket ? player.socket : null
    if (old_socket) {
      this.players_by_socket.delete(old_socket)
    }
    player.socket = next_socket
    player.is_connected = true
    player.is_lost = false
    player.lost_since_ms = null
    player.last_msg_ms = this.now_fn()
    this.players_by_socket.set(next_socket, player)
    this.dungeon.set_lost(player.who, false)
    return { seat: player.seat, old_socket }
  }

  // sends the player's latest snapshot immediately after rejoining
  send_state_to(account_id: string): void {
    if (this.dungeon.is_closed) return
    const player = this.players.find((p) => p.account_id === account_id && !p.is_done && p.is_connected)
    if (!player) return
    const state = this.dungeon.read_state(player.who)
    if (state) this.send_state(player, state)
  }

  private send_state(player: PartyPlayerState, { floats, text }: DungeonState): void {
    try {
      player.socket.send(encode_party_state(player.who, this.tick_count, player.last_seq, floats, text))
    } catch {
      this.remove_player(player.socket)
    }
  }

  // advances the party to `now_ms`, running at most MAX_CATCHUP_STEPS steps of STEP_MS
  advance(now_ms: number): number {
    if (this.dungeon.is_closed) {
      return 0
    }
    this.saves.retry(this.players, now_ms)

    if (this.is_finished) {
      if (!this.has_pending_saves) {
        this.dungeon.close()
      }
      return 0
    }

    // mark silent sockets lost after 5 s, and send lost heroes home after 60 s
    for (const p of this.players) {
      if (p.is_done) continue
      if (p.is_connected && !p.is_watching && now_ms - p.last_msg_ms >= LOST_AFTER_MS) {
        this.mark_lost(p, now_ms, true)
      }
      if (p.is_lost && p.lost_since_ms !== null && now_ms - p.lost_since_ms >= LOST_HOME_MS) {
        this.send_home(p)
      }
    }

    if (this.finish_if_empty()) return 0

    // keep DB in_party_since fresh so a rolling deploy knows this party is alive
    if (this.refresh_locks && now_ms - this.last_heartbeat_ms >= PARTY_HEARTBEAT_MS) {
      this.last_heartbeat_ms = now_ms
      const ids = this.players.filter((p) => !p.is_done).map((p) => p.account_id)
      if (ids.length > 0) void this.refresh_locks(ids).catch(() => {})
    }

    const elapsed = Math.max(0, now_ms - this.last_time_ms)
    this.last_time_ms = now_ms
    this.accumulator_ms += elapsed

    let steps = Math.floor(this.accumulator_ms / STEP_MS)
    if (steps === 0) {
      return 0
    }
    if (steps > MAX_CATCHUP_STEPS) {
      steps = MAX_CATCHUP_STEPS
      this.accumulator_ms = 0
    } else {
      this.accumulator_ms -= steps * STEP_MS
    }

    let alive = true
    for (let s = 0; s < steps; s += 1) {
      alive = this.dungeon.step(STEP_MS)
      this.tick_count = (this.tick_count + 1) & 0xffff
      if (!alive) {
        break
      }
    }

    // nobody is down there any more: this finds everybody at home. who was home before is not saved again,
    // he may be further by now
    this.broadcast_and_check_saves()
    return steps
  }

  // called on SIGTERM or room stop: save everybody, tell them the game was updated, and close within 10 s
  async stop_and_save(): Promise<void> {
    const notify_list: PartyPlayerState[] = []
    if (!this.is_finished && !this.dungeon.is_closed) {
      this.finish_watchers('updated')
      this.is_finished = true
      for (const p of this.players) {
        if (!p.is_done) {
          if (p.is_connected) notify_list.push(p)
          this.send_home(p)
        }
      }
    }
    await this.saves.finish(this.players)
    for (const p of notify_list) {
      if (p.is_connected) {
        send(p.socket, { t: 'done', why: 'updated' })
      }
    }
    this.dungeon.close()
  }

  read_save_words(who: number): number[] | null {
    return this.dungeon.read_save(who)
  }

  private mark_lost(player: PartyPlayerState, now_ms: number, close_socket: boolean): void {
    if (player.is_done || player.is_lost || this.dungeon.is_closed) return
    const stale = player.socket
    player.is_connected = false
    player.is_lost = true
    player.lost_since_ms = now_ms
    this.players_by_socket.delete(stale)
    try {
      this.dungeon.set_lost(player.who, true)
    } catch (error) {
      console.error('party:lost', error)
    }
    if (close_socket) {
      try {
        stale.close(CLOSE_LOST, 'Connection timed out')
      } catch {
        // already closed
      }
    }
  }

  // who goes, for whatever reason, goes home with what he has. when even blood fails here,
  // the database still has him as he was on the last new floor
  private send_home(player: PartyPlayerState): void {
    player.is_done = true
    player.is_lost = false
    player.lost_since_ms = null
    try {
      this.dungeon.leave(player.who)
      this.saves.queue(player)
    } catch (error) {
      console.error('party:leave', error)
      this.saves.unlock_if_done(player)
    }
  }

  // everybody is home: the trip is over. true when it ended just now
  private finish_if_empty(): boolean {
    if (this.active_count > 0 || this.is_finished) return false
    this.finish_watchers()
    this.is_finished = true
    this.on_empty?.()
    return true
  }

  private finish_watchers(why: 'dead' | 'updated' = 'dead'): void {
    for (const p of this.players) {
      if (!p.is_watching) continue
      p.is_watching = false
      if (p.is_connected) {
        send(p.socket, { t: 'done', why })
      }
    }
  }

  private broadcast_and_check_saves(): void {
    let current_floor = this.last_floor
    let any_home = false
    const newly_dead: PartyPlayerState[] = []
    const states = new Map<PartyPlayerState, DungeonState>()

    for (const p of this.players) {
      if (p.is_done && !p.is_watching) {
        continue
      }
      const state = this.dungeon.read_state(p.who)
      if (!state) {
        continue
      }
      const { floats, text } = state

      const floor = Math.round(floats[PARTY_FLOOR_OFFSET] ?? 0)
      if (floor > current_floor) {
        current_floor = floor
      }

      if (p.is_watching) {
        states.set(p, state)
        continue
      }

      const place = Math.round(floats[PARTY_PLACES_AT + p.who * 2] ?? 0)
      const was_down = p.was_down
      // who was helped up is not dead when he goes home later
      p.was_down = place === PLACE_DOWN

      if (place === PLACE_HOME) {
        any_home = true
        const is_dead = was_down || new TextDecoder().decode(text).startsWith('You died.')
        p.is_done = true
        p.is_lost = false
        p.lost_since_ms = null
        this.saves.queue(p)
        if (is_dead) {
          newly_dead.push(p)
          states.set(p, state)
        } else if (p.is_connected) {
          send(p.socket, { t: 'done', why: 'home' })
        }
        continue
      }

      states.set(p, state)
    }

    const active = this.active_count
    // dead players watch from the room while at least one friend is still down there
    for (const p of newly_dead) {
      if (active > 0 && p.is_connected) {
        p.is_watching = true
        send(p.socket, { t: 'done', why: 'dead', watching: true })
      } else if (p.is_connected) {
        send(p.socket, { t: 'done', why: 'dead' })
      }
    }

    if (active === 0) {
      this.finish_watchers()
    } else {
      if (any_home) this.on_player_done?.()
      for (const [p, state] of states) {
        if ((!p.is_done || p.is_watching) && p.is_connected) this.send_state(p, state)
      }
    }

    // new floor reached: save every hero still in the dungeon (including lost ones) as if they went home now
    const is_new_floor = this.last_floor > 0 && current_floor > this.last_floor
    if (current_floor > 0) {
      this.last_floor = current_floor
    }
    if (is_new_floor) {
      for (const p of this.players) {
        if (!p.is_done) {
          this.saves.queue(p)
        }
      }
    }

    this.finish_if_empty()
  }
}

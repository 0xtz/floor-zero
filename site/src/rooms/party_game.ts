// Runs one real Floor Zero party dungeon on the server using the exact same surface.wasm exports as solo play.
// Browsers send only keys; this class steps the party 20 times a second, sends each player their own state,
// and saves heroes to the database on every new floor and when each player finishes, leaves, or disconnects.
import crypto from 'node:crypto'
import { AVATAR_OPTIONS } from '../lib/avatars'
import { MAX_CATCHUP_STEPS, STEP_MS, type RoomSocket } from './room'

export const PARTY_VERSION = 1

export const MSG_PARTY_KEYS = 3
export const MSG_PARTY_STATE = 4

export const PARTY_CLIENT_MSG_BYTES = 12
export const MAX_PARTY_CLIENT_BYTES = 16
export const PARTY_STATE_HEADER_BYTES = 16

export const PARTY_SAVE_WORDS = 53
export const PARTY_HEADER = 61
export const PARTY_PLACES_AT = 39
export const PARTY_FALL_AT = 50
export const PARTY_STAIRS_WAIT_AT = 58
export const PARTY_STAIRS_MISS_AT = 59
export const PARTY_WATCH_AT = 60
export const PARTY_FLOOR_OFFSET = PARTY_HEADER + 10
export const PARTY_HP_OFFSET = 3

const SAVE_CAP = 128
const STATE_CAP = 1100
const TEXT_CAP = 1000

// same bitmasks as game/floor_zero_ui.blood
export const ALLOWED_PARTY_KEYS_MASK =
  1 | 2 | 4 | 8 | 16 | 64 | 128 | 256 | 512 | 2048 | 4096 | 8192 | 16384 | 32768 | 65536

// input rate limit: up to 60 key messages/second with a short burst allowance
const RATE_WINDOW_MS = 1000
const MAX_MSGS_PER_WINDOW = 60

// retry backoff for failed database writes
const RETRY_BASE_MS = 1000
const RETRY_MAX_MS = 10_000
// the server is stopping: tries this often, and is done before SHUTDOWN_TIMEOUT_MS of server.ts
const STOP_TRIES = 10
const STOP_RETRY_MS = 500

// place status values from write_party in game/party.blood
const PLACE_DOWN = 2
const PLACE_HOME = 3

const DEFAULT_SAVE_WORDS = new Uint32Array([1, 0, 20, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0])

const LOOK_INDEX_BY_ID = new Map(AVATAR_OPTIONS.map((item, idx) => [item.id, idx]))

export function look_index_for(avatar_id: string): number {
  return LOOK_INDEX_BY_ID.get(avatar_id) ?? 0
}

interface PartyWasmExports {
  memory: WebAssembly.Memory
  __wasm_call_ctors?: () => void
  blood_alloc: (size: number, align: number) => number
  blood_free: (ptr: number, size: number) => void
  read_surface_party_open: (seed: number) => bigint
  read_surface_party_join: (handle: bigint, ptr: number, len: number, look: number) => number
  read_surface_party_keys: (handle: bigint, who: number, dx: number, dy: number, held: number) => number
  read_surface_party_step: (handle: bigint, ms: number) => number
  read_surface_party_state: (
    handle: bigint,
    who: number,
    out_ptr: number,
    out_len: number,
    text_ptr: number,
    text_len: number,
  ) => number
  read_surface_party_save: (handle: bigint, who: number, out_ptr: number, out_len: number) => number
  read_surface_party_leave: (handle: bigint, who: number) => number
  read_surface_party_close: (handle: bigint) => number
}

export interface DecodedPartyKeys {
  dx: number
  dy: number
  held: number
  seq: number
}

export interface PartyPlayerInput {
  account_id: string
  seat: number
  socket: RoomSocket
  name: string
  avatar_id: string
  save_words: number[] | null
  save_hero: (words: number[]) => Promise<void>
  unlock_account: () => void
}

export interface PartyGameOptions {
  seed?: number
  now?: () => number
  on_empty?: () => void
}

// returns null if the message is invalid, too long, not binary, or has unknown key bits
export function decode_party_keys(raw: Uint8Array | ArrayBuffer | string): DecodedPartyKeys | null {
  if (typeof raw === 'string') {
    return null
  }
  const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw)
  if (bytes.byteLength > MAX_PARTY_CLIENT_BYTES || bytes.byteLength !== PARTY_CLIENT_MSG_BYTES) {
    return null
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const type = view.getUint8(0)
  const dx_raw = view.getUint8(1)
  const dy_raw = view.getUint8(2)
  const reserved = view.getUint8(3)
  const held = view.getUint32(4, true)
  const seq = view.getUint32(8, true)
  if (type !== MSG_PARTY_KEYS || dx_raw > 2 || dy_raw > 2 || reserved !== 0) {
    return null
  }
  if ((held & ~ALLOWED_PARTY_KEYS_MASK) !== 0) {
    return null
  }
  return { dx: dx_raw - 1, dy: dy_raw - 1, held, seq }
}

export function encode_party_keys(dx: number, dy: number, held: number, seq: number): Uint8Array<ArrayBuffer> {
  const buf = new Uint8Array(new ArrayBuffer(PARTY_CLIENT_MSG_BYTES))
  const view = new DataView(buf.buffer)
  view.setUint8(0, MSG_PARTY_KEYS)
  view.setUint8(1, dx + 1)
  view.setUint8(2, dy + 1)
  view.setUint8(3, 0)
  view.setUint32(4, held >>> 0, true)
  view.setUint32(8, seq >>> 0, true)
  return buf
}

export function encode_party_state(
  who: number,
  tick: number,
  last_seq: number,
  floats: Float32Array,
  text: Uint8Array,
): Uint8Array<ArrayBuffer> {
  const total = PARTY_STATE_HEADER_BYTES + floats.length * 4 + text.byteLength
  const buf = new Uint8Array(new ArrayBuffer(total))
  const view = new DataView(buf.buffer)
  view.setUint8(0, MSG_PARTY_STATE)
  view.setUint8(1, who & 0xff)
  view.setUint16(2, tick & 0xffff, true)
  view.setUint32(4, last_seq >>> 0, true)
  view.setUint16(8, floats.length & 0xffff, true)
  view.setUint16(10, text.byteLength & 0xffff, true)
  view.setUint32(12, 0, true)
  const float_bytes = new Uint8Array(floats.buffer, floats.byteOffset, floats.byteLength)
  buf.set(float_bytes, PARTY_STATE_HEADER_BYTES)
  if (text.byteLength > 0) {
    buf.set(text, PARTY_STATE_HEADER_BYTES + floats.length * 4)
  }
  return buf
}

interface PartyPlayerState {
  account_id: string
  seat: number
  who: number
  socket: RoomSocket
  name: string
  avatar_id: string
  save_hero: (words: number[]) => Promise<void>
  unlock_account: () => void
  last_seq: number
  rate_window_ms: number
  rate_count: number
  was_down: boolean
  is_watching: boolean
  is_done: boolean
  is_connected: boolean
  unlocked: boolean
  // latest save words queued for retry if a DB write fails
  pending_save: number[] | null
  // the write that is on its way
  saving: Promise<void> | null
  save_failures: number
  next_retry_ms: number
}

function send_json(socket: RoomSocket, message: unknown): void {
  try {
    socket.send(JSON.stringify(message))
  } catch {
    // socket already closed
  }
}

export class PartyGame {
  private readonly exports: PartyWasmExports
  private readonly handle: bigint
  private readonly save_ptr: number
  private readonly state_ptr: number
  private readonly text_ptr: number
  private readonly now_fn: () => number
  private readonly on_empty?: () => void
  private readonly players_by_socket = new Map<RoomSocket, PartyPlayerState>()
  private readonly players: PartyPlayerState[] = []
  private last_time_ms: number
  private accumulator_ms = 0
  private tick_count = 0
  private last_floor = 0
  private is_closed = false
  private is_finished = false

  constructor(module: WebAssembly.Module, inputs: readonly PartyPlayerInput[], options: PartyGameOptions = {}) {
    if (inputs.length === 0) {
      throw new Error('Cannot start an empty party')
    }
    this.now_fn = options.now ?? (() => performance.now())
    this.on_empty = options.on_empty
    this.last_time_ms = this.now_fn()

    const instance = new WebAssembly.Instance(module, {})
    const e = instance.exports as unknown as PartyWasmExports
    if (typeof e.__wasm_call_ctors === 'function') {
      e.__wasm_call_ctors()
    }
    const seed = options.seed ?? crypto.randomInt(1, 2_147_483_646)
    const handle = e.read_surface_party_open(seed >>> 0)
    if (!handle) {
      throw new Error('Failed to open Blood party instance')
    }
    const save_ptr = e.blood_alloc(SAVE_CAP * 4, 16) >>> 0
    const state_ptr = e.blood_alloc(STATE_CAP * 4, 16) >>> 0
    const text_ptr = e.blood_alloc(TEXT_CAP, 16) >>> 0
    if (!save_ptr || !state_ptr || !text_ptr) {
      if (save_ptr) e.blood_free(save_ptr, SAVE_CAP * 4)
      if (state_ptr) e.blood_free(state_ptr, STATE_CAP * 4)
      if (text_ptr) e.blood_free(text_ptr, TEXT_CAP)
      e.read_surface_party_close(handle)
      throw new Error('Failed to allocate party wasm buffers')
    }

    this.exports = e
    this.handle = handle
    this.save_ptr = save_ptr
    this.state_ptr = state_ptr
    this.text_ptr = text_ptr

    try {
      const sorted = [...inputs].sort((a, b) => a.seat - b.seat)
      for (const input of sorted) {
        const words = input.save_words && input.save_words.length >= 13
          ? input.save_words
          : [...DEFAULT_SAVE_WORDS]
        new Uint32Array(e.memory.buffer, save_ptr, words.length).set(words)
        const look = look_index_for(input.avatar_id)
        const who = e.read_surface_party_join(handle, save_ptr, words.length, look)
        if (who < 0) {
          throw new Error(`Blood party refused save for seat ${input.seat}`)
        }
        const player: PartyPlayerState = {
          account_id: input.account_id,
          seat: input.seat,
          who,
          socket: input.socket,
          name: input.name,
          avatar_id: input.avatar_id,
          save_hero: input.save_hero,
          unlock_account: input.unlock_account,
          last_seq: 0,
          rate_window_ms: this.last_time_ms,
          rate_count: 0,
          was_down: false,
          is_watching: false,
          is_done: false,
          is_connected: true,
          unlocked: false,
          pending_save: null,
          saving: null,
          save_failures: 0,
          next_retry_ms: 0,
        }
        this.players.push(player)
        this.players_by_socket.set(input.socket, player)
      }
      // first step starts the trip on floor 1
      const alive = e.read_surface_party_step(handle, 0)
      if (!alive) {
        throw new Error('Blood party did not start')
      }
      this.broadcast_and_check_saves()
    } catch (error) {
      this.close_wasm()
      throw error
    }
  }

  get current_tick(): number {
    return this.tick_count
  }

  get current_floor(): number {
    return this.last_floor
  }

  get active_count(): number {
    let count = 0
    for (const p of this.players) {
      if (!p.is_done && p.is_connected) count += 1
    }
    return count
  }

  get has_pending_saves(): boolean {
    for (const p of this.players) {
      if (p.pending_save !== null || p.saving) return true
    }
    return false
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
    if (!player || this.is_closed) {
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
        typeof raw !== 'string' && raw.byteLength > MAX_PARTY_CLIENT_BYTES ? 1009 : 1002
      this.remove_player(socket)
      try {
        socket.close(code, 'Invalid message')
      } catch {
        // already closed
      }
      return false
    }

    if (player.is_watching) {
      return true
    }

    // blood remembers every press until the next step, so a short one is never lost and a tap counts once
    this.exports.read_surface_party_keys(this.handle, player.who, decoded.dx, decoded.dy, decoded.held)
    player.last_seq = decoded.seq
    return true
  }

  // player left, closed the tab, or lost the connection: save them as if they went home now
  remove_player(socket: RoomSocket): boolean {
    const player = this.players_by_socket.get(socket)
    if (!player) {
      return false
    }
    player.is_connected = false
    player.is_watching = false
    this.players_by_socket.delete(socket)
    if (!player.is_done && !this.is_closed) {
      this.send_home(player)
    }
    if (this.active_count === 0 && !this.is_finished) {
      this.finish_watchers()
      this.is_finished = true
      this.on_empty?.()
    }
    return true
  }

  // advances the party to `now_ms`, running at most MAX_CATCHUP_STEPS steps of STEP_MS
  advance(now_ms: number): number {
    if (this.is_closed) {
      return 0
    }
    // retry any failed DB saves that are due
    for (const p of this.players) {
      if (p.pending_save !== null && !p.saving && now_ms >= p.next_retry_ms) {
        void this.flush_player_save(p)
      }
    }

    if (this.is_finished) {
      if (!this.has_pending_saves) {
        this.close_wasm()
      }
      return 0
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
      alive = Boolean(this.exports.read_surface_party_step(this.handle, STEP_MS))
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

  // called on SIGTERM or room stop: save everybody and close sockets
  async stop_and_save(): Promise<void> {
    if (!this.is_finished && !this.is_closed) {
      this.finish_watchers()
      this.is_finished = true
      for (const p of this.players) {
        if (!p.is_done) this.send_home(p)
      }
    }
    await Promise.all(this.players.map(async (p) => {
      for (let i = 0; i < STOP_TRIES && (p.saving || p.pending_save !== null); i += 1) {
        await (p.saving ?? this.flush_player_save(p))
        // wait only after a failed one
        if (p.pending_save !== null && !p.saving) await new Promise((resolve) => setTimeout(resolve, STOP_RETRY_MS))
      }
      if (p.pending_save !== null) console.error('party:save', `gave up on ${p.account_id}`, JSON.stringify(p.pending_save))
    }))
    this.close_wasm()
  }

  read_save_words(who: number): number[] | null {
    if (this.is_closed) {
      return null
    }
    const e = this.exports
    const count = e.read_surface_party_save(this.handle, who, this.save_ptr, SAVE_CAP) >>> 0
    if (count === 0) {
      return null
    }
    return [...new Uint32Array(e.memory.buffer, this.save_ptr, count)]
  }

  // who goes, for whatever reason, goes home with what he has. when even blood fails here,
  // the database still has him as he was on the last new floor
  private send_home(player: PartyPlayerState): void {
    player.is_done = true
    try {
      this.exports.read_surface_party_leave(this.handle, player.who)
      this.queue_save(player)
    } catch (error) {
      console.error('party:leave', error)
      this.unlock_if_done(player)
    }
  }

  private queue_save(player: PartyPlayerState): void {
    const words = this.read_save_words(player.who)
    if (!words) {
      console.error('party:save', `could not read save words for ${player.account_id}`)
      this.unlock_if_done(player)
      return
    }
    player.pending_save = words
    player.next_retry_ms = 0
    if (!player.saving) {
      void this.flush_player_save(player)
    }
  }

  private flush_player_save(player: PartyPlayerState): Promise<void> {
    if (player.saving) return player.saving
    const words = player.pending_save
    if (words === null) return Promise.resolve()
    player.pending_save = null
    player.saving = (async () => {
      let is_saved = false
      try {
        await player.save_hero(words)
        is_saved = true
        player.save_failures = 0
        player.next_retry_ms = 0
      } catch (error) {
        console.error('party:save', `failed to save ${player.account_id}, will retry`, error)
        // keep the newest save words so nothing is lost
        player.pending_save ??= words
        player.save_failures += 1
        player.next_retry_ms = this.now_fn() + Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** (player.save_failures - 1))
      }
      player.saving = null
      // newer words arrived while saving
      if (is_saved && player.pending_save !== null) await this.flush_player_save(player)
      else this.unlock_if_done(player)
    })()
    return player.saving
  }

  private unlock_if_done(player: PartyPlayerState): void {
    if (!player.is_done || player.unlocked || player.pending_save !== null || player.saving) {
      return
    }
    player.unlocked = true
    player.unlock_account()
  }

  private finish_watchers(): void {
    for (const p of this.players) {
      if (!p.is_watching) continue
      p.is_watching = false
      if (p.is_connected) {
        send_json(p.socket, { t: 'done', why: 'dead' })
      }
    }
  }

  private broadcast_and_check_saves(): void {
    const e = this.exports
    let current_floor = this.last_floor
    const newly_dead: PartyPlayerState[] = []
    const states = new Map<PartyPlayerState, { floats: Float32Array; text: Uint8Array }>()

    for (const p of this.players) {
      if (p.is_done && !p.is_watching) {
        continue
      }
      const num_floats = e.read_surface_party_state(
        this.handle,
        p.who,
        this.state_ptr,
        STATE_CAP,
        this.text_ptr,
        TEXT_CAP,
      ) >>> 0
      if (num_floats < PARTY_HEADER) {
        continue
      }
      // recreate typed views after every wasm call in case memory grew
      const floats = new Float32Array(e.memory.buffer, this.state_ptr, num_floats).slice()
      const text_len = Math.min(TEXT_CAP, Math.round(floats[0] ?? 0))
      const text = new Uint8Array(e.memory.buffer, this.text_ptr, text_len).slice()

      const floor = Math.round(floats[PARTY_FLOOR_OFFSET] ?? 0)
      if (floor > current_floor) {
        current_floor = floor
      }

      if (p.is_watching) {
        states.set(p, { floats, text })
        continue
      }

      const place = Math.round(floats[PARTY_PLACES_AT + p.who * 2] ?? 0)
      const was_down = p.was_down
      // who was helped up is not dead when he goes home later
      p.was_down = place === PLACE_DOWN

      if (place === PLACE_HOME) {
        const is_dead = was_down || new TextDecoder().decode(text).startsWith('You died.')
        p.is_done = true
        this.queue_save(p)
        if (is_dead) {
          newly_dead.push(p)
          states.set(p, { floats, text })
        } else if (p.is_connected) {
          send_json(p.socket, { t: 'done', why: 'home' })
        }
        continue
      }

      states.set(p, { floats, text })
    }

    const active = this.active_count
    // dead players watch from the room while at least one friend is still down there
    for (const p of newly_dead) {
      if (active > 0 && p.is_connected) {
        p.is_watching = true
        send_json(p.socket, { t: 'done', why: 'dead', watching: true })
      } else if (p.is_connected) {
        send_json(p.socket, { t: 'done', why: 'dead' })
      }
    }

    if (active === 0) {
      this.finish_watchers()
    } else {
      for (const [p, { floats, text }] of states) {
        if ((!p.is_done || p.is_watching) && p.is_connected) {
          try {
            p.socket.send(encode_party_state(p.who, this.tick_count, p.last_seq, floats, text))
          } catch {
            this.remove_player(p.socket)
          }
        }
      }
    }

    // new floor reached: save every hero still in the dungeon as if they went home now
    const is_new_floor = this.last_floor > 0 && current_floor > this.last_floor
    if (current_floor > 0) {
      this.last_floor = current_floor
    }
    if (is_new_floor) {
      for (const p of this.players) {
        if (!p.is_done) {
          this.queue_save(p)
        }
      }
    }

    if (this.active_count === 0 && !this.is_finished) {
      this.finish_watchers()
      this.is_finished = true
      this.on_empty?.()
    }
  }

  private close_wasm(): void {
    if (this.is_closed) {
      return
    }
    this.is_closed = true
    const e = this.exports
    e.read_surface_party_close(this.handle)
    e.blood_free(this.save_ptr, SAVE_CAP * 4)
    e.blood_free(this.state_ptr, STATE_CAP * 4)
    e.blood_free(this.text_ptr, TEXT_CAP)
  }
}

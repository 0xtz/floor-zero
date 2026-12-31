// the party rooms: 2 or 3 friends meet with a code, choose heroes, press Ready and walk together.
// no server and no timers in here, so the tests run it with a fake clock. site/server.ts connects it
import { AVATAR_OPTIONS, VALID_AVATAR_IDS } from '../shared/avatars'
import { MAX_PARTY_FIGHTERS } from '../shared/blood_numbers'
import {
  CLOSE_BAD_MESSAGE, CLOSE_BROKEN, CLOSE_IDLE, CLOSE_OTHER_TAB, CLOSE_STOPPING, MSG_TOWN_POS, PARTY_VERSION,
  encode_town_pos,
} from '../shared/party_protocol'
import {
  EMPTY_ROOM_MS, IDLE_ROOM_MS, MAX_NAME_SIGNS, MAX_ROOMS, MAX_SOCKETS, close, parse_message, random_code, send,
} from './lobby_messages'
import type { PartyGame } from './party_game'
import { type PlayerOffers, read_party_offers } from './party_offers'
import {
  type Account, type Member, type PartyHero, type PartyRoom, add_helper, check_ready, is_only_room_of, new_room,
  refresh_helpers, show_room,
} from './party_room'
import { decode_town_pos } from './party_wire'
import { MAX_CLIENT_MSG_BYTES, type RoomSocket } from './room'
import { start_party } from './start_party'
import { WrongCodes } from './wrong_codes'

// town pictures are sent at most 10 times a second; drop excess softly and keep the newest, close only on spam
const TOWN_POS_DROP_PER_SEC = 15
const TOWN_POS_CLOSE_PER_SEC = 100
const TOWN_POS_WINDOW_MS = 1000
// save word 52 bits 0..2 mark helpers hired in the Guild (game/hero/save.blood)
const HELPER_BITS_WORD = 52
const GUILD_HELPER_NOTICE = 'Your helper from the Guild stays home, you get the gold back. For the party use Helpers.'

interface Connection {
  account: Account
  room: PartyRoom | null
  member: Member | null
  is_loading: boolean
  // since when it is connected without a room
  waiting_since_ms: number
}

export class Lobby {
  private readonly module: WebAssembly.Module
  private readonly now: () => number
  private readonly start_options: Parameters<typeof start_party>[1]
  private readonly wasm_version: string
  private readonly rooms = new Map<string, PartyRoom>()
  // every party that runs or still has somebody to save
  private readonly games = new Set<PartyGame>()
  private readonly connections = new Map<RoomSocket, Connection>()
  private readonly wrong_codes = new WrongCodes()
  private is_stopped = false

  constructor(
    module: WebAssembly.Module,
    now: () => number = () => performance.now(),
    options?: { refresh_locks?: (account_ids: string[]) => Promise<void>; wasm_version?: string },
  ) {
    this.module = module
    this.now = now
    this.wasm_version = options?.wasm_version ?? ''
    this.start_options = {
      module,
      now,
      refresh_locks: options?.refresh_locks,
      is_stopped: () => this.is_stopped,
      add_game: (game) => { this.games.add(game) },
      delete_room: (room) => { this.rooms.delete(room.code) },
      break_room: (room) => this.break_room(room),
      refresh_room: (room) => this.refresh_room(room),
    }
  }

  get room_count(): number {
    return this.rooms.size
  }

  get stopped(): boolean {
    return this.is_stopped
  }

  can_connect(account_id: string): boolean {
    let open = 0
    for (const { account } of this.connections.values()) {
      if (account.id === account_id) open += 1
    }
    return !this.is_stopped && open < MAX_SOCKETS
  }

  connect(socket: RoomSocket, account: Account): void {
    // asked again: several tabs may have passed the first check at the same time
    if (!this.can_connect(account.id)) {
      close(socket, 1013, 'Too many tabs')
      return
    }
    this.connections.set(socket, { account, room: null, member: null, is_loading: false, waiting_since_ms: this.now() })
    send(socket, { t: 'hello', version: PARTY_VERSION, wasm: this.wasm_version, heroes: AVATAR_OPTIONS.map(({ id, label }) => ({ id, label })) })
  }

  heard(socket: RoomSocket): void {
    this.connections.get(socket)?.room?.game?.heard(socket)
  }

  disconnect(socket: RoomSocket): void {
    this.leave(socket)
    this.connections.delete(socket)
  }

  // the promise is only for the tests: it ends when a hero was loaded
  async message(socket: RoomSocket, raw: string | Uint8Array): Promise<void> {
    const connection = this.connections.get(socket)
    if (!connection) {
      return
    }
    const { room, member } = connection
    if (typeof raw !== 'string') {
      if (raw.byteLength > 0 && raw[0] === MSG_TOWN_POS) {
        if (!room || !member) {
          this.close_bad(socket)
          return
        }
        // picture only: ignore cleanly if this player is currently fighting in the dungeon
        if (room.game?.is_player_active(member.account.id)) return
        this.relay_town_pos(socket, room, member, raw)
        return
      }
      // the held keys, checked by the party game. one may still be on its way when the trip is over
      if (!room?.game) {
        if (raw.byteLength > MAX_CLIENT_MSG_BYTES) this.close_bad(socket)
        return
      }
      room.last_active_ms = this.now()
      if (!room.game.handle_message(socket, raw)) this.disconnect(socket)
      return
    }

    const message = parse_message(raw)
    if (message === null) {
      this.close_bad(socket)
      return
    }
    if (room) room.last_active_ms = this.now()

    if (message.t === 'new' || message.t === 'join') {
      if (this.is_stopped || room || connection.is_loading) return
      connection.is_loading = true
      try {
        await this.enter(socket, connection, message)
      } catch (error) {
        console.error('lobby:enter', error)
        send(socket, { t: 'no', why: 'hero' })
      } finally {
        connection.is_loading = false
      }
      return
    }
    if (message.t === 'leave') {
      if (!room || !member) return
      this.leave(socket, true)
      return
    }
    // these only count before the trip starts
    if (!room || !member || room.game) return
    if (message.t === 'hero') {
      member.hero.avatar_id = message.id
      member.offers = this.load_offers(member.hero)
      refresh_helpers(room, member)
    } else if (message.t === 'refresh') {
      await this.refresh_member(room, member)
      if (this.connections.get(socket) !== connection || room.members.get(member.seat) !== member || room.game) return
    } else if (message.t === 'helper_add') {
      if (!add_helper(room, member, message.plate)) return
    } else if (message.t === 'helper_remove') {
      const idx = room.helpers.findIndex((h) => h.owner_seat === member.seat && h.plate === message.plate)
      if (idx < 0) return
      room.helpers.splice(idx, 1)
      room.count_ends_ms = null
    } else {
      member.is_ready = message.on
      if (message.on) {
        await this.refresh_member(room, member)
        if (this.connections.get(socket) !== connection || room.members.get(member.seat) !== member || room.game) return
        const words = member.hero.save_words
        if (words && words.length > HELPER_BITS_WORD && (words[HELPER_BITS_WORD]! & 7) !== 0) {
          send(member.socket, { t: 'notice', text: GUILD_HELPER_NOTICE })
        }
      }
    }
    check_ready(room, this.now())
    show_room(room)
  }

  private async enter(socket: RoomSocket, connection: Connection, message: { t: 'new' } | { t: 'join'; code: string }): Promise<void> {
    const { account } = connection
    if (message.t === 'join') {
      // before anything else, so nobody can look for codes faster than this
      const wait_ms = this.wrong_codes.check(account.id, this.rooms.has(message.code), this.now())
      if (wait_ms !== null) {
        send(socket, wait_ms > 0 ? { t: 'no', why: 'wait', seconds: Math.ceil(wait_ms / 1000) } : { t: 'no', why: 'code' })
        return
      }
      // mid-trip rejoin: checked strictly by verified session account.id, never by code alone
      const active_room = this.rooms.get(message.code)
      if (active_room?.game) {
        if (!active_room.game.has_account(account.id)) {
          send(socket, { t: 'no', why: 'full' })
          return
        }
        const rejoined = active_room.game.rejoin_player(account.id, socket)
        if (!rejoined) {
          send(socket, { t: 'no', why: 'full' })
          return
        }
        // newest tab wins: detach and close the older socket without leaving or saving
        if (rejoined.old_socket) {
          const old_conn = this.connections.get(rejoined.old_socket)
          if (old_conn) {
            old_conn.room = null
            old_conn.member = null
            old_conn.waiting_since_ms = this.now()
          }
          close(rejoined.old_socket, CLOSE_OTHER_TAB, 'Opened in another tab')
        }
        const existing_seats = active_room.game.get_seats()
        const seat_info = existing_seats.find((s) => s.seat === rejoined.seat)
        const member: Member = {
          socket,
          account,
          seat: rejoined.seat,
          hero: {
            name: seat_info?.name ?? 'Adventurer',
            avatar_id: seat_info?.hero ?? AVATAR_OPTIONS[0].id,
            level: seat_info?.level ?? 0,
            deepest_floor: seat_info?.floor ?? 0,
          },
          is_ready: true,
          offers: null,
        }
        active_room.members.set(rejoined.seat, member)
        active_room.empty_since_ms = null
        active_room.last_active_ms = this.now()
        connection.room = active_room
        connection.member = member
        send(socket, {
          t: 'room',
          code: active_room.code,
          me: rejoined.seat,
          is_playing: true,
          count: 0,
          seats: existing_seats,
        })
        active_room.game.send_state_to(account.id)
        return
      }
    }

    const hero = await account.load_hero()
    // the page may be gone by now
    if (this.connections.get(socket) !== connection) return
    if (!hero) {
      send(socket, { t: 'no', why: 'hero' })
      return
    }

    const old = [...this.connections].find(([, other]) => other.room && other.account.id === account.id)
    let room: PartyRoom | undefined
    if (message.t === 'join') {
      room = this.rooms.get(message.code)
      if (!room) {
        send(socket, { t: 'no', why: 'code' })
        return
      }
      if (room.game) {
        // step 022 adds rejoining mid-trip; for now a started party cannot take new players
        send(socket, { t: 'no', why: 'full' })
        return
      }
      if (room.members.size >= MAX_PARTY_FIGHTERS && old?.[1].room !== room) {
        send(socket, { t: 'no', why: 'full' })
        return
      }
    } else if ([...this.rooms.values()].filter((other) => !is_only_room_of(other, account.id)).length >= MAX_ROOMS) {
      send(socket, { t: 'no', why: 'rooms' })
      return
    }

    // one room for each account: the newest tab wins, so a lost connection never locks somebody out
    if (old) {
      this.disconnect(old[0])
      close(old[0], CLOSE_OTHER_TAB, 'Opened in another tab')
    }
    for (const other of [...this.rooms.values()]) {
      if (other !== room && other.members.size === 0 && other.last_account_id === account.id) this.rooms.delete(other.code)
    }

    if (!room) {
      let code = random_code()
      while (this.rooms.has(code)) code = random_code()
      room = new_room(code, account.id)
      this.rooms.set(code, room)
    }

    let seat = 1
    while (room.members.has(seat)) seat += 1
    const clean_hero: PartyHero = {
      ...hero,
      name: [...hero.name].slice(0, MAX_NAME_SIGNS).join(''),
      avatar_id: VALID_AVATAR_IDS.has(hero.avatar_id) ? hero.avatar_id : AVATAR_OPTIONS[0].id,
    }
    const member: Member = {
      socket,
      account,
      seat,
      hero: clean_hero,
      is_ready: false,
      offers: this.load_offers(clean_hero),
    }
    // a real friend always gets a place: the helper hired last makes room (no gold was taken yet)
    let bumped: PartyRoom['helpers'][number] | null = null
    if (room.members.size + room.helpers.length >= MAX_PARTY_FIGHTERS && room.helpers.length > 0) {
      bumped = room.helpers.pop() ?? null
    }
    room.members.set(seat, member)
    room.empty_since_ms = null
    room.last_active_ms = this.now()
    connection.room = room
    connection.member = member
    check_ready(room, this.now())
    show_room(room)
    // send existing friends' last town positions so they appear at once
    for (const other of room.members.values()) {
      if (other !== member && other.town_pos && !room.game?.is_player_active(other.account.id)) {
        try { socket.send(other.town_pos) } catch { /* closed */ }
      }
    }
    if (bumped) {
      for (const other of room.members.values()) {
        send(other.socket, { t: 'notice', text: `${clean_hero.name} took ${bumped.name}'s place.` })
      }
    }
  }

  private async refresh_member(room: PartyRoom, member: Member): Promise<void> {
    try {
      const fresh = await member.account.load_hero()
      if (!fresh || room.members.get(member.seat) !== member) return
      // keep the hero picture chosen for this room
      const chosen_avatar = member.hero.avatar_id
      member.hero = {
        ...fresh,
        name: [...fresh.name].slice(0, MAX_NAME_SIGNS).join(''),
        avatar_id: VALID_AVATAR_IDS.has(chosen_avatar) ? chosen_avatar : fresh.avatar_id,
      }
      member.offers = this.load_offers(member.hero)
      refresh_helpers(room, member)
    } catch (error) {
      console.error('lobby:refresh_member', error)
    }
  }

  private async refresh_room(room: PartyRoom): Promise<void> {
    await Promise.all([...room.members.values()].map((member) => this.refresh_member(room, member)))
    if (!room.game && this.rooms.get(room.code) === room) show_room(room)
  }

  private broadcast_town_pos(room: PartyRoom, member: Member, stamped: Uint8Array, is_in_guild: boolean, now: number): void {
    const guild_changed = Boolean(member.is_in_guild) !== is_in_guild
    member.town_pos = stamped
    member.is_in_guild = is_in_guild
    room.last_active_ms = now
    for (const other of room.members.values()) {
      if (other === member || room.game?.is_player_active(other.account.id)) continue
      try { other.socket.send(stamped) } catch { /* closed */ }
    }
    if (guild_changed) show_room(room)
  }

  private relay_town_pos(socket: RoomSocket, room: PartyRoom, member: Member, raw: Uint8Array): void {
    const now = this.now()
    const window_ms = member.pos_window_ms ?? now
    if (now - window_ms >= TOWN_POS_WINDOW_MS) {
      member.pos_window_ms = now
      member.pos_count = 0
    } else {
      member.pos_window_ms = window_ms
    }
    member.pos_count = (member.pos_count ?? 0) + 1
    if (member.pos_count > TOWN_POS_CLOSE_PER_SEC) {
      this.disconnect(socket)
      close(socket, 1008, 'Too many messages')
      return
    }
    const decoded = decode_town_pos(raw)
    if (!decoded) {
      this.close_bad(socket)
      return
    }
    const stamped = encode_town_pos(member.seat, decoded.x, decoded.y, decoded.facing, decoded.is_walking, decoded.is_in_guild)
    if (member.pos_count > TOWN_POS_DROP_PER_SEC) {
      // soft limit: drop excess without closing, keeping the newest place so stopping always arrives
      member.pending_town_pos = stamped
      return
    }
    member.pending_town_pos = null
    this.broadcast_town_pos(room, member, stamped, decoded.is_in_guild, now)
  }

  private load_offers(hero: PartyHero): PlayerOffers | null {
    try {
      return read_party_offers(this.module, hero.save_words ?? null, hero.avatar_id)
    } catch (error) {
      console.error('lobby:offers', error)
      return null
    }
  }

  private close_bad(socket: RoomSocket): void {
    this.disconnect(socket)
    close(socket, CLOSE_BAD_MESSAGE, 'Invalid message')
  }

  private leave(socket: RoomSocket, is_explicit = false): void {
    const connection = this.connections.get(socket)
    if (!connection?.room || !connection.member) {
      return
    }
    const { room, member, account } = connection
    connection.room = null
    connection.member = null
    connection.waiting_since_ms = this.now()
    // an old socket may close long after he came back with a new one
    if (room.members.get(member.seat) === member) room.members.delete(member.seat)
    if (!room.game) {
      room.helpers = room.helpers.filter((h) => h.owner_seat !== member.seat)
    }
    if (is_explicit) room.game?.leave_player(socket)
    else room.game?.remove_player(socket)
    // whoever is left counts from 3 again
    room.count_ends_ms = null
    if (room.members.size === 0) {
      room.empty_since_ms = this.now()
      room.last_account_id = account.id
    }
    check_ready(room, this.now())
    show_room(room)
  }

  private close_room(room: PartyRoom, code: number, reason: string): void {
    this.rooms.delete(room.code)
    for (const { socket } of [...room.members.values()]) {
      this.disconnect(socket)
      close(socket, code, reason)
    }
  }

  private break_room(room: PartyRoom): void {
    this.close_room(room, CLOSE_BROKEN, 'The room stopped')
  }

  // called 20 times a second
  advance(): void {
    const now = this.now()
    // over, but somebody is not in the database yet. his room may be gone already
    for (const game of [...this.games]) {
      if (!game.is_over) continue
      if (game.has_pending_saves) game.advance(now)
      else {
        this.games.delete(game)
        game.advance(now)
      }
    }
    for (const room of [...this.rooms.values()]) {
      if (room.empty_since_ms !== null) {
        // keep a room alive while its game still has lost players in the dungeon
        if (room.game) {
          try {
            room.game.advance(now)
          } catch (error) {
            console.error('lobby:advance', error)
            this.break_room(room)
          }
          continue
        }
        if (now - room.empty_since_ms >= EMPTY_ROOM_MS) this.rooms.delete(room.code)
        continue
      }
      if (now - room.last_active_ms >= IDLE_ROOM_MS) {
        this.close_room(room, CLOSE_IDLE, 'Nobody did anything')
        continue
      }
      // a broken room must not stop the others, nor the site
      try {
        if (room.count_ends_ms !== null) {
          const count = Math.ceil((room.count_ends_ms - now) / 1000)
          if (count <= 0) void start_party(room, this.start_options)
          else if (count !== room.count) {
            room.count = count
            show_room(room)
          }
        }
        // flush any newest town position held back by the soft rate limit once its window rolls over
        for (const member of room.members.values()) {
          if (!member.pending_town_pos) continue
          if (now - (member.pos_window_ms ?? 0) < TOWN_POS_WINDOW_MS) continue
          const pending = member.pending_town_pos
          member.pending_town_pos = null
          member.pos_window_ms = now
          member.pos_count = 1
          const decoded = decode_town_pos(encode_town_pos(0, new DataView(pending.buffer, pending.byteOffset).getUint16(2, true), new DataView(pending.buffer, pending.byteOffset).getUint16(4, true), pending[6]! & 3, (pending[6]! & 4) !== 0, (pending[6]! & 8) !== 0))
          if (decoded) this.broadcast_town_pos(room, member, pending, decoded.is_in_guild, now)
        }
        room.game?.advance(now)
      } catch (error) {
        console.error('lobby:advance', error)
        this.break_room(room)
      }
    }
    for (const [socket, { room, waiting_since_ms }] of [...this.connections]) {
      if (room || now - waiting_since_ms < EMPTY_ROOM_MS) continue
      this.disconnect(socket)
      close(socket, CLOSE_IDLE, 'Nobody did anything')
    }
    this.wrong_codes.forget_old(now)
  }

  // before the server stops: save active party heroes, then close every socket
  async stop_and_save(): Promise<void> {
    this.is_stopped = true
    await Promise.allSettled([...this.games].map((game) => game.stop_and_save()))
    for (const socket of [...this.connections.keys()]) {
      this.disconnect(socket)
      close(socket, CLOSE_STOPPING, 'The game was updated')
    }
    this.rooms.clear()
  }

  // synchronous stop helper for tests
  stop(): void {
    this.is_stopped = true
    for (const socket of [...this.connections.keys()]) {
      this.disconnect(socket)
      close(socket, CLOSE_STOPPING, 'Server stopping')
    }
    this.rooms.clear()
  }
}

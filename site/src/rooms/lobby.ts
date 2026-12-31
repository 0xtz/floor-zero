// The party rooms: 2 or 3 friends meet with a code, choose heroes, press Ready and walk together.
// No server and no timers in here, so the tests run it with a fake clock. site/server.ts connects it.
import crypto from 'node:crypto'
import { AVATAR_OPTIONS, VALID_AVATAR_IDS } from '../lib/avatars'
import { MAX_CLIENT_MSG_BYTES, MAX_PLAYERS, WalkRoom, type RoomSocket } from './room'

export const MAX_ROOMS = 20
export const MIN_PLAYERS = 2
export const COUNT_FROM = 3
export const EMPTY_ROOM_MS = 5 * 60_000
export const IDLE_ROOM_MS = 30 * 60_000
export const MAX_WRONG_CODES = 10
export const WRONG_CODES_MS = 60_000
export const MAX_NAME_SIGNS = 48
// tabs of one account that may be connected at once. only one of them can be in a room
export const MAX_SOCKETS = 4
const MAX_TEXT_LENGTH = 64

// no 0, O, 1, I and L: they look alike
export const CODE_SIGNS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const CODE_LENGTH = 5

// why the server closed the connection. game/web/party.js has a text for each
export const CLOSE_STOPPING = 1001
export const CLOSE_BAD_MESSAGE = 1002
export const CLOSE_BROKEN = 1011
export const CLOSE_OTHER_TAB = 4000
export const CLOSE_IDLE = 4001

export interface PartyHero {
  name: string
  avatar_id: string
  level: number
  deepest_floor: number
}

export interface Account {
  id: string
  // from the database, never from the browser. null when the account is signed out
  load_hero: () => Promise<PartyHero | null>
}

export type ClientMessage =
  | { t: 'new' }
  | { t: 'join'; code: string }
  | { t: 'hero'; id: string }
  | { t: 'ready'; on: boolean }

// why somebody could not come in
export type Refusal = 'code' | 'full' | 'wait' | 'rooms' | 'hero'

interface Member {
  socket: RoomSocket
  account: Account
  seat: number
  hero: PartyHero
  is_ready: boolean
}

interface PartyRoom {
  code: string
  // by seat, 1 to 3
  members: Map<number, Member>
  walk: WalkRoom | null
  count_ends_ms: number | null
  // 3, 2, 1, or 0 when nothing is counted
  count: number
  last_active_ms: number
  empty_since_ms: number | null
  // whoever left it empty: it is the one room of that account
  last_account_id: string
}

interface Connection {
  account: Account
  room: PartyRoom | null
  member: Member | null
  is_loading: boolean
  // since when it is connected without a room
  waiting_since_ms: number
}

// null for anything the page would never send
export function parse_message(raw: string): ClientMessage | null {
  if (raw.length > MAX_TEXT_LENGTH) {
    return null
  }
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return null
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return null
  }
  const { t, code, id, on } = value as Record<string, unknown>
  const has_extra = Object.keys(value).length !== (t === 'new' ? 1 : 2)
  if (has_extra) {
    return null
  }
  if (t === 'new') {
    return { t }
  }
  if (t === 'join' && typeof code === 'string') {
    return { t, code }
  }
  if (t === 'hero' && typeof id === 'string' && VALID_AVATAR_IDS.has(id)) {
    return { t, id }
  }
  if (t === 'ready' && typeof on === 'boolean') {
    return { t, on }
  }
  return null
}

function random_code(): string {
  return Array.from({ length: CODE_LENGTH }, () => CODE_SIGNS[crypto.randomInt(CODE_SIGNS.length)]).join('')
}

function send(socket: RoomSocket, message: unknown): void {
  try {
    socket.send(JSON.stringify(message))
  } catch {
    // already closed, its close event follows
  }
}

function close(socket: RoomSocket, code: number, reason: string): void {
  try {
    socket.close(code, reason)
  } catch {
    // already closed
  }
}

// nobody else would miss it when this account goes to another room
function is_only_room_of(room: PartyRoom, account_id: string): boolean {
  const [first] = room.members.values()
  return room.members.size > 1 ? false : (first?.account.id ?? room.last_account_id) === account_id
}

export class Lobby {
  private readonly module: WebAssembly.Module
  private readonly now: () => number
  private readonly rooms = new Map<string, PartyRoom>()
  private readonly connections = new Map<RoomSocket, Connection>()
  // for each account the times of its wrong codes, and until when it has to wait
  private readonly wrong_codes = new Map<string, { times: number[]; wait_until_ms: number }>()
  private is_stopped = false

  constructor(module: WebAssembly.Module, now: () => number = () => performance.now()) {
    this.module = module
    this.now = now
  }

  get room_count(): number {
    return this.rooms.size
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
    send(socket, { t: 'hello', heroes: AVATAR_OPTIONS.map(({ id, label }) => ({ id, label })) })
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
      // the held keys, checked by the walking room. one may still be on its way when the walk is over
      if (!room?.walk) {
        if (raw.byteLength > MAX_CLIENT_MSG_BYTES) this.close_bad(socket)
        return
      }
      room.last_active_ms = this.now()
      if (!room.walk.handle_message(socket, raw)) this.disconnect(socket)
      return
    }

    const message = parse_message(raw)
    if (message === null) {
      this.close_bad(socket)
      return
    }
    if (room) room.last_active_ms = this.now()

    if (message.t === 'new' || message.t === 'join') {
      if (room || connection.is_loading) return
      connection.is_loading = true
      try {
        await this.enter(socket, connection, message)
      } catch (error) {
        console.error('lobby:enter', error)
        send(socket, { t: 'no', why: 'hero' satisfies Refusal })
      } finally {
        connection.is_loading = false
      }
      return
    }
    // both only count before the walk
    if (!room || !member || room.walk) return
    if (message.t === 'hero') member.hero.avatar_id = message.id
    else member.is_ready = message.on
    this.check_ready(room)
    this.show(room)
  }

  private async enter(socket: RoomSocket, connection: Connection, message: { t: 'new' } | { t: 'join'; code: string }): Promise<void> {
    const { account } = connection
    if (message.t === 'join') {
      // before anything else, so nobody can look for codes faster than this
      const wait_ms = this.check_code(account.id, message.code)
      if (wait_ms !== null) {
        send(socket, wait_ms > 0 ? { t: 'no', why: 'wait' satisfies Refusal, seconds: Math.ceil(wait_ms / 1000) } : { t: 'no', why: 'code' satisfies Refusal })
        return
      }
    }

    const hero = await account.load_hero()
    // the page may be gone by now
    if (this.connections.get(socket) !== connection) return
    if (!hero) {
      send(socket, { t: 'no', why: 'hero' satisfies Refusal })
      return
    }

    const old = [...this.connections].find(([, other]) => other.room && other.account.id === account.id)
    let room: PartyRoom | undefined
    if (message.t === 'join') {
      room = this.rooms.get(message.code)
      if (!room) {
        send(socket, { t: 'no', why: 'code' satisfies Refusal })
        return
      }
      if (room.members.size >= MAX_PLAYERS && old?.[1].room !== room) {
        send(socket, { t: 'no', why: 'full' satisfies Refusal })
        return
      }
    } else if ([...this.rooms.values()].filter((other) => !is_only_room_of(other, account.id)).length >= MAX_ROOMS) {
      send(socket, { t: 'no', why: 'rooms' satisfies Refusal })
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
      room = {
        code,
        members: new Map(),
        walk: null,
        count_ends_ms: null,
        count: 0,
        last_active_ms: 0,
        empty_since_ms: null,
        last_account_id: account.id,
      }
      this.rooms.set(code, room)
    }

    let seat = 1
    while (room.members.has(seat)) seat += 1
    const member: Member = {
      socket,
      account,
      seat,
      hero: {
        ...hero,
        name: [...hero.name].slice(0, MAX_NAME_SIGNS).join(''),
        avatar_id: VALID_AVATAR_IDS.has(hero.avatar_id) ? hero.avatar_id : AVATAR_OPTIONS[0].id,
      },
      is_ready: false,
    }
    room.members.set(seat, member)
    room.empty_since_ms = null
    room.last_active_ms = this.now()
    connection.room = room
    connection.member = member
    this.check_ready(room)
    this.show(room)
    // the others are walking already: this one comes after them, also after a reload
    if (room.walk && room.walk.add_player(socket, seat) === null) this.break_room(room)
  }

  // null when there is such a room, else how long this account must wait before the next try
  private check_code(account_id: string, code: string): number | null {
    const now = this.now()
    const wrong = this.wrong_codes.get(account_id) ?? { times: [], wait_until_ms: 0 }
    if (now < wrong.wait_until_ms) {
      return wrong.wait_until_ms - now
    }
    if (this.rooms.has(code)) {
      return null
    }
    wrong.times = [...wrong.times.filter((time) => now - time < WRONG_CODES_MS), now]
    if (wrong.times.length >= MAX_WRONG_CODES) {
      wrong.times = []
      wrong.wait_until_ms = now + WRONG_CODES_MS
    }
    this.wrong_codes.set(account_id, wrong)
    return Math.max(0, wrong.wait_until_ms - now)
  }

  private close_bad(socket: RoomSocket): void {
    this.disconnect(socket)
    close(socket, CLOSE_BAD_MESSAGE, 'Invalid message')
  }

  private leave(socket: RoomSocket): void {
    const connection = this.connections.get(socket)
    if (!connection?.room || !connection.member) {
      return
    }
    const { room, member, account } = connection
    connection.room = null
    connection.member = null
    connection.waiting_since_ms = this.now()
    room.members.delete(member.seat)
    room.walk?.remove_player(socket)
    // whoever is left counts from 3 again
    room.count_ends_ms = null
    if (room.members.size === 0) {
      room.walk = null
      room.empty_since_ms = this.now()
      room.last_account_id = account.id
    }
    this.check_ready(room)
    this.show(room)
  }

  // starts or stops 3, 2, 1
  private check_ready(room: PartyRoom): void {
    const is_everybody_ready =
      !room.walk && room.members.size >= MIN_PLAYERS && [...room.members.values()].every((member) => member.is_ready)
    if (!is_everybody_ready) {
      room.count_ends_ms = null
      room.count = 0
    } else if (room.count_ends_ms === null) {
      room.count_ends_ms = this.now() + COUNT_FROM * 1000
      room.count = COUNT_FROM
    }
  }

  // everybody gets the whole room after each change
  private show(room: PartyRoom): void {
    const seats = [...room.members.values()]
      .sort((a, b) => a.seat - b.seat)
      .map(({ seat, hero, is_ready }) => ({
        seat,
        name: hero.name,
        hero: hero.avatar_id,
        level: hero.level,
        floor: hero.deepest_floor,
        is_ready,
      }))
    for (const { socket, seat } of room.members.values()) {
      send(socket, { t: 'room', code: room.code, me: seat, is_walking: room.walk !== null, count: room.count, seats })
    }
  }

  private start_walk(room: PartyRoom): void {
    room.count_ends_ms = null
    room.count = 0
    room.walk = new WalkRoom(this.module, this.now, Infinity)
    this.show(room)
    for (const { socket, seat } of [...room.members.values()]) {
      if (room.walk.add_player(socket, seat) === null) throw new Error('surface.wasm did not start')
    }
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
    for (const room of [...this.rooms.values()]) {
      if (room.empty_since_ms !== null) {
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
          if (count <= 0) this.start_walk(room)
          else if (count !== room.count) {
            room.count = count
            this.show(room)
          }
        }
        room.walk?.advance(now)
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
    for (const [account_id, { times, wait_until_ms }] of this.wrong_codes) {
      if (now >= wait_until_ms && times.every((time) => now - time >= WRONG_CODES_MS)) this.wrong_codes.delete(account_id)
    }
  }

  // before the server stops: it waits until every socket is closed
  stop(): void {
    this.is_stopped = true
    for (const socket of [...this.connections.keys()]) {
      this.disconnect(socket)
      close(socket, CLOSE_STOPPING, 'Server stopping')
    }
    this.rooms.clear()
  }
}

// The party rooms: 2 or 3 friends meet with a code, choose heroes, press Ready and walk together.
// No server and no timers in here, so the tests run it with a fake clock. site/server.ts connects it.
import crypto from 'node:crypto'
import { AVATAR_OPTIONS, VALID_AVATAR_IDS } from '../lib/avatars'
import { MAX_CLIENT_MSG_BYTES, MAX_PLAYERS, type RoomSocket } from './room'
import { PARTY_VERSION, PartyGame, read_party_offers, type PlayerOffers } from './party_game'

export { PARTY_VERSION }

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

// why the server closed the connection. game/web/src/party.ts has a text for each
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
  // kept on the server only; never sent to any browser
  save_words?: number[] | null
}

export interface Account {
  id: string
  // from the database, never from the browser. null when the account is signed out
  load_hero: () => Promise<PartyHero | null>
  // optional hooks used when a real party dungeon runs (site/server.ts provides DB-backed ones)
  save_hero?: (name: string, words: number[], is_final?: boolean) => Promise<void>
  // while it is locked no browser can save this hero. false when it is locked already
  lock_account?: () => boolean
  unlock_account?: () => void
  // DB lock helpers for rolling deploys and crash expiry (optional so unit tests work without a DB)
  wait_for_db_unlock?: () => Promise<void>
  lock_account_db?: (hero_name: string) => Promise<void>
}

export type ClientMessage =
  | { t: 'new' }
  | { t: 'join'; code: string }
  | { t: 'hero'; id: string }
  | { t: 'ready'; on: boolean }
  | { t: 'leave' }
  | { t: 'helper_add'; plate: number }
  | { t: 'helper_remove'; plate: number }

// why somebody could not come in
export type Refusal = 'code' | 'full' | 'wait' | 'rooms' | 'hero'

interface Member {
  socket: RoomSocket
  account: Account
  seat: number
  hero: PartyHero
  is_ready: boolean
  offers: PlayerOffers | null
}

interface RoomHelper {
  id: number
  owner_account_id: string
  owner_seat: number
  owner_name: string
  plate: number
  offer_num: number
  look: number
  hero: string
  name: string
  role: string
  rank: string
  level: number
  price: number
}

interface PartyRoom {
  code: string
  // by seat, 1 to 3
  members: Map<number, Member>
  // hired helpers waiting in empty places, in the order they were placed (last one makes room for a friend)
  helpers: RoomHelper[]
  next_helper_id: number
  game: PartyGame | null
  // the heroes are on their way from the database
  is_starting: boolean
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
  const { t, code, id, on, plate } = value as Record<string, unknown>
  const has_extra = Object.keys(value).length !== (t === 'new' || t === 'leave' ? 1 : 2)
  if (has_extra) {
    return null
  }
  if (t === 'new') {
    return { t }
  }
  if (t === 'leave') {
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
  if ((t === 'helper_add' || t === 'helper_remove') && typeof plate === 'number' && Number.isInteger(plate) && plate >= 0 && plate <= 2) {
    return { t, plate }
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
  private readonly refresh_locks?: (account_ids: string[]) => Promise<void>
  private readonly wasm_version: string
  private readonly rooms = new Map<string, PartyRoom>()
  // every party that runs or still has somebody to save
  private readonly games = new Set<PartyGame>()
  private readonly connections = new Map<RoomSocket, Connection>()
  // for each account the times of its wrong codes, and until when it has to wait
  private readonly wrong_codes = new Map<string, { times: number[]; wait_until_ms: number }>()
  private is_stopped = false

  constructor(
    module: WebAssembly.Module,
    now: () => number = () => performance.now(),
    options?: { refresh_locks?: (account_ids: string[]) => Promise<void>; wasm_version?: string },
  ) {
    this.module = module
    this.now = now
    this.refresh_locks = options?.refresh_locks
    this.wasm_version = options?.wasm_version ?? ''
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
        send(socket, { t: 'no', why: 'hero' satisfies Refusal })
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
      // refresh any helper placed by this player so it never matches his new hero look
      if (member.offers) {
        for (const h of room.helpers) {
          if (h.owner_seat !== member.seat) continue
          const fresh = member.offers.offers[h.plate]
          if (fresh) {
            h.offer_num = member.offers.offer_num
            h.look = fresh.look
            h.hero = fresh.hero
            h.name = fresh.name
            h.role = fresh.role
            h.rank = fresh.rank
            h.level = fresh.level
            h.price = fresh.price
          }
        }
      }
    } else if (message.t === 'helper_add') {
      if (room.members.size + room.helpers.length >= MAX_PLAYERS) {
        send(socket, { t: 'notice', text: 'The room is full.' })
        return
      }
      if (room.helpers.some((h) => h.owner_seat === member.seat && h.plate === message.plate)) {
        return
      }
      const offer = member.offers?.offers[message.plate]
      if (!member.offers || !offer) {
        return
      }
      if (member.offers.gold < offer.price) {
        send(socket, { t: 'notice', text: 'Not enough gold for that helper.' })
        return
      }
      room.helpers.push({
        id: room.next_helper_id++,
        owner_account_id: member.account.id,
        owner_seat: member.seat,
        owner_name: member.hero.name,
        plate: message.plate,
        offer_num: member.offers.offer_num,
        look: offer.look,
        hero: offer.hero,
        name: offer.name,
        role: offer.role,
        rank: offer.rank,
        level: offer.level,
        price: offer.price,
      })
      room.count_ends_ms = null
    } else if (message.t === 'helper_remove') {
      const idx = room.helpers.findIndex((h) => h.owner_seat === member.seat && h.plate === message.plate)
      if (idx < 0) return
      room.helpers.splice(idx, 1)
      room.count_ends_ms = null
    } else {
      member.is_ready = message.on
    }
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
      // mid-trip rejoin: checked strictly by verified session account.id, never by code alone
      const active_room = this.rooms.get(message.code)
      if (active_room?.game) {
        if (!active_room.game.has_account(account.id)) {
          send(socket, { t: 'no', why: 'full' satisfies Refusal })
          return
        }
        const rejoined = active_room.game.rejoin_player(account.id, socket)
        if (!rejoined) {
          send(socket, { t: 'no', why: 'full' satisfies Refusal })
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
          is_walking: false,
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
      if (room.game) {
        // step 022 adds rejoining mid-trip; for now a started party cannot take new players
        send(socket, { t: 'no', why: 'full' satisfies Refusal })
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
        helpers: [],
        next_helper_id: 1,
        game: null,
        is_starting: false,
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
    let bumped: RoomHelper | null = null
    if (room.members.size + room.helpers.length >= MAX_PLAYERS && room.helpers.length > 0) {
      bumped = room.helpers.pop() ?? null
    }
    room.members.set(seat, member)
    room.empty_since_ms = null
    room.last_active_ms = this.now()
    connection.room = room
    connection.member = member
    this.check_ready(room)
    this.show(room)
    if (bumped) {
      for (const other of room.members.values()) {
        send(other.socket, { t: 'notice', text: `${clean_hero.name} took ${bumped.name}'s place.` })
      }
    }
  }

  private load_offers(hero: PartyHero): PlayerOffers | null {
    try {
      return read_party_offers(this.module, hero.save_words ?? null, hero.avatar_id)
    } catch (error) {
      console.error('lobby:offers', error)
      return null
    }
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
    this.check_ready(room)
    this.show(room)
  }

  // starts or stops 3, 2, 1
  private check_ready(room: PartyRoom): void {
    const is_everybody_ready =
      !room.game && room.members.size >= MIN_PLAYERS && [...room.members.values()].every((member) => member.is_ready)
    if (!is_everybody_ready) {
      room.count_ends_ms = null
      room.count = 0
    } else if (room.count_ends_ms === null) {
      room.count_ends_ms = this.now() + COUNT_FROM * 1000
      room.count = COUNT_FROM
    }
  }

  // everybody gets the whole room after each change (each player's own offers stay private to his socket)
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
    const helpers = room.helpers.map((h) => ({
      id: h.id,
      owner_seat: h.owner_seat,
      owner_name: h.owner_name,
      plate: h.plate,
      look: h.look,
      hero: h.hero,
      name: h.name,
      role: h.role,
      rank: h.rank,
      level: h.level,
      price: h.price,
    }))
    for (const member of room.members.values()) {
      send(member.socket, {
        t: 'room',
        code: room.code,
        me: member.seat,
        is_playing: room.game !== null,
        is_walking: false,
        count: room.count,
        seats,
        helpers,
        my_offers: member.offers
          ? {
              gold: member.offers.gold,
              offers: member.offers.offers.map((o) => ({
                ...o,
                taken: room.helpers.some((h) => h.owner_seat === member.seat && h.plate === o.plate),
              })),
            }
          : null,
      })
    }
  }

  // 3, 2, 1 is over: locks the accounts, then takes everybody as he is in the database now.
  // since he joined, another tab may have played on
  private async start_party(room: PartyRoom): Promise<void> {
    if (room.is_starting) return
    const members = [...room.members.values()]
    const locked: Member[] = []
    const unlock_all = () => { for (const { account } of locked) account.unlock_account?.() }
    for (const member of members) {
      if (member.account.lock_account?.() === false) {
        // his last trip is still being saved: the next advance tries again
        unlock_all()
        return
      }
      locked.push(member)
    }
    room.is_starting = true
    let fresh: (PartyHero | null)[] | null = null
    try {
      // during a rolling deploy, wait up to 15 s for an old server to finish saving and clear in_party_since
      await Promise.all(members.map(({ account }) => account.wait_for_db_unlock?.()))
      fresh = await Promise.all(members.map(({ account }) => account.load_hero()))
      if (fresh && !fresh.includes(null)) {
        await Promise.all(members.map(({ account, hero }) => account.lock_account_db?.(hero.name)))
      }
    } catch (error) {
      console.error('lobby:start_party', error)
    }
    room.is_starting = false
    // somebody left or came, or is not ready any more
    const is_same = !this.is_stopped && room.count_ends_ms !== null && this.now() >= room.count_ends_ms
      && members.length === room.members.size && members.every((member) => room.members.get(member.seat) === member)
    if (!is_same) return unlock_all()
    if (!fresh || fresh.includes(null)) {
      unlock_all()
      for (const member of members) {
        member.is_ready = false
        send(member.socket, { t: 'no', why: 'hero' satisfies Refusal })
      }
      this.close_room(room, CLOSE_BROKEN, 'The room stopped')
      return
    }
    room.count_ends_ms = null
    room.count = 0
    try {
      const game: PartyGame = new PartyGame(
        this.module,
        members.map((member, i) => ({
          account_id: member.account.id,
          seat: member.seat,
          socket: member.socket,
          name: member.hero.name,
          avatar_id: member.hero.avatar_id,
          level: member.hero.level,
          deepest_floor: member.hero.deepest_floor,
          save_words: fresh[i]!.save_words ?? null,
          save_hero: async (words: number[], is_final = false) => {
            await member.account.save_hero?.(member.hero.name, words, is_final)
          },
          unlock_account: () => { member.account.unlock_account?.() },
        })),
        {
          now: this.now,
          refresh_locks: this.refresh_locks,
          helpers: room.helpers.map((h) => ({
            owner_account_id: h.owner_account_id,
            owner_seat: h.owner_seat,
            owner_name: h.owner_name,
            plate: h.plate,
            offer_num: h.offer_num,
            name: h.name,
          })),
          on_empty: () => {
            if (room.game === game) room.game = null
            if (room.members.size === 0) this.rooms.delete(room.code)
          },
        },
      )
      room.game = game
      this.games.add(game)
      for (const skip of game.skipped_helpers) {
        for (const member of room.members.values()) {
          send(member.socket, { t: 'helper_skip', name: skip.name, owner_name: skip.owner_name, why: skip.why })
        }
      }
      this.show(room)
    } catch (error) {
      console.error('lobby:start_party', error)
      if (!room.game) unlock_all()
      this.break_room(room)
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
          if (count <= 0) void this.start_party(room)
          else if (count !== room.count) {
            room.count = count
            this.show(room)
          }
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
    for (const [account_id, { times, wait_until_ms }] of this.wrong_codes) {
      if (now >= wait_until_ms && times.every((time) => now - time >= WRONG_CODES_MS)) this.wrong_codes.delete(account_id)
    }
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

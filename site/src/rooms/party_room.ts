// one room with its players and helpers: who is ready, who is hired, and what everybody sees
import { MAX_PARTY_FIGHTERS } from '../shared/blood_numbers'
import { MIN_PLAYERS, type RoomHelper } from '../shared/party_protocol'
import { COUNT_FROM, send } from './lobby_messages'
import type { PartyGame } from './party_game'
import type { PlayerOffers } from './party_offers'
import type { RoomSocket } from './room'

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

export interface Member {
  socket: RoomSocket
  account: Account
  seat: number
  hero: PartyHero
  is_ready: boolean
  offers: PlayerOffers | null
  // last validated town picture sent to friends in the same room (picture only)
  town_pos?: Uint8Array | null
  // newest town position kept when dropping excess packets above the soft rate limit
  pending_town_pos?: Uint8Array | null
  is_in_guild?: boolean
  refreshing?: Promise<void> | null
  pos_window_ms?: number
  pos_count?: number
}

// a helper hired in the room. nobody pays before the trip starts
interface PlacedHelper extends RoomHelper {
  owner_account_id: string
  offer_num: number
}

export interface PartyRoom {
  code: string
  // by seat, 1 to 3
  members: Map<number, Member>
  // hired helpers waiting in empty places, in the order they were placed (last one makes room for a friend)
  helpers: PlacedHelper[]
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

export function new_room(code: string, account_id: string): PartyRoom {
  return {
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
    last_account_id: account_id,
  }
}

// nobody else would miss it when this account goes to another room
export function is_only_room_of(room: PartyRoom, account_id: string): boolean {
  const [first] = room.members.values()
  return room.members.size > 1 ? false : (first?.account.id ?? room.last_account_id) === account_id
}

// false when nothing changed
export function add_helper(room: PartyRoom, member: Member, plate: number): boolean {
  if (room.members.size + room.helpers.length >= MAX_PARTY_FIGHTERS) {
    send(member.socket, { t: 'notice', text: 'The room is full.' })
    return false
  }
  if (room.helpers.some((h) => h.owner_seat === member.seat && h.plate === plate)) {
    return false
  }
  const offer = member.offers?.offers[plate]
  if (!member.offers || !offer) {
    return false
  }
  if (member.offers.gold < offer.price) {
    send(member.socket, { t: 'notice', text: 'Not enough gold for that helper.' })
    return false
  }
  room.helpers.push({
    ...offer,
    id: room.next_helper_id++,
    owner_account_id: member.account.id,
    owner_seat: member.seat,
    owner_name: member.hero.name,
    offer_num: member.offers.offer_num,
  })
  room.count_ends_ms = null
  return true
}

// after another hero was chosen, so a helper never looks like his owner
export function refresh_helpers(room: PartyRoom, { seat, offers }: Member): void {
  if (!offers) return
  for (const helper of room.helpers) {
    const fresh = helper.owner_seat === seat ? offers.offers[helper.plate] : null
    if (fresh) Object.assign(helper, fresh, { offer_num: offers.offer_num })
  }
}

// starts or stops 3, 2, 1
export function check_ready(room: PartyRoom, now_ms: number): void {
  const is_everybody_ready =
    !room.game && room.members.size >= MIN_PLAYERS && [...room.members.values()].every((member) => member.is_ready)
  if (!is_everybody_ready) {
    room.count_ends_ms = null
    room.count = 0
  } else if (room.count_ends_ms === null) {
    room.count_ends_ms = now_ms + COUNT_FROM * 1000
    room.count = COUNT_FROM
  }
}

// everybody gets the whole room after each change (each player's own offers stay private to his socket)
export function show_room(room: PartyRoom): void {
  const seats = [...room.members.values()]
    .sort((a, b) => a.seat - b.seat)
    .map(({ seat, hero, is_ready, is_in_guild, account }) => ({
      seat,
      name: hero.name,
      hero: hero.avatar_id,
      level: hero.level,
      floor: hero.deepest_floor,
      is_ready,
      ...(is_in_guild ? { is_in_guild: true } : {}),
      ...(room.game?.is_player_active(account.id) ? { is_in_trip: true } : {}),
    }))
  const helpers = room.helpers.map(({ owner_account_id, offer_num, ...shown }) => shown)
  for (const member of room.members.values()) {
    send(member.socket, {
      t: 'room',
      code: room.code,
      me: member.seat,
      is_playing: room.game !== null,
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

// what the browsers and the party server say to each other. a change here changes both sides, and needs a new PARTY_VERSION
import {
  HOLDS_BOLT, HOLDS_JUMP, HOLDS_POWER, HOLDS_SECOND_SKILL, HOLDS_SKILL, HOLDS_SWING, TAPS_BIG_POTION,
  TAPS_BLUE_POTION, TAPS_BOMB, TAPS_ESCAPE, TAPS_POTION, TAPS_SCROLL, TAPS_SETTINGS, TAPS_SHEET, TAPS_USE,
} from './blood_numbers'

export const PARTY_VERSION = 4

export const MIN_PLAYERS = 2
export const CODE_LENGTH = 5
// no 0, O, 1, I and L: they look alike
export const CODE_SIGNS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
// one step of the dungeon. the server sends that often
export const STEP_MS = 50
// without a word for this long the connection is gone, and the computer plays the hero
export const LOST_AFTER_MS = 5000
// so long he may come back, then the hero goes home
export const LOST_HOME_MS = 60_000

// ---- as JSON

export interface Seat { seat: number; name: string; hero: string; level: number; floor: number; is_ready: boolean }
export interface HelperCard { plate: number; look: number; name: string; hero: string; role: string; rank: string; level: number; price: number }
export interface RoomHelper extends HelperCard { id: number; owner_seat: number; owner_name: string }
interface HelperOffer extends HelperCard { taken: boolean }
export interface RoomMessage {
  t: 'room'
  code: string
  me: number
  count: number
  is_playing: boolean
  seats: Seat[]
  helpers?: RoomHelper[]
  my_offers?: { gold: number; offers: HelperOffer[] } | null
}
// why somebody could not come in
export interface RefusalMessage { t: 'no'; why: 'code' | 'full' | 'wait' | 'rooms' | 'hero'; seconds?: number }
export type ServerMessage =
  | RoomMessage
  | RefusalMessage
  | { t: 'hello'; version: number; wasm: string; heroes: { id: string; label: string }[] }
  | { t: 'notice'; text: string }
  | { t: 'helper_skip'; why: 'gold' | 'changed' | 'full'; owner_name: string; name: string }
  | { t: 'done'; why: 'home' | 'dead' | 'updated'; watching?: boolean }
export type ClientMessage =
  | { t: 'new' }
  | { t: 'leave' }
  | { t: 'join'; code: string }
  | { t: 'ready'; on: boolean }
  | { t: 'hero'; id: string }
  | { t: 'helper_add'; plate: number }
  | { t: 'helper_remove'; plate: number }

// why the server closed the connection. party/messages.ts of the game has a text for most of them
export const CLOSE_STOPPING = 1001
export const CLOSE_BAD_MESSAGE = 1002
export const CLOSE_BROKEN = 1011
export const CLOSE_OTHER_TAB = 4000
export const CLOSE_IDLE = 4001
export const CLOSE_LOST = 4002

// ---- as bytes, 20 times a second

export const MSG_PARTY_KEYS = 3
export const MSG_PARTY_STATE = 4
export const PARTY_CLIENT_MSG_BYTES = 12
export const PARTY_STATE_HEADER_BYTES = 16

// a tap counts once, a held key until it is let go
export const ALL_TAPS =
  TAPS_POTION | TAPS_BIG_POTION | TAPS_BOMB | TAPS_BLUE_POTION | TAPS_SCROLL | TAPS_USE | TAPS_ESCAPE | TAPS_SHEET | TAPS_SETTINGS
export const ALLOWED_PARTY_KEYS_MASK =
  ALL_TAPS | HOLDS_SWING | HOLDS_POWER | HOLDS_JUMP | HOLDS_BOLT | HOLDS_SKILL | HOLDS_SECOND_SKILL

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

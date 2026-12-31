// what browser and party server say to each other, see site/src/rooms
import { net } from './state.ts'

// the messages of site/src/rooms/lobby_messages.ts. the edge to the server: they come in as JSON
export interface Seat { seat: number; name: string; hero: string; level: number; floor: number; is_ready: boolean }
interface HelperCard { plate: number; name: string; hero: string; role: string; rank: string; level: number; price: number }
export interface RoomHelper extends HelperCard { owner_seat: number; owner_name: string }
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
interface RefusalMessage { t: 'no'; why: string; seconds?: number }
export type ServerMessage =
  | RoomMessage
  | RefusalMessage
  | { t: 'hello'; version: number; wasm: string; heroes: { id: string; label: string }[] }
  | { t: 'notice'; text: string }
  | { t: 'helper_skip'; why: string; owner_name: string; name: string }
  | { t: 'done'; why?: string; watching?: boolean }
type ClientMessage =
  | { t: 'new' | 'leave' }
  | { t: 'join'; code: string }
  | { t: 'ready'; on: boolean }
  | { t: 'hero'; id: string }
  | { t: 'helper_add' | 'helper_remove'; plate: number }

export const PARTY_VERSION = 4

// wire protocol matching site/src/rooms/party_wire.ts
const MSG_PARTY_KEYS = 3
export const MSG_PARTY_STATE = 4
const PARTY_CLIENT_MSG_BYTES = 12
export const PARTY_STATE_HEADER_BYTES = 16
export const PARTY_HEADER = 62
export const PARTY_PLACES_AT = 39
export const PARTY_FALL_AT = 50
export const PARTY_STAIRS_WAIT_AT = 58
export const PARTY_STAIRS_MISS_AT = 59
export const PARTY_WATCH_AT = 60
export const PARTY_LOST_AT = 61
export const TICK_HEADER = 25
export const PROP_SIZE = 5
export const HELPER_SIZE = 8
export const FOE_SIZE = 7
export const STONE_SIZE = 3
export const MOST_FIGHTERS = 4
export const ALLOWED_PARTY_KEYS_MASK =
  1 | 2 | 4 | 8 | 16 | 64 | 128 | 256 | 512 | 2048 | 4096 | 8192 | 16384 | 32768 | 65536
export const ALL_TAPS = 8 | 16 | 64 | 256 | 512 | 2048 | 4096 | 8192 | 16384

export const REFUSALS: Record<string, ((message: RefusalMessage) => string) | undefined> = {
  code: () => 'No room has this code. Check it with your friend.',
  full: () => 'This room is full. 3 friends are the most.',
  wait: ({ seconds }) => `Too many wrong codes. Try again in ${seconds} seconds.`,
  rooms: () => 'All rooms are taken. Try again in a few minutes.',
  hero: () => 'Could not load your hero. Try again.',
}
export const CLOSED: Record<number, string | undefined> = {
  1001: 'The game was updated. Your hero is back in town with what he had.',
  1002: 'The room closed because of a bad message.',
  1011: 'The room stopped. Please make a new one.',
  4000: 'You opened this hero in another tab, so you left this one.',
  4001: 'Nobody did anything for a long time. The room is closed.',
}

export function encode_party_keys(dx: number, dy: number, held: number, seq: number) {
  const buf = new ArrayBuffer(PARTY_CLIENT_MSG_BYTES)
  const view = new DataView(buf)
  view.setUint8(0, MSG_PARTY_KEYS)
  view.setUint8(1, dx + 1)
  view.setUint8(2, dy + 1)
  view.setUint8(3, 0)
  view.setUint32(4, held >>> 0, true)
  view.setUint32(8, seq >>> 0, true)
  return buf
}

export function send(message: ClientMessage | ArrayBuffer) {
  if (net.socket?.readyState === WebSocket.OPEN) net.socket.send(message instanceof ArrayBuffer ? message : JSON.stringify(message))
}

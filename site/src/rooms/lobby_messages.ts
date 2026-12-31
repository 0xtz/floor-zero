// what browsers may say in the lobby, the answers, and the limits
import crypto from 'node:crypto'
import { VALID_AVATAR_IDS } from '../lib/avatars'
import type { RoomSocket } from './room'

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

// why the server closed the connection. game/web/src/party/messages.ts has a text for each
export const CLOSE_STOPPING = 1001
export const CLOSE_BAD_MESSAGE = 1002
export const CLOSE_BROKEN = 1011
export const CLOSE_OTHER_TAB = 4000
export const CLOSE_IDLE = 4001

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

export function random_code(): string {
  return Array.from({ length: CODE_LENGTH }, () => CODE_SIGNS[crypto.randomInt(CODE_SIGNS.length)]).join('')
}

export function send(socket: RoomSocket, message: unknown): void {
  try {
    socket.send(JSON.stringify(message))
  } catch {
    // already closed, its close event follows
  }
}

export function close(socket: RoomSocket, code: number, reason: string): void {
  try {
    socket.close(code, reason)
  } catch {
    // already closed
  }
}

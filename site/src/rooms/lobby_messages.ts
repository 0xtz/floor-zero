// what browsers may say in the lobby, the answers, and the limits
import crypto from 'node:crypto'
import { VALID_AVATAR_IDS } from '../shared/avatars'
import { CODE_LENGTH, CODE_SIGNS, type ClientMessage, type ServerMessage } from '../shared/party_protocol'
import type { RoomSocket } from './room'

export const MAX_ROOMS = 20
export const COUNT_FROM = 3
export const EMPTY_ROOM_MS = 5 * 60_000
export const IDLE_ROOM_MS = 30 * 60_000
export const MAX_NAME_SIGNS = 48
// tabs of one account that may be connected at once. only one of them can be in a room
export const MAX_SOCKETS = 4
const MAX_TEXT_LENGTH = 64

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
  const has_extra = Object.keys(value).length !== (t === 'new' || t === 'leave' || t === 'refresh' ? 1 : 2)
  if (has_extra) {
    return null
  }
  if (t === 'new') {
    return { t }
  }
  if (t === 'leave') {
    return { t }
  }
  if (t === 'refresh') {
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

export function send(socket: RoomSocket, message: ServerMessage): void {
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

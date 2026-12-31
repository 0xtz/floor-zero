// the messages of a party trip as bytes, the same as in game/web/src/party/messages.ts

export const PARTY_VERSION = 4

export const MSG_PARTY_KEYS = 3
export const MSG_PARTY_STATE = 4

export const PARTY_CLIENT_MSG_BYTES = 12
export const MAX_PARTY_CLIENT_BYTES = 16
export const PARTY_STATE_HEADER_BYTES = 16

export const PARTY_SAVE_WORDS = 65
export const PARTY_HEADER = 62
export const PARTY_PLACES_AT = 39
export const PARTY_FALL_AT = 50
export const PARTY_STAIRS_WAIT_AT = 58
export const PARTY_STAIRS_MISS_AT = 59
export const PARTY_WATCH_AT = 60
export const PARTY_LOST_AT = 61
export const PARTY_FLOOR_OFFSET = PARTY_HEADER + 10
export const PARTY_HP_OFFSET = 3

// same bitmasks as game/hero/tick.blood
export const ALLOWED_PARTY_KEYS_MASK =
  1 | 2 | 4 | 8 | 16 | 64 | 128 | 256 | 512 | 2048 | 4096 | 8192 | 16384 | 32768 | 65536

// place status values from write_party in game/party/state.blood
export const PLACE_DOWN = 2
export const PLACE_HOME = 3

export interface DecodedPartyKeys {
  dx: number
  dy: number
  held: number
  seq: number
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

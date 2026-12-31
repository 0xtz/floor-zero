// the bytes of a party trip on the server: what the keys say, and packing the state
import { PARTY_HEADER } from '../shared/blood_numbers'
import {
  ALLOWED_PARTY_KEYS_MASK, MSG_PARTY_KEYS, MSG_PARTY_STATE, PARTY_CLIENT_MSG_BYTES, PARTY_STATE_HEADER_BYTES,
} from '../shared/party_protocol'

export const PARTY_SAVE_WORDS = 65
export const PARTY_FLOOR_OFFSET = PARTY_HEADER + 10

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
  if (bytes.byteLength !== PARTY_CLIENT_MSG_BYTES) {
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

export function write_party_state_header(
  view: DataView,
  who: number,
  tick: number,
  last_seq: number,
  float_count: number,
  text_len: number,
): void {
  view.setUint8(0, MSG_PARTY_STATE)
  view.setUint8(1, who & 0xff)
  view.setUint16(2, tick & 0xffff, true)
  view.setUint32(4, last_seq >>> 0, true)
  view.setUint16(8, float_count & 0xffff, true)
  view.setUint16(10, text_len & 0xffff, true)
  view.setUint32(12, 0, true)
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
  write_party_state_header(view, who, tick, last_seq, floats.length, text.byteLength)
  const float_bytes = new Uint8Array(floats.buffer, floats.byteOffset, floats.byteLength)
  buf.set(float_bytes, PARTY_STATE_HEADER_BYTES)
  if (text.byteLength > 0) {
    buf.set(text, PARTY_STATE_HEADER_BYTES + floats.length * 4)
  }
  return buf
}

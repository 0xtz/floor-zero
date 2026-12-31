// the dungeon with friends: what the server says, my own steps before it answers, and what the map draws
import {
  HELPER_SIZE, MOST_FIGHTERS, PARTY_FALL_AT, PARTY_HEADER, PARTY_LOST_AT, PARTY_PLACES_AT, PARTY_STAIRS_MISS_AT,
  PARTY_STAIRS_WAIT_AT, PARTY_WATCH_AT, TICK_HEADER,
} from '../../../../site/src/shared/blood_numbers.ts'
import { FOE_SIZE, PLACE_DOWN, PROP_SIZE, STONE_SIZE } from '../../../../site/src/shared/game_exports.ts'
import { ALLOWED_PARTY_KEYS_MASK, ALL_TAPS, MSG_PARTY_STATE, PARTY_STATE_HEADER_BYTES, encode_party_keys } from '../../../../site/src/shared/party_protocol.ts'
import type { HelperOverlay, PartyOverlays } from '../map/types.ts'
import type { Point } from '../types.ts'
import { show_party_toast, update_party_banners, update_playing_bar } from './banners.ts'
import { send } from './messages.ts'
import { type Snapshot, net, party, trip } from './state.ts'

// faster than any hero, so the question always comes before blood lets him in
const MAX_SPEED = 0.35

// reconciliation & interpolation constants
const INTERP_DELAY_MS = 100
const HISTORY_LIMIT = 40
const SMALL_ERR_PX = 4
const SNAP_ERR_PX = 60
const SLIDE_MS = 100
// longer than any normal lag
const WALKED_MS = 600
const REMOTE_SNAP_PX = 300

// linearly interpolate two snapshots 100 ms in the past
function pick_interp_pair(history: Snapshot[], now: number) {
  if (history.length === 0) return null
  const late = now - INTERP_DELAY_MS
  const last = history.at(-1)!
  if (late <= history[0].t) return { a: history[0], b: history[0], part: 0 }
  if (late >= last.t) return { a: last, b: last, part: 0 }
  const i = history.findLastIndex(sample => sample.t <= late)
  const a = history[i]
  const b = history[i + 1]
  if (!a || !b || b.t === a.t) return { a: last, b: last, part: 0 }
  return { a, b, part: (late - a.t) / (b.t - a.t) }
}

function lerp_pos(ax: number, ay: number, bx: number, by: number, part: number): Point {
  if (Math.hypot(bx - ax, by - ay) > REMOTE_SNAP_PX) return [bx, by]
  return [ax + (bx - ax) * part, ay + (by - ay) * part]
}

export function receive_binary(bytes: Uint8Array) {
  net.heard_ms = performance.now()
  if (bytes.byteLength < PARTY_STATE_HEADER_BYTES) return
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (view.getUint8(0) !== MSG_PARTY_STATE) return
  party.my_who = view.getUint8(1)
  const num_floats = view.getUint16(8, true)
  const text_len = view.getUint16(10, true)
  if (bytes.byteLength !== PARTY_STATE_HEADER_BYTES + num_floats * 4 + text_len) return
  if (num_floats < PARTY_HEADER + TICK_HEADER) return

  // copy floats into an aligned Float32Array
  const floats = new Float32Array(num_floats)
  for (let i = 0; i < num_floats; i += 1) {
    floats[i] = view.getFloat32(PARTY_STATE_HEADER_BYTES + i * 4, true)
  }
  const text = bytes.subarray(PARTY_STATE_HEADER_BYTES + num_floats * 4, bytes.byteLength)

  const tick_state = Array.from(floats.subarray(PARTY_HEADER))
  const floor = Math.round(tick_state[10] ?? 1)
  const is_new_floor = floor !== trip.last_floor
  trip.last_floor = floor

  trip.server_x = tick_state[0] ?? 0
  trip.server_y = tick_state[1] ?? 0
  trip.server_facing = tick_state[2] ?? 0
  trip.last_places = Array.from(floats.subarray(PARTY_PLACES_AT, PARTY_PLACES_AT + MOST_FIGHTERS * 2))
  trip.last_falls = Array.from(floats.subarray(PARTY_FALL_AT, PARTY_FALL_AT + MOST_FIGHTERS * 2))
  trip.last_stairs_wait_ms = floats[PARTY_STAIRS_WAIT_AT] ?? 0
  trip.last_stairs_miss_bits = Math.round(floats[PARTY_STAIRS_MISS_AT] ?? 0)
  party.watch_who = Math.round(floats[PARTY_WATCH_AT] ?? party.my_who)
  const next_lost_bits = Math.round(floats[PARTY_LOST_AT] ?? 0)
  if (trip.has_seen_state && next_lost_bits !== trip.last_lost_bits) {
    for (let i = 0; i < party.names.length; i += 1) {
      if (i === party.my_who || !party.names[i]) continue
      const bit = 1 << i
      if ((next_lost_bits & bit) && !(trip.last_lost_bits & bit)) {
        show_party_toast(`${party.names[i]} lost the connection`)
      } else if (!(next_lost_bits & bit) && (trip.last_lost_bits & bit)) {
        show_party_toast([1, PLACE_DOWN].includes(trip.last_places[i * 2]) ? `${party.names[i]} is back` : `${party.names[i]} went home`)
      }
    }
  }
  trip.last_lost_bits = next_lost_bits
  trip.has_seen_state = true

  if (!trip.has_pos || is_new_floor) {
    trip.pred_x = trip.server_x
    trip.pred_y = trip.server_y
    trip.pred_facing = trip.server_facing
    trip.has_pos = true
    trip.state_history = []
    trip.walked = []
  }

  trip.last_tick_state = tick_state
  trip.state_history.push({ t: performance.now(), state: tick_state })
  if (trip.state_history.length > HISTORY_LIMIT) trip.state_history.shift()

  // a window is open, he lies there, or he is dead watching: he does not walk
  trip.is_still = party.is_watching || floats[16] !== 0 || trip.last_places[party.my_who * 2] === PLACE_DOWN
  update_playing_bar()
  update_party_banners()
  trip.window_keys |= trip.apply_party_state(floats, text)
}

function send_party_keys(dx: number, dy: number, actions: number) {
  if (party.is_watching || net.is_reconnecting) return
  const held = actions & ALLOWED_PARTY_KEYS_MASK
  const taps = held & ALL_TAPS
  const steady = held & ~ALL_TAPS
  if (dx === net.sent_dx && dy === net.sent_dy && steady === net.sent_held && taps === 0) return
  net.sent_dx = dx
  net.sent_dy = dy
  net.sent_held = steady
  send(encode_party_keys(dx, dy, held, ++net.seq))
}

// build the state array for the map:
// - my own hero uses locally predicted (pred_x, pred_y, pred_facing)
// - monsters and other heroes are drawn 100 ms late between two known snapshots
function build_draw_state(now: number) {
  if (!trip.last_tick_state) return null
  const out = trip.last_tick_state.slice()
  if (!party.is_watching) {
    out[0] = trip.pred_x
    out[1] = trip.pred_y
    out[2] = trip.pred_facing
  }

  const pair = pick_interp_pair(trip.state_history, now)
  if (!pair) return out
  const { a, b, part } = pair
  const sa = a.state
  const sb = b.state

  // interpolate monsters when both snapshots have the same count
  const foe_count = Math.round(out[12] ?? 0)
  if (Math.round(sa[12] ?? 0) === foe_count && Math.round(sb[12] ?? 0) === foe_count) {
    for (let i = 0; i < foe_count; i += 1) {
      const at = TICK_HEADER + i * FOE_SIZE
      const [ix, iy] = lerp_pos(sa[at + 1], sa[at + 2], sb[at + 1], sb[at + 2], part)
      out[at + 1] = ix
      out[at + 2] = iy
    }
  }

  // interpolate friends (drawn like helpers at the end of the array)
  const stone_count = Math.round(out[19] ?? 0)
  const prop_count = Math.round(out[20] ?? 0)
  const helpers_at = TICK_HEADER + foe_count * FOE_SIZE + stone_count * STONE_SIZE + prop_count * PROP_SIZE
  const a_helpers_at = TICK_HEADER + Math.round(sa[12] ?? 0) * FOE_SIZE + Math.round(sa[19] ?? 0) * STONE_SIZE + Math.round(sa[20] ?? 0) * PROP_SIZE
  const b_helpers_at = TICK_HEADER + Math.round(sb[12] ?? 0) * FOE_SIZE + Math.round(sb[19] ?? 0) * STONE_SIZE + Math.round(sb[20] ?? 0) * PROP_SIZE
  const helper_count = Math.floor((out.length - helpers_at) / HELPER_SIZE)
  const a_count = Math.floor((sa.length - a_helpers_at) / HELPER_SIZE)
  const b_count = Math.floor((sb.length - b_helpers_at) / HELPER_SIZE)
  if (helper_count === a_count && helper_count === b_count) {
    for (let i = 0; i < helper_count; i += 1) {
      const at = helpers_at + i * HELPER_SIZE
      const aa = a_helpers_at + i * HELPER_SIZE
      const ba = b_helpers_at + i * HELPER_SIZE
      const [ix, iy] = lerp_pos(sa[aa], sa[aa + 1], sb[ba], sb[ba + 1], part)
      out[at] = ix
      out[at + 1] = iy
    }
  }

  return out
}

// friend names in the exact order write_party writes them (by place, without the viewed hero and without who is home)
export function get_friend_names() {
  if (!party.room || !party.is_playing) return []
  return party.names.filter((_, i) => i !== party.watch_who && [1, PLACE_DOWN].includes(trip.last_places[i * 2]))
}

export function get_party_overlays(): PartyOverlays | null {
  if (!party.room || !party.is_playing || !trip.last_tick_state) return null
  const helpers: HelperOverlay[] = []
  for (let i = 0; i < party.names.length; i += 1) {
    if (i === party.watch_who || ![1, PLACE_DOWN].includes(trip.last_places[i * 2])) continue
    helpers.push({
      is_down: trip.last_places[i * 2] === PLACE_DOWN,
      is_lost: (trip.last_lost_bits & (1 << i)) !== 0,
      fall_left_ms: trip.last_falls[i * 2] ?? 0,
      revive_part: trip.last_falls[i * 2 + 1] ?? 0,
    })
  }
  let stairs_wait_text = ''
  if (trip.last_tick_state[9] === 2) {
    const down_names = party.names.filter((_, i) => trip.last_places[i * 2] === PLACE_DOWN)
    if (down_names.length > 0) {
      stairs_wait_text = `Help up ${down_names.join(', ')} first`
    } else if (trip.last_stairs_wait_ms > 0) {
      const missing = party.names.filter((_, i) => (trip.last_stairs_miss_bits & (1 << i)) !== 0)
      const secs = Math.ceil(trip.last_stairs_wait_ms / 1000)
      stairs_wait_text = missing.length > 0 ? `Waiting for ${missing.join(', ')} · ${secs}s` : `Stairs in ${secs}s`
    }
  }
  return { helpers, stairs_wait_text }
}

// called every frame by window.ts while in a party dungeon
export function tick_party(dx: number, dy: number, actions: number, ms: number) {
  send_party_keys(dx, dy, actions | trip.window_keys)
  trip.window_keys = 0
  if (trip.has_pos && ms > 0) {
    // local walking prediction with exact same Blood walls and speed
    if (!trip.is_still && (dx !== 0 || dy !== 0)) {
      const next = trip.walk_local(trip.pred_x, trip.pred_y, dx, dy, ms)
      if (next) [trip.pred_x, trip.pred_y, trip.pred_facing] = next
    }
    // the server is a little behind, so its place is compared with where I walked in the last moments, not with where I am.
    // <4 px from that way nothing, more: slide in 100 ms, >60 px: jump
    const now = performance.now()
    trip.walked.push({ t: now, x: trip.pred_x, y: trip.pred_y })
    while (now - trip.walked[0].t > WALKED_MS) trip.walked.shift()
    let off_x = 0
    let off_y = 0
    let off = Infinity
    for (const { x, y } of trip.walked) {
      const far = Math.hypot(trip.server_x - x, trip.server_y - y)
      if (far < off) { off = far; off_x = trip.server_x - x; off_y = trip.server_y - y }
    }
    if (off > SNAP_ERR_PX) {
      trip.pred_x = trip.server_x
      trip.pred_y = trip.server_y
      trip.walked = []
    } else if (off >= SMALL_ERR_PX) {
      const part = Math.min(1, ms / SLIDE_MS)
      trip.pred_x += off_x * part
      trip.pred_y += off_y * part
      for (const at of trip.walked) { at.x += off_x * part; at.y += off_y * part }
    }
  }
  return build_draw_state(performance.now())
}

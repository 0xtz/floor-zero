// friends in the same room standing and walking in town (picture only, 120 ms late smooth interpolation)
import { AVATAR_OPTIONS } from '../../../../site/src/shared/avatars.ts'
import { HELPER_SIZE, SWING_MS } from '../../../../site/src/shared/blood_numbers.ts'
import {
  MSG_TOWN_POS, TOWN_POS_BYTES, TOWN_POS_FACING_MASK, TOWN_POS_IN_GUILD, TOWN_POS_SEND_MS, TOWN_POS_WALKING,
  encode_town_pos,
} from '../../../../site/src/shared/party_protocol.ts'
import { WALKS } from '../map/rules.ts'
import { send } from './messages.ts'
import { party } from './state.ts'

const LOOK_IDS = AVATAR_OPTIONS.map(({ id }) => id)

const INTERP_DELAY_MS = 120
const HISTORY_LIMIT = 20
const REMOTE_SNAP_PX = 300
// in a room nobody comes nearer to the gate than this. inside DOOR_REACH (44 px) Blood lets him in alone
const GATE_STOP_PX = 76

interface TownSample {
  t: number
  x: number
  y: number
  facing: number
  is_walking: boolean
  is_in_guild: boolean
}

const history_by_seat = new Map<number, TownSample[]>()
const guild_by_seat = new Map<number, boolean>()

let last_sent_ms = -Infinity
let last_sent_key = ''
let prev_x = 0
let prev_y = 0
let has_prev = false

export function clear_town_friends() {
  history_by_seat.clear()
  guild_by_seat.clear()
  last_sent_ms = -Infinity
  last_sent_key = ''
  has_prev = false
}

export function is_seat_in_guild(seat: number): boolean {
  if (guild_by_seat.has(seat)) return guild_by_seat.get(seat)!
  return party.room?.seats.find(s => s.seat === seat)?.is_in_guild === true
}

export function receive_town_pos(bytes: Uint8Array, now = performance.now()): { ok: boolean; guild_changed: boolean } {
  if (bytes.byteLength !== TOWN_POS_BYTES) return { ok: false, guild_changed: false }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (view.getUint8(0) !== MSG_TOWN_POS) return { ok: false, guild_changed: false }
  const seat = view.getUint8(1)
  const x = view.getUint16(2, true)
  const y = view.getUint16(4, true)
  const flags = view.getUint8(6)
  const facing = flags & TOWN_POS_FACING_MASK
  const is_walking = (flags & TOWN_POS_WALKING) !== 0
  const is_in_guild = (flags & TOWN_POS_IN_GUILD) !== 0

  const was_in_guild = guild_by_seat.get(seat)
  guild_by_seat.set(seat, is_in_guild)

  let list = history_by_seat.get(seat)
  if (!list) {
    list = []
    history_by_seat.set(seat, list)
  }
  // clear old samples when returning from the Guild so he does not slide from his old spot
  if (was_in_guild && !is_in_guild) list.length = 0
  list.push({ t: now, x, y, facing, is_walking, is_in_guild })
  if (list.length > HISTORY_LIMIT) list.shift()

  return { ok: true, guild_changed: was_in_guild !== is_in_guild }
}

export function remove_missing_town_seats(active_seats: Set<number>) {
  for (const seat of [...history_by_seat.keys()]) {
    if (!active_seats.has(seat)) history_by_seat.delete(seat)
  }
  for (const seat of [...guild_by_seat.keys()]) {
    if (!active_seats.has(seat)) guild_by_seat.delete(seat)
  }
}

export function reset_town_sender() {
  last_sent_ms = -Infinity
  last_sent_key = ''
  has_prev = false
}

// sends my town picture at most 10 times a second and only when it changed
export function send_my_town_pos(x: number, y: number, facing: number, is_in_guild: boolean, now = performance.now()) {
  const rx = Math.round(x)
  const ry = Math.round(y)
  const rf = facing & TOWN_POS_FACING_MASK
  const moved = has_prev && (rx !== prev_x || ry !== prev_y)
  const is_walking = !is_in_guild && moved
  prev_x = rx
  prev_y = ry
  has_prev = true

  const key = `${rx},${ry},${rf},${is_walking ? 1 : 0},${is_in_guild ? 1 : 0}`
  if (key === last_sent_key) return
  if (now - last_sent_ms < TOWN_POS_SEND_MS) return

  last_sent_key = key
  last_sent_ms = now
  send(encode_town_pos(0, rx, ry, rf, is_walking, is_in_guild))
}

function interpolate_seat(list: TownSample[], now: number): { x: number; y: number; facing: number; is_walking: boolean } | null {
  if (list.length === 0) return null
  const last = list.at(-1)!
  if (last.is_in_guild) return null
  const late = now - INTERP_DELAY_MS
  if (late <= list[0].t) {
    return { x: list[0].x, y: list[0].y, facing: list[0].facing, is_walking: list[0].is_walking }
  }
  if (late >= last.t) {
    return { x: last.x, y: last.y, facing: last.facing, is_walking: false }
  }
  const idx = list.findLastIndex(sample => sample.t <= late)
  const a = list[idx]
  const b = list[idx + 1]
  if (!a || !b || b.t === a.t || a.is_in_guild || b.is_in_guild) {
    return { x: last.x, y: last.y, facing: last.facing, is_walking: last.is_walking }
  }
  const part = (late - a.t) / (b.t - a.t)
  const dist = Math.hypot(b.x - a.x, b.y - a.y)
  if (dist > REMOTE_SNAP_PX) {
    return { x: b.x, y: b.y, facing: b.facing, is_walking: b.is_walking }
  }
  return {
    x: a.x + (b.x - a.x) * part,
    y: a.y + (b.y - a.y) * part,
    facing: b.facing,
    is_walking: dist > 0.5 || b.is_walking,
  }
}

export interface DrawnTownFriend {
  name: string
  numbers: number[]
}

export function get_town_friends(now = performance.now()): DrawnTownFriend[] {
  const room = party.room
  if (!room || party.is_playing) return []
  const out: DrawnTownFriend[] = []
  for (const seat of room.seats) {
    if (seat.seat === room.me) continue
    if (seat.is_in_trip) continue
    if (is_seat_in_guild(seat.seat)) continue
    const list = history_by_seat.get(seat.seat)
    if (!list) continue
    const pos = interpolate_seat(list, now)
    if (!pos) continue
    const look = Math.max(0, LOOK_IDS.indexOf(seat.hero))
    const numbers = new Array<number>(HELPER_SIZE)
    numbers[0] = pos.x
    numbers[1] = pos.y
    numbers[2] = pos.facing
    numbers[3] = look
    numbers[4] = SWING_MS
    numbers[5] = 1
    numbers[6] = pos.is_walking ? WALKS : 0
    numbers[7] = 0
    out.push({ name: seat.name, numbers })
  }
  return out
}

// x and y point from the hero to the gate. near it only steps away from it are left, from every side
export function stop_before_gate(dx: number, dy: number, x: number, y: number): [number, number] {
  if (Math.hypot(x, y) > GATE_STOP_PX) return [dx, dy]
  return [dx * x > 0 ? 0 : dx, dy * y > 0 ? 0 : dy]
}

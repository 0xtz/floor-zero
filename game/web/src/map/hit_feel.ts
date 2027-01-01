// how heavy a hit looks. only the picture: the monster holds still for a moment and then catches up, Blood goes on.
// no page in here, see hit_feel.test.ts
import { FOE_BLOCKED, FOE_CHARGE, FOE_DYING, FOE_HURT, FOE_REST, FOE_SLAM, FOE_SLAMMED, FOE_STUNNED, FOE_WINDUP, SWING_MS } from '../../../../site/src/shared/blood_numbers.ts'
import { FOE_SIZE } from '../../../../site/src/shared/game_exports.ts'

export const HIT_STOP_MS = 60
export const POWER_STOP_MS = 100
export const CATCH_MS = 50
// a monster this close to me when my swing starts was hit by it. with a Power Strike's reach and push
export const MY_HIT_PX = 130

export interface Stop { at: number; ms: number }
// what is remembered of one monster. Blood gives a list, so it moves up in it when one before it is gone
export interface FoeFeel extends Stop {
  kind: number
  state: number
  state_ms: number
  hp: number
  // where and how it was drawn last
  x: number
  y: number
  row: number
  pose: number
  // what is held while it stands still. row -1 until the first frame of the stop
  held_x: number
  held_y: number
  held_row: number
  held_pose: number
}
export interface Hits {
  // the places in the list of those who lost hp
  hurt: number[]
  // and of those whose armour took the hit: no stop for them
  blocked: number[]
  // a monster of the floor's main kind struck just now, or is charging
  is_strike: boolean
  // and of those whose slam landed just now
  slams: number[]
  // and of those who ran into a wall just now
  crashes: number[]
}

export const new_feel = (kind: number, state: number, state_ms: number, hp: number): FoeFeel => ({
  kind, state, state_ms, hp, at: -Infinity, ms: 0,
  x: NaN, y: NaN, row: 0, pose: 0, held_x: 0, held_y: 0, held_row: -1, held_pose: 0,
})

// `foes` is the part of read_surface_tick with the monsters. keeps `feels` in step with it
export function track_foes(feels: FoeFeel[], foes: number[]): Hits {
  const hits: Hits = { hurt: [], blocked: [], is_strike: false, slams: [], crashes: [] }
  const count = foes.length / FOE_SIZE
  for (let i = 0; i < count; i++) {
    const [kind, , , , code, state_ms, hp] = foes.slice(i * FOE_SIZE, (i + 1) * FOE_SIZE)
    const state = code % FOE_HURT
    // only the dead leave the list, new ones join at its end
    while (feels[i]?.state === FOE_DYING && !(state === FOE_DYING && state_ms >= feels[i].state_ms)) feels.splice(i, 1)
    if (feels[i]?.kind !== kind) feels[i] = new_feel(kind, state, state_ms, hp)
    const feel = feels[i]
    if (hp < feel.hp) (code >= FOE_BLOCKED ? hits.blocked : hits.hurt).push(i)
    if (kind === 0 && (feel.state === FOE_WINDUP && state === FOE_REST || state === FOE_CHARGE)) hits.is_strike = true
    if (feel.state === FOE_SLAM && state === FOE_SLAMMED) hits.slams.push(i)
    if (feel.state === FOE_CHARGE && state === FOE_STUNNED) hits.crashes.push(i)
    feel.state = state
    feel.state_ms = state_ms
    feel.hp = hp
  }
  feels.length = count
  return hits
}

export function stop_foe(feel: FoeFeel, now: number, ms: number) {
  feel.at = now
  feel.ms = ms
  // from where it was drawn a frame ago, also in the middle of catching up
  feel.held_x = feel.x
  feel.held_y = feel.y
  feel.held_row = -1
}

// how much of the stop is still to catch up: 1 while it holds still, 0 when it is over
export function held_part({ at, ms }: Stop, now: number) {
  const since = now - at
  return since < ms ? 1 : Math.max(0, 1 - (since - ms) / CATCH_MS)
}

// where and how a monster is drawn, from where and how it is
export function draw_held(feel: FoeFeel, now: number, x: number, y: number, row: number, pose: number) {
  const part = held_part(feel, now)
  // one that was never drawn has no place to hold
  if (part > 0 && !Number.isNaN(feel.held_x)) {
    x += (feel.held_x - x) * part
    y += (feel.held_y - y) * part
    if (part === 1) {
      if (feel.held_row < 0) { feel.held_row = row; feel.held_pose = pose }
      row = feel.held_row
      pose = feel.held_pose
    }
  }
  feel.x = x
  feel.y = y
  feel.row = row
  feel.pose = pose
  return feel
}

// the time of the hero's swing as it is drawn. the hit came `held_at` ms into the swing
export function held_swing(stop: Stop & { held_at: number }, now: number, swing_ms: number) {
  // a new swing or the end of this one is shown at once
  if (swing_ms < stop.held_at || swing_ms >= SWING_MS) return swing_ms
  return Math.max(stop.held_at, swing_ms - stop.ms * held_part(stop, now))
}

// what a weapon leaves in the air: a shape for each kind of weapon, in the colors of who swings it.
// drawn pixel by pixel, so it looks like the sprites. no page in here, see weapon_trail.test.ts
import { SWING_MS } from '../../../../site/src/shared/blood_numbers.ts'

// how long the sword is pulled back, and when it is stretched out and back again. the cut itself is the shortest
export const CUT_MS = 30
export const REACH_MS = 75
const BACK_MS = 240
export const TRAIL_END_MS = 230
const TAIL_MS = 50 // the tail starts this long after the head

export const swing_pose = (ms: number) => ms < CUT_MS ? 0 : ms < REACH_MS ? 1 : ms < BACK_MS ? 2 : 3

// pixels of the trail picture, he stands in its middle. one is as big as a pixel of a hero
export const TRAIL_SIZE = 116
export const TRAIL_SCALE = 1.36
const POWER_REACH = 56 // a Power Strike goes all around, this far

type Shape = 'cut' | 'twin' | 'stab' | 'bolt' | 'magic' | 'fan'
// `reach` is how far the tip gets, `wide` how thick the trail is at most. `from` and `to` are degrees: 0 is ahead, -90 over his head
interface Weapon { shape: Shape; reach: number; wide: number; from: number; to: number }
const SWORD: Weapon = { shape: 'cut', reach: 34, wide: 8, from: -115, to: 50 }
const SABER: Weapon = { shape: 'cut', reach: 36, wide: 5, from: -125, to: 65 }
const GREATSWORD: Weapon = { shape: 'cut', reach: 41, wide: 14, from: -130, to: 60 }
// a staff does not cut: light bursts out of its tip, `reach` away and `wide` big
// where that tip is in the sprites, looking down, up, right, left: pixels ahead of him and to the right of (or under) it
const STAFF_TIPS = [[18, 9], [22, 23], [30, -2], [30, -2]]
const STAFF: Weapon = { shape: 'magic', reach: 30, wide: 24, from: 0, to: 0 }
export const WEAPONS: Record<string, Weapon | undefined> = {
  explorer: SWORD, moss_scout: SWORD, iron_delver: SWORD, lantern_sage: SWORD,
  ember_blade: SABER, dusk_blade: { ...SABER, reach: 40 }, rose_blade: { ...SABER, wide: 4 }, spark_runner: { ...SABER, reach: 32 },
  giant_sword: GREATSWORD, forge_smith: { ...GREATSWORD, reach: 39, wide: 11 }, axe_bulwark: { ...GREATSWORD, reach: 37, wide: 17 },
  twin_blades: { ...SABER, shape: 'twin', wide: 6 },
  wind_rapier: { ...SABER, shape: 'stab', reach: 44, wide: 4 }, gold_captain: { ...SABER, shape: 'stab', reach: 50, wide: 5 },
  // a crossbow: the thin line of its bolt
  pack_scout: { ...SABER, shape: 'bolt', reach: 54, wide: 2 },
  green_archmage: STAFF, dawn_patron: { ...STAFF, wide: 20 },
  gold_fox: { shape: 'fan', reach: 38, wide: 18, from: -75, to: 75 },
}

// 0 nothing, 1 his color, 2 his light color, 3 white. `along` is 0 at the tail and 1 at the head, `deep` 0 at the edge and 1 inside
const shade = (along: number, deep: number) => along > 0.55 && deep < 0.35 ? 3 : along > 0.25 && deep < 0.7 ? 2 : 1

// sparks of 2 pixels, always in the same places
const noise = (x: number, y: number) => Math.abs(Math.sin(Math.floor(x / 2) * 12.9898 + Math.floor(y / 2) * 78.233) * 43758.5453) % 1

// a star that flares up, and a ring of sparks that grows out of it while it fades
function burst_pixel(x: number, y: number, size: number, head: number, tail: number) {
  const far = Math.hypot(x, y)
  const left = head * (1 - tail)
  const star = Math.abs(x * y) / (size * 0.9 * left) + far / (size * left)
  if (star < 0.5) return 3
  if (star < 1) return 2
  const in_from_ring = size * (0.6 * head + 0.4 * tail) - far
  return in_from_ring > 0 && in_from_ring < 4 && noise(x, y) < 0.1 + 0.6 * left ? in_from_ring < 1.5 ? 2 : 1 : 0
}

// the color of the pixel at x, y from his middle, when he looks to the right. head and tail are 0..1 of the way
export function trail_pixel(weapon: Weapon, x: number, y: number, head: number, tail: number, is_power = false): number {
  if (head <= tail) return 0
  const { shape } = weapon
  if (shape === 'magic') {
    if (!is_power) return burst_pixel(x - weapon.reach, y, weapon.wide, head, tail)
    // a wave of light that runs away from him on all sides
    const in_from_wave = POWER_REACH * (0.75 * head + 0.25 * tail) - Math.hypot(x, y)
    const deep = in_from_wave / (3 + 11 * (1 - tail))
    return deep < 0 || deep > 1 || noise(x, y) < deep * 1.1 ? 0 : deep < 0.12 ? 3 : deep < 0.4 ? 2 : 1
  }
  // a Power Strike of a crossbow: bolts to all eight sides
  if (shape === 'bolt' && is_power) {
    const far = Math.hypot(x, y)
    const aside = (Math.atan2(y, x) * 4 / Math.PI + 8.5) % 1 - 0.5
    return trail_pixel(weapon, far, far * Math.sin(aside * Math.PI / 4), head, tail)
  }
  if ((shape === 'stab' || shape === 'bolt') && !is_power) {
    const along = (x / weapon.reach - 0.25) / 0.75
    const part = (along - tail) / (head - tail)
    if (part < 0 || part > 1) return 0
    // thickest shortly before the tip
    const half = weapon.wide * (part < 0.8 ? part / 0.8 : (1 - part) / 0.2)
    return Math.abs(y) > half ? 0 : shade(part, Math.abs(y) / (half + 0.01))
  }
  if (shape === 'twin' && !is_power) {
    const one: Weapon = { ...weapon, shape: 'cut' }
    return Math.max(trail_pixel(one, x, y, head, tail), trail_pixel(one, x, -y, head, tail))
  }
  const reach = is_power ? POWER_REACH : weapon.reach
  const from = weapon.from
  const turn = is_power ? 360 : weapon.to - from
  const angle = Math.atan2(y, x) * 180 / Math.PI
  const part = ((((angle - from) % 360 + 360) % 360) / turn - tail) / (head - tail)
  if (part < 0 || part > 1) return 0
  // thin at the tail, thick at the head, and the head is round
  const wide = weapon.wide * part ** 0.8 * Math.min(1, Math.sqrt((1 - part) * 8))
  const in_from_edge = reach - Math.hypot(x, y)
  if (in_from_edge < 0 || in_from_edge > Math.max(1, wide)) return 0
  const deep = in_from_edge / Math.max(1, wide)
  // a fan moves air: three thin lines
  if (shape === 'fan') return in_from_edge % 7 < 2.5 ? shade(part, deep) : 0
  return shade(part, deep)
}

// `ms` is the time of the swing. is_still: the whole shape at once, without moving
export function draw_trail(canvas: HTMLCanvasElement, name: string, [color, light]: [string, string], facing: number, ms: number, is_power: boolean, is_still: boolean) {
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, TRAIL_SIZE, TRAIL_SIZE)
  const weapon = { ...(WEAPONS[name] ?? SWORD) }
  let aside = 0
  if (weapon.shape === 'magic') [weapon.reach, aside] = STAFF_TIPS[facing]
  const { head, tail } = is_still ? { head: 1, tail: 0 } : trail_ends(ms)
  const colors = ['', color, light, '#ffffff']
  const half = TRAIL_SIZE / 2
  for (let y = 0; y < TRAIL_SIZE; y++) for (let x = 0; x < TRAIL_SIZE; x++) {
    const shown = trail_pixel(weapon, x - half + 0.5, y - half + 0.5 - (is_power ? 0 : aside), head, tail, is_power)
    if (shown === 0) continue
    ctx.fillStyle = colors[shown]
    ctx.fillRect(x, y, 1, 1)
  }
}

// the head is at the end when the sword is stretched out, the tail follows more slowly
export function trail_ends(ms: number) {
  const part = (from: number, to: number) => Math.min(1, Math.max(0, (ms - from) / (to - from)))
  return { head: part(0, REACH_MS), tail: part(TAIL_MS, TRAIL_END_MS) ** 1.5 }
}

// the picture is made for looking right. down, up, right, left: as the sword goes in the sprites
export const TRAIL_TURN = ['rotate(90deg) scaleY(-1)', 'rotate(-90deg)', '', 'scaleX(-1)']
// some swings leave a trail, by luck. a Power Strike always does and does not count
const TRAIL_CHANCE = 0.4
// luck may not give more of the same in a row
const MOST_PLAIN = 3
const MOST_TRAILS = 2
export interface Beat { swing_ms: number; has_trail: boolean; in_a_row: number }
export const new_beat = (): Beat => ({ swing_ms: SWING_MS, has_trail: false, in_a_row: 0 })
export function next_beat(beat: Beat, ms: number, is_power: boolean, luck = Math.random) {
  // far back is a new swing. a little back is only a correction of the party server
  if (beat.swing_ms - ms > SWING_MS / 2 && !is_power) {
    const is_enough = beat.in_a_row >= (beat.has_trail ? MOST_TRAILS : MOST_PLAIN)
    const has_trail = is_enough ? !beat.has_trail : luck() < TRAIL_CHANCE
    beat.in_a_row = has_trail === beat.has_trail ? beat.in_a_row + 1 : 1
    beat.has_trail = has_trail
  }
  beat.swing_ms = ms
  return is_power || beat.has_trail
}
export const is_trail_time = (ms: number) => ms < Math.min(TRAIL_END_MS, SWING_MS)

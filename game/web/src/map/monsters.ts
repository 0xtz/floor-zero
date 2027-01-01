// draws monsters, and the cracks they come out of
import { CHARGE_AIM_MS, CRACK_AWAY, DRAW_CRACK_MS, DYING_MS, FOE_AIM, FOE_BLOCKED, FOE_CHARGE, FOE_CHILLED, FOE_DYING, FOE_EMERGE, FOE_HURT, FOE_REST, FOE_SLAM, FOE_SLAMMED, FOE_STUNNED, FOE_SWOOP, FOE_WINDUP, LEAP_MS, SLAM_MS, SLAM_REACH, VOICE_BRUTE, VOICE_CRITTER, VOICE_FROG, VOICE_GHOST, VOICE_GOBLIN, VOICE_SHELL, VOICE_SLIME, VOICE_STONE, WINDUP_MS } from '../../../../site/src/shared/blood_numbers.ts'
import { paint } from './art.ts'
import { make, me, world } from './elements.ts'
import { draw_held } from './hit_feel.ts'
import { feel, foes, last_drawn, reduced_motion } from './state.ts'
import type { Body } from './types.ts'

// how big each monster is next to the hero, who is 41 wide and 64 tall on screen.
// scale is the zoom of its art, wide and tall are its body in art pixels, voice is what it sounds like (sound/cries.blood)
export const BODIES: Record<string, Body | undefined> = {
  cave_slime: { scale: 1.09, wide: 34, tall: 27, voice: VOICE_SLIME },
  bone_rat: { scale: 1.09, wide: 43, tall: 27, voice: VOICE_CRITTER },
  tunnel_goblin: { scale: 1.53, wide: 34, tall: 34, voice: VOICE_GOBLIN },
  stone_golem: { scale: 1.74, wide: 58, tall: 52, voice: VOICE_STONE },
  deep_wraith: { scale: 1.96, wide: 48, tall: 57, voice: VOICE_GHOST },
  low_level_slime: { scale: 0.71, wide: 59, tall: 48, voice: VOICE_SLIME },
  kobold: { scale: 1.23, wide: 50, tall: 44, voice: VOICE_GOBLIN },
  dungeon_lizard: { scale: 1.21, wide: 55, tall: 33, voice: VOICE_CRITTER },
  cave_bat: { scale: 0.66, wide: 89, tall: 79, voice: VOICE_CRITTER },
  crystal_beetle: { scale: 1.11, wide: 57, tall: 47, voice: VOICE_SHELL },
  horn_brute: { scale: 2.07, wide: 54, tall: 56, voice: VOICE_BRUTE },
  killer_ant: { scale: 1.57, wide: 56, tall: 28, voice: VOICE_SHELL },
  frog_shooter: { scale: 1.3, wide: 46, tall: 37, voice: VOICE_FROG },
  war_shadow: { scale: 1.64, wide: 45, tall: 45, voice: VOICE_GHOST },
  silver_ape: { scale: 1.92, wide: 52, tall: 50, voice: VOICE_BRUTE },
}
export const OTHER_BODY = { scale: 1.36, wide: 40, tall: 45, voice: VOICE_BRUTE }
const SHADOW_WIDE = 44 // same as .map_shadow in styles/people.css
const LEAP_HEIGHT = 34
const STONE_FALL_MS = 500
const SLAM_FLASH_MS = 200
const SLAM_LIFT = 16
const AIM_BACK_PX = 14 // a brute leans back before it runs
const CHARGE_LEAN = 9 // degrees
// from the landing spot to the crack, by the way the monster comes out: down, up (the boss, out of the floor), right, left
const CRACK_AT = [[0, -CRACK_AWAY], [0, 0], [-CRACK_AWAY, 0], [CRACK_AWAY, 0]]

export function draw_foe(i: number, now: number, [kind, real_x, real_y, way, state, state_ms, hp]: number[]) {
  foes[i] ??= (() => {
    const ring = make(world, 'map_slam')
    ring.style.setProperty('--reach', `${SLAM_REACH}px`)
    const el = make(world, 'map_foe')
    const foe_shadow = make(world, 'map_shadow')
    const bar = make(world, 'map_hp')
    return { el, foe_shadow, bar, fill: make(bar, 'map_hp_fill'), crack: make(world, 'map_crack'), ring, stars: make(world, 'map_stars') }
  })()
  const { el, foe_shadow, bar, fill, crack, ring, stars } = foes[i]
  const art = last_drawn.monsters[kind]
  if (!art) return
  if (foes[i].art !== art) { foes[i].art = art; paint(el, art, art.scale) }
  const is_hurt = state % FOE_CHILLED >= FOE_HURT
  const is_chilled = state % FOE_BLOCKED >= FOE_CHILLED
  const step = state % FOE_HURT
  const is_emerging = step === FOE_EMERGE
  const is_cracking = is_emerging && state_ms < DRAW_CRACK_MS
  // 0 in the wall, 1 landed
  const leap = is_emerging ? Math.min(1, Math.max(0, (state_ms - DRAW_CRACK_MS) / LEAP_MS)) : 1
  el.hidden = foe_shadow.hidden = is_cracking
  crack.hidden = !is_emerging
  if (is_emerging) draw_crack(crack, real_x, real_y, way, state_ms, leap)
  // sheet rows: idle, attack, hurt, fall
  let row = 0
  let pose = Math.floor(now / 160 + i) % 4
  if (step === FOE_DYING) { row = 3; pose = Math.min(3, Math.floor(state_ms / DYING_MS * 4)) }
  else if (step === FOE_WINDUP) { row = 1; pose = Math.min(2, Math.floor(state_ms / WINDUP_MS * 3)) }
  else if (step === FOE_SLAM) { row = 1; pose = Math.min(2, Math.floor(state_ms / SLAM_MS * 3)) }
  // the axe stays up as long as it aims, the run is fast, and stunned it stands bent over
  else if (step === FOE_AIM) { row = 1; pose = 0 }
  else if (step === FOE_CHARGE) { row = 1; pose = Math.floor(state_ms / 90) % 2 ? 3 : 1 }
  else if (step === FOE_STUNNED) { row = 3; pose = 0 }
  else if (step === FOE_SWOOP || (step === FOE_REST || step === FOE_SLAMMED) && state_ms < 200) { row = 1; pose = 3 }
  else if (is_hurt) { row = 2; pose = 1 }
  else if (is_emerging) { row = 1; pose = 2 }
  // just hit, it holds still for a moment
  const held = draw_held(feel.foes[i], now, real_x, real_y, row, pose)
  const { x, y } = held
  const cell = art.cell * art.scale
  el.style.backgroundPosition = `${-held.pose * cell}px ${-held.row * cell}px`
  const feet = art.feet * art.scale
  const is_still = reduced_motion.matches
  const [from_x, from_y] = is_still ? [0, 0] : CRACK_AT[way]
  const is_rising = way === 1 && !is_still
  // what is left of the boss under the floor
  const sunk = is_rising ? art.tall * art.scale * (1 - leap) : 0
  // a golem rises before its slam
  const lift = step === FOE_SLAM ? SLAM_LIFT * Math.min(1, state_ms / SLAM_MS * 2) : 0
  const up = is_rising || is_still ? 0 : LEAP_HEIGHT * Math.sin(Math.PI * leap) + lift
  // it looks the way it will run
  const ahead = way === 2 ? 1 : -1
  const back = step === FOE_AIM && !is_still ? -ahead * AIM_BACK_PX * Math.min(1, state_ms / CHARGE_AIM_MS * 1.5) + Math.sin(state_ms / 16) * 1.5 : 0
  const lean = step === FOE_CHARGE && !is_still ? ahead * CHARGE_LEAN : 0
  const grown = is_rising || is_still ? 1 : 0.5 + leap / 2
  el.style.transformOrigin = `50% ${feet}px`
  el.style.transform = `translate(${x + from_x * (1 - leap) - cell / 2 + back}px, ${y + from_y * (1 - leap) - feet + sunk - up}px) rotate(${lean}deg) scale(${way === 2 ? -grown : grown}, ${grown})`
  el.style.clipPath = sunk > 0 ? `inset(0 0 ${cell - feet + sunk}px)` : ''
  el.style.opacity = String(is_still ? leap : 1)
  // a big monster standing on the hero would hide him, so up close he is drawn on top
  el.style.zIndex = String(Math.round(y > me.y - 1 && y < me.y + 30 ? me.y - 1 : y))
  el.classList.toggle('is_hurt', is_hurt)
  el.classList.toggle('is_winding', step === FOE_WINDUP || step === FOE_SLAM || step === FOE_AIM)
  el.classList.toggle('is_charging', step === FOE_CHARGE)
  el.classList.toggle('is_stunned', step === FOE_STUNNED)
  stars.hidden = step !== FOE_STUNNED
  stars.style.transform = `translate(${x}px, ${y - art.tall * art.scale * 0.8}px)`
  draw_slam(ring, x, y, step, state_ms)
  el.classList.toggle('is_chilled', is_chilled)
  foe_shadow.classList.toggle('is_chilled', is_chilled)
  foe_shadow.style.transform = `translate(${x}px, ${y}px) scale(${art.wide * art.scale * 0.75 / SHADOW_WIDE * leap})`
  bar.style.transform = `translate(${x}px, ${y - art.tall * art.scale - 14}px)`
  bar.style.visibility = hp < 1 && step !== FOE_DYING ? '' : 'hidden'
  fill.style.width = `${hp * 100}%`
}

// the ring on the floor a slam hurts: it fills until it lands, then flashes
function draw_slam(el: HTMLElement, x: number, y: number, step: number, state_ms: number) {
  const is_landed = step === FOE_SLAMMED && state_ms < SLAM_FLASH_MS
  el.hidden = step !== FOE_SLAM && !is_landed
  if (el.hidden) return
  el.classList.toggle('is_landed', is_landed)
  el.style.transform = `translate(${x}px, ${y}px)`
  el.style.setProperty('--part', String(is_landed ? 1 : Math.min(1, state_ms / SLAM_MS)))
  el.style.opacity = String(is_landed ? 1 - state_ms / SLAM_FLASH_MS : 1)
}

// it grows in jumps while small stones fall, and closes again behind the monster
function draw_crack(el: HTMLElement, x: number, y: number, way: number, state_ms: number, leap: number) {
  const part = Math.min(1, state_ms / DRAW_CRACK_MS)
  const is_still = reduced_motion.matches
  const shake = is_still || leap > 0 ? 0 : Math.sin(state_ms / 18) * part * 1.5
  const next_class = `map_crack${way === 1 ? ' is_floor' : way > 1 ? ' is_side' : ''}`
  if (el.className !== next_class) el.className = next_class
  el.style.transform = `translate(${x + CRACK_AT[way][0] + shake}px, ${y + CRACK_AT[way][1]}px)`
  el.style.opacity = String(1 - leap ** 3)
  el.style.setProperty('--part', String(is_still ? 1 : 0.3 + 0.7 * Math.ceil(part * 4) / 4))
  el.style.setProperty('--fall', String(is_still ? 0.5 : state_ms % STONE_FALL_MS / STONE_FALL_MS))
}

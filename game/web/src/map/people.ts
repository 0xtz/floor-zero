// draws heroes, helpers and who is for hire
import { FALL_MS, SAFE_MS, SWING_MS } from '../../../../site/src/shared/blood_numbers.ts'
import catalog, { type Sheet } from '../../art/catalog.js'
import { find_sheet, paint, preload } from './art.ts'
import { faces, helpers, make, make_person, me, offers } from './elements.ts'
import { DASHES, GUARDS, IS_ANGRY, IS_DOWN, IS_HIT, WALKS } from './rules.ts'
import { last_drawn, reduced_motion, screen } from './state.ts'
import { TRAIL_TURN, draw_trail, is_trail_time, next_beat, swing_pose } from './weapon_trail.ts'
import type { HelperOverlay, Person, Pose } from './types.ts'

// body of each hero in art pixels, so all of them stand 64 px tall on screen
export const HERO_PX = 64
const HERO_TALL: Record<string, number | undefined> = { explorer: 47, moss_scout: 47, iron_delver: 50, ember_blade: 53, lantern_sage: 56, rose_blade: 50, dawn_patron: 44, pack_scout: 55, spark_runner: 46, forge_smith: 47, dusk_blade: 46, gold_fox: 45, wind_rapier: 45, gold_captain: 50, green_archmage: 43, axe_bulwark: 53, twin_blades: 43, giant_sword: 44 }
// the two colors of each hero's skills, from the table in docs/art_style.md
export const HERO_COLORS: Record<string, [string, string]> = {
  explorer: ['#f3c45d', '#fff0c0'], moss_scout: ['#3c8c5e', '#62d18c'], ember_blade: ['#d8572c', '#f39c5d'], iron_delver: ['#6d8394', '#d8e0e6'],
  lantern_sage: ['#7e63a3', '#c7a9f3'], rose_blade: ['#e89bb0', '#f6d5df'], dawn_patron: ['#f3c45d', '#f6f2e8'], pack_scout: ['#d49a6a', '#c8b68e'],
  spark_runner: ['#4caeb6', '#dce4ea'], forge_smith: ['#d86838', '#f5a65b'], dusk_blade: ['#7b5ca8', '#e8d8b8'], gold_fox: ['#c84858', '#f0b858'],
  wind_rapier: ['#7fd89a', '#c8ced8'], gold_captain: ['#4888c8', '#f2c665'], green_archmage: ['#48a878', '#b8e8d0'], axe_bulwark: ['#d47438', '#9898a8'],
  twin_blades: ['#3276b8', '#e8b848'], giant_sword: ['#d8a83c', '#f0b884'],
}
const WALK_POSE_PX = 15 // ground covered by each of the 4 leg poses, so the feet do not slide
const ROW = [0, 1, 2, 2] // hero sheet row for facing down, up, right, left (left is right, flipped)
const UP = 1
const LEFT = 3
const CHEST_PX = 28 // the middle of a swing, over his feet
const RANKS = 'FEDCBAS'
const FACE_PX = 36 // width of a face under my bars, same as .map_face in styles/people.css
const FACE_ART_PX = 26 // how much of the hero picture it shows
export const FLASH_MS = 450
const GUARD_ENDS_MS = 400
const TRAIL_MS = 220
const BREATH_MS = 2600
const BREATH = 0.02 // how much lower a standing hero gets

export function dress(person: Person, name: string) {
  person.name = name
  person.painted = null
  const [color, light] = HERO_COLORS[name] ?? HERO_COLORS.explorer
  person.root.style.setProperty('--hero', color)
  person.root.style.setProperty('--hero_light', light)
  person.sheet = find_sheet('heroes_map', name)
  person.action_sheet = catalog.heroes_map[`${name}_1`]
  preload(person.sheet!.file)
  if (person.action_sheet) preload(person.action_sheet.file)
}

// against a wall he stands still. a helper who appears somewhere else did not walk there
export function move_person(person: Person, x: number, y: number, wants_to_walk: boolean) {
  const moved = Math.hypot(x - person.x, y - person.y)
  person.is_walking = wants_to_walk && moved > 0
  person.walked_px = person.is_walking ? person.walked_px + moved : 0
  person.x = x
  person.y = y
}

export function draw_person(person: Person, { facing, height = 0, swing_ms = SWING_MS, is_power = false, safe_ms = 0, fall_ms = 0, dash = 0 }: Pose) {
  const { shadow, el, sheet, action_sheet, is_walking, walked_px } = person
  if (!sheet) return
  // whole pixels like the camera, or he trembles while it follows him
  const x = Math.round(person.x)
  const y = Math.round(person.y)
  shadow.style.transform = `translate(${x}px, ${y}px) scale(${0.68 * last_drawn.growth * (1 - height / 120)})`
  const scale = HERO_PX * last_drawn.growth / (HERO_TALL[person.name] ?? 47)
  const cell = sheet.cell * scale
  // start on a step, so a short tap already moves the legs
  let pose = is_walking || height > 0 ? (Math.floor(walked_px / WALK_POSE_PX) + 1) % 4 : 0
  let row = ROW[facing]
  const is_hurt = safe_ms > 400 && fall_ms === 0
  const is_acting = action_sheet && (fall_ms > 0 || is_hurt || dash > 0 || swing_ms < SWING_MS)
  if (is_acting) {
    if (fall_ms > 0) { row = 3; pose = 1 + Math.min(2, Math.floor(fall_ms / FALL_MS * 3)) }
    else if (is_hurt) { row = 3; pose = 0 }
    // the sword stays stretched out while he rushes
    else if (dash > 0) pose = 2
    else pose = swing_pose(swing_ms)
  }
  const shown = is_acting ? action_sheet! : sheet
  // both sheets fill the same box on screen, even if their pixels differ in size
  if (person.painted !== shown) { person.painted = shown; paint(el, { file: shown.file, cell: sheet.cell }, scale) }
  el.style.backgroundPosition = `${-pose * cell}px ${-row * cell}px`
  const feet = shown.feet / shown.cell * cell
  const is_standing = !is_walking && !is_acting && height === 0 && fall_ms === 0 && dash === 0 && swing_ms >= SWING_MS && !reduced_motion.matches
  // each in their own time, by where they stand
  const breath = is_standing ? BREATH / 2 * (1 - Math.cos((screen.clock / BREATH_MS + x / 97) * 2 * Math.PI)) : 0
  // squashed from the feet, so they stay on the ground
  el.style.transformOrigin = `50% ${feet}px`
  el.style.transform = `translate(${x - cell / 2}px, ${y - feet - height}px) scale(${facing === LEFT ? -1 : 1}, ${1 - breath})`
  el.style.zIndex = String(y)
  const { slash } = person
  const has_trail = next_beat(person.beat, swing_ms, is_power)
  slash.hidden = !has_trail || !is_trail_time(swing_ms) || fall_ms > 0 || is_hurt || dash > 0
  if (!slash.hidden) {
    draw_trail(slash, person.name, HERO_COLORS[person.name] ?? HERO_COLORS.explorer, facing, swing_ms, is_power, reduced_motion.matches)
    slash.style.transform = `translate(${x}px, ${y - CHEST_PX - height}px) ${is_power ? '' : TRAIL_TURN[facing]}`
    // he looks away from us: it is behind him
    slash.style.zIndex = String(facing === UP ? y - 1 : y + 1)
    // mine is the one to see
    slash.style.opacity = person === me ? '0.95' : '0.6'
  }
  el.classList.toggle('is_hurt', is_hurt)
  el.classList.toggle('is_safe', safe_ms > 0 && fall_ms === 0)
}

// his face, cut out of the first cell of the walking sheet
function paint_face(el: HTMLElement, name: string, { file, cell, feet }: Sheet) {
  const zoom = FACE_PX / FACE_ART_PX
  Object.assign(el.style, {
    backgroundImage: `url('./art/${file}')`,
    backgroundSize: `${4 * cell * zoom}px auto`,
    backgroundPosition: `${-(cell - FACE_ART_PX) / 2 * zoom}px ${-(feet - (HERO_TALL[name] ?? 47)) * zoom}px`,
  })
}

export function draw_helper(i: number, now: number, [x, y, facing, look, swing_ms, hp, does, time]: number[], friend_name = '', overlay: HelperOverlay | null = null) {
  helpers[i] ??= (() => {
    const root = make(null, 'map_helper')
    // before me: where we stand on one line, I am on top
    me.shadow.before(root)
    const bar = make(root, 'map_hp is_friend')
    const name_el = make(root, 'map_name')
    name_el.hidden = true
    const down_badge = make(root, 'map_down_badge')
    down_badge.hidden = true
    const revive_ring = make(root, 'map_revive_ring')
    revive_ring.hidden = true
    const face = make(faces, 'map_face')
    return { ...make_person(root), x, y, bar, fill: make(bar, 'map_hp_fill'), name_el, down_badge, revive_ring, face, picture: make(face, 'map_face_picture'), face_fill: make(make(face, 'map_face_hp'), 'map_hp_fill') }
  })()
  const helper = helpers[i]
  const name = screen.game.look(look)
  if (helper.name !== name) {
    dress(helper, name)
    if (helper.sheet) paint_face(helper.picture, name, helper.sheet)
  }
  const is_down = (does & IS_DOWN) > 0
  const dash = does & DASHES ? time : 0
  // before he moves: a dash begins where he stood
  draw_skills(helper, now, Math.round(x), Math.round(y), 0, does & GUARDS ? time : 0, does & IS_ANGRY, dash)
  move_person(helper, x, y, (does & WALKS) > 0)
  draw_person(helper, { facing, swing_ms, safe_ms: does & IS_HIT ? SAFE_MS : 0, fall_ms: is_down ? time : 0, dash })
  helper.bar.hidden = is_down || overlay?.hide_hp === true
  helper.bar.style.transform = `translate(${Math.round(x)}px, ${Math.round(y) - HERO_PX - 12}px)`
  const is_lost = overlay?.is_lost === true
  if (helper.name_el) {
    helper.name_el.hidden = !friend_name
    if (friend_name) {
      const label = is_lost ? `${friend_name} · lost` : friend_name
      if (helper.name_el.textContent !== label) helper.name_el.textContent = label
      helper.name_el.classList.toggle('is_lost', is_lost)
      helper.name_el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y) - HERO_PX - (is_down && overlay?.fall_left_ms! > 0 ? 36 : 18)}px) translate(-50%, -100%)`
      helper.name_el.style.zIndex = String(Math.round(y) + 2)
    }
  }
  const show_down = is_down && overlay?.fall_left_ms! > 0
  helper.down_badge.hidden = !show_down
  if (show_down) {
    const secs = Math.ceil(overlay!.fall_left_ms / 1000)
    const text = overlay!.revive_part > 0 ? `Helping · ${secs}s` : `Help · ${secs}s`
    if (helper.down_badge.textContent !== text) helper.down_badge.textContent = text
    helper.down_badge.classList.toggle('is_helping', overlay!.revive_part > 0)
    helper.down_badge.classList.toggle('is_urgent', overlay!.fall_left_ms <= 5000)
    helper.down_badge.style.transform = `translate(${Math.round(x)}px, ${Math.round(y) - HERO_PX - 10}px) translate(-50%, -100%)`
    helper.down_badge.style.zIndex = String(Math.round(y) + 3)
  }
  const show_ring = show_down && overlay!.revive_part > 0
  helper.revive_ring.hidden = !show_ring
  if (show_ring) {
    helper.revive_ring.style.setProperty('--part', `${Math.min(1, overlay!.revive_part)}`)
    helper.revive_ring.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -50%)`
    helper.revive_ring.style.zIndex = String(Math.max(0, Math.round(y) - 2))
  }
  helper.fill.style.width = helper.face_fill.style.width = `${hp * 100}%`
  helper.face.classList.toggle('is_down', is_down)
  helper.face.classList.toggle('is_lost', is_lost)
}

// one for hire stands on his plate and looks at the player. a sign over him says how good he is, or that he comes along
export function draw_offer(i: number, [x, y, look, rank, is_hired]: number[]) {
  offers[i] ??= (() => {
    const root = make(null, 'map_helper')
    me.shadow.before(root)
    const person = { ...make_person(root), x, y, sign: make(root, 'map_sign'), title: '' }
    person.guard.hidden = person.rage.hidden = person.trail.hidden = true
    return person
  })()
  const offer = offers[i]
  const name = screen.game.look(look)
  if (offer.name !== name) {
    dress(offer, name)
    offer.title = screen.game.look_name(look)
  }
  draw_person(offer, { facing: 0 })
  offer.sign.style.transform = `translate(${x}px, ${y - HERO_PX * last_drawn.growth - 12}px)`
  offer.sign.classList.toggle('is_hired', is_hired === 1)
  const text = is_hired ? 'Hired' : `Rank ${RANKS[rank]}`
  if (offer.sign.textContent !== text) offer.sign.textContent = text
}

// time left of a guard and a rage, and the pixels a dash still goes. styles/skills.css has the pictures
export function draw_skills(person: Person, now: number, x: number, y: number, height: number, guard_ms: number, rage_ms: number, dash: number) {
  const { guard, rage, trail } = person
  const is_still = reduced_motion.matches
  guard.hidden = guard_ms === 0
  guard.style.transform = `translate(${x}px, ${y - height}px)`
  guard.style.zIndex = String(y + 1)
  // it blinks before it ends
  guard.style.opacity = String(!is_still && guard_ms < GUARD_ENDS_MS && Math.floor(guard_ms / 70) % 2 === 0 ? 0.35 : 1)
  rage.hidden = rage_ms === 0
  rage.style.transform = `translate(${x}px, ${y - height}px) scaleX(${!is_still && Math.floor(now / 110) % 2 ? -1 : 1})`
  rage.style.zIndex = String(y - 1)
  if (dash > 0) {
    // seen first after one step, so it starts where he stood a frame ago
    person.dash_from ??= [person.x, person.y]
    person.dash_seen = now
    const [from_x, from_y] = person.dash_from
    trail.style.width = `${Math.hypot(x - from_x, y - from_y)}px`
    trail.style.transform = `translate(${from_x}px, ${from_y - 28}px) rotate(${Math.atan2(y - from_y, x - from_x)}rad)`
    trail.style.zIndex = String(Math.round(Math.max(y, from_y)) - 1)
  } else person.dash_from = null
  const gone = (now - person.dash_seen) / TRAIL_MS
  trail.hidden = gone >= 1
  trail.style.opacity = String(1 - gone)
}

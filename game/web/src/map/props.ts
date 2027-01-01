// draws bombs, bolts, chests and what skills leave behind
import { CHARGE_AIM_MS, CHARGE_REACH, FOE_AIM, PROP_HEAL, PROP_LANE, PROP_OWNER_STEP, PROP_SHOT, PROP_SPIT } from '../../../../site/src/shared/blood_numbers.ts'
import { helpers, make, me, world } from './elements.ts'
import { FLASH_MS, HERO_COLORS } from './people.ts'
import { PROPS } from './rules.ts'
import { last_drawn, props, reduced_motion } from './state.ts'

export const SWING_ANGLE = [90, -90, 0, 180]
const EXPLOSION_MS = 300
const CHEST_OPEN_MS = 1500

// raw_kind is kind + owner * PROP_OWNER_STEP (owner 0 = me, 1..3 = helper).
// value is ms, a facing or the way of a shot; more is its other half, how far it goes, or who was healed. styles/danger.css and skills.css have the pictures
export function draw_prop(i: number, [raw_kind, x, y, value, more]: number[]) {
  const owner = Math.floor(raw_kind / PROP_OWNER_STEP)
  const kind = raw_kind % PROP_OWNER_STEP
  const is_helper = owner > 0
  const el = props[i] ??= make(world, '')
  const next_class = `map_prop ${PROPS[kind]}${is_helper ? ' is_helper' : ''}`
  if (el.className !== next_class) el.className = next_class
  if (is_helper) {
    const [color, light] = HERO_COLORS[helpers[owner - 1]?.name] ?? HERO_COLORS.explorer
    el.style.setProperty('--hero', color)
    el.style.setProperty('--hero_light', light)
  } else {
    el.style.removeProperty('--hero')
    el.style.removeProperty('--hero_light')
  }
  el.style.transform = `translate(${x}px, ${y}px)`
  el.style.zIndex = String(Math.round(y))
  if (kind === PROP_LANE) {
    // on the floor, under everyone. value and more go to where the charge ends. it fills until he runs.
    // ponytail: the first one that aims, there is never more than one
    el.style.zIndex = el.style.opacity = ''
    const aiming = last_drawn.heard?.foes.find(foe => foe.state === FOE_AIM)
    el.style.setProperty('--long', `${Math.hypot(value, more) + CHARGE_REACH}px`)
    el.style.setProperty('--reach', `${CHARGE_REACH}px`)
    el.style.transform = `translate(${x}px, ${y}px) rotate(${Math.atan2(more, value)}rad)`
    el.style.setProperty('--part', String(aiming ? Math.min(1, aiming.state_ms / CHARGE_AIM_MS) : 1))
    return
  }
  const part = value / EXPLOSION_MS
  // a heal light has to be seen on who got it, the rest of a helper is half as bright as mine
  const dim = !is_helper ? 1 : kind === PROP_HEAL ? 0.85 : 0.5
  el.style.opacity = String((kind === 1 ? 1 - part ** 3 : kind === 4 ? Math.min(1, 2 - 2 * value / CHEST_OPEN_MS) : 1) * dim)
  // each blink is shorter than the last: 240 ms at first, 60 ms at the end
  if (kind === 0) el.classList.toggle('is_lit', reduced_motion.matches ? value < 450 : Math.floor(5 * Math.log(1 + value / 300)) % 2 === 0)
  if (kind === 1) el.style.setProperty('--grow', String(reduced_motion.matches ? 1 : Math.min(1, 0.4 + part * 1.8)))
  if (kind === 2) el.style.setProperty('--turn', `${SWING_ANGLE[value]}deg`)
  if (kind === PROP_SHOT) el.style.setProperty('--turn', `${Math.atan2(more, value)}rad`)
  if (kind <= PROP_SHOT || kind === PROP_SPIT) return
  const flash = value / FLASH_MS
  const is_still = reduced_motion.matches
  el.style.opacity = String((1 - flash ** 3) * dim)
  if (kind === PROP_HEAL) {
    // it stays with whoever was healed (0 = me, 1..3 = helper)
    const healed = more > 0 ? helpers[more - 1] ?? me : me
    el.style.transform = `translate(${Math.round(healed.x)}px, ${Math.round(healed.y) - (is_still ? 10 : flash * 30)}px)${is_helper ? ' scale(0.7)' : ''}`
    el.style.zIndex = String(Math.round(healed.y) + 1)
    return
  }
  // these two lie on the floor, under everyone
  el.style.zIndex = ''
  el.style.setProperty('--reach', `${more}px`)
  el.style.setProperty('--grow', String(is_still ? 1 : 1 - (1 - Math.min(1, flash * 1.6)) ** 2))
}

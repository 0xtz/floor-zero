// draws Mumble at the counter of the Guild
import catalog from '../../art/catalog.js'
import { mumble } from './elements.ts'
import { GUILD_GROWTH, RECEPTION } from './rules.ts'
import { last_drawn, reduced_motion, screen, talk } from './state.ts'

// Mumble stands behind the reception: the front of its desk hides his feet
export const MUMBLE = { x: 1008, y: 402, scale: 1.32 * GUILD_GROWTH }
const MUMBLE_WAITS = 0, MUMBLE_WAVES = 1, MUMBLE_TALKS = 2 // rows of his sheet
const MUMBLE_POSE_MS = [600, 190, 300]
// he waves from far away, and this long once the hero is close enough to see him
export const WAVE_MS = 3000
const SEES_MUMBLE_Y = 850
const TALK_MS = 2600

export function draw_mumble(ms: number, place: number, y: number) {
  mumble.hidden = !last_drawn.is_in_guild
  if (!last_drawn.is_in_guild) return
  if (y < SEES_MUMBLE_Y) talk.wave_ms = Math.max(0, talk.wave_ms - ms)
  talk.talk_ms = place === RECEPTION && talk.old_place !== RECEPTION ? TALK_MS : Math.max(0, talk.talk_ms - ms)
  talk.old_place = place
  const row = talk.talk_ms > 0 ? MUMBLE_TALKS : talk.wave_ms > 0 ? MUMBLE_WAVES : MUMBLE_WAITS
  const pose = reduced_motion.matches ? 0 : Math.floor(screen.clock / MUMBLE_POSE_MS[row]) % 4
  const { cell, feet } = catalog.heroes_map.mumble!
  const size = cell * MUMBLE.scale
  mumble.style.backgroundPosition = `${-pose * size}px ${-row * size}px`
  mumble.style.transform = `translate(${MUMBLE.x - size / 2}px, ${MUMBLE.y - feet * MUMBLE.scale}px)`
  mumble.style.zIndex = String(MUMBLE.y)
}

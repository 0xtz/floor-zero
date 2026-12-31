// the page elements of the map, made once
import type { Helper, Offer, Person } from './types.ts'

export const make = (parent: HTMLElement | null, name: string) => {
  const el = document.createElement('div')
  el.className = name
  parent?.append(el)
  return el
}
export const box = make(null, 'map')
export const world = make(box, 'map_world')
export const stairs = make(world, 'map_stairs')
export const stairs_wait = make(world, 'map_stairs_wait')
stairs_wait.hidden = true
export const heal_spot = make(world, 'map_heal')
export const guild_spot = make(world, 'map_guild')
export const prompt = make(world, 'map_prompt')
prompt.innerHTML = '<b>X</b><span></span>'
export const prompt_text = prompt.lastElementChild!
export const mumble = make(world, 'map_hero')
mumble.hidden = true
// one who is drawn with the hero pictures. his two colors are set on `root`, for all that is inside
export const make_person = (root: HTMLElement): Person => ({
  root, shadow: make(root, 'map_shadow'), el: make(root, 'map_hero'),
  // `sheet` is his walk. `action_sheet` is attack, hurt and fall, the _1 sheet: without one he keeps the walk sheet
  name: '', sheet: null, action_sheet: null, painted: null, x: 0, y: 0, walked_px: 0, is_walking: false,
  // what a skill does to him as long as it lasts, see draw_skills
  guard: make(root, 'map_guard'), rage: make(root, 'map_rage'), trail: make(root, 'map_trail'),
  // where the last dash began, and the clock when it was last seen going on
  dash_from: null, dash_seen: -Infinity,
})
// the whole map has my colors, so the skills and shots in it are mine. each helper has a root with his own
export const me = make_person(world)
export const helpers: Helper[] = []
// those for hire, on the rug in the Guild
export const offers: Offer[] = []
export const slash = make(world, 'map_slash')
// a face for each helper, under my own bars
export const faces = make(box, 'map_faces')
export const power = make(make(box, 'map_power'), 'map_power_fill')
box.setAttribute('aria-hidden', 'true')
box.hidden = true

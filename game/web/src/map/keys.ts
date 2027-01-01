// keys and taps on the map
import {
  HOLDS_BOLT, HOLDS_JUMP, HOLDS_POWER, HOLDS_SECOND_SKILL, HOLDS_SKILL, HOLDS_SWING, TAPS_BIG_POTION, TAPS_BLUE_POTION,
  TAPS_BOMB, TAPS_ESCAPE, TAPS_POTION, TAPS_SCROLL, TAPS_SETTINGS, TAPS_SHEET, TAPS_USE,
} from '../../../../site/src/shared/blood_numbers.ts'
import { forget_early, press_early } from './early.ts'
import { box, guild_spot, prompt, world } from './elements.ts'
import { MOVES, SCENE_AT_DOOR, SCENE_PAUSED, SCENE_SHOP } from './rules.ts'
import { held, input, last_drawn, screen, tapped_moves } from './state.ts'

// J and K for a right hand free of WASD, X and C for a left hand free of the arrows
export const ACTIONS: Record<string, number | undefined> = {
  KeyJ: HOLDS_SWING, KeyX: HOLDS_SWING, KeyK: HOLDS_POWER, KeyC: HOLDS_POWER, Space: HOLDS_JUMP, KeyF: HOLDS_BOLT,
  KeyV: HOLDS_SKILL, KeyZ: HOLDS_SECOND_SKILL,
}
// used once for each press, however long the key is down
const TAPS: Record<string, number | undefined> = {
  KeyH: TAPS_POTION, KeyG: TAPS_BIG_POTION, KeyB: TAPS_BOMB, KeyE: TAPS_BLUE_POTION, KeyR: TAPS_SCROLL,
  KeyX: TAPS_USE, Enter: TAPS_USE, Escape: TAPS_ESCAPE, KeyI: TAPS_SHEET, KeyO: TAPS_SETTINGS,
}

export const error_dialog = document.getElementById('error') as HTMLDialogElement

// the profile menu, see account.ts
export const is_menu_open = () => document.querySelector(':popover-open') !== null
export const toggle_sheet = () => { input.tapped |= TAPS_SHEET }
export const toggle_settings = () => { input.tapped |= TAPS_SETTINGS }

// the button reached with Tab, if any
export const focused_button = () => input.is_tabbed ? document.activeElement!.closest<HTMLElement>('#access button, #access-overlay button, #profile_button') : null

// capture, so the keys neither scroll the page nor press ui buttons while the dungeon is open.
// just after it closes they are still swallowed: somebody mashing Space must not press a town button
addEventListener('keydown', e => {
  if (error_dialog.open || is_menu_open() || e.ctrlKey || e.metaKey || e.altKey) return
  if (e.code === 'Tab' && last_drawn.scene !== SCENE_PAUSED) input.is_tabbed = true
  if (!MOVES[e.code] && !ACTIONS[e.code] && !TAPS[e.code] && last_drawn.scene !== SCENE_PAUSED) return
  if (box.hidden && performance.now() - screen.hidden_at > 600) return
  const button = focused_button()
  // Enter presses the button that has the focus, and is only a game key at the Guild
  if (e.code === 'Enter' && last_drawn.scene !== SCENE_PAUSED && (button || last_drawn.scene !== SCENE_AT_DOOR && last_drawn.scene !== SCENE_SHOP)) return
  e.preventDefault()
  e.stopImmediatePropagation()
  if (box.hidden) return
  if (last_drawn.scene === SCENE_PAUSED) {
    if (e.code === 'Escape' && !e.repeat) input.tapped |= TAPS_ESCAPE
    return
  }
  input.is_touch = false
  if (button && last_drawn.scene === SCENE_SHOP && e.code === 'KeyX') {
    if (!e.repeat) button.click()
    return
  }
  if (MOVES[e.code]) { button?.blur(); input.is_tabbed = false }
  held.add(e.code)
  if (e.repeat) return
  input.tapped |= (ACTIONS[e.code] ?? 0) | (TAPS[e.code] ?? 0)
  press_early(ACTIONS[e.code] ?? 0, performance.now())
  if (MOVES[e.code]) tapped_moves.add(e.code)
}, { capture: true })
addEventListener('pointerdown', e => {
  input.is_tabbed = false
  if (last_drawn.scene !== SCENE_PAUSED || box.hidden || error_dialog.open || (e.target as Element).closest('.profile_button, .profile_menu')) return
  // a click anywhere goes on, and does nothing else
  e.preventDefault()
  e.stopImmediatePropagation()
  input.tapped |= TAPS_ESCAPE
}, { capture: true })
addEventListener('keyup', e => { held.delete(e.code) }, { capture: true })
addEventListener('blur', () => { held.clear(); tapped_moves.clear(); input.tapped = 0; forget_early() })
const hits_hud_button = (e: PointerEvent) => {
  for (const btn of document.querySelectorAll('#access button, #access-overlay button')) {
    const r = btn.getBoundingClientRect()
    if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) return true
  }
  return false
}

box.addEventListener('pointerdown', e => {
  if (e.button !== 0 || is_menu_open() || hits_hud_button(e)) return
  if (last_drawn.floor > 0) {
    input.tapped |= HOLDS_SWING
    press_early(HOLDS_SWING, performance.now())
  }
  else if (e.target === prompt || (e.target as Element).parentElement === prompt || e.target === guild_spot) input.tapped |= TAPS_USE
  else if (last_drawn.is_in_guild) {
    const { left, top, width } = world.getBoundingClientRect()
    const zoom = width / screen.size.width
    screen.game.walk_to((e.clientX - left) / zoom, (e.clientY - top) / zoom)
  }
})

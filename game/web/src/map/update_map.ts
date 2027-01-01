// runs the map: each frame it sends the held keys to Blood and draws the answer.
// Blood decides everything (game/map, game/dungeon), this folder only shows it
import { IS_TABBED, IS_TOUCH } from '../../../../site/src/shared/blood_numbers.ts'
import type { SurfaceSlot } from '../types.ts'
import { preload } from './art.ts'
import { build, draw } from './draw.ts'
import { early_bits, forget_early } from './early.ts'
import { box, me } from './elements.ts'
import { ACTIONS, error_dialog, focused_button, is_menu_open } from './keys.ts'
import { FRONTS } from './room.ts'
import { MOVES, SCENE_PAUSED, SCENE_SHOP } from './rules.ts'
import { held, input, screen, tapped_moves } from './state.ts'
import type { MapGame } from './types.ts'

function tick(now: number) {
  screen.frame = 0
  if (box.hidden || error_dialog.open) return
  // asked for first: draw can call update_map, which would start a second loop, and that one stops the legs
  screen.frame = requestAnimationFrame(tick)
  // nobody should die while the player is in another window (parties never pause)
  const is_party = screen.game.is_party?.() === true
  const is_away = !is_party && (!document.hasFocus() || is_menu_open())
  // the account may answer after the first frames
  if (screen.game.hero() !== me.name) build(screen.game.hero())
  const ms = is_away ? 0 : Math.max(0, Math.round(now - screen.last_ms))
  screen.last_ms = now
  let dx = 0
  let dy = 0
  let actions = input.tapped | (input.is_touch ? IS_TOUCH : 0) | (focused_button() ? IS_TABBED : 0) | early_bits(now)
  input.tapped = 0
  for (const code of held) {
    if (MOVES[code]) { dx += MOVES[code][0]; dy += MOVES[code][1] } else actions |= ACTIONS[code] ?? 0
  }
  for (const code of tapped_moves) {
    if (!held.has(code) && MOVES[code]) { dx += MOVES[code][0]; dy += MOVES[code][1] }
  }
  tapped_moves.clear()
  dx = Math.sign(dx)
  dy = Math.sign(dy)
  const state = screen.game.tick(dx, dy, actions, ms)
  const is_paused = is_away || (!is_party && state[21] === SCENE_PAUSED)
  box.classList.toggle('is_paused', is_paused)
  box.classList.toggle('is_away', is_away)
  if (!is_paused) screen.clock += ms
  // a window is open, in a party too: a tap from before it is forgotten
  if (is_away || state[21] === SCENE_PAUSED || state[21] === SCENE_SHOP) forget_early()
  draw(screen.clock, state, (dx !== 0 || dy !== 0) && !is_paused && state[21] !== SCENE_SHOP)
}

// next_game = { room(), hero(), look(i), look_name(i), monsters(), map(), walk_to(x, y), tick(dx, dy, actions, ms), sync() }, the calls into blood
export function update_map(slot: SurfaceSlot | undefined, next_game: MapGame) {
  if (!slot?.visible) {
    if (!box.hidden) screen.hidden_at = performance.now()
    box.hidden = true
    held.clear()
    tapped_moves.clear()
    input.tapped = 0
    forget_early()
    return
  }
  if (!box.isConnected) {
    screen.game = next_game
    // prepend so the full-screen world sits behind blood's floating HUD canvases
    document.getElementById('surface')!.prepend(box)
    build(screen.game.hero())
    // loaded early, so the first steps through the gate are not black
    for (const name of Object.keys(FRONTS)) if (name !== 'guild_hall') preload(`maps/${name}.webp`)
  }
  const [x, y, w, h] = slot.rect
  screen.box_width = w
  screen.box_height = h
  Object.assign(box.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` })
  box.hidden = false
  if (screen.frame) return
  screen.last_ms = performance.now()
  screen.frame = requestAnimationFrame(tick)
}

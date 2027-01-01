// what the map reads out of read_surface_tick, and the keys to walk. numbers Blood knows too are in site/src/shared/blood_numbers.ts
import type { Point } from '../types.ts'

// the furniture painted in the Guild is bigger than the town, so everyone in there is drawn bigger too. only the picture, not the feet
export const GUILD_GROWTH = 1.6
export const MOVES: Record<string, Point | undefined> = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
}
// what scene_state in screens/map_numbers.blood returns
export const SCENE_PAUSED = 1
export const SCENE_AT_DOOR = 2
export const SCENE_SHOP = 3
// inside the Guild number 7 of read_surface_tick is what he stands at, see PLACES in map/guild.blood
export const RECEPTION = 1
// what X does at each of them
export const PLACES = [, 'Sell', 'Shop', 'Read']
// kinds of props in read_surface_tick, by number
export const PROPS = ['is_bomb', 'is_explosion', 'is_bolt', 'is_chest', 'is_chest is_open', 'is_shot', 'is_ring', 'is_chill', 'is_heal', 'is_spit', 'is_lane']
// what a helper does, a sum of these: see read_surface_tick
export const WALKS = 1
export const GUARDS = 2
export const DASHES = 4
export const IS_DOWN = 8
export const IS_HIT = 16
export const IS_ANGRY = 32

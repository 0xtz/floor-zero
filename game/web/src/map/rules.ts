// numbers and bits that are the same in the Blood code
import type { Point } from '../types.ts'

// tile sizes in map/walk.blood
export const TILE = 48
export const TOWN_TILE = 24
// the furniture painted in the Guild is bigger than the town, so everyone in there is drawn bigger too. only the picture, not the feet
export const GUILD_GROWTH = 1.6
export const SWING_MS = 380
export const FALL_MS = 900
export const SAFE_MS = 600
export const MOVES: Record<string, Point | undefined> = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
}
// the player went to a button with Tab, so its focus ring is shown instead of the gold frame
export const IS_TABBED = 1024
// what scene_state in screens/map_numbers.blood returns
export const SCENE_PAUSED = 1
export const SCENE_AT_DOOR = 2
export const SCENE_SHOP = 3
// touch cannot walk, so blood then keeps the town buttons. any key press turns it off
export const IS_TOUCH = 32
// FOE_ states in dungeon/types.blood
export const WINDUP = 2
export const REST = 3
export const DYING = 4
export const EMERGE = 5
export const WINDUP_MS = 450
export const DYING_MS = 600
// a wall cracks, then the monster leaps out of it. same numbers as in dungeon/spawn.blood
export const CRACK_MS = 1000
export const LEAP_MS = 300
export const CRACK_AWAY = 85
// what number 9 of read_surface_tick says inside the Guild. number 7 is then what he stands at, see PLACES in map/guild.blood
export const IN_GUILD = 4
export const RECEPTION = 1
// what X does at each of them
export const PLACES = [, 'Sell', 'Shop', 'Read']
// behind them the plates of the helpers for hire: there the prompt says who it is
export const FIRST_PLATE = 4
export const HEADER = 25 // numbers in read_surface_tick before the first monster
// kinds of props in read_surface_tick, by number, and how many numbers each has
export const PROPS = ['is_bomb', 'is_explosion', 'is_bolt', 'is_chest', 'is_chest is_open', 'is_shot', 'is_ring', 'is_chill', 'is_heal']
export const SHOT = 5
export const HEAL = 8
export const PROP_OWNER_STEP = 100
export const PROP_SIZE = 5
export const HELPER_SIZE = 8 // numbers of each helper, behind the props
export const OFFER_SIZE = 5 // numbers of each helper for hire, only inside the Guild
// what a helper does, a sum of these: see read_surface_tick
export const WALKS = 1
export const GUARDS = 2
export const DASHES = 4
export const IS_DOWN = 8
export const IS_HIT = 16
export const IS_ANGRY = 32

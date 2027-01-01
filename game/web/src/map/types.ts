// who and what is on the map, and what the map asks the game
import type { Sheet } from '../../art/catalog.js'
import type { Beat } from './weapon_trail.ts'
import type { Point } from '../types.ts'

export interface Body { scale: number; wide: number; tall: number; voice: number }
export type MonsterArt = { name: string } & Sheet & Body
export interface FoeView { el: HTMLElement; foe_shadow: HTMLElement; bar: HTMLElement; fill: HTMLElement; crack: HTMLElement; ring: HTMLElement; stars: HTMLElement; art?: MonsterArt }
export interface Person {
  root: HTMLElement
  shadow: HTMLElement
  el: HTMLElement
  slash: HTMLCanvasElement
  beat: Beat
  name: string
  sheet: Sheet | null | undefined
  action_sheet: Sheet | null | undefined
  painted: Sheet | null
  x: number
  y: number
  walked_px: number
  is_walking: boolean
  guard: HTMLElement
  rage: HTMLElement
  trail: HTMLElement
  dash_from: Point | null
  dash_seen: number
}
export interface Helper extends Person {
  bar: HTMLElement
  fill: HTMLElement
  name_el: HTMLElement
  down_badge: HTMLElement
  revive_ring: HTMLElement
  face: HTMLElement
  picture: HTMLElement
  face_fill: HTMLElement
}
export interface Offer extends Person { sign: HTMLElement; title: string }
export interface Pose { facing: number; height?: number; swing_ms?: number; is_power?: boolean; safe_ms?: number; fall_ms?: number; dash?: number }
export interface Room { cols: number; tiles: string }
// a friend in a party: what the numbers of read_surface_tick do not say
export interface HelperOverlay { is_down: boolean; is_lost: boolean; fall_left_ms: number; revive_part: number; hide_hp?: boolean }
export interface PartyOverlays { helpers: HelperOverlay[]; stairs_wait_text: string }
// the calls into blood, made by window.ts
export interface MapGame {
  room: () => Room
  hero: () => string
  look: (i: number) => string
  look_name: (i: number) => string
  monsters: () => string[]
  map: () => string
  friend_names?: () => string[]
  is_party?: () => boolean
  party_overlays?: () => PartyOverlays | null
  at_gate?: () => boolean
  prompt_text?: () => string
  // the numbers of read_surface_tick
  tick: (dx: number, dy: number, actions: number, ms: number) => number[]
  walk_to: (x: number, y: number) => void
  sync?: () => unknown
}

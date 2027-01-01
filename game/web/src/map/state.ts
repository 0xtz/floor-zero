// what the map remembers from one frame to the next
import type { Heard } from '../sound.ts'
import { new_follow, new_shake } from './camera.ts'
import type { FoeFeel } from './hit_feel.ts'
import type { FoeView, MapGame, MonsterArt } from './types.ts'

// pressed or tapped since the last frame
export const input = {
  is_touch: matchMedia('(hover: none) and (pointer: coarse)').matches,
  // a tap shorter than one frame still counts
  tapped: 0,
  is_tabbed: false,
}
export const reduced_motion = matchMedia('(prefers-reduced-motion: reduce)')

export const held = new Set<string>()
export const tapped_moves = new Set<string>()

// what was drawn last
export const last_drawn = {
  scene: 0,
  floor: -1,
  is_in_guild: false,
  // how much bigger people are drawn in this room
  growth: 1,
  drawn_at: 0,
  is_guild_loaded: false,
  fronts: [] as HTMLElement[],
  last_ui_rev: -1,
  monsters: [] as MonsterArt[],
  // the last frame, to hear what changed since
  heard: null as Heard | null,
}

// the game, the box it is drawn in, and the time
export const screen = {
  // game time in ms, so nothing moves while paused
  clock: 0,
  // both are there before the first draw, see update_map and build_room
  game: null! as MapGame,
  size: null! as { width: number; height: number },
  box_width: 0,
  box_height: 0,
  frame: 0,
  last_ms: 0,
  hidden_at: -Infinity,
}
export let foes: FoeView[] = []
export const stones: HTMLElement[] = []
export const props: HTMLElement[] = []

// how the last hits and the walking are shown, see hit_feel.ts and camera.ts
export const feel = {
  foes: [] as FoeFeel[],
  // the hero's swing, held for a moment. held_at is how far into the swing he was
  hero: { at: -Infinity, ms: 0, held_at: 0 },
  camera: new_follow(),
  shake: new_shake(),
}

// what Mumble does
export const talk = {
  // how long Mumble still waves and talks, and what the hero stood at a frame ago
  wave_ms: 0,
  talk_ms: 0,
  old_place: 0,
}

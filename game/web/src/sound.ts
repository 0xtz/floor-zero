// which sound plays when, and getting its samples. sounds and music are made in Blood (game/sound):
// no audio files. listen to them on /game/sounds.html. audio.ts plays them, this file runs without a browser too
import {
  FOE_AIM, FOE_CHARGE, FOE_DYING, FOE_EMERGE, FOE_REST, FOE_SLAM, FOE_SLAMMED, FOE_STUNNED, FOE_SWOOP, FOE_WINDUP, MUSIC_BOSS, MUSIC_DUNGEON, MUSIC_MOST_MS, MUSIC_TOWN,
  SOUND_MOST_MS, SOUND_STEP, SOUND_JUMP, SOUND_LAND, SOUND_SWING, SOUND_HIT, SOUND_POWER_READY,
  SOUND_POWER_STRIKE, SOUND_HURT, SOUND_FALL, SOUND_MONSTER_WINDUP, SOUND_MONSTER_ATTACK, SOUND_MONSTER_FALL,
  SOUND_WALL_CRACK, SOUND_CLANK, SOUND_EXPLOSION, SOUND_STONE_PICKUP, SOUND_CHEST_OPEN, SOUND_STAIRS_OPEN,
  SOUND_RUSH_HORN, SOUND_DASH, SOUND_BOLT, SOUND_HEAL, SOUND_GUARD, SOUND_RAGE, SOUND_CHILL, SOUND_SHOT,
  SOUND_RING, SOUND_SLAM,
} from '../../../site/src/shared/blood_numbers.ts'
import type { GameExports } from '../../../site/src/shared/game_exports.ts'

// name of a sound: its number in game/sound/catalog.blood
export const SOUNDS = {
  step: SOUND_STEP,
  jump: SOUND_JUMP,
  land: SOUND_LAND,
  swing: SOUND_SWING,
  hit: SOUND_HIT,
  power_ready: SOUND_POWER_READY,
  power_strike: SOUND_POWER_STRIKE,
  hurt: SOUND_HURT,
  fall: SOUND_FALL,
  monster_windup: SOUND_MONSTER_WINDUP,
  monster_attack: SOUND_MONSTER_ATTACK,
  monster_fall: SOUND_MONSTER_FALL,
  wall_crack: SOUND_WALL_CRACK,
  clank: SOUND_CLANK,
  explosion: SOUND_EXPLOSION,
  stone_pickup: SOUND_STONE_PICKUP,
  chest_open: SOUND_CHEST_OPEN,
  stairs_open: SOUND_STAIRS_OPEN,
  rush_horn: SOUND_RUSH_HORN,
  dash: SOUND_DASH,
  bolt: SOUND_BOLT,
  heal: SOUND_HEAL,
  guard: SOUND_GUARD,
  rage: SOUND_RAGE,
  chill: SOUND_CHILL,
  shot: SOUND_SHOT,
  ring: SOUND_RING,
  slam: SOUND_SLAM,
}
export type SoundName = keyof typeof SOUNDS
export const MUSIC = { town: MUSIC_TOWN, dungeon: MUSIC_DUNGEON, boss: MUSIC_BOSS }
export type SongName = keyof typeof MUSIC

// lends Blood `cap` samples of memory, and copies out what it wrote there
function take(e: GameExports, cap: number, write: (ptr: number) => number) {
  const ptr = e.blood_alloc(cap * 4, 16) >>> 0
  if (!ptr) throw Error('sound: no memory')
  try {
    const count = write(ptr)
    // a new view: the memory may have grown meanwhile
    return new Float32Array(e.memory.buffer, ptr, count).slice()
  } finally {
    e.blood_free(ptr, cap * 4)
  }
}

// one kind of a sound, -1 to 1. empty when there is no such number or kind
export function make_sound(e: GameExports, number: number, kind: number, rate: number) {
  const cap = Math.ceil(SOUND_MOST_MS / 1000 * rate)
  return take(e, cap, ptr => e.read_surface_sound(number, kind, rate, ptr, cap))
}

// one loop of a music
export function make_music(e: GameExports, number: number, rate: number) {
  const cap = Math.ceil(MUSIC_MOST_MS / 1000 * rate)
  return take(e, cap, ptr => e.read_surface_music(number, rate, ptr, cap))
}

// what happened between two frames, as names of SOUNDS. a frame is
// { floor, height, swing_ms, is_power, safe_ms, fall_ms, power_part, stones, explosions, bolts, glows, chests, foes: [{ state, state_ms, hp, is_blocked }] }
// optional fields for distinct sounds: dash, stairs_state, heals, chills, shots, rings, is_guard, is_rage
// the states of a foe are FOE_ in dungeon/types.blood
export interface Heard {
  floor: number
  height: number
  swing_ms: number
  is_power: number
  safe_ms: number
  fall_ms: number
  power_part: number
  stones: number
  explosions: number
  bolts: number
  glows?: number
  chests: number
  foes: { state: number; state_ms: number; hp: number; is_blocked?: boolean; voice?: number }[]
  dash?: number
  stairs_state?: number
  rush_state?: number
  heals?: number
  chills?: number
  shots?: number
  rings?: number
  is_guard?: boolean
  is_rage?: boolean
}
export function find_sounds(old: Heard | null, now: Heard) {
  // each with the voice of its monster
  const names = new Map<SoundName, number>()
  const add = (name: SoundName, voice = 0) => names.set(name, voice)
  // another room, nothing in it can be compared
  if (!old || old.floor !== now.floor) return names
  if (old.height === 0 && now.height > 0) add('jump')
  if (old.height > 0 && now.height === 0) add('land')
  if ((now.dash ?? 0) > 0 && (old.dash ?? 0) === 0) add('dash')
  if (now.stairs_state === 2 && old.stairs_state !== 2) add('stairs_open')
  if ((now.rush_state ?? 0) === 1 && (old.rush_state ?? 0) === 0) add('rush_horn')
  if (now.swing_ms < old.swing_ms) add(now.is_power ? 'power_strike' : 'swing')
  if (old.power_part > 0 && old.power_part < 1 && now.power_part === 1) add('power_ready')
  if (now.fall_ms > 0 && old.fall_ms === 0) add('fall')
  else if (now.safe_ms > old.safe_ms) add('hurt')
  if (now.explosions > old.explosions) add('explosion')
  if (now.bolts > old.bolts) add('bolt')
  if ((now.shots ?? 0) > (old.shots ?? 0)) add('shot')
  if ((now.rings ?? 0) > (old.rings ?? 0)) add('ring')
  if (now.heals !== undefined || now.chills !== undefined || now.is_guard !== undefined || now.is_rage !== undefined) {
    if ((now.heals ?? 0) > (old.heals ?? 0)) add('heal')
    if ((now.chills ?? 0) > (old.chills ?? 0)) add('chill')
    if (now.is_guard && !old.is_guard) add('guard')
    if (now.is_rage && !old.is_rage) add('rage')
  } else if (now.glows! > old.glows!) {
    // backwards compatible with callers that only pass combined glows
    add('power_ready')
  }
  if (now.stones < old.stones) add('stone_pickup')
  if (now.chests > old.chests) add('chest_open')
  // dead foes leave the list and new ones join at its end, so the others keep their order
  let i = 0
  for (const was of old.foes) {
    const foe = now.foes[i]
    if (was.state === FOE_DYING && !(foe?.state === FOE_DYING && foe.state_ms >= was.state_ms)) continue
    i++
    if (!foe) break
    if (foe.hp < was.hp) add(foe.is_blocked ? 'clank' : 'hit')
    if (foe.state === was.state) continue
    if (foe.state === FOE_WINDUP || foe.state === FOE_SLAM || foe.state === FOE_AIM) add('monster_windup', foe.voice)
    // a swoop or a charge sounds as it starts, not again as it ends
    if (foe.state === FOE_SWOOP || foe.state === FOE_CHARGE || foe.state === FOE_REST && was.state !== FOE_SWOOP && was.state !== FOE_CHARGE) add('monster_attack', foe.voice)
    if (foe.state === FOE_SLAMMED && was.state === FOE_SLAM || foe.state === FOE_STUNNED) add('slam')
    if (foe.state === FOE_DYING) add('monster_fall', foe.voice)
  }
  if (now.foes.slice(i).some(foe => foe.state === FOE_EMERGE)) add('wall_crack')
  return names
}

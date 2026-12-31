// for the tests that play the real game: luck that can be repeated, the keys by name, and an open game
import assert from 'node:assert/strict'
import {
  HOLDS_BOLT, HOLDS_JUMP, HOLDS_POWER, HOLDS_SECOND_SKILL, HOLDS_SKILL, HOLDS_SWING, TAPS_BIG_POTION,
  TAPS_BLUE_POTION, TAPS_BOMB, TAPS_ESCAPE, TAPS_POTION, TAPS_SCROLL, TAPS_USE,
} from '../../../site/src/shared/blood_numbers.ts'
import { ROOM_CAP, type GameExports } from '../../../site/src/shared/game_exports.ts'

export const KEY = {
  swing: HOLDS_SWING, power: HOLDS_POWER, jump: HOLDS_JUMP, potion: TAPS_POTION, big_potion: TAPS_BIG_POTION, bomb: TAPS_BOMB,
  bolt: HOLDS_BOLT, blue_potion: TAPS_BLUE_POTION, scroll: TAPS_SCROLL, use: TAPS_USE, escape: TAPS_ESCAPE,
  v: HOLDS_SKILL, z: HOLDS_SECOND_SKILL,
}
// room for the answer of one tick
export const OUT_WORDS = 1024

export type Random = ReturnType<typeof make_random>
export function make_random(seed: number) {
  let a = seed * 0x9e3779b1 >>> 0
  const next = () => {
    a = a + 0x6d2b79f5 >>> 0
    let t = Math.imul(a ^ a >>> 15, a | 1)
    t ^= t + Math.imul(t ^ t >>> 7, t | 61)
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
  return { below: (n: number) => Math.floor(next() * n), chance: (part: number) => next() < part }
}

export function open_exports(module: WebAssembly.Module) {
  const { exports: e } = new WebAssembly.Instance(module, {}) as unknown as { exports: GameExports }
  e.__wasm_call_ctors?.()
  return e
}

// a window of the game, and one buffer for all its questions and answers
export function open_window(module: WebAssembly.Module) {
  const e = open_exports(module)
  const handle = e.open_surface(1280, 720, 1)
  const ptr = e.blood_alloc(ROOM_CAP, 16) >>> 0
  const write = (words: number[]) => new Uint32Array(e.memory.buffer, ptr, words.length).set(words)
  function load(words: number[], look: number) {
    write(words)
    assert(e.read_surface_load(handle, ptr, words.length), 'the save was refused')
    write([look, 0, 1, 60, 40, 0])
    assert(e.read_surface_settings_load(handle, ptr, 6), 'the look was refused')
  }
  return { e, handle, ptr, load }
}

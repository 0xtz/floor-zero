// the save of the hero between the game and this browser. blood checks the numbers on load,
// and the game still runs unsaved when storage is blocked. a refused save is kept, see open_save_slot
import { SAVE_CAP } from '../../../../site/src/shared/game_exports.ts'
import { open_save_slot } from '../save/save_slot.ts'
import type { Words } from '../save/types.ts'
import type { OpenGame } from './open_game.ts'

export function open_hero_save({ e, handle, save_ptr, guard, is_dead }: OpenGame) {
  let last_save = ''
  let loaded_words: Words | null = null

  function read_words() {
    const n = e.read_surface_save(handle, save_ptr, SAVE_CAP) >>> 0
    if (!n) return null
    return [...new Uint32Array(e.memory.buffer, save_ptr, n)]
  }
  function is_valid(words: unknown): words is Words {
    if (!Array.isArray(words) || words.length === 0 || words.length > SAVE_CAP) return false
    return words.every(w => typeof w === 'number' && Number.isInteger(w) && w >= 0 && w <= 0xffffffff)
  }
  function load(words: Words) {
    if (is_dead() || !is_valid(words)) return false
    new Uint32Array(e.memory.buffer, save_ptr, words.length).set(words)
    return !!guard(() => e.read_surface_load(handle, save_ptr, words.length))
  }
  function keep(words: Words, text: string) {
    loaded_words = words
    last_save = text
    slot.write(text)
  }

  const slot = open_save_slot({ load })
  loaded_words = slot.start()
  const first = read_words()
  if (first) last_save = JSON.stringify(first)

  return {
    get_words: () => loaded_words ?? read_words(),
    // another hero, false when the game refused him
    apply(words: Words) {
      if (!load(words)) return false
      const saved = read_words()
      if (saved) keep(saved, JSON.stringify(saved))
      return true
    },
    // keeps the hero as he is now, and gives his numbers when something is new
    save_if_new() {
      const words = read_words()
      if (!words) return null
      const text = JSON.stringify(words)
      if (text === last_save) return null
      keep(words, text)
      return words
    },
  }
}

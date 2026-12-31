// the hero in this browser, and the kept ones the game could not load
import { is_fresh_hero, is_hero_text, parse_words, words_equal } from './hero_words.ts'
import { clear_marker, open_storage, read_marker, write_marker } from './marker.ts'
import type { Kept, Marker, SaveStorage, Words } from './types.ts'

export const SAVE_KEY = 'floor_zero_save'
export const KEPT_KEY = 'floor_zero_save_kept'

// before writing: is there a hero in the browser that this tab did not load or write,
// while it has only a new one itself?
export function must_keep(stored_text: string | null, known_text: string | null) {
  return stored_text !== known_text && is_hero_text(stored_text) && !is_hero_text(known_text)
}

// a kept hero of one account must not end up in another one
export function may_come_back(kept: Kept, current_words: Words | null, marker: Marker | null) {
  const owner = kept?.marker?.user_id
  return is_fresh_hero(current_words) && Array.isArray(kept?.words)
    && (!owner || !marker || marker.user_id === owner)
}

function read_kept(storage: SaveStorage): Kept[] {
  const text = storage.getItem(KEPT_KEY)
  try {
    const list: unknown = JSON.parse(text!)
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

// the hero in this browser. load(words) puts them into the game, false = refused.
// KEPT_KEY is a list of { words, marker }: going back twice can leave two heroes
export function open_save_slot({ storage = open_storage(), load }: { storage?: SaveStorage | null; load: (words: Words) => boolean }) {
  // what this tab last loaded or wrote
  let known_text: string | null = null

  // throws when the browser cannot store it, then nothing may be written over the hero
  function keep_stored() {
    const text = storage!.getItem(SAVE_KEY)
    if (!must_keep(text, known_text)) return
    const words = parse_words(text)
    const list = read_kept(storage!)
    if (!list.some(kept => words_equal(kept?.words, words))) {
      storage!.setItem(KEPT_KEY, JSON.stringify([...list, { words, marker: read_marker(storage) }]))
    }
    // the next hero here is another one: he must not count as the newer save of that account
    clear_marker(storage)
    storage!.removeItem(SAVE_KEY)
  }

  function bring_back(current_words: Words | null) {
    const list = read_kept(storage!)
    const marker = read_marker(storage)
    const kept = list.findLast(kept => may_come_back(kept, current_words, marker) && load(kept.words))
    if (!kept) return null
    try {
      if (kept.marker) write_marker(storage, kept.marker)
      else clear_marker(storage)
      const text = JSON.stringify(kept.words)
      storage!.setItem(SAVE_KEY, text)
      known_text = text
      const rest = list.filter(other => other !== kept)
      if (rest.length) storage!.setItem(KEPT_KEY, JSON.stringify(rest))
      else storage!.removeItem(KEPT_KEY)
    } catch (error) {
      // he plays on, the copy stays
      console.error('save:bring_back', error)
    }
    return kept.words
  }

  // the loaded words, or null for a new hero
  function start() {
    if (!storage) return null
    let words: Words | null = null
    try {
      const text = storage.getItem(SAVE_KEY)
      words = parse_words(text)
      if (words && load(words)) known_text = text
      else words = null
      keep_stored()
      return bring_back(words) ?? words
    } catch (error) {
      // a hero who could not be kept stays where he is, so nobody else comes back over him
      console.error('save:start', error)
      return words
    }
  }

  function write(text: string) {
    try {
      keep_stored()
      storage!.setItem(SAVE_KEY, text)
      known_text = text
    } catch {
      // storage may be blocked or full
    }
  }

  return { start, write }
}

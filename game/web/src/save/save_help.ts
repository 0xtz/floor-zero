// for the tests of saves: heroes, storage, timers and answers
import assert from 'node:assert/strict'
import { KEPT_KEY, SAVE_KEY, open_save_slot } from './save_slot.ts'
import type { Kept, Marker, SaveStorage, Words } from './types.ts'
import { write_marker } from './marker.ts'

type SaveOptions = { level?: number; xp?: number; gold?: number; floor?: number; best_floor?: number; item0?: number }

export function make_save({ level = 0, xp = 0, gold = 0, floor = 1, best_floor = 0, item0 = 0 }: SaveOptions = {}): Words {
  const words = new Array(50).fill(0)
  words[0] = 1
  words[1] = level
  words[2] = 20
  words[3] = xp
  words[5] = 1
  words[6] = floor
  words[17] = gold
  words[18] = item0
  words[43] = best_floor
  return words
}

export function make_storage(): SaveStorage {
  const map = new Map<string, string>()
  return {
    getItem: key => (map.has(key) ? map.get(key)! : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: key => map.delete(key),
  }
}

export function make_timers() {
  let next_id = 1
  const pending: { id: number; fn: () => void; ms: number }[] = []
  return {
    set_timeout(fn: () => void, ms: number) {
      const id = next_id++
      pending.push({ id, fn, ms })
      return id
    },
    clear_timeout(id: unknown) {
      const idx = pending.findIndex(t => t.id === id)
      if (idx >= 0) pending.splice(idx, 1)
    },
    pending,
    run_next() {
      const next = pending.shift()
      assert.ok(next, 'expected a scheduled timer')
      next.fn()
      return next.ms
    },
  }
}

export function json_res(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }
}

export const flush_microtasks = () => new Promise(resolve => setImmediate(resolve))

// the rest is about the hero in the browser. a game that knows some save lengths,
// and starts() like window.ts: the words of the hero who is then played
export const silently = <T>(fn: () => T) => {
  const log = console.error
  console.error = () => {}
  try { return fn() } finally { console.error = log }
}
export const KNOWS_50 = (words: Words) => words.length <= 50
export const KNOWS_70 = (words: Words) => words.length <= 70
export const make_70 = (options: SaveOptions) => [...make_save(options), ...new Array(19).fill(0), 7]
export const stored = (storage: SaveStorage, key: string) => JSON.parse(storage.getItem(key)!)
export const kept_words = (storage: SaveStorage) => ((stored(storage, KEPT_KEY) ?? []) as Kept[]).map(kept => kept.words)
export function start_game(storage: SaveStorage | null, load: (words: Words) => boolean) {
  const slot = open_save_slot({ storage, load })
  return { hero: slot.start(), write: (words: Words) => slot.write(JSON.stringify(words)) }
}
export function storage_with(words: Words, marker: Marker | null = null) {
  const storage = make_storage()
  storage.setItem(SAVE_KEY, JSON.stringify(words))
  if (marker) write_marker(storage, marker)
  return storage
}

// reads the numbers of a saved hero
import type { Words } from './types.ts'

export function words_equal(a: unknown, b: unknown) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false
  }
  return true
}

// only says which helpers wait in the Guild. every hero gets it on his first visit
const OFFER_WORD = 50

// a brand new hero: level 0, no xp, stones, gold, items or play counters
export function is_fresh_hero(words: Words | null) {
  if (!Array.isArray(words) || words.length < 13) return true
  if ((words[1] ?? 0) !== 0) return false
  if ((words[3] ?? 0) !== 0 || (words[4] ?? 0) !== 0) return false
  if ((words[6] ?? 1) > 1) return false
  for (let i = 9; i <= 17 && i < words.length; i++) {
    if ((words[i] ?? 0) !== 0) return false
  }
  for (let i = 18; i < words.length; i++) {
    if (i !== OFFER_WORD && (words[i] ?? 0) !== 0) return false
  }
  return true
}

export function hero_summary(words: Words | null) {
  return {
    level: words?.[1] ?? 0,
    gold: words?.[17] ?? 0,
  }
}

// a save this version may not know: any list of whole numbers, else null
export function parse_words(text: string | null): Words | null {
  try {
    const words: unknown = JSON.parse(text!)
    if (!Array.isArray(words) || words.length < 13) return null
    return words.every(w => Number.isInteger(w) && w >= 0 && w <= 0xffffffff) ? words : null
  } catch {
    return null
  }
}

export function is_hero_text(text: string | null) {
  const words = parse_words(text)
  return words !== null && !is_fresh_hero(words)
}

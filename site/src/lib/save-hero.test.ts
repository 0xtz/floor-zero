import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { is_valid_save_length, parse_save_words, read_save_stats } from './save-hero'
import { format_tenths, TITLE_NAMES, title_name_for } from './titles'

function make_65(overrides: Record<number, number> = {}): number[] {
  const words = new Array<number>(65).fill(0)
  words[0] = 1
  words[1] = 5
  words[2] = 45
  words[5] = 1
  words[6] = 1
  words[43] = 10
  for (const [k, v] of Object.entries(overrides)) {
    words[Number(k)] = v
  }
  return words
}

describe('titles and floor records save validation', () => {
  test('accepts 65-word save and reads title and floor 10 time', () => {
    assert.equal(is_valid_save_length(65), true)
    assert.equal(is_valid_save_length(53), true)
    assert.equal(is_valid_save_length(50), true)

    const words = make_65({ 53: 0b100001, 54: 6, 55: 120, 64: 2450 })
    const parsed = parse_save_words(words)
    assert.notEqual(parsed, null)
    const stats = read_save_stats(parsed!)
    assert.equal(stats.chosen_title, 6)
    assert.equal(stats.best_floor10_tenths, 2450)
  })

  test('refuses unknown title bits, unowned chosen title, safe floor time, uncleared floor time, and sub-5s time', () => {
    assert.equal(parse_save_words(make_65({ 53: 4096 })), null)
    // a title that is new on this trip is no title he has: it cannot be chosen by that bit alone
    assert.notEqual(parse_save_words(make_65({ 53: 0b100000100000, 54: 6 })), null)
    assert.equal(parse_save_words(make_65({ 53: 0b100000000000, 54: 6 })), null)
    assert.equal(parse_save_words(make_65({ 53: 0b000001, 54: 2 })), null)
    assert.equal(parse_save_words(make_65({ 53: 0b000001, 54: 7 })), null)
    // floor 6 (word 60) is safe and must be 0
    assert.equal(parse_save_words(make_65({ 60: 100 })), null)
    // floor 5 (word 59) when best_floor is 4
    assert.equal(parse_save_words(make_65({ 43: 4, 59: 100 })), null)
    // under 5.0 s (50 tenths)
    assert.equal(parse_save_words(make_65({ 55: 49 })), null)
    // exactly 5.0 s is valid
    assert.notEqual(parse_save_words(make_65({ 55: 50 })), null)
  })

  test('older saves still parse with no title or floor 10 time', () => {
    const old53 = make_65().slice(0, 53)
    const parsed53 = parse_save_words(old53)
    assert.notEqual(parsed53, null)
    assert.equal(read_save_stats(parsed53!).chosen_title, null)
    assert.equal(read_save_stats(parsed53!).best_floor10_tenths, null)

    const old50 = make_65().slice(0, 50)
    assert.notEqual(parse_save_words(old50), null)
  })

  test('title_name_for uses fixed list only', () => {
    assert.equal(TITLE_NAMES.length, 6)
    assert.equal(title_name_for(1), 'Slime Sweeper')
    assert.equal(title_name_for(6), 'Deep Walker')
    assert.equal(title_name_for(0), null)
    assert.equal(title_name_for(7), null)
    assert.equal(title_name_for(null), null)
  })

  test('format_tenths formats times clearly', () => {
    assert.equal(format_tenths(0), '—')
    assert.equal(format_tenths(null), '—')
    assert.equal(format_tenths(50), '5.0s')
    assert.equal(format_tenths(599), '59.9s')
    assert.equal(format_tenths(600), '1:00.0')
    assert.equal(format_tenths(3605), '6:00.5')
  })
})

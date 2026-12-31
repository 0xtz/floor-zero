// checks a saved hero, reads his numbers, and writes him to the database
import type { PartyHero } from '../rooms/lobby'
import { get_db_pool } from './db'
import {
  PARTY_COL_RETRY_MS, ensure_party_col, ensure_party_saved_col, global_for_party, has_database_url,
  is_older_than_party, is_undefined_column,
} from './party-lock'
import { MIN_RECORD_TENTHS, TITLE_NAMES, title_name_for } from './titles'

export { MIN_RECORD_TENTHS, TITLE_NAMES, title_name_for }

export interface HeroStatsRow {
  user_id: string
  hero_name: string
  avatar_id: string
  level: number
  deepest_floor: number
  gold: number
  xp: number
  skills: string[]
  save_words: number[] | null
  updated_at: string
  chosen_title?: number | null
  best_floor10_tenths?: number | null
}

// 6 bits for the titles, 6 for which of them are new on this trip
const ALL_TITLE_BITS = 4095
const SAFE_FLOOR = 6

const MAX_SAVE_WORD = 1_000_000
const MAX_LEVEL = 1000
const MAX_FLOOR = 10
const HISTORY_ROWS = 20

function title_cols_state() {
  global_for_party.__floor_zero_title_cols ??= { ok: null, retry_at: 0, warned: false }
  return global_for_party.__floor_zero_title_cols
}

export function mark_title_cols_missing(): void {
  const state = title_cols_state()
  state.ok = false
  state.retry_at = Date.now() + PARTY_COL_RETRY_MS
  if (!state.warned) {
    state.warned = true
    console.warn('db:title_cols', 'hero_stats.chosen_title / best_floor10_tenths are missing; skipping title columns')
  }
}

// checks once whether hero_stats.chosen_title and best_floor10_tenths exist so the site works before they are added
export async function ensure_title_cols(): Promise<boolean> {
  if (!has_database_url()) return false
  const state = title_cols_state()
  if (state.ok === true) return true
  if (state.ok === false && Date.now() < state.retry_at) return false
  try {
    await get_db_pool().query('SELECT chosen_title, best_floor10_tenths FROM hero_stats LIMIT 0')
    state.ok = true
    return true
  } catch (error) {
    if (is_undefined_column(error)) {
      mark_title_cols_missing()
      return false
    }
    throw error
  }
}

// save lengths the game accepts
export function is_valid_save_length(length: number): boolean {
  return length === 13 || length === 15 || (length >= 18 && length <= 35) || length === 43 || length === 44 || length === 50 || length === 53 || length === 65
}

export function parse_save_words(value: unknown): number[] | null {
  if (!Array.isArray(value) || !is_valid_save_length(value.length)) {
    return null
  }
  const cleaned: number[] = []
  for (const item of value) {
    if (typeof item !== 'number' || !Number.isInteger(item)) {
      return null
    }
    if (item < 0 || item > MAX_SAVE_WORD) {
      return null
    }
    cleaned.push(item)
  }
  if (cleaned[0] !== 1) {
    return null
  }
  if (cleaned[1] > MAX_LEVEL) {
    return null
  }
  if (cleaned[6] < 1 || cleaned[6] > MAX_FLOOR) {
    return null
  }
  if (cleaned.length >= 44 && cleaned[43] > MAX_FLOOR) {
    return null
  }
  if (cleaned.length >= 65) {
    const title_bits = cleaned[53]
    const chosen_title = cleaned[54]
    if (title_bits > ALL_TITLE_BITS) {
      return null
    }
    if (chosen_title !== 0 && (chosen_title < 1 || chosen_title > TITLE_NAMES.length || (title_bits & (1 << (chosen_title - 1))) === 0)) {
      return null
    }
    const best_floor = cleaned[43]
    for (let i = 0; i < MAX_FLOOR; i += 1) {
      const floor_num = i + 1
      const t = cleaned[55 + i]
      if (t === 0) continue
      if (floor_num === SAFE_FLOOR || floor_num > best_floor || t < MIN_RECORD_TENTHS) {
        return null
      }
    }
  }
  return cleaned
}

// board numbers come only from the save, never from the body
export function read_save_stats(words: readonly number[]): {
  level: number
  xp: number
  gold: number
  skills: string[]
  deepest_floor: number
  chosen_title: number | null
  best_floor10_tenths: number | null
} {
  const skills: string[] = []
  if (words[9] >= 30) {
    skills.push('Tough Skin')
  }
  if (words[10] >= 10) {
    skills.push('Power Strike')
  }
  if (words[11] >= 3) {
    skills.push('Quick Feet')
  }

  // deepest floor cleared: word 43, or worked out for older saves
  const deepest_floor =
    words.length >= 44 ? words[43] : words[12] === 1 ? 5 : words[6] - 1

  const chosen_title = words.length >= 65 && words[54] >= 1 && words[54] <= TITLE_NAMES.length
    ? words[54]
    : null
  const best_floor10_tenths = words.length >= 65 && words[64] >= MIN_RECORD_TENTHS
    ? words[64]
    : null

  return {
    level: words[1],
    xp: words[3],
    gold: words[17] ?? 0,
    skills,
    deepest_floor,
    chosen_title,
    best_floor10_tenths,
  }
}

// a lost connection already fails the query. without a listener it would also stop the server
function ignore_error(): void {}

// saves the hero, and first puts the one he replaces into the history: all of it or nothing.
// null = not saved: this save began with the hero from before a party trip (never for the party itself)
export async function write_hero(
  user_id: string,
  save_words: number[],
  values: unknown[],
  options: {
    // from the party server, or else what the browser says its hero is based on
    from: 'party' | { based_on: unknown }
    clear_party_lock?: boolean
    keep_party_lock?: boolean
    chosen_title?: number | null
    best_floor10_tenths?: number | null
  },
): Promise<HeroStatsRow | null> {
  const use_party_col = Boolean(options.clear_party_lock || options.keep_party_lock)
    && await ensure_party_col().catch(() => false)
  const use_saved_col = await ensure_party_saved_col()
  const use_title_cols = await ensure_title_cols().catch(() => false)
  const query_values = [...values]
  let insert_col = use_party_col ? ', in_party_since' : ''
  let insert_val = use_party_col ? (options.keep_party_lock ? ', NOW()' : ', NULL') : ''
  let update_col = use_party_col ? (options.keep_party_lock ? ',\n         in_party_since = NOW()' : ',\n         in_party_since = NULL') : ''
  if (use_saved_col && options.from === 'party') {
    // the same NOW() as updated_at, so who loads this hero may save him
    insert_col += ', party_saved_at'
    insert_val += ', NOW()'
    update_col += ',\n         party_saved_at = NOW()'
  }
  if (use_title_cols) {
    const title_param = query_values.length + 1
    const time_param = query_values.length + 2
    query_values.push(options.chosen_title ?? null, options.best_floor10_tenths ?? null)
    insert_col += ', chosen_title, best_floor10_tenths'
    insert_val += `, $${title_param}, $${time_param}`
    update_col += `,\n         chosen_title = EXCLUDED.chosen_title,\n         best_floor10_tenths = CASE WHEN hero_stats.best_floor10_tenths IS NULL THEN EXCLUDED.best_floor10_tenths WHEN EXCLUDED.best_floor10_tenths IS NULL THEN hero_stats.best_floor10_tenths ELSE LEAST(hero_stats.best_floor10_tenths, EXCLUDED.best_floor10_tenths) END`
  }
  const return_title_cols = use_title_cols ? ', chosen_title, best_floor10_tenths' : ''

  const client = await get_db_pool().connect()
  client.on('error', ignore_error)
  let is_done = false
  try {
    await client.query('BEGIN')
    // saves of one hero wait for each other, also when he has no row yet
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [user_id])
    if (use_saved_col && options.from !== 'party') {
      // looked at behind the lock, so no party save can come in between
      const saved = await client.query<{ party_saved_at: string | null }>(
        'SELECT party_saved_at::text FROM hero_stats WHERE user_id = $1',
        [user_id],
      )
      if (is_older_than_party(saved.rows[0]?.party_saved_at, options.from.based_on)) {
        await client.query('ROLLBACK')
        is_done = true
        return null
      }
    }
    const kept = await client.query(
      `INSERT INTO hero_save_history (user_id, replaced_hour, saved_at, save_words)
       SELECT user_id, date_trunc('hour', NOW(), 'UTC'), updated_at, save_words
       FROM hero_stats
       WHERE user_id = $1 AND save_words IS NOT NULL AND save_words <> $2::int[]
       ON CONFLICT DO NOTHING`,
      [user_id, save_words],
    )
    if (kept.rowCount) {
      await client.query(
        `DELETE FROM hero_save_history
         WHERE user_id = $1 AND replaced_hour NOT IN (
           SELECT replaced_hour FROM hero_save_history
           WHERE user_id = $1 ORDER BY replaced_hour DESC LIMIT $2
         )`,
        [user_id, HISTORY_ROWS],
      )
    }
    const result = await client.query<HeroStatsRow>(
      `INSERT INTO hero_stats (user_id, hero_name, avatar_id, level, deepest_floor, gold, xp, skills, save_words, updated_at${insert_col})
       VALUES ($1, $2, COALESCE($3, 'explorer'), $4, $5, $6, $7, $8, $9, NOW()${insert_val})
       ON CONFLICT (user_id) DO UPDATE SET
         hero_name = EXCLUDED.hero_name,
         avatar_id = COALESCE($3, hero_stats.avatar_id),
         level = EXCLUDED.level,
         deepest_floor = GREATEST(hero_stats.deepest_floor, EXCLUDED.deepest_floor),
         gold = EXCLUDED.gold,
         xp = EXCLUDED.xp,
         skills = EXCLUDED.skills,
         save_words = EXCLUDED.save_words,
         updated_at = NOW()${update_col}
       RETURNING user_id, hero_name, avatar_id, level, deepest_floor, gold, xp, skills, save_words, updated_at::text${return_title_cols}`,
      query_values,
    )
    await client.query('COMMIT')
    is_done = true
    return result.rows[0]
  } finally {
    client.off('error', ignore_error)
    // closing a failed connection also undoes the transaction
    client.release(!is_done)
  }
}

// the hero as the party server needs him. null when there is no such account
export async function load_party_hero(user_id: string): Promise<PartyHero | null> {
  const result = await get_db_pool().query<{
    name: string | null
    avatar_id: string | null
    level: number | null
    deepest_floor: number | null
    save_words: number[] | null
  }>(
    `SELECT u.name, h.avatar_id, h.level, h.deepest_floor, h.save_words
     FROM "user" u LEFT JOIN hero_stats h ON h.user_id = u.id
     WHERE u.id = $1`,
    [user_id],
  )
  const row = result.rows[0]
  if (!row) return null
  // no hero_stats row yet: a new hero who was never saved
  return {
    name: row.name?.trim() || 'Adventurer',
    avatar_id: row.avatar_id ?? '',
    level: row.level ?? 0,
    deepest_floor: row.deepest_floor ?? 0,
    save_words: row.save_words,
  }
}

// convenience helper used by the party server to persist a hero directly to Postgres
export async function save_hero_words(
  user_id: string,
  hero_name: string,
  raw_words: readonly number[],
  is_final = false,
): Promise<void> {
  const save_words = parse_save_words([...raw_words])
  if (!save_words) {
    // trying again would not help, and he could never save again
    console.error('party:save', `refused the save of ${user_id}`, JSON.stringify(raw_words))
    return
  }
  const { level, xp, gold, skills, deepest_floor, chosen_title, best_floor10_tenths } = read_save_stats(save_words)
  const clean_name = (hero_name.trim() || 'Adventurer').slice(0, 48)
  await write_hero(
    user_id,
    save_words,
    [
      user_id,
      clean_name,
      // the hero picked in the room is only for the room
      null,
      level,
      deepest_floor,
      gold,
      xp,
      skills,
      save_words,
    ],
    { from: 'party', clear_party_lock: is_final, keep_party_lock: !is_final, chosen_title, best_floor10_tenths },
  )
}

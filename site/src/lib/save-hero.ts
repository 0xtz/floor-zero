import { get_db_pool } from './db'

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
}

const MAX_SAVE_WORD = 1_000_000
const MAX_LEVEL = 1000
const MAX_FLOOR = 10
const HISTORY_ROWS = 20

// shared across server.ts and the bundled site app in the same Bun process
const global_for_party = globalThis as {
  __floor_zero_party_accounts?: Set<string>
  __floor_zero_party_saves?: Map<string, string>
}

function party_accounts(): Set<string> {
  global_for_party.__floor_zero_party_accounts ??= new Set<string>()
  return global_for_party.__floor_zero_party_accounts
}

export function is_in_party(user_id: string): boolean {
  return party_accounts().has(user_id)
}

// false when he is in one already, or his last trip is still being saved
export function mark_in_party(user_id: string): boolean {
  if (is_in_party(user_id)) return false
  party_accounts().add(user_id)
  return true
}

// when a party last saved this account, as postgres writes the time.
// ponytail: one line for each account that ever played in a party, in memory. a column if there are ever many or a restart matters
function party_saves(): Map<string, string> {
  global_for_party.__floor_zero_party_saves ??= new Map<string, string>()
  return global_for_party.__floor_zero_party_saves
}

// a browser that loaded the hero before his trip must not save over it. postgres always writes the time in the same way,
// so the texts compare like the times
export function is_older_than_party(user_id: string, based_on: unknown): boolean {
  const saved_at = party_saves().get(user_id)
  return saved_at !== undefined && (typeof based_on !== 'string' || based_on < saved_at)
}

export function unmark_in_party(user_id: string): void {
  party_accounts().delete(user_id)
}

// save lengths the game accepts
export function is_valid_save_length(length: number): boolean {
  return length === 13 || length === 15 || (length >= 18 && length <= 35) || length === 43 || length === 44 || length === 50 || length === 53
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
  return cleaned
}

// board numbers come only from the save, never from the body
export function read_save_stats(words: readonly number[]): {
  level: number
  xp: number
  gold: number
  skills: string[]
  deepest_floor: number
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

  return {
    level: words[1],
    xp: words[3],
    gold: words[17] ?? 0,
    skills,
    deepest_floor,
  }
}

// a lost connection already fails the query. without a listener it would also stop the server
function ignore_error(): void {}

// saves the hero, and first puts the one he replaces into the history: all of it or nothing
export async function write_hero(
  user_id: string,
  save_words: number[],
  values: unknown[],
): Promise<HeroStatsRow> {
  const client = await get_db_pool().connect()
  client.on('error', ignore_error)
  let is_done = false
  try {
    await client.query('BEGIN')
    // saves of one hero wait for each other, also when he has no row yet
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [user_id])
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
      `INSERT INTO hero_stats (user_id, hero_name, avatar_id, level, deepest_floor, gold, xp, skills, save_words, updated_at)
       VALUES ($1, $2, COALESCE($3, 'explorer'), $4, $5, $6, $7, $8, $9, NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         hero_name = EXCLUDED.hero_name,
         avatar_id = COALESCE($3, hero_stats.avatar_id),
         level = EXCLUDED.level,
         deepest_floor = GREATEST(hero_stats.deepest_floor, EXCLUDED.deepest_floor),
         gold = EXCLUDED.gold,
         xp = EXCLUDED.xp,
         skills = EXCLUDED.skills,
         save_words = EXCLUDED.save_words,
         updated_at = NOW()
       RETURNING user_id, hero_name, avatar_id, level, deepest_floor, gold, xp, skills, save_words, updated_at::text`,
      values,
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

// convenience helper used by the party server to persist a hero directly to Postgres
export async function save_hero_words(
  user_id: string,
  hero_name: string,
  raw_words: readonly number[],
): Promise<void> {
  const save_words = parse_save_words([...raw_words])
  if (!save_words) {
    // trying again would not help, and he could never save again
    console.error('party:save', `refused the save of ${user_id}`, JSON.stringify(raw_words))
    return
  }
  const { level, xp, gold, skills, deepest_floor } = read_save_stats(save_words)
  const clean_name = (hero_name.trim() || 'Adventurer').slice(0, 48)
  const row = await write_hero(user_id, save_words, [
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
  ])
  party_saves().set(user_id, row.updated_at)
}

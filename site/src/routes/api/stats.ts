import { createFileRoute } from '@tanstack/react-router'
import { get_auth } from '../../lib/auth'
import { VALID_AVATAR_IDS } from '../../lib/avatars'
import { get_db_pool } from '../../lib/db'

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

export interface BoardEntry {
  hero_name: string
  avatar_id: string
  level: number
  deepest_floor: number
  gold: number
  skills: string[]
}

const MAX_BODY_BYTES = 8 * 1024
const MAX_SAVE_WORD = 1_000_000
const MAX_LEVEL = 1000
const MAX_FLOOR = 10
const HISTORY_ROWS = 20

// save lengths the game accepts
function is_valid_save_length(length: number): boolean {
  return length === 13 || length === 15 || (length >= 18 && length <= 35) || length === 43 || length === 44 || length === 50 || length === 53
}

function parse_save_words(value: unknown): number[] | null {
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
function read_save_stats(words: readonly number[]): {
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

function parse_avatar_id(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null
  }
  const trimmed = value.trim()
  return VALID_AVATAR_IDS.has(trimmed) ? trimmed : null
}

function json_response(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

// a lost connection already fails the query. without a listener it would also stop the server
function ignore_error(): void {}

// saves the hero, and first puts the one he replaces into the history: all of it or nothing
async function write_hero(user_id: string, save_words: number[], values: unknown[]): Promise<HeroStatsRow> {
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

export const Route = createFileRoute('/api/stats')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const pool = get_db_pool()
          const session = await get_auth().api.getSession({ headers: request.headers })

          const board_result = await pool.query<BoardEntry>(
            `SELECT hero_name, avatar_id, level, deepest_floor, gold, skills
             FROM hero_stats
             WHERE save_words IS NOT NULL
             ORDER BY deepest_floor DESC, level DESC, updated_at ASC
             LIMIT 10`,
          )

          let my_stats: HeroStatsRow | null = null
          if (session?.user?.id) {
            const mine_result = await pool.query<HeroStatsRow>(
              `SELECT user_id, hero_name, avatar_id, level, deepest_floor, gold, xp, skills, save_words, updated_at::text
               FROM hero_stats
               WHERE user_id = $1`,
              [session.user.id],
            )
            my_stats = mine_result.rows[0] ?? null
          }

          return json_response({
            signed_in: Boolean(session?.user),
            user: session?.user ? { name: session.user.name } : null,
            stats: my_stats,
            board: board_result.rows,
          })
        } catch (error) {
          console.error('/api/stats GET', error)
          return json_response({ error: 'Could not load Guild board right now.' }, 500)
        }
      },

      POST: async ({ request }) => {
        try {
          const session = await get_auth().api.getSession({ headers: request.headers })
          if (!session?.user?.id) {
            return json_response({ error: 'Sign in required to save stats.' }, 401)
          }

          // reject big bodies before parsing
          const content_length = Number(request.headers.get('content-length') ?? 0)
          if (content_length > MAX_BODY_BYTES) {
            return json_response({ error: 'Save is too big.' }, 413)
          }
          const raw_body = await request.text().catch(() => null)
          if (raw_body === null || raw_body.length > MAX_BODY_BYTES) {
            return json_response({ error: 'Save is too big.' }, 413)
          }

          let body: Record<string, unknown> | null = null
          try {
            const parsed: unknown = JSON.parse(raw_body)
            body = parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
              ? (parsed as Record<string, unknown>)
              : null
          } catch {
            body = null
          }
          if (!body) {
            return json_response({ error: 'Invalid JSON body.' }, 400)
          }

          const save_words = parse_save_words(body.save_words)
          const has_avatar_id = body.avatar_id !== undefined && body.avatar_id !== null
          const avatar_id = has_avatar_id ? parse_avatar_id(body.avatar_id) : null

          if (save_words === null || (has_avatar_id && avatar_id === null)) {
            return json_response({ error: 'Invalid save.' }, 400)
          }

          const { level, xp, gold, skills, deepest_floor } = read_save_stats(save_words)

          const hero_name =
            (session.user.name?.trim() || 'Adventurer').slice(0, 48)

          const row = await write_hero(session.user.id, save_words, [
            session.user.id, hero_name, avatar_id, level, deepest_floor, gold, xp, skills, save_words,
          ])

          return json_response({ stats: row })
        } catch (error) {
          console.error('/api/stats POST', error)
          return json_response({ error: 'Could not save hero stats right now.' }, 500)
        }
      },

      PATCH: async ({ request }) => {
        try {
          const session = await get_auth().api.getSession({ headers: request.headers })
          if (!session?.user?.id) {
            return json_response({ error: 'Sign in required to change avatar.' }, 401)
          }

          const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
          const avatar_id = parse_avatar_id(body?.avatar_id)
          if (!avatar_id) {
            return json_response({ error: 'Invalid avatar choice.' }, 400)
          }

          const hero_name =
            (session.user.name?.trim() || 'Adventurer').slice(0, 48)

          const pool = get_db_pool()
          const result = await pool.query<HeroStatsRow>(
            `INSERT INTO hero_stats (user_id, hero_name, avatar_id, updated_at)
             VALUES ($1, $2, $3, NOW())
             ON CONFLICT (user_id) DO UPDATE SET
               hero_name = EXCLUDED.hero_name,
               avatar_id = EXCLUDED.avatar_id
             RETURNING user_id, hero_name, avatar_id, level, deepest_floor, gold, xp, skills, save_words, updated_at::text`,
            [session.user.id, hero_name, avatar_id],
          )

          return json_response({ stats: result.rows[0] })
        } catch (error) {
          console.error('/api/stats PATCH', error)
          return json_response({ error: 'Could not save avatar right now.' }, 500)
        }
      },
    },
  },
})

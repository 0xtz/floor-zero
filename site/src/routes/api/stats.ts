import { createFileRoute } from '@tanstack/react-router'
import { get_auth } from '../../lib/auth'
import { get_db_pool } from '../../lib/db'

export interface HeroStatsRow {
  user_id: string
  hero_name: string
  level: number
  deepest_floor: number
  gold: number
  xp: number
  skills: string[]
  updated_at: string
}

export interface BoardEntry {
  hero_name: string
  level: number
  deepest_floor: number
  gold: number
  skills: string[]
}

const MAX_SKILLS = 12
const MAX_SKILL_LEN = 40
const MAX_STAT = 1_000_000_000

function clamp_non_negative_int(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null
  }
  const rounded = Math.floor(value)
  if (rounded < 0 || rounded > MAX_STAT) {
    return null
  }
  return rounded
}

function parse_skills(value: unknown): string[] | null {
  if (!Array.isArray(value)) {
    return null
  }
  if (value.length > MAX_SKILLS) {
    return null
  }
  const cleaned: string[] = []
  for (const item of value) {
    if (typeof item !== 'string') {
      return null
    }
    const trimmed = item.trim()
    if (trimmed.length === 0 || trimmed.length > MAX_SKILL_LEN) {
      return null
    }
    if (!cleaned.includes(trimmed)) {
      cleaned.push(trimmed)
    }
  }
  return cleaned
}

function json_response(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

export const Route = createFileRoute('/api/stats')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const pool = get_db_pool()
          const session = await get_auth().api.getSession({ headers: request.headers })

          const board_result = await pool.query<BoardEntry>(
            `SELECT hero_name, level, deepest_floor, gold, skills
             FROM hero_stats
             ORDER BY deepest_floor DESC, level DESC, gold DESC, updated_at ASC
             LIMIT 10`,
          )

          let my_stats: HeroStatsRow | null = null
          if (session?.user?.id) {
            const mine_result = await pool.query<HeroStatsRow>(
              `SELECT user_id, hero_name, level, deepest_floor, gold, xp, skills, updated_at::text
               FROM hero_stats
               WHERE user_id = $1`,
              [session.user.id],
            )
            my_stats = mine_result.rows[0] ?? null
          }

          return json_response({
            signed_in: Boolean(session?.user),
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

          const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
          if (!body) {
            return json_response({ error: 'Invalid JSON body.' }, 400)
          }

          const level = clamp_non_negative_int(body.level)
          const deepest_floor = clamp_non_negative_int(body.deepest_floor)
          const gold = clamp_non_negative_int(body.gold)
          const xp = body.xp === undefined ? 0 : clamp_non_negative_int(body.xp)
          const skills = body.skills === undefined ? [] : parse_skills(body.skills)

          if (level === null || deepest_floor === null || gold === null || xp === null || skills === null) {
            return json_response({ error: 'Invalid stat values.' }, 400)
          }

          const hero_name =
            (session.user.name?.trim() || 'Adventurer').slice(0, 48)

          const pool = get_db_pool()
          const result = await pool.query<HeroStatsRow>(
            `INSERT INTO hero_stats (user_id, hero_name, level, deepest_floor, gold, xp, skills, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
             ON CONFLICT (user_id) DO UPDATE SET
               hero_name = EXCLUDED.hero_name,
               level = EXCLUDED.level,
               deepest_floor = GREATEST(hero_stats.deepest_floor, EXCLUDED.deepest_floor),
               gold = EXCLUDED.gold,
               xp = EXCLUDED.xp,
               skills = EXCLUDED.skills,
               updated_at = NOW()
             RETURNING user_id, hero_name, level, deepest_floor, gold, xp, skills, updated_at::text`,
            [session.user.id, hero_name, level, deepest_floor, gold, xp, skills],
          )

          return json_response({ stats: result.rows[0] })
        } catch (error) {
          console.error('/api/stats POST', error)
          return json_response({ error: 'Could not save hero stats right now.' }, 500)
        }
      },
    },
  },
})

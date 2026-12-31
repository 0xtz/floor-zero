import { createFileRoute } from '@tanstack/react-router'
import { get_auth } from '../../lib/auth'
import { VALID_AVATAR_IDS } from '../../shared/avatars'
import { get_db_pool } from '../../lib/db'
import { title_name_for } from '../../lib/titles'
import { ensure_title_cols, parse_save_words, read_save_stats, write_hero, type HeroStatsRow } from '../../lib/save-hero'
import { is_in_party, is_party_lock_fresh_db } from '../../lib/party-lock'

export type { HeroStatsRow }

export interface BoardEntry {
  hero_name: string
  avatar_id: string
  level: number
  deepest_floor: number
  gold: number
  skills: string[]
  title: string | null
  best_floor10_tenths: number | null
}

interface RawBoardRow {
  hero_name: string
  avatar_id: string
  level: number
  deepest_floor: number
  gold: number
  skills: string[]
  chosen_title: number | null
  best_floor10_tenths: number | null
}

const MAX_BODY_BYTES = 8 * 1024
// the browser then loads the hero of the account again (save/sync_runner.ts)
const old_hero_response = () => json_response({ error: 'Your hero went down with friends. Load him again.' }, 409)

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

export const Route = createFileRoute('/api/stats')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const pool = get_db_pool()
          const session = await get_auth().api.getSession({ headers: request.headers })

          const has_title_cols = await ensure_title_cols().catch(() => false)
          const title_select = has_title_cols
            ? 'chosen_title, best_floor10_tenths'
            : 'NULL::integer AS chosen_title, NULL::integer AS best_floor10_tenths'

          const board_result = await pool.query<RawBoardRow>(
            `SELECT hero_name, avatar_id, level, deepest_floor, gold, skills, ${title_select}
             FROM hero_stats
             WHERE save_words IS NOT NULL
             ORDER BY deepest_floor DESC, level DESC, best_floor10_tenths ASC NULLS LAST, updated_at ASC
             LIMIT 10`,
          )

          const board: BoardEntry[] = board_result.rows.map((row) => ({
            hero_name: row.hero_name,
            avatar_id: row.avatar_id,
            level: row.level,
            deepest_floor: row.deepest_floor,
            gold: row.gold,
            skills: row.skills,
            title: title_name_for(row.chosen_title),
            best_floor10_tenths: typeof row.best_floor10_tenths === 'number' && row.best_floor10_tenths > 0
              ? row.best_floor10_tenths
              : null,
          }))

          let my_stats: HeroStatsRow | null = null
          if (session?.user?.id) {
            const mine_result = await pool.query<HeroStatsRow>(
              `SELECT user_id, hero_name, avatar_id, level, deepest_floor, gold, xp, skills, save_words, updated_at::text, ${title_select}
               FROM hero_stats
               WHERE user_id = $1`,
              [session.user.id],
            )
            my_stats = mine_result.rows[0] ?? null
          }

          const locked_in_mem = Boolean(session?.user?.id && is_in_party(session.user.id))
          const locked_in_db = !locked_in_mem && session?.user?.id
            ? await is_party_lock_fresh_db(session.user.id)
            : false

          return json_response({
            signed_in: Boolean(session?.user),
            user: session?.user ? { name: session.user.name } : null,
            stats: my_stats,
            // the server has him: these stats are old in a moment
            in_party: locked_in_mem || locked_in_db,
            board,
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

          const locked_in_mem = is_in_party(session.user.id)
          const locked_in_db = !locked_in_mem && await is_party_lock_fresh_db(session.user.id)
          if (locked_in_mem || locked_in_db) return old_hero_response()

          const { level, xp, gold, skills, deepest_floor, chosen_title, best_floor10_tenths } = read_save_stats(save_words)

          const hero_name =
            (session.user.name?.trim() || 'Adventurer').slice(0, 48)

          const row = await write_hero(
            session.user.id,
            save_words,
            [session.user.id, hero_name, avatar_id, level, deepest_floor, gold, xp, skills, save_words],
            { from: { based_on: body.based_on }, clear_party_lock: true, chosen_title, best_floor10_tenths },
          )
          if (!row) return old_hero_response()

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

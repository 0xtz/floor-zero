// the real /api/stats and /api/rooms, with a made-up login and a made-up database.
// with TEST_DATABASE_URL the save test runs on a real, empty postgres (never the one of the game)
import assert from 'node:assert/strict'
import { afterAll, beforeAll, describe, mock, test } from 'bun:test'
import { Pool } from 'pg'

const USER = 'test_old_tab'
mock.module('./src/lib/auth', () => ({ get_auth: () => ({ api: { getSession: async () => ({ user: { id: USER, name: 'Alice' } }) } }) }))
const { save_hero_words } = await import('./src/lib/save-hero')
const { read_ticket } = await import('./src/rooms/ticket')
const stats = await import('./src/routes/api/stats')
const rooms = await import('./src/routes/api/rooms')

type Handler = (options: { request: Request }) => Promise<Response>
const handlers_of = (route: unknown) => (route as { options: { server: { handlers: Record<'GET' | 'POST', Handler> } } }).options.server.handlers

// one hero, and only the statements of save-hero.ts and stats.ts. each save is one millisecond later
function make_fake_pool() {
  let row: Record<string, unknown> | null = null
  let ms = 100
  const query = async (text: string, values: unknown[] = []) => {
    if (text.includes('INSERT INTO hero_stats')) {
      const now = `2026-12-31 12:00:05.${++ms}+00`
      const [user_id, hero_name, , level, deepest_floor, gold, xp, skills, save_words] = values
      row = { ...row, user_id, hero_name, avatar_id: 'explorer', level, deepest_floor, gold, xp, skills, save_words, updated_at: now }
      if (text.includes('party_saved_at = NOW()')) row.party_saved_at = now
      return { rows: [row], rowCount: 1 }
    }
    const is_about_him = text.includes('FROM hero_stats') && text.includes('user_id = $1') && !text.includes('INSERT')
    return { rows: is_about_him && row ? [row] : [], rowCount: 0 }
  }
  return { query, connect: async () => ({ query, on() {}, off() {}, release() {} }), end: async () => {} }
}

const shared = globalThis as Record<string, unknown>
const CACHED = ['__floor_zero_pg_pool', '__floor_zero_party_col', '__floor_zero_party_saved_col', '__floor_zero_title_cols']
const KEPT_ENV = ['DATABASE_URL', 'ROOMS_URL', 'ROOMS_SECRET', 'NODE_ENV'] as const
const env_before = KEPT_ENV.map((key) => [key, process.env[key]] as const)
const real_url = process.env.TEST_DATABASE_URL
const pool = real_url ? new Pool({ connectionString: real_url }) : make_fake_pool()

beforeAll(async () => {
  for (const key of CACHED) delete shared[key]
  shared.__floor_zero_pg_pool = pool
  // only says that there is one, the pool above is used
  process.env.DATABASE_URL = 'postgresql://made-up.invalid/test'
  if (real_url) await pool.query(`INSERT INTO "user" (id, name) VALUES ($1, 'Alice') ON CONFLICT DO NOTHING`, [USER])
})
afterAll(async () => {
  for (const key of CACHED) delete shared[key]
  for (const [key, value] of env_before) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
  if (real_url) await pool.query('DELETE FROM "user" WHERE id = $1', [USER])
  await pool.end()
})

describe('/api/stats', () => {
  const { GET, POST } = handlers_of(stats.Route)
  const hero = (xp: number) => {
    const words = new Array<number>(65).fill(0)
    words[0] = 1
    words[2] = 45
    words[3] = xp
    words[5] = 1
    words[6] = 1
    return words
  }
  const save = (xp: number, based_on?: unknown) =>
    POST({ request: new Request('http://site.test/api/stats', { method: 'POST', body: JSON.stringify({ save_words: hero(xp), based_on }) }) })
  const load = async () => (await (await GET({ request: new Request('http://site.test/api/stats') })).json()).stats as { xp: number; updated_at: string }

  test('a tab with the hero from before a party trip cannot save over the trip', async () => {
    assert.equal((await save(0, null)).status, 200)
    const old_tab = await load()
    // the party server is another program: nothing it remembers can help here, only the database
    await save_hero_words(USER, 'Alice', hero(40))
    await save_hero_words(USER, 'Alice', hero(82), true)
    for (const based_on of [old_tab.updated_at, null, undefined, 7]) {
      assert.equal((await save(0, based_on)).status, 409, String(based_on))
      assert.equal((await load()).xp, 82)
    }
    // who loads him again saves as always, also a second time
    assert.equal((await save(90, (await load()).updated_at)).status, 200)
    assert.equal((await save(95, (await load()).updated_at)).status, 200)
    assert.equal((await load()).xp, 95)
    // and the old tab still cannot
    assert.equal((await save(0, old_tab.updated_at)).status, 409)
  })
})

describe('/api/rooms', () => {
  const ask = async () => (await handlers_of(rooms.Route).GET({ request: new Request('http://site.test/api/rooms') })).json()

  test('there are rooms when the address and the secret are set', async () => {
    process.env.ROOMS_URL = 'https://rooms.example'
    process.env.ROOMS_SECRET = 'test'.repeat(16)
    const answer = await ask()
    assert.equal(answer.has_rooms, true)
    assert.equal(answer.url, 'https://rooms.example')
    assert.equal(read_ticket(answer.ticket, process.env.ROOMS_SECRET), USER)
  })

  test('when one is missing: no rooms, no ticket, and online an error in the log', async () => {
    const log = console.error
    const errors: unknown[][] = []
    console.error = (...args) => { errors.push(args) }
    try {
      for (const missing of ['ROOMS_URL', 'ROOMS_SECRET']) {
        process.env.ROOMS_URL = 'https://rooms.example'
        process.env.ROOMS_SECRET = 'test'.repeat(16)
        delete process.env[missing]
        for (const mode of ['development', 'production']) {
          Object.assign(process.env, { NODE_ENV: mode })
          const { has_rooms, ticket } = await ask()
          assert.deepEqual([has_rooms, ticket], [false, null])
        }
      }
    } finally {
      console.error = log
    }
    assert.equal(errors.length, 2)
    assert.match(String(errors[0]), /ROOMS_URL and ROOMS_SECRET/)
  })
})

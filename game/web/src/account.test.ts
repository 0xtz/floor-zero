// self-checks for safe cloud saves (no DOM)
// run: bun game/web/src/account.test.ts
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import {
  KEPT_KEY,
  SAVE_KEY,
  SYNC_KEY,
  clear_marker,
  create_sync_runner,
  decide_sync,
  hero_summary,
  is_fresh_hero,
  next_retry_ms,
  open_save_slot,
  read_marker,
  write_marker,
  type HeroChoice,
  type Kept,
  type Marker,
  type Profile,
  type SaveStorage,
  type SyncRunnerOptions,
  type Words,
} from './sync_choice.ts'
import type { GameExports } from './types.ts'

type SaveOptions = { level?: number; xp?: number; gold?: number; floor?: number; best_floor?: number; item0?: number }

function make_save({ level = 0, xp = 0, gold = 0, floor = 1, best_floor = 0, item0 = 0 }: SaveOptions = {}): Words {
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

function make_storage(): SaveStorage {
  const map = new Map<string, string>()
  return {
    getItem: key => (map.has(key) ? map.get(key)! : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: key => map.delete(key),
  }
}

function make_timers() {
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

function json_res(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }
}

const flush_microtasks = () => new Promise(resolve => setImmediate(resolve))

// 1. pure decision checks
{
  const fresh = make_save()
  const lv2 = make_save({ level: 2, gold: 40 })
  const lv6 = make_save({ level: 6, gold: 320 })

  assert.equal(is_fresh_hero(fresh), true)
  assert.equal(is_fresh_hero(make_save({ xp: 1 })), false)
  assert.equal(is_fresh_hero(make_save({ gold: 5 })), false)
  assert.equal(is_fresh_hero(make_save({ item0: 1 })), false)
  assert.deepEqual(hero_summary(lv6), { level: 6, gold: 320 })

  // same words = synced
  assert.equal(
    decide_sync({
      user_id: 'alice',
      local_words: lv2,
      remote_words: [...lv2],
      remote_updated_at: 'T1',
      marker: null,
    }),
    'synced',
  )

  // no cloud save -> upload local hero at once
  assert.equal(
    decide_sync({
      user_id: null,
      local_words: lv2,
      remote_words: null,
      remote_updated_at: null,
      marker: null,
    }),
    'local',
  )

  // marker of this account and synced -> cloud wins
  assert.equal(
    decide_sync({
      user_id: 'alice',
      local_words: lv2,
      remote_words: lv6,
      remote_updated_at: 'T2',
      marker: { user_id: 'alice', synced: true, updated_at: 'T1' },
    }),
    'cloud',
  )

  // marker of this account, not synced, server updated_at unchanged -> local wins
  assert.equal(
    decide_sync({
      user_id: 'alice',
      local_words: lv6,
      remote_words: lv2,
      remote_updated_at: 'T1',
      marker: { user_id: 'alice', synced: false, updated_at: 'T1' },
    }),
    'local',
  )

  // both changed -> ask
  assert.equal(
    decide_sync({
      user_id: 'alice',
      local_words: lv6,
      remote_words: lv2,
      remote_updated_at: 'T2',
      marker: { user_id: 'alice', synced: false, updated_at: 'T1' },
    }),
    'ask',
  )

  // brand new local hero -> cloud wins
  assert.equal(
    decide_sync({
      user_id: 'alice',
      local_words: fresh,
      remote_words: lv2,
      remote_updated_at: 'T1',
      marker: null,
    }),
    'cloud',
  )

  // guest hero + cloud hero -> ask
  assert.equal(
    decide_sync({
      user_id: 'alice',
      local_words: lv6,
      remote_words: lv2,
      remote_updated_at: 'T1',
      marker: null,
    }),
    'ask',
  )

  // other account's local hero: never upload; cloud wins or fresh hero
  assert.equal(
    decide_sync({
      user_id: 'bob',
      local_words: lv6,
      remote_words: lv2,
      remote_updated_at: 'T1',
      marker: { user_id: 'alice', synced: false, updated_at: 'T0' },
    }),
    'cloud',
  )
  assert.equal(
    decide_sync({
      user_id: null,
      local_words: lv6,
      remote_words: null,
      remote_updated_at: null,
      marker: { user_id: 'alice', synced: true, updated_at: 'T0' },
    }),
    'fresh',
  )

  // backoff grows up to 60 s
  assert.deepEqual(
    [1, 2, 3, 4, 5, 6, 7].map(next_retry_ms),
    [2000, 4000, 8000, 16000, 32000, 60000, 60000],
  )
}

// 2. newer local progress survives reload with stale cloud save and sends only save_words
{
  const storage = make_storage()
  const timers = make_timers()
  const lv2 = make_save({ level: 2, gold: 40 })
  const lv6 = make_save({ level: 6, gold: 320 })
  write_marker(storage, { user_id: 'alice', synced: false, updated_at: 'T1' })

  const calls: RequestInit[] = []
  let loaded_remote = false
  const runner = create_sync_runner({
    storage,
    set_timeout: timers.set_timeout,
    clear_timeout: timers.clear_timeout,
    get_local_words: () => lv6,
    on_remote_save: () => { loaded_remote = true; return true },
    on_fresh_hero: () => true,
    ask_choice: async () => { throw new Error('should not ask') },
    on_profile: () => {},
    on_status: () => {},
    fetch_fn: async (_url, init = {}) => {
      calls.push(init)
      if (!init.method || init.method === 'GET') {
        return json_res({
          signed_in: true,
          user: { name: 'Alice' },
          stats: { user_id: 'alice', avatar_id: 'explorer', save_words: lv2, updated_at: 'T1' },
        })
      }
      return json_res({
        stats: { user_id: 'alice', save_words: lv6, updated_at: 'T2' },
      })
    },
  })

  await runner.boot()
  await flush_microtasks()

  assert.equal(loaded_remote, false)
  assert.equal(calls.length, 2)
  assert.deepEqual(JSON.parse(calls[1].body as string), { save_words: lv6, based_on: 'T1' })
  assert.deepEqual(read_marker(storage), { user_id: 'alice', synced: true, updated_at: 'T2' })
  runner.close()
}

// 3. guest hero + cloud hero asks the player, and game waits while open
{
  const storage = make_storage()
  const timers = make_timers()
  const guest = make_save({ level: 4, gold: 90 })
  const cloud = make_save({ level: 3, gold: 150 })
  let resolve_choice!: (choice: 'local' | 'cloud') => void
  let asked_with: HeroChoice | null = null
  let loaded_words: Words | null = null

  const runner = create_sync_runner({
    storage,
    set_timeout: timers.set_timeout,
    clear_timeout: timers.clear_timeout,
    get_local_words: () => guest,
    on_remote_save: w => { loaded_words = w; return true },
    on_fresh_hero: () => true,
    ask_choice: args => {
      asked_with = args
      return new Promise(resolve => { resolve_choice = resolve })
    },
    on_profile: () => {},
    on_status: () => {},
    fetch_fn: async () => json_res({
      signed_in: true,
      user: { name: 'Alice' },
      stats: { user_id: 'alice', avatar_id: 'explorer', save_words: cloud, updated_at: 'T5' },
    }),
  })

  const boot_done = runner.boot()
  await flush_microtasks()

  assert.equal(runner.is_waiting(), true)
  assert.deepEqual(asked_with, { local_words: guest, remote_words: cloud })

  resolve_choice('cloud')
  await boot_done

  assert.equal(runner.is_waiting(), false)
  assert.deepEqual(loaded_words, cloud)
  assert.deepEqual(read_marker(storage), { user_id: 'alice', synced: true, updated_at: 'T5' })
  runner.close()
}

// 4. guest hero uploads right after signing in to a new account
{
  const storage = make_storage()
  const timers = make_timers()
  const guest = make_save({ level: 3, gold: 75 })
  const posts: unknown[] = []

  const runner = create_sync_runner({
    storage,
    set_timeout: timers.set_timeout,
    clear_timeout: timers.clear_timeout,
    get_local_words: () => guest,
    on_remote_save: () => true,
    on_fresh_hero: () => true,
    ask_choice: async () => { throw new Error('should not ask') },
    on_profile: () => {},
    on_status: () => {},
    fetch_fn: async (_url, init = {}) => {
      if (!init.method || init.method === 'GET') {
        return json_res({ signed_in: true, user: { name: 'Newbie' }, stats: null })
      }
      posts.push(JSON.parse(init.body as string))
      return json_res({ stats: { user_id: 'newbie', save_words: guest, updated_at: 'T1' } })
    },
  })

  await runner.boot()
  await flush_microtasks()

  assert.deepEqual(posts, [{ save_words: guest, based_on: null }])
  assert.deepEqual(read_marker(storage), { user_id: 'newbie', synced: true, updated_at: 'T1' })
  runner.close()
}

// 5. other account's local hero with no cloud save starts a fresh hero and never uploads
{
  const storage = make_storage()
  const timers = make_timers()
  const alice_hero = make_save({ level: 8, gold: 900 })
  write_marker(storage, { user_id: 'alice', synced: true, updated_at: 'T1' })
  let fresh_called = false
  let post_count = 0

  const runner = create_sync_runner({
    storage,
    set_timeout: timers.set_timeout,
    clear_timeout: timers.clear_timeout,
    get_local_words: () => alice_hero,
    on_remote_save: () => true,
    on_fresh_hero: () => { fresh_called = true; return true },
    ask_choice: async () => { throw new Error('should not ask') },
    on_profile: () => {},
    on_status: () => {},
    fetch_fn: async (_url, init = {}) => {
      if (init.method === 'POST') post_count += 1
      return json_res({ signed_in: true, user: { name: 'Bob' }, stats: null })
    },
  })

  await runner.boot()
  await flush_microtasks()

  assert.equal(fresh_called, true)
  assert.equal(post_count, 0)
  assert.equal(storage.getItem(SYNC_KEY), null)
  runner.close()
}

// 6. failed GET shows offline message and retries with growing waits; signed_in: false is guest
{
  const storage = make_storage()
  const timers = make_timers()
  const statuses: [string, boolean][] = []
  let attempt = 0

  const runner = create_sync_runner({
    storage,
    set_timeout: timers.set_timeout,
    clear_timeout: timers.clear_timeout,
    get_local_words: () => make_save(),
    on_remote_save: () => true,
    on_fresh_hero: () => true,
    ask_choice: async () => 'cloud',
    on_profile: () => {},
    on_status: (text, is_error) => statuses.push([text, is_error]),
    fetch_fn: async () => {
      attempt += 1
      if (attempt <= 2) throw new Error('offline')
      return json_res({ signed_in: false, user: null, stats: null })
    },
  })

  await runner.boot()
  assert.deepEqual(statuses.at(-1), ['Offline, not saved to your account', true])
  assert.equal(timers.run_next(), 2000)
  await flush_microtasks()
  assert.equal(timers.run_next(), 4000)
  await flush_microtasks()

  assert.deepEqual(statuses.at(-1), ['Saved in this browser only', false])
  assert.equal(timers.pending.length, 0)
  runner.close()
}

// 7. failed POST retries with growing waits up to 60 s and keeps newest words
{
  const storage = make_storage()
  const timers = make_timers()
  const lv1 = make_save({ level: 1, gold: 10 })
  const lv2 = make_save({ level: 2, gold: 20 })
  const lv3 = make_save({ level: 3, gold: 30 })
  let post_attempt = 0
  let saved_body: { save_words: Words; based_on: string | null } | null = null

  const runner = create_sync_runner({
    storage,
    set_timeout: timers.set_timeout,
    clear_timeout: timers.clear_timeout,
    debounce_ms: 100,
    get_local_words: () => lv1,
    on_remote_save: () => true,
    on_fresh_hero: () => true,
    ask_choice: async () => 'local',
    on_profile: () => {},
    on_status: () => {},
    fetch_fn: async (_url, init = {}) => {
      if (!init.method || init.method === 'GET') {
        return json_res({
          signed_in: true,
          user: { name: 'Alice' },
          stats: { user_id: 'alice', avatar_id: 'explorer', save_words: lv1, updated_at: 'T1' },
        })
      }
      post_attempt += 1
      if (post_attempt <= 2) return json_res({ error: 'down' }, 503)
      saved_body = JSON.parse(init.body as string)
      return json_res({ stats: { user_id: 'alice', save_words: saved_body!.save_words, updated_at: 'T2' } })
    },
  })

  await runner.boot()
  runner.on_save(lv2)
  assert.equal(read_marker(storage)!.synced, false)
  assert.equal(timers.run_next(), 100)
  await flush_microtasks()

  // newer save arrives while retrying
  runner.on_save(lv3)
  assert.equal(timers.run_next(), 2000)
  await flush_microtasks()
  assert.equal(timers.run_next(), 4000)
  await flush_microtasks()

  assert.deepEqual(saved_body, { save_words: lv3, based_on: 'T1' })
  assert.deepEqual(read_marker(storage), { user_id: 'alice', synced: true, updated_at: 'T2' })
  runner.close()
}

// 8. pagehide aborts an older in-flight POST so the newest words win
{
  const storage = make_storage()
  const timers = make_timers()
  const lv1 = make_save({ level: 1 })
  const lv2 = make_save({ level: 2 })
  const lv3 = make_save({ level: 3 })
  const posts: { words: Words; keepalive: boolean; aborted: boolean }[] = []

  const runner = create_sync_runner({
    storage,
    set_timeout: timers.set_timeout,
    clear_timeout: timers.clear_timeout,
    debounce_ms: 100,
    get_local_words: () => lv1,
    on_remote_save: () => true,
    on_fresh_hero: () => true,
    ask_choice: async () => 'local',
    on_profile: () => {},
    on_status: () => {},
    fetch_fn: async (_url, init = {}) => {
      if (!init.method || init.method === 'GET') {
        return json_res({
          signed_in: true,
          user: { name: 'Alice' },
          stats: { user_id: 'alice', avatar_id: 'explorer', save_words: lv1, updated_at: 'T1' },
        })
      }
      const entry = {
        words: JSON.parse(init.body as string).save_words,
        keepalive: Boolean(init.keepalive),
        aborted: false,
      }
      posts.push(entry)
      if (!init.keepalive) {
        return new Promise((_resolve, reject) => {
          init.signal!.addEventListener('abort', () => {
            entry.aborted = true
            reject(new Error('aborted'))
          })
        })
      }
      return json_res({ stats: { user_id: 'alice', save_words: entry.words, updated_at: 'T3' } })
    },
  })

  await runner.boot()
  runner.on_save(lv2)
  timers.run_next()
  await flush_microtasks()

  // lv2 is still in flight; lv3 arrives and pagehide fires
  runner.on_save(lv3)
  runner.pagehide()
  await flush_microtasks()

  assert.equal(posts.length, 2)
  assert.equal(posts[0].aborted, true)
  assert.deepEqual(posts[0].words, lv2)
  assert.equal(posts[1].keepalive, true)
  assert.deepEqual(posts[1].words, lv3)
  assert.deepEqual(read_marker(storage), { user_id: 'alice', synced: true, updated_at: 'T3' })
  runner.close()
}

// 9. refused cloud save keeps local save and never crashes when storage throws
{
  const broken_storage = {
    getItem() { throw new Error('blocked') },
    setItem() { throw new Error('blocked') },
    removeItem() { throw new Error('blocked') },
  }
  const timers = make_timers()
  const statuses: [string, boolean][] = []
  const bad_cloud = make_save({ level: 99 })

  const runner = create_sync_runner({
    storage: broken_storage,
    set_timeout: timers.set_timeout,
    clear_timeout: timers.clear_timeout,
    get_local_words: () => make_save(),
    on_remote_save: () => false,
    on_fresh_hero: () => true,
    ask_choice: async () => 'cloud',
    on_profile: () => {},
    on_status: (text, is_error) => statuses.push([text, is_error]),
    fetch_fn: async () => json_res({
      signed_in: true,
      user: { name: 'Alice' },
      stats: { user_id: 'alice', avatar_id: 'explorer', save_words: bad_cloud, updated_at: 'T1' },
    }),
  })

  await runner.boot()
  assert.deepEqual(statuses.at(-1), ['Could not load account save', true])
  runner.close()
}

// 10. a browser that throws on localStorage itself still starts the game
{
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('blocked') } })
  create_sync_runner({} as SyncRunnerOptions).close()
  delete (globalThis as { localStorage?: Storage }).localStorage
}

// 11. another hero counts only when the account took it
{
  const profiles: Profile[] = []
  let patch_status = 500
  const runner = create_sync_runner({
    storage: make_storage(),
    get_local_words: () => make_save(),
    on_remote_save: () => true,
    on_fresh_hero: () => true,
    ask_choice: () => assert.fail('nothing to ask'),
    on_profile: profile => profiles.push(profile),
    on_status: () => {},
    fetch_fn: async (_, init) => init!.method === 'PATCH'
      ? json_res({}, patch_status)
      : json_res({ signed_in: true, user: { name: 'Alice' }, stats: { user_id: 'alice', avatar_id: 'explorer', save_words: make_save(), updated_at: 'T1' } }),
  })
  assert.equal(await runner.save_avatar('moss_scout'), false)
  await runner.boot()
  const log = console.error
  console.error = () => {}
  assert.equal(await runner.save_avatar('moss_scout'), false)
  console.error = log
  assert.equal(runner.get_avatar_id(), 'explorer')
  patch_status = 200
  assert.equal(await runner.save_avatar('moss_scout'), true)
  assert.deepEqual(profiles.at(-1), { signed_in: true, user_name: 'Alice', avatar_id: 'moss_scout' })
  runner.close()
}

// the Blood code of the game without its tests, all folders in one text
function game_code(): string {
  const game = new URL('../../', import.meta.url)
  const files = readdirSync(game, { recursive: true, encoding: 'utf8' }).filter(file => file.endsWith('.blood') && !file.endsWith('_tests.blood'))
  return files.sort().map(file => readFileSync(new URL(file, game), 'utf8')).join('\n')
}

// 12. the game, the menu and the site know the same heroes in the same order
{
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')
  const ids = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map(match => match[1])
  const in_menu = ids(read('./account.ts').split('const AVATARS = {')[1].split('\n}')[0], /^  (\w+): \[/gm)
  const looks = game_code()
  assert.ok(in_menu.length > 5)
  assert.deepEqual(ids(looks, /Look \{ art: "(\w+)"/g), in_menu, 'LOOKS in content/heroes.blood')
  assert.equal(Number(looks.match(/LOOK_COUNT: u32 = (\d+)/)![1]), in_menu.length)
  assert.deepEqual(ids(read('../../../site/src/lib/avatars.ts'), /^    id: '(\w+)'/gm), in_menu, 'site/src/lib/avatars.ts')
  // and the same skills
  const skills = [...looks.matchAll(/Skill \{ name: "([^"]+)", kind: (\w+)/g)].map(([, name, kind]) => `${name} ${kind}`)
  const on_site = read('../../../site/src/lib/avatars.ts').split('const HERO_SKILLS')[1]
  assert.equal(skills.length, in_menu.length * 2)
  assert.deepEqual([...on_site.matchAll(/\['([^']+)', '([A-Z]+)'\]/g)].map(([, name, kind]) => `${name} ${kind}`), skills)
  assert.deepEqual(ids(on_site, /^  (\w+): \[\[/gm), in_menu)
  // and the same titles
  const blood_titles = [...looks.split('const TITLES: [str; 6] = [')[1].split(']')[0].matchAll(/"([^"]+)"/g)].map(m => m[1])
  const site_titles = [...read('../../../site/src/lib/titles.ts').split('TITLE_NAMES = [')[1].split(']')[0].matchAll(/'([^']+)'/g)].map(m => m[1])
  assert.equal(blood_titles.length, 6)
  assert.deepEqual(site_titles, blood_titles, 'TITLE_NAMES in site/src/lib/titles.ts')
}

// 13. the About page and the home page print numbers from site/src/data/game_data.ts: they are the numbers of the game
{
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')
  const content = game_code()
  const site_code = ['lobby', 'party_game', 'room'].map(name => read(`../../../site/src/rooms/${name}.ts`)).join('\n')
  const site = await import('../../../site/src/data/game_data.ts')
  const rows = (pattern: RegExp) => [...content.matchAll(pattern)].map(match => match.slice(1))
  const by_floor = (name: string) => {
    const body = content.split(`fn ${name}(floor: u32)`)[1].split('\n}\n')[0]
    const out: Record<string, string> = {}
    for (const [, key, value] of body.matchAll(/^\s*(\d+|_)(?:u32)? => (\w+?)(?:\(\)|u32)?\s*$/gm)) out[key === '_' ? 10 : key] = value
    return out
  }

  // monsters and floors
  const monsters = rows(/Monster \{ art: "(\w+)", name: "([^"]+)", max_hp: (\d+)u32, attack: (\d+)u32, speed: (\d+)u32, xp: (\d+)u32, stone_value: (\d+)u32/g)
  assert.equal(monsters.length, 15)
  assert.deepEqual(Object.keys(site.MONSTERS).sort(), monsters.map(m => m[0]).sort(), 'monsters on the site')
  for (const [art, name, hp, attack, speed, xp, stone_gold] of monsters) {
    const { sheet, ...numbers } = site.MONSTERS[art as keyof typeof site.MONSTERS]
    assert.deepEqual(numbers, { name, hp: +hp, attack: +attack, speed: +speed, xp: +xp, stone_gold: +stone_gold }, `monster ${art}`)
  }
  const [main, other, kills, level] = ['deep_caves', 'deep_caves_other', 'deep_caves_kills', 'deep_caves_level'].map(by_floor)
  assert.deepEqual(site.CAVE_FLOORS.map(f => f.floor), [1, 2, 3, 4, 5, 7, 8, 9, 10], 'floor 6 is the safe floor')
  for (const f of site.CAVE_FLOORS) {
    const is_boss = f.floor === 5 || f.floor === 10
    assert.deepEqual(
      [f.monster, f.other, f.kills_to_open, f.level_hint, f.is_boss],
      [main[f.floor], is_boss ? null : other[f.floor], +kills[f.floor], +level[f.floor], is_boss],
      `floor ${f.floor}`,
    )
  }
  assert.equal(+kills[6], 0)
  assert.equal(site.SAFE_FLOOR.level_hint, +level[6])
  assert.equal(+content.match(/DEEP_CAVES_SAFE: u32 = (\d+)/)![1], site.SAFE_FLOOR.floor)

  // shop
  const shop = rows(/Item \{ name: "([^"]+)", kind: (\w+), price: (\d+)u32, amount: (\d+)u32, most: (\d+)u32 \}/g)
  assert.equal(shop.length, 21)
  assert.deepEqual(site.GEAR_ITEMS.map(i => i.name).sort(), shop.filter(i => i[1] !== 'NOT_SOLD').map(i => i[0]).sort(), 'items on the site')
  for (const item of site.GEAR_ITEMS) {
    const [, kind, price, amount, most] = shop.find(i => i[0] === item.name)!
    assert.deepEqual([item.price, item.amount, item.most, item.is_tool], [+price, +amount, +most, kind === 'TOOLS'], `item ${item.name}`)
    if (kind !== 'TOOLS' && +amount !== 100) assert.ok(item.effect.includes(amount), `effect of ${item.name} says ${amount}`)
  }
  assert.equal(site.CRYSTAL_GOLD, +shop.find(i => i[0] === 'Purple Crystal')![3])

  // helpers: ranks, roles, who has which role
  const ranks = rows(/Rank \{ name: "(\w)", chance: (\d+)u32, level: (\d+)u32, price: (\d+)u32(, has_second: true)? \}/g)
  assert.deepEqual(site.HELPER_RANKS.map(r => [r.name, r.chance, r.level, r.price, r.has_second]), ranks.map(r => [r[0], +r[1], +r[2], +r[3], !!r[4]]), 'helper ranks')
  const role_block = content.split('const ROLES: [Role; 5] = [')[1].split('\n]')[0]
  const roles = [...role_block.matchAll(/Role \{([^}]*)\}/g)].map(([, body]) => {
    const get = (key: string, fallback: number) => +(body.match(new RegExp(`${key}: (\\d+)u32`))?.[1] ?? fallback)
    return { hp: get('hp', 100), attack: get('attack', 100), defense: get('defense', 0) }
  })
  const strings = (name: string) => [...content.split(`const ${name}: [str; 5] = [`)[1].split(']')[0].matchAll(/"([^"]*)"/g)].map(m => m[1])
  const [role_names, role_words] = [strings('ROLE_NAMES'), strings('ROLE_WORDS')]
  assert.deepEqual(site.HELPER_ROLES.map(r => [r.name, r.words, r.hp, r.attack, r.defense]),
    [1, 2, 3, 4].map(i => [role_names[i], role_words[i], roles[i].hp, roles[i].attack, roles[i].defense]), 'helper roles')
  assert.ok(role_block.includes('walk: 1.2'), 'the scout walks 1.2 times as fast')
  const role_of = Object.fromEntries(rows(/Look \{ art: "(\w+)", name: "[^"]+", role: (\w+) \}/g).map(([art, role]) => [art, role[0] + role.slice(1).toLowerCase()]))
  assert.deepEqual(site.HELPER_ROLE_OF, role_of, 'role of each hero')

  // titles, the hero, and the formulas in sentences
  assert.deepEqual(site.TITLE_RULES.map(t => t.name), [...content.split('const TITLES: [str; 6] = [')[1].split(']')[0].matchAll(/"([^"]+)"/g)].map(m => m[1]), 'TITLE_RULES')
  assert.deepEqual(rows(/art: "explorer", max_hp: (\d+)u32, attack: (\d+)u32, defense: (\d+)u32, speed: (\d+)u32/g)[0].map(Number),
    Object.values(site.HERO_START))
  for (const text of [
    'hero.max_hp + s.hero_level * 5u32 + s.spent_hp * 5u32', 'hero.attack + s.hero_level + s.spent_attack',
    'hero.defense + s.hero_level + s.spent_defense', 'hero.speed + s.hero_level + s.spent_speed',
    '50u32 * (level + 1u32) * (level + 1u32) + 100u32 * level * level * level',
    'block = if had_skill { s.hero_defense + 2u32 }', 'attack_now(s) * 2u32', 'speed * 1.2',
  ]) assert.ok(content.includes(text), text)
  assert.equal(site.xp_needed(3), 3500)
  assert.equal(site.xp_needed(8), 55250)

  // every other number of a sentence
  const value_of = (name: string) => {
    const found = content.match(new RegExp(`const ${name}: [^=]+= (\\[[^\\]]*\\]|[\\d.]+)`)) ?? site_code.match(new RegExp(`const ${name} = ([\\d_]+)`))
    assert.ok(found, `no constant ${name}`)
    const numbers = found[1].replace(/u(32|64)|_/g, '').match(/[\d.]+/g)!.map(Number)
    return found[1].startsWith('[') ? numbers : numbers[0]
  }
  for (const [name, wanted] of Object.entries(site.RULES)) assert.deepEqual(wanted, value_of(name), `RULES.${name}`)
}

// the rest is about the hero in the browser. a game that knows some save lengths,
// and starts() like window.ts: the words of the hero who is then played
const silently = <T>(fn: () => T) => {
  const log = console.error
  console.error = () => {}
  try { return fn() } finally { console.error = log }
}
const KNOWS_50 = (words: Words) => words.length <= 50
const KNOWS_70 = (words: Words) => words.length <= 70
const make_70 = (options: SaveOptions) => [...make_save(options), ...new Array(19).fill(0), 7]
const stored = (storage: SaveStorage, key: string) => JSON.parse(storage.getItem(key)!)
const kept_words = (storage: SaveStorage) => ((stored(storage, KEPT_KEY) ?? []) as Kept[]).map(kept => kept.words)
function start_game(storage: SaveStorage | null, load: (words: Words) => boolean) {
  const slot = open_save_slot({ storage, load })
  return { hero: slot.start(), write: (words: Words) => slot.write(JSON.stringify(words)) }
}
function storage_with(words: Words, marker: Marker | null = null) {
  const storage = make_storage()
  storage.setItem(SAVE_KEY, JSON.stringify(words))
  if (marker) write_marker(storage, marker)
  return storage
}

// 13. the real game refuses 60 words, they are kept and come back once a game knows them
{
  const { instance: { exports: e } } = await WebAssembly.instantiate(readFileSync(new URL('../surface.wasm', import.meta.url)), {}) as unknown as { instance: { exports: GameExports } }
  e.__wasm_call_ctors?.()
  const handle = e.open_surface(800, 600, 0)
  const ptr = e.blood_alloc(128 * 4, 16) >>> 0
  const real_game = (words: Words) => {
    new Uint32Array(e.memory.buffer, ptr, words.length).set(words)
    return !!e.read_surface_load(handle, ptr, words.length)
  }
  const hero = make_70({ level: 6, gold: 320 })
  const storage = storage_with(hero)
  const old_game = start_game(storage, real_game)
  assert.equal(old_game.hero, null)
  assert.deepEqual(kept_words(storage), [hero])
  const count = e.read_surface_save(handle, ptr, 128) >>> 0
  const new_hero = [...new Uint32Array(e.memory.buffer, ptr, count)]
  assert.equal(count, 65)
  assert.equal(is_fresh_hero(new_hero), true)
  // looking who is for hire is no progress yet, hiring one is
  assert.equal(is_fresh_hero(new_hero.with(50, 7)), true)
  assert.equal(is_fresh_hero(new_hero.with(50, 7).with(52, 1)), false)
  // the server takes exactly the save lengths of the game
  const [, rule] = readFileSync(new URL('../../../site/src/lib/save-hero.ts', import.meta.url), 'utf8').match(/is_valid_save_length\(length: number\): boolean \{\s*return (.+)\n/)!
  const server_takes = new Function('length', `return ${rule}`)
  for (let length = 1; length <= 70; length++) {
    const words = [...make_save(), ...new Array(20).fill(0)].slice(0, length)
    assert.equal(server_takes(length), real_game(words), `${length} words`)
  }
  assert.ok(server_takes(50) && server_takes(53) && server_takes(65))
  real_game(new_hero)
  old_game.write(new_hero)
  assert.deepEqual(kept_words(storage), [hero])

  assert.deepEqual(start_game(storage, KNOWS_70).hero, hero)
  assert.deepEqual(stored(storage, SAVE_KEY), hero)
  assert.equal(storage.getItem(KEPT_KEY), null)

  // a normal save still loads and leaves no kept copy, an older length too
  for (const words of [make_save({ level: 2 }), make_save({ level: 2 }).slice(0, 44), make_save({ level: 2 }).slice(0, 13)]) {
    const normal = storage_with(words)
    const game = start_game(normal, real_game)
    assert.deepEqual(game.hero, words)
    game.write(make_save({ level: 3 }))
    assert.deepEqual(stored(normal, SAVE_KEY), make_save({ level: 3 }))
    assert.equal(normal.getItem(KEPT_KEY), null)
  }
}

// 14. a kept hero that is still refused stays, and a new hero with progress is never replaced
{
  const hero = make_70({ level: 6 })
  const other = make_save({ level: 1 })
  const storage = storage_with(hero)
  start_game(storage, KNOWS_50).write(make_save())
  const again = start_game(storage, KNOWS_50)
  assert.deepEqual(again.hero, make_save())
  assert.deepEqual(kept_words(storage), [hero])
  again.write(other)
  assert.deepEqual(start_game(storage, KNOWS_70).hero, other)
  assert.deepEqual(stored(storage, SAVE_KEY), other)
  assert.deepEqual(kept_words(storage), [hero])

  // going back a second time keeps the second hero too
  const second = make_70({ level: 2 })
  storage.setItem(SAVE_KEY, JSON.stringify(second))
  start_game(storage, KNOWS_50).write(make_save())
  assert.deepEqual(kept_words(storage), [hero, second])
  // the newest comes back first, the other one stays
  assert.deepEqual(start_game(storage, KNOWS_70).hero, second)
  assert.deepEqual(kept_words(storage), [hero])
}

// 15. rubbish and a new hero are not kept and do not push out a kept one
{
  const hero = make_70({ level: 6 })
  for (const text of ['{oops', 'null', '[1,2]', '["a"]', JSON.stringify(new Array(60).fill(-1)), JSON.stringify([...make_save(), ...new Array(10).fill(0)])]) {
    const storage = storage_with(hero)
    start_game(storage, KNOWS_50)
    const kept = storage.getItem(KEPT_KEY)
    storage.setItem(SAVE_KEY, text)
    const game = start_game(storage, KNOWS_50)
    assert.equal(game.hero, null)
    game.write(make_save())
    assert.equal(storage.getItem(KEPT_KEY), kept)
  }
  // more words than the game has room for are kept, and a broken list does not stop it
  const huge = [...make_save({ level: 9 }), ...new Array(200).fill(1)]
  const storage = storage_with(huge)
  storage.setItem(KEPT_KEY, '{oops')
  start_game(storage, KNOWS_50)
  assert.deepEqual(kept_words(storage), [huge])
}

// 16. when the copy cannot be stored the refused hero is not written over
{
  const hero = make_70({ level: 6 })
  const storage = storage_with(hero)
  const { setItem } = storage
  storage.setItem = (key, value) => {
    if (key === KEPT_KEY) throw new Error('full')
    setItem(key, value)
  }
  const game = silently(() => start_game(storage, KNOWS_50))
  assert.equal(game.hero, null)
  game.write(make_save({ level: 1 }))
  assert.deepEqual(stored(storage, SAVE_KEY), hero)
  // with room again he is kept first
  storage.setItem = setItem
  game.write(make_save({ level: 1 }))
  assert.deepEqual(kept_words(storage), [hero])
  assert.deepEqual(stored(storage, SAVE_KEY), make_save({ level: 1 }))

  // coming back into a full browser: he plays and the copy stays
  storage.setItem(SAVE_KEY, JSON.stringify(make_save()))
  storage.setItem = () => { throw new Error('full') }
  assert.deepEqual(silently(() => start_game(storage, KNOWS_70)).hero, hero)
  assert.deepEqual(kept_words(storage), [hero])

  // blocked storage: the game runs unsaved
  const blocked = () => { throw new Error('blocked') }
  for (const no_storage of [null, { getItem: blocked, setItem: blocked, removeItem: blocked }]) {
    const unsaved = silently(() => start_game(no_storage, KNOWS_50))
    assert.equal(unsaved.hero, null)
    unsaved.write(make_save())
  }
}

// 17. at every single write the hero is still in one of the two places
{
  const hero = make_70({ level: 6 })
  const storage = storage_with(hero)
  const text = JSON.stringify(hero)
  for (const name of ['setItem', 'removeItem'] as const) {
    const change = storage[name] as (...args: string[]) => void
    storage[name] = (...args: string[]) => {
      change(...args)
      assert.ok([SAVE_KEY, KEPT_KEY].some(key => storage.getItem(key)?.includes(text)), `${name} ${args[0]}`)
    }
  }
  start_game(storage, KNOWS_50).write(make_save())
  start_game(storage, KNOWS_70)
  assert.deepEqual(stored(storage, SAVE_KEY), hero)
}

// 18. two tabs
{
  // both start with the refused hero: one copy
  const hero = make_70({ level: 6 })
  const storage = storage_with(hero)
  const first = start_game(storage, KNOWS_50)
  storage.setItem(SAVE_KEY, JSON.stringify(hero))
  const second = start_game(storage, KNOWS_50)
  first.write(make_save())
  second.write(make_save())
  assert.deepEqual(kept_words(storage), [hero])
  // he comes back in a new tab while an old one still has a new hero: that one keeps him first
  assert.deepEqual(start_game(storage, KNOWS_70).hero, hero)
  assert.equal(storage.getItem(KEPT_KEY), null)
  first.write(make_save({ level: 1 }))
  assert.deepEqual(kept_words(storage), [hero])
  // two tabs with the same hero: the last one wins, no copies
  const pair = storage_with(make_save({ level: 2 }))
  const tabs = [start_game(pair, KNOWS_50), start_game(pair, KNOWS_50)]
  for (let level = 3; level < 9; level++) tabs[level % 2].write(make_save({ level }))
  assert.equal(pair.getItem(KEPT_KEY), null)
  assert.deepEqual(stored(pair, SAVE_KEY), make_save({ level: 8 }))
}

// 19. a kept hero remembers his account and never moves to another one
{
  const marker = { user_id: 'alice', synced: false, updated_at: 'T1' }
  const hero = make_70({ level: 6 })
  const storage = storage_with(hero, marker)
  start_game(storage, KNOWS_50)
  // the next hero of this browser does not count as a newer save of alice
  assert.equal(read_marker(storage), null)
  write_marker(storage, { user_id: 'bob', synced: true, updated_at: 'T9' })
  assert.equal(start_game(storage, KNOWS_70).hero, null)
  assert.deepEqual(kept_words(storage), [hero])
  clear_marker(storage)
  assert.deepEqual(start_game(storage, KNOWS_70).hero, hero)
  assert.deepEqual(read_marker(storage), marker)
}

// 20. signed in, version taken back: the new hero is not uploaded over the account's, not even after the next update
{
  const hero = make_70({ level: 6 })
  const storage = storage_with(hero, { user_id: 'alice', synced: true, updated_at: 'T1' })
  const posts: unknown[] = []
  const game = start_game(storage, KNOWS_50)
  let asked = 0
  const make_runner = (words: Words | null, load: (words: Words) => boolean) => create_sync_runner({
    storage,
    set_timeout: () => 1,
    clear_timeout: () => {},
    get_local_words: () => words,
    on_remote_save: load,
    on_fresh_hero: () => true,
    ask_choice: async () => { asked += 1; return 'cloud' },
    on_profile: () => {},
    on_status: () => {},
    fetch_fn: async (_url, init = {}) => {
      if (init.method === 'POST') posts.push(init.body)
      return json_res({ signed_in: true, user: { name: 'Alice' }, stats: { user_id: 'alice', save_words: hero, updated_at: 'T1' } })
    },
  })
  const log = console.error
  console.error = () => {}
  const old_runner = make_runner(null, KNOWS_50)
  await old_runner.boot()
  console.error = log
  const new_hero = make_save({ level: 1 })
  game.write(new_hero)
  old_runner.on_save(new_hero)
  old_runner.close()
  assert.equal(read_marker(storage), null)

  const updated = start_game(storage, KNOWS_70)
  assert.deepEqual(updated.hero, new_hero)
  const new_runner = make_runner(updated.hero, KNOWS_70)
  await new_runner.boot()
  assert.equal(asked, 1)
  assert.deepEqual(posts, [])
  new_runner.close()
}

// 21. after a party trip: waits until the server has saved him, takes him over everything here, and sends nothing before
{
  const old_hero = make_save({ level: 2, gold: 40 })
  const trip_hero = make_save({ level: 3, gold: 90 })
  const storage = make_storage()
  const timers = make_timers()
  let row = { user_id: 'alice', save_words: old_hero, updated_at: 'T1' }
  let is_broken = false
  let in_party = false
  const posts: { save_words: Words; based_on: string }[] = []
  const loaded: Words[] = []
  const runner = create_sync_runner({
    storage,
    set_timeout: timers.set_timeout,
    clear_timeout: timers.clear_timeout,
    get_local_words: () => old_hero,
    on_remote_save: words => { loaded.push(words) },
    on_fresh_hero: () => assert.fail('no new hero'),
    ask_choice: () => assert.fail('nothing to ask'),
    on_profile: () => {},
    on_status: () => {},
    fetch_fn: async (_url, init = {}) => {
      if (is_broken) throw new Error('no network')
      if (init.method !== 'POST') return json_res({ signed_in: true, in_party, user: { name: 'Alice' }, stats: row })
      const body = JSON.parse(init.body as string)
      posts.push(body)
      if (in_party || body.based_on < row.updated_at) return json_res({ error: 'older' }, 409)
      row = { ...row, save_words: body.save_words, updated_at: 'T9' }
      return json_res({ stats: row })
    },
  })
  await runner.boot()
  in_party = true
  let is_home: boolean | null = null
  const reloading = runner.reload_from_account().then(here => { is_home = here })
  await flush_microtasks()
  // whatever the game shows meanwhile is not saved
  runner.on_save(make_save({ level: 9 }))
  assert.equal(is_home, null)
  assert.equal(timers.pending.length, 1)
  in_party = false
  row = { ...row, save_words: trip_hero, updated_at: 'T5' }
  timers.run_next()
  await reloading
  assert.equal(is_home, true)
  assert.deepEqual(loaded, [trip_hero])
  assert.deepEqual(posts, [])
  // from here on it saves as always
  const next = make_save({ level: 3, gold: 95 })
  runner.on_save(next)
  timers.run_next()
  await flush_microtasks()
  assert.deepEqual(posts, [{ save_words: next, based_on: 'T5' }])
  assert.deepEqual(row.save_words, next)

  // the hero is also taken when he is the same as here, or the game would stay in the dungeon
  row = { ...row, save_words: old_hero, updated_at: 'T9' }
  await runner.reload_from_account()
  assert.deepEqual(loaded.at(-1), old_hero)

  // the site does not answer after a trip: he cannot move until it does, so it never waits long between two tries
  is_broken = true
  const waiting = runner.reload_from_account()
  await flush_microtasks()
  for (let i = 0; i < 8; i++) {
    assert.ok(timers.pending[0].ms <= 4000, `waits ${timers.pending[0].ms} ms`)
    timers.run_next()
    await flush_microtasks()
  }
  is_broken = false
  timers.run_next()
  assert.equal(await waiting, true)
  runner.close()
}

// 22. a second tab that did not see the trip: its save is refused, and it takes the hero of the account.
// the first tab took him before this one saves, or after, or it is another computer
for (const first_tab of ['before', 'after', 'elsewhere']) {
  const storage = make_storage()
  const timers = make_timers()
  const trip_hero = make_save({ level: 3, gold: 90 })
  let row = { user_id: 'alice', save_words: make_save({ level: 2 }), updated_at: 'T1' }
  let local = make_save({ level: 2 })
  let posts = 0
  const runner = create_sync_runner({
    storage,
    set_timeout: timers.set_timeout,
    clear_timeout: timers.clear_timeout,
    get_local_words: () => local,
    on_remote_save: words => { local = words },
    on_fresh_hero: () => {},
    ask_choice: () => assert.fail('nothing to ask'),
    on_profile: () => {},
    on_status: () => {},
    fetch_fn: async (_url, init = {}) => {
      if (init.method !== 'POST') return json_res({ signed_in: true, user: { name: 'Alice' }, stats: row })
      posts += 1
      return JSON.parse(init.body as string).based_on < row.updated_at ? json_res({}, 409) : assert.fail('saved over the trip')
    },
  })
  await runner.boot()
  row = { ...row, save_words: trip_hero, updated_at: 'T5' }
  local = make_save({ level: 2, gold: 1 })
  // the first tab writes this when it takes the hero
  const take_in_first_tab = () => write_marker(storage, { user_id: 'alice', synced: true, updated_at: 'T5' })
  if (first_tab === 'before') take_in_first_tab()
  runner.on_save(local)
  // closed now, the next visit must not take him for the newer one
  if (first_tab !== 'after') assert.equal(read_marker(storage)?.updated_at, 'T1')
  if (first_tab === 'after') take_in_first_tab()
  timers.run_next()
  await flush_microtasks()
  await flush_microtasks()
  assert.equal(posts, 1)
  assert.deepEqual(local, trip_hero)
  assert.equal(timers.pending.length, 0)
  runner.close()
}

console.log('account.test.ts: all checks passed')

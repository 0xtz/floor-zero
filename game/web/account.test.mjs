// self-checks for safe cloud saves (plain node, no DOM)
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  SYNC_KEY,
  create_sync_runner,
  decide_sync,
  hero_summary,
  is_fresh_hero,
  next_retry_ms,
  read_marker,
  write_marker,
} from './sync_choice.js'

function make_save({ level = 0, xp = 0, gold = 0, floor = 1, best_floor = 0, item0 = 0 } = {}) {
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

function make_storage() {
  const map = new Map()
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: key => map.delete(key),
  }
}

function make_timers() {
  let next_id = 1
  const pending = []
  return {
    set_timeout(fn, ms) {
      const id = next_id++
      pending.push({ id, fn, ms })
      return id
    },
    clear_timeout(id) {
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

function json_res(body, status = 200) {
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

  const calls = []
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
  assert.deepEqual(JSON.parse(calls[1].body), { save_words: lv6 })
  assert.deepEqual(read_marker(storage), { user_id: 'alice', synced: true, updated_at: 'T2' })
  runner.close()
}

// 3. guest hero + cloud hero asks the player, and game waits while open
{
  const storage = make_storage()
  const timers = make_timers()
  const guest = make_save({ level: 4, gold: 90 })
  const cloud = make_save({ level: 3, gold: 150 })
  let resolve_choice
  let asked_with = null
  let loaded_words = null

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
  const posts = []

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
      posts.push(JSON.parse(init.body))
      return json_res({ stats: { user_id: 'newbie', save_words: guest, updated_at: 'T1' } })
    },
  })

  await runner.boot()
  await flush_microtasks()

  assert.deepEqual(posts, [{ save_words: guest }])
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
  const statuses = []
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
  let saved_body = null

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
      saved_body = JSON.parse(init.body)
      return json_res({ stats: { user_id: 'alice', save_words: saved_body.save_words, updated_at: 'T2' } })
    },
  })

  await runner.boot()
  runner.on_save(lv2)
  assert.equal(read_marker(storage).synced, false)
  assert.equal(timers.run_next(), 100)
  await flush_microtasks()

  // newer save arrives while retrying
  runner.on_save(lv3)
  assert.equal(timers.run_next(), 2000)
  await flush_microtasks()
  assert.equal(timers.run_next(), 4000)
  await flush_microtasks()

  assert.deepEqual(saved_body, { save_words: lv3 })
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
  const posts = []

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
        words: JSON.parse(init.body).save_words,
        keepalive: Boolean(init.keepalive),
        aborted: false,
      }
      posts.push(entry)
      if (!init.keepalive) {
        return new Promise((_resolve, reject) => {
          init.signal.addEventListener('abort', () => {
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
  const statuses = []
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
  create_sync_runner({}).close()
  delete globalThis.localStorage
}

// 11. another hero counts only when the account took it
{
  const profiles = []
  let patch_status = 500
  const runner = create_sync_runner({
    storage: make_storage(),
    get_local_words: () => make_save(),
    on_remote_save: () => true,
    on_fresh_hero: () => true,
    on_profile: profile => profiles.push(profile),
    on_status: () => {},
    fetch_fn: async (_, init) => init.method === 'PATCH'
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

// 12. the game, the menu and the site know the same heroes in the same order
{
  const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
  const ids = (text, pattern) => [...text.matchAll(pattern)].map(match => match[1])
  const in_menu = ids(read('./account.js').split('const AVATARS = {')[1].split('\n}')[0], /^  (\w+): \[/gm)
  const looks = read('../content.blood')
  assert.ok(in_menu.length > 5)
  assert.deepEqual(ids(looks, /Look \{ art: "(\w+)"/g), in_menu, 'LOOKS in content.blood')
  assert.equal(Number(looks.match(/LOOK_COUNT: u32 = (\d+)/)[1]), in_menu.length)
  assert.deepEqual(ids(read('../../site/src/lib/avatars.ts'), /^    id: '(\w+)'/gm), in_menu, 'site/src/lib/avatars.ts')
  // and the same skills
  const skills = [...looks.matchAll(/Skill \{ name: "([^"]+)", kind: (\w+)/g)].map(([, name, kind]) => `${name} ${kind}`)
  const on_site = read('../../site/src/lib/avatars.ts').split('const HERO_SKILLS')[1]
  assert.equal(skills.length, in_menu.length * 2)
  assert.deepEqual([...on_site.matchAll(/\['([^']+)', '([A-Z]+)'\]/g)].map(([, name, kind]) => `${name} ${kind}`), skills)
  assert.deepEqual(ids(on_site, /^  (\w+): \[\[/gm), in_menu)
}

console.log('account.test.mjs: all checks passed')

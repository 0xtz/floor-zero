// tests: the account after a party trip, and a second tab. run: bun game/web/src/save/party_sync.test.ts
import assert from 'node:assert/strict'
import type { Words } from './types.ts'
import { create_sync_runner } from './sync_runner.ts'
import { read_marker, write_marker } from './marker.ts'
import { flush_microtasks, json_res, make_save, make_storage, make_timers } from './save_help.ts'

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

console.log('party_sync.test.ts: all checks passed')

// tests: a hero the game cannot load is kept and comes back. run: bun game/web/src/save/save_slot.test.ts
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { KEPT_KEY, SAVE_KEY } from './save_slot.ts'
import { type SyncRunnerOptions, create_sync_runner } from './sync_runner.ts'
import type { Words } from './types.ts'
import { clear_marker, read_marker, write_marker } from './marker.ts'
import { is_fresh_hero } from './hero_words.ts'
import type { GameExports } from '../../../../site/src/shared/game_exports.ts'
import { KNOWS_50, KNOWS_70, json_res, kept_words, make_70, make_save, silently, start_game, storage_with, stored } from './save_help.ts'

// 10. a browser that throws on localStorage itself still starts the game
{
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('blocked') } })
  create_sync_runner({} as SyncRunnerOptions).close()
  delete (globalThis as { localStorage?: Storage }).localStorage
}

// 13. the real game refuses 60 words, they are kept and come back once a game knows them
{
  const { instance: { exports: e } } = await WebAssembly.instantiate(readFileSync(new URL('../../surface.wasm', import.meta.url)), {}) as unknown as { instance: { exports: GameExports } }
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
  const [, rule] = readFileSync(new URL('../../../../site/src/lib/save-hero.ts', import.meta.url), 'utf8').match(/is_valid_save_length\(length: number\): boolean \{\s*return (.+)\n/)!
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

console.log('save_slot.test.ts: all checks passed')

// tests: which hero counts, the one here or the one of the account. run: bun game/web/src/save/decide.test.ts
import assert from 'node:assert/strict'
import { next_retry_ms } from './save_queue.ts'
import { decide_sync } from './decide.ts'
import { hero_summary, is_fresh_hero } from './hero_words.ts'
import { make_save } from './save_help.ts'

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

console.log('decide.test.ts: all checks passed')

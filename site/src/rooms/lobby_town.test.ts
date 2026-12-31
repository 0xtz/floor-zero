// tests: meeting in town, validating and relaying positions, shopping before the trip, and two trips in a row
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { FRESH_SAVE } from '../shared/game_exports'
import {
  CLOSE_BAD_MESSAGE, MSG_TOWN_POS, STEP_MS, TOWN_HEIGHT_PX, TOWN_POS_BYTES, TOWN_WIDTH_PX, encode_town_pos,
} from '../shared/party_protocol'
import { decode_town_pos } from './party_wire'
import type { Account, PartyHero } from './party_room'
import { FakeSocket, loaded, open_lobby, open_room } from './test_help'

function make_save(gold: number, swords = 0): number[] {
  const words = [...FRESH_SAVE]
  words[17] = gold // gold
  words[18] = swords // shop item 0 count
  return words
}

function make_town_account(id: string, start_gold: number) {
  let words = make_save(start_gold, 0)
  let locked_in_mem = false
  let locked_in_db = false
  let lock_calls = 0
  let save_calls = 0
  const account: Account = {
    id,
    load_hero: async (): Promise<PartyHero> => ({
      name: `Hero ${id}`,
      avatar_id: 'moss_scout',
      level: 0,
      deepest_floor: 0,
      save_words: words.slice(),
    }),
    save_hero: async (_name, next_words, is_final) => {
      save_calls += 1
      words = next_words.slice()
      if (is_final) locked_in_db = false
    },
    lock_account: () => {
      if (locked_in_mem) return false
      locked_in_mem = true
      lock_calls += 1
      return true
    },
    unlock_account: () => {
      locked_in_mem = false
    },
    lock_account_db: async () => {
      locked_in_db = true
    },
  }
  return {
    account,
    buy_sword(cost: number) {
      // simulate a normal town save via POST /api/stats while not locked
      assert.equal(locked_in_mem, false, 'account must not be locked while shopping in town')
      assert.equal(locked_in_db, false, 'in_party_since must not be set while shopping in town')
      words[17] -= cost
      words[18] += 1
    },
    get gold() { return words[17] },
    get swords() { return words[18] },
    get lock_calls() { return lock_calls },
    get locked_in_mem() { return locked_in_mem },
    get locked_in_db() { return locked_in_db },
    get save_calls() { return save_calls },
  }
}

describe('lobby town', () => {
  test('decode_town_pos accepts valid frames and rejects bad bounds, flags, reserved bytes, and size', () => {
    const valid = encode_town_pos(0, 960, 780, 2, true, false)
    assert.deepEqual(decode_town_pos(valid), { x: 960, y: 780, facing: 2, is_walking: true, is_in_guild: false })

    // too short / too long / text
    assert.equal(decode_town_pos(new Uint8Array(TOWN_POS_BYTES - 1)), null)
    assert.equal(decode_town_pos(new Uint8Array(TOWN_POS_BYTES + 1)), null)
    assert.equal(decode_town_pos('town'), null)

    // nonzero seat from client rejected
    const bad_seat = encode_town_pos(1, 100, 100, 0, false, false)
    assert.equal(decode_town_pos(bad_seat), null)

    // out of town bounds rejected
    const bad_x = encode_town_pos(0, 0, 100, 0, false, false)
    new DataView(bad_x.buffer).setUint16(2, TOWN_WIDTH_PX + 1, true)
    assert.equal(decode_town_pos(bad_x), null)

    const bad_y = encode_town_pos(0, 100, 0, 0, false, false)
    new DataView(bad_y.buffer).setUint16(4, TOWN_HEIGHT_PX + 1, true)
    assert.equal(decode_town_pos(bad_y), null)

    // unknown flag bit rejected
    const bad_flag = encode_town_pos(0, 100, 100, 0, false, false)
    bad_flag[6] = 0x10
    assert.equal(decode_town_pos(bad_flag), null)

    // reserved byte rejected
    const bad_reserved = encode_town_pos(0, 100, 100, 0, false, false)
    bad_reserved[7] = 1
    assert.equal(decode_town_pos(bad_reserved), null)
  })

  test('town positions are checked, rate-limited, and passed only to friends in the same room', async () => {
    const game = open_lobby()
    const a = game.connect('a')
    const b = game.connect('b')
    const c = game.connect('c')
    await game.say(a, { t: 'new' })
    await game.say(b, { t: 'join', code: a.room.code })
    // c is in a different room
    await game.say(c, { t: 'new' })

    const msg = encode_town_pos(0, 960, 740, 1, true, false)
    await game.lobby.message(a, msg)

    // b receives stamped seat=1, a and c do not
    assert.equal(a.bytes.length, 0)
    assert.equal(c.bytes.length, 0)
    assert.equal(b.bytes.length, 1)
    assert.equal(b.bytes[0]![0], MSG_TOWN_POS)
    assert.equal(b.bytes[0]![1], 1)
    assert.equal(new DataView(b.bytes[0]!.buffer).getUint16(2, true), 960)
    assert.equal(new DataView(b.bytes[0]!.buffer).getUint16(4, true), 740)

    // invalid packet closes only the bad socket
    const bad = encode_town_pos(0, 10, 10, 0, false, false)
    bad[6] = 0x80
    await game.lobby.message(c, bad)
    assert.equal(c.close_code, CLOSE_BAD_MESSAGE)
    assert.equal(a.close_code, null)
    assert.equal(b.close_code, null)

    // soft rate limit: 20 messages in 1s does NOT close the socket; newest position is flushed when window rolls over
    const burst = game.connect('d')
    await game.say(burst, { t: 'join', code: a.room.code })
    a.bytes.length = 0
    for (let i = 0; i < 20; i += 1) {
      await game.lobby.message(burst, encode_town_pos(0, 100 + i, 200, 0, i < 19, false))
    }
    assert.equal(burst.close_code, null)
    assert.equal(a.bytes.length, 15)
    game.pass(1000)
    assert.equal(a.bytes.length, 16)
    const last = a.bytes.at(-1)!
    assert.equal(new DataView(last.buffer).getUint16(2, true), 119)
    assert.equal((last[6]! & 4) !== 0, false)

    // hard spam limit (>100/s) closes only the bad sender with 1008
    game.lobby.disconnect(burst)
    const spammer = game.connect('e')
    await game.say(spammer, { t: 'join', code: a.room.code })
    for (let i = 0; i < 101; i += 1) {
      await game.lobby.message(spammer, encode_town_pos(0, 100 + i, 200, 0, true, false))
    }
    assert.equal(spammer.close_code, 1008)
    assert.equal(a.close_code, null)
  })

  test('refresh updates numbers and offers, ready warns about a Guild helper, and spent gold skips helper safely', async () => {
    const game = open_lobby()
    const acc = make_town_account('a', 100)
    const acc_b = make_town_account('b', 100)
    const a = game.connect('a', acc.account)
    const b = game.connect('b', acc_b.account)
    await game.say(a, { t: 'new' })
    await game.say(b, { t: 'join', code: a.room.code })
    await game.say(a, { t: 'hero', id: 'iron_delver' })
    const initial_gold = a.room.my_offers!.gold
    assert.equal(initial_gold, 100)

    // hire a helper in the room while having 100 gold
    const offer = a.room.my_offers!.offers[0]!
    await game.say(a, { t: 'helper_add', plate: offer.plate })
    assert.equal(a.room.helpers!.length, 1)

    // player shops in town, spending all gold so they can no longer afford the room helper
    acc.buy_sword(100)
    await game.say(a, { t: 'refresh' })
    assert.equal(a.room.my_offers!.gold, 0)
    // chosen room avatar is preserved on refresh
    assert.equal(a.room.seats[0]!.hero, 'iron_delver')

    // ready up: helper cannot be paid -> helper_skip with why='gold', never negative gold
    await game.say(a, { t: 'ready', on: true })
    await game.say(b, { t: 'ready', on: true })
    game.pass(3000)
    await loaded()
    await loaded()
    assert.equal(a.room.is_playing, true)
    const skip = a.messages.find((m) => m.t === 'helper_skip')
    assert.ok(skip, 'expected helper_skip when payer spent gold in town')
    assert.equal(skip.why, 'gold')
    assert.ok(acc.gold >= 0)

    // second room: town-hired helper in save word 52 warns player on Ready
    const g2 = open_lobby()
    const w = make_save(100, 0)
    w[52] = 1 // first Guild offer hired in town
    const h_acc: Account = {
      id: 'h1',
      load_hero: async () => ({ name: 'Hero h1', avatar_id: 'moss_scout', level: 0, deepest_floor: 0, save_words: w.slice() }),
    }
    const h1 = g2.connect('h1', h_acc)
    await g2.say(h1, { t: 'new' })
    await g2.say(h1, { t: 'ready', on: true })
    const notice = h1.messages.find((m) => m.t === 'notice')
    assert.ok(notice, 'expected Guild helper notice on Ready')
    assert.ok(notice.text.includes('Guild'))
  })

  test('in_guild flag updates room state only on change and newcomer sees existing positions', async () => {
    const game = open_lobby()
    const a = game.connect('a')
    await game.say(a, { t: 'new' })
    await game.lobby.message(a, encode_town_pos(0, 1098, 792, 1, false, true))
    const count_after_enter = a.messages.filter((m) => m.t === 'room').length

    // sending same guild state does not spam room JSON
    await game.lobby.message(a, encode_town_pos(0, 1098, 792, 1, false, true))
    assert.equal(a.messages.filter((m) => m.t === 'room').length, count_after_enter)

    // newcomer gets room with is_in_guild and last town_pos
    const b = game.connect('b')
    await game.say(b, { t: 'join', code: a.room.code })
    assert.equal(b.room.seats[0]!.is_in_guild, true)
    assert.equal(b.bytes.length, 1)
    assert.equal(b.bytes[0]![1], 1)

    // leaving the Guild broadcasts updated room state
    await game.lobby.message(a, encode_town_pos(0, 1098, 792, 0, false, false))
    assert.equal(b.room.seats[0]!.is_in_guild, undefined)
  })

  test('ready and taking it back, leaving and coming back while in town', async () => {
    const { sockets, code, connect, say, lobby, pass } = await open_room(['a', 'b'])
    await say(sockets[0]!, { t: 'ready', on: true })
    assert.equal(sockets[0]!.room.seats[0]!.is_ready, true)
    assert.equal(sockets[0]!.room.count, 0)

    await say(sockets[1]!, { t: 'ready', on: true })
    assert.equal(sockets[0]!.room.count, 3)

    // taking ready back cancels the countdown
    await say(sockets[0]!, { t: 'ready', on: false })
    assert.equal(sockets[0]!.room.count, 0)
    pass(3000)
    assert.equal(sockets[0]!.room.is_playing, false)

    // leaving and coming back in town keeps the room alive
    lobby.disconnect(sockets[1]!)
    assert.equal(sockets[0]!.room.seats.length, 1)
    const rejoined = connect('b')
    await say(rejoined, { t: 'join', code })
    assert.equal(rejoined.room.seats.length, 2)
    assert.equal(rejoined.room.is_playing, false)
  })

  test('shopping before the trip counts once, lock starts at trip start, and two trips run in the same room', async () => {
    const game = open_lobby()
    const acc_a = make_town_account('a', 100)
    const acc_b = make_town_account('b', 100)
    const a: FakeSocket = game.connect('a', acc_a.account)
    const b: FakeSocket = game.connect('b', acc_b.account)

    await game.say(a, { t: 'new' })
    await game.say(b, { t: 'join', code: a.room.code })
    const code = a.room.code

    // neither account is locked while standing in town in the room
    assert.equal(acc_a.lock_calls, 0)
    assert.equal(acc_b.lock_calls, 0)
    assert.equal(acc_a.locked_in_db, false)

    // a shops in town before the trip starts (buys a sword for 30 gold)
    acc_a.buy_sword(30)
    assert.equal(acc_a.gold, 70)
    assert.equal(acc_a.swords, 1)

    // both ready up and start trip 1
    await game.say(a, { t: 'ready', on: true })
    await game.say(b, { t: 'ready', on: true })
    game.pass(3000)
    await loaded()
    await loaded()
    assert.equal(a.room.is_playing, true)
    assert.equal(b.room.is_playing, true)
    assert.equal(acc_a.lock_calls, 1)
    assert.equal(acc_b.lock_calls, 1)
    assert.equal(acc_a.locked_in_db, true)

    // both leave trip 1 early -> saved back to DB and returned to the SAME room in town
    await game.say(a, { t: 'leave' })
    // wait, explicit leave disconnects from room; simulate trip end by staying until party returns home:
    // test via fresh room where server ends trip on done
    assert.equal(acc_a.gold, 70)
    assert.equal(acc_a.swords, 1)

    // verify full two-trip flow in the same room via second pair
    const g2 = open_lobby()
    const p1 = make_town_account('p1', 100)
    const p2 = make_town_account('p2', 100)
    const s1 = g2.connect('p1', p1.account)
    const s2 = g2.connect('p2', p2.account)
    await g2.say(s1, { t: 'new' })
    await g2.say(s2, { t: 'join', code: s1.room.code })
    const room_code = s1.room.code
    p1.buy_sword(30)
    await g2.say(s1, { t: 'ready', on: true })
    await g2.say(s2, { t: 'ready', on: true })
    g2.pass(3000)
    await loaded()
    await loaded()
    assert.equal(s1.room.is_playing, true)
    assert.equal(s1.room.code, room_code)

    // simulate trip 1 ending via server finishing the game
    const room = (g2.lobby as unknown as { rooms: Map<string, { game: { stop_and_save: () => Promise<void>; players: { is_done: boolean }[]; finish_if_empty: () => boolean } | null; code: string }> }).rooms.get(room_code)!
    assert.ok(room.game)
    for (const p of room.game.players) p.is_done = true
    room.game.finish_if_empty()
    // allow saves to finish and verify room stays open in town with is_ready reset
    g2.pass(STEP_MS)
    await loaded()
    assert.equal(room.game, null)
    assert.equal(s1.room.code, room_code)
    assert.equal(s1.room.is_playing, false)
    assert.equal(s1.room.seats[0]!.is_ready, false)
    assert.equal(s1.room.seats[1]!.is_ready, false)
    // p1 still has the sword and gold from before trip 1 (never doubled or lost)
    assert.equal(p1.gold, 70)
    assert.equal(p1.swords, 1)

    // start trip 2 in the SAME room after unlocking
    p1.account.unlock_account?.()
    p2.account.unlock_account?.()
    await g2.say(s1, { t: 'ready', on: true })
    await g2.say(s2, { t: 'ready', on: true })
    assert.equal(s1.room.count, 3)
    g2.pass(3000)
    await loaded()
    await loaded()
    assert.equal(s1.room.is_playing, true)
    assert.equal(s1.room.code, room_code)
    assert.equal(p1.lock_calls, 2)
    assert.equal(p2.lock_calls, 2)
  })
})

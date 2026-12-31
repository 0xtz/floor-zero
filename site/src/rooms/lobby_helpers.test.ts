// tests: helpers hired in the room, and who pays when
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { CLOSE_BAD_MESSAGE } from '../shared/party_protocol'
import { parse_message } from './lobby_messages'
import type { Account } from './party_room'
import { read_party_offers } from './party_offers'
import { PARTY_SAVE_WORDS } from './party_wire'
import { loaded, open_lobby, wasm_module } from './test_help'

describe('lobby helpers', () => {
  test('helpers in party: gold on start, leave before start, friend takes place, lost connection in room, insufficient gold at countdown end, failed start, lying browser', async () => {
    const save_with_gold = (gold: number, level = 4, offer_num = 7): number[] => {
      const words = new Array<number>(PARTY_SAVE_WORDS).fill(0)
      words[0] = 1
      words[1] = level
      words[2] = 20 + level * 5
      words[5] = 1
      words[6] = 1
      words[17] = gold
      words[50] = offer_num
      words[51] = 0
      return words
    }

    const alice_start = save_with_gold(1000)
    const bob_start = save_with_gold(1000)
    const carol_start = save_with_gold(1000)
    const expected_offers = read_party_offers(wasm_module, alice_start, 'explorer')!
    assert.ok(expected_offers)
    const p0_price = expected_offers.offers[0]!.price

    // 1. lying browser messages are rejected with CLOSE_BAD_MESSAGE
    const bad_msgs = [
      '{"t":"helper_add","plate":0,"price":0}',
      '{"t":"helper_add","plate":0,"gold":9999}',
      '{"t":"helper_add","plate":3}',
      '{"t":"helper_add","plate":-1}',
      '{"t":"helper_add","plate":"0"}',
      '{"t":"helper_remove","plate":9}',
    ]
    for (const raw of bad_msgs) assert.equal(parse_message(raw), null)

    // 2. gold stays untouched on leave before start, lost connection in room, friend takes place, and failed start
    let alice_words = [...alice_start]
    let bob_words = [...bob_start]
    const saved: Record<string, number[][]> = { a: [], b: [], c: [] }
    const make_acc = (id: string, get_words: () => number[], avatar_id = 'explorer'): Account => ({
      id,
      load_hero: async () => ({
        name: `Hero ${id}`,
        avatar_id,
        level: get_words()[1]!,
        deepest_floor: 0,
        save_words: [...get_words()],
      }),
      save_hero: async (_name, words) => {
        saved[id]!.push(words)
      },
    })

    const game = open_lobby()
    const a1 = game.connect('a', make_acc('a', () => alice_words))
    await game.say(a1, { t: 'new' })
    const code = a1.room.code
    // alone with a helper: cannot start (MIN_PLAYERS = 2)
    await game.say(a1, { t: 'helper_add', plate: 0 })
    assert.equal(a1.room.helpers?.length, 1)
    await game.say(a1, { t: 'ready', on: true })
    game.pass(5000)
    await loaded()
    assert.equal(a1.room.is_playing, false)

    // add a second helper while alone, then friend b joins -> helper hired last (plate 1) makes room
    await game.say(a1, { t: 'helper_add', plate: 1 })
    assert.equal(a1.room.helpers?.length, 2)
    const b1 = game.connect('b', make_acc('b', () => bob_words, 'moss_scout'))
    await game.say(b1, { t: 'join', code })
    assert.equal(a1.room.helpers?.length, 1)
    assert.equal(a1.room.helpers![0].plate, 0)
    assert.equal(b1.messages.some((m) => m.t === 'notice' && String(m.text).includes('took')), true)
    assert.equal(saved.a!.length, 0)
    // b cannot see a's unchosen offers or gold (b only gets his own)
    assert.equal(b1.room.my_offers?.gold, 1000)

    // 3rd real friend c joins -> remaining helper makes room (3 real fighters, no gold taken)
    const c1 = game.connect('c', make_acc('c', () => carol_start, 'iron_delver'))
    await game.say(c1, { t: 'join', code })
    assert.equal(a1.room.helpers?.length, 0)
    assert.equal(a1.room.seats.length, 3)
    assert.equal(saved.a!.length, 0)

    // c leaves, a adds helper again, then a loses connection in the room -> helper removed, 0 gold taken
    game.lobby.disconnect(c1)
    await game.say(a1, { t: 'helper_add', plate: 0 })
    assert.equal(a1.room.helpers?.length, 1)
    game.lobby.disconnect(a1)
    assert.equal(b1.room.helpers?.length, 0)
    assert.equal(saved.a!.length, 0)

    // 3. failed start (b's hero fails to load at countdown end): no gold taken from a
    let fail_b = false
    const game2 = open_lobby()
    const a2 = game2.connect('a', make_acc('a', () => alice_words))
    const b2: Account = {
      id: 'b',
      load_hero: async () => (fail_b ? null : { name: 'Hero b', avatar_id: 'moss_scout', level: 4, deepest_floor: 0, save_words: [...bob_words] }),
    }
    const bs2 = game2.connect('b', b2)
    await game2.say(a2, { t: 'new' })
    await game2.say(bs2, { t: 'join', code: a2.room.code })
    await game2.say(a2, { t: 'helper_add', plate: 0 })
    await game2.say(a2, { t: 'ready', on: true })
    await game2.say(bs2, { t: 'ready', on: true })
    fail_b = true
    game2.pass(3000)
    await loaded()
    assert.equal(a2.close_code, 1011)
    assert.equal(saved.a!.length, 0)

    // 4. insufficient gold at end of countdown: helper is skipped, room is told, party starts without charging
    const game3 = open_lobby()
    alice_words = [...alice_start]
    const a3 = game3.connect('a', make_acc('a', () => alice_words))
    const b3 = game3.connect('b', make_acc('b', () => bob_words, 'moss_scout'))
    await game3.say(a3, { t: 'new' })
    await game3.say(b3, { t: 'join', code: a3.room.code })
    await game3.say(a3, { t: 'helper_add', plate: 0 })
    await game3.say(a3, { t: 'ready', on: true })
    await game3.say(b3, { t: 'ready', on: true })
    // spend gold in another tab before countdown ends
    alice_words[17] = Math.max(0, p0_price - 1)
    game3.pass(3000)
    await loaded()
    assert.equal(a3.room.is_playing, true)
    assert.equal(a3.messages.some((m) => m.t === 'helper_skip' && m.why === 'gold'), true)
    assert.equal(b3.messages.some((m) => m.t === 'helper_skip' && m.why === 'gold'), true)
    assert.equal(saved.a!.length, 0)
    game3.lobby.stop()

    // 5. valid start: gold is deducted from fresh save and immediately saved on start
    const game4 = open_lobby()
    alice_words = [...alice_start]
    saved.a = []
    const a4 = game4.connect('a', make_acc('a', () => alice_words))
    const b4 = game4.connect('b', make_acc('b', () => bob_words, 'moss_scout'))
    await game4.say(a4, { t: 'new' })
    await game4.say(b4, { t: 'join', code: a4.room.code })
    await game4.say(a4, { t: 'helper_add', plate: 0 })
    // lying browser tries to send extra price field on helper_add -> closed with 1002
    const liar = game4.connect('c', make_acc('c', () => carol_start, 'iron_delver'))
    await game4.lobby.message(liar, '{"t":"helper_add","plate":0,"price":0}')
    assert.equal(liar.close_code, CLOSE_BAD_MESSAGE)
    await game4.say(a4, { t: 'ready', on: true })
    await game4.say(b4, { t: 'ready', on: true })
    game4.pass(3000)
    await loaded()
    assert.equal(a4.room.is_playing, true)
    assert.equal(saved.a!.length, 1)
    assert.equal(saved.a![0]![17], 1000 - p0_price)
    game4.lobby.stop()
  })
})

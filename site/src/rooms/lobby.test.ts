// tests: friends meet in a room, count down and start
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { PARTY_HEADER } from '../shared/blood_numbers'
import { CLOSE_OTHER_TAB, CODE_SIGNS, encode_party_keys, MSG_PARTY_STATE, PARTY_STATE_HEADER_BYTES, PARTY_VERSION, STEP_MS } from '../shared/party_protocol'
import { MAX_ROOMS } from './lobby_messages'
import type { Account, PartyHero } from './party_room'
import { FakeSocket, hero_of, loaded, open_lobby, open_room } from './test_help'

describe('lobby', () => {
  test('a new room has a code of 5 clear signs, and never the same one twice', async () => {
    const game = open_lobby()
    const codes = new Set<string>()
    for (let i = 0; i < MAX_ROOMS; i += 1) {
      const socket = game.connect(`a${i}`)
      await game.say(socket, { t: 'new' })
      assert.match(socket.room.code, /^[A-HJKMNP-Z2-9]{5}$/)
      codes.add(socket.room.code)
    }
    assert.equal(codes.size, MAX_ROOMS)
    assert.equal(new Set(CODE_SIGNS).size, 31)
    assert.ok(![...'0O1IL'].some((sign) => CODE_SIGNS.includes(sign)))
  })

  test('friends join with the code and all see the heroes from the database', async () => {
    const { sockets } = await open_room(['a', 'b'])
    for (const [i, socket] of sockets.entries()) {
      assert.equal(socket.room.me, i + 1)
      assert.deepEqual(socket.room.seats, [
        { seat: 1, name: 'Hero a', hero: 'moss_scout', level: 7, floor: 3, is_ready: false },
        { seat: 2, name: 'Hero b', hero: 'moss_scout', level: 7, floor: 3, is_ready: false },
      ])
    }
  })

  test('a long name is cut to 48 signs, an unknown picture becomes the first one', async () => {
    const game = open_lobby()
    const socket = game.connect('a', { id: 'a', load_hero: async () => ({ ...hero_of('a'), name: '😀'.repeat(60), avatar_id: 'gone' }) })
    await game.say(socket, { t: 'new' })
    assert.equal(socket.room.seats[0]!.name, '😀'.repeat(48))
    assert.equal(socket.room.seats[0]!.hero, 'explorer')
  })

  test('the fourth friend does not fit, and fits after one leaves', async () => {
    const { sockets, code, connect, say, lobby } = await open_room(['a', 'b', 'c'])
    const fourth = connect('d')
    await say(fourth, { t: 'join', code })
    assert.deepEqual(fourth.last, { t: 'no', why: 'full' })
    lobby.disconnect(sockets[1]!)
    await say(fourth, { t: 'join', code })
    assert.equal(fourth.room.me, 2)
    assert.equal(sockets[0]!.room.seats.length, 3)
  })

  test('joining twice does nothing, and a second tab takes over the one place', async () => {
    const { sockets, code, connect, say, lobby } = await open_room(['a', 'b', 'c'])
    const shown = sockets[0]!.messages.length
    await say(sockets[0]!, { t: 'join', code })
    await say(sockets[0]!, { t: 'new' })
    assert.equal(sockets[0]!.messages.length, shown)

    // also when the room is full
    const second_tab = connect('b')
    await say(second_tab, { t: 'join', code })
    assert.equal(sockets[1]!.close_code, CLOSE_OTHER_TAB)
    assert.equal(second_tab.room.seats.length, 3)
    assert.equal(second_tab.room.me, 2)
    assert.equal(lobby.room_count, 1)
  })

  test('two tabs that join at the same moment get one place', async () => {
    const { code, connect, say, sockets } = await open_room(['a'])
    const tabs = [connect('b'), connect('b')]
    await Promise.all(tabs.map((tab) => say(tab, { t: 'join', code })))
    assert.equal(sockets[0]!.room.seats.length, 2)
    assert.equal(tabs.filter((tab) => tab.close_code === CLOSE_OTHER_TAB).length, 1)
  })

  test('a tab that closes while its hero is loading takes no place', async () => {
    const game = open_lobby()
    let answer = (_hero: PartyHero) => {}
    const socket = game.connect('a', { id: 'a', load_hero: () => new Promise((resolve) => { answer = resolve }) })
    const joining = game.say(socket, { t: 'new' })
    game.lobby.disconnect(socket)
    answer(hero_of('a'))
    await joining
    assert.equal(game.lobby.room_count, 0)
  })

  test('no hero from the database: a clear answer, and the next try works', async () => {
    const game = open_lobby()
    const answers: (() => Promise<PartyHero | null>)[] = [
      async () => { throw new Error('database is away (this line is expected)') },
      async () => null,
      async () => hero_of('a'),
    ]
    const socket = game.connect('a', { id: 'a', load_hero: () => answers.shift()!() })
    await game.say(socket, { t: 'new' })
    assert.deepEqual(socket.last, { t: 'no', why: 'hero' })
    await game.say(socket, { t: 'new' })
    assert.deepEqual(socket.last, { t: 'no', why: 'hero' })
    await game.say(socket, { t: 'new' })
    assert.equal(socket.last.t, 'room')
  })

  test('choosing a hero changes only the picture, and two may take the same', async () => {
    const { sockets, say } = await open_room(['a', 'b'])
    await say(sockets[0]!, { t: 'hero', id: 'gold_fox' })
    await say(sockets[1]!, { t: 'hero', id: 'gold_fox' })
    assert.deepEqual(sockets[1]!.room.seats[0], { seat: 1, name: 'Hero a', hero: 'gold_fox', level: 7, floor: 3, is_ready: false })
    assert.equal(sockets[0]!.room.seats[1]!.hero, 'gold_fox')
  })

  test('counts 3, 2, 1 when at least 2 are there and all are ready, then starts the party dungeon', async () => {
    const { sockets, say, pass, lobby } = await open_room(['a', 'b'])
    const [a, b] = sockets as [FakeSocket, FakeSocket]
    assert.equal(a.messages[0].version, PARTY_VERSION)
    await say(a, { t: 'ready', on: true })
    pass(5000)
    assert.equal(a.room.count, 0)
    await say(b, { t: 'ready', on: true })
    const counts = [a.room.count]
    for (let ms = 0; ms < 2950; ms += STEP_MS) {
      pass(STEP_MS)
      if (a.room.count !== counts.at(-1)) counts.push(a.room.count)
    }
    assert.deepEqual(counts, [3, 2, 1])
    assert.equal(a.room.is_playing, false)
    pass(STEP_MS)
    await loaded()
    assert.equal(a.room.is_playing, true)
    assert.equal(a.bytes[0]![0], MSG_PARTY_STATE)
    assert.equal(b.bytes[0]![0], MSG_PARTY_STATE)

    // both see the first one walk on floor 1
    const my_x = (socket: FakeSocket) => {
      const buf = socket.bytes.filter((bytes) => bytes[0] === MSG_PARTY_STATE).at(-1)!
      return new DataView(buf.buffer, buf.byteOffset, buf.byteLength).getFloat32(PARTY_STATE_HEADER_BYTES + PARTY_HEADER * 4, true)
    }
    const start = my_x(a)
    await lobby.message(a, encode_party_keys(1, 0, 0, 1))
    for (let i = 0; i < 10; i += 1) pass(STEP_MS)
    assert.ok(my_x(a) > start + 20)
  })

  test('alone and ready nothing is counted', async () => {
    const { sockets, say, pass } = await open_room(['a'])
    await say(sockets[0]!, { t: 'ready', on: true })
    pass(10_000)
    assert.equal(sockets[0]!.room.count, 0)
    assert.equal(sockets[0]!.room.is_playing, false)
  })

  test('taking Ready back or a new friend stops the counting, and it starts again from 3', async () => {
    const { sockets, code, connect, say, pass } = await open_room(['a', 'b'])
    const [a, b] = sockets as [FakeSocket, FakeSocket]
    await say(a, { t: 'ready', on: true })
    await say(b, { t: 'ready', on: true })
    pass(1500)
    assert.equal(a.room.count, 2)
    await say(b, { t: 'ready', on: false })
    assert.equal(a.room.count, 0)
    pass(5000)
    assert.equal(a.room.is_playing, false)

    await say(b, { t: 'ready', on: true })
    assert.equal(a.room.count, 3)
    pass(2500)
    const c = connect('c')
    await say(c, { t: 'join', code })
    assert.equal(a.room.count, 0)
    pass(5000)
    assert.equal(a.room.is_playing, false)
  })

  test('leaving while it counts: two go on from 3, one alone stops', async () => {
    const { sockets, say, pass, lobby } = await open_room(['a', 'b', 'c'])
    for (const socket of sockets) await say(socket, { t: 'ready', on: true })
    pass(2500)
    assert.equal(sockets[0]!.room.count, 1)
    lobby.disconnect(sockets[2]!)
    assert.equal(sockets[0]!.room.count, 3)
    pass(2500)
    lobby.disconnect(sockets[1]!)
    assert.equal(sockets[0]!.room.count, 0)
    assert.equal(sockets[0]!.room.seats.length, 1)
    pass(5000)
    assert.equal(sockets[0]!.room.is_playing, false)
  })

  test('during the trip the hero cannot be changed, a stranger cannot join, and the owner can come back', async () => {
    const { sockets, code, connect, say, pass, lobby } = await open_room(['a', 'b'])
    for (const socket of sockets) await say(socket, { t: 'ready', on: true })
    pass(3000)
    await loaded()
    await say(sockets[0]!, { t: 'hero', id: 'gold_fox' })
    await say(sockets[0]!, { t: 'ready', on: false })
    assert.equal(sockets[0]!.room.seats[0]!.hero, 'moss_scout')
    lobby.disconnect(sockets[1]!)
    pass(STEP_MS)
    assert.equal(sockets[0]!.room.seats.length, 1)
    const stranger = connect('c')
    await say(stranger, { t: 'join', code })
    assert.equal(stranger.last.t, 'no')
    assert.equal(stranger.last.why, 'full')
    const back = connect('b')
    await say(back, { t: 'join', code })
    assert.equal(back.room.is_playing, true)
    assert.equal(back.room.me, 2)
  })
})

describe('heroes and their accounts', () => {
  const save_of = (gold: number, level = 2): number[] => {
    const words = new Array<number>(53).fill(0)
    Object.assign(words, { 0: 1, 1: level, 2: 20, 5: 1, 6: 1, 17: gold })
    return words
  }
  // an account like the ones of site/server.ts, with a database of one row
  function account_with(id: string, row: { words: number[] | null; is_locked?: boolean }): Account {
    return {
      id,
      load_hero: async () => ({ ...hero_of(id), save_words: row.words }),
      save_hero: async (_name, words) => { row.words = words },
      lock_account: () => { if (row.is_locked) return false; row.is_locked = true; return true },
      unlock_account: () => { row.is_locked = false },
    }
  }
  type Row = { words: number[] | null; is_locked?: boolean }
  async function ready_room(rows: Row[], change: (account: Account, i: number) => Account = (account) => account) {
    const game = open_lobby()
    const sockets: FakeSocket[] = []
    for (const [i, row] of rows.entries()) {
      const socket = game.connect(`p${i}`, change(account_with(`p${i}`, row), i))
      await game.say(socket, i === 0 ? { t: 'new' } : { t: 'join', code: sockets[0]!.room.code })
      sockets.push(socket)
    }
    for (const socket of sockets) await game.say(socket, { t: 'ready', on: true })
    return { ...game, sockets }
  }

  test('the trip begins with the hero as he is then, not as he was when he joined', async () => {
    const rows: Row[] = [{ words: save_of(100) }, { words: save_of(100) }]
    const { sockets, pass, say } = await ready_room(rows)
    // another tab bought something meanwhile
    rows[0]!.words = save_of(7)
    pass(3000)
    await loaded()
    assert.equal(sockets[0]!.room.is_playing, true)
    assert.deepEqual(rows.map((row) => row.is_locked), [true, true])
    await say(sockets[0]!, { t: 'leave' })
    await loaded()
    assert.equal(rows[0]!.words![17], 7)
    assert.deepEqual(rows.map((row) => row.is_locked), [false, true])
    await say(sockets[1]!, { t: 'leave' })
    await loaded()
    assert.equal(rows[1]!.is_locked, false)
  })

  test('an account that is still being saved holds the start back, and nobody stays locked', async () => {
    const rows: Row[] = [{ words: save_of(1) }, { words: save_of(1) }]
    const { sockets, pass } = await ready_room(rows)
    rows[1]!.is_locked = true
    pass(3000)
    await loaded()
    assert.equal(sockets[0]!.room.is_playing, false)
    assert.equal(rows[0]!.is_locked, false)
    rows[1]!.is_locked = false
    pass(STEP_MS)
    await loaded()
    assert.equal(sockets[0]!.room.is_playing, true)
  })

  test('a trip that cannot begin unlocks everybody', async () => {
    // the game refuses this save, and then the database is away
    const refused: Row[] = [{ words: save_of(1) }, { words: save_of(1, 5000) }]
    const first = await ready_room(refused)
    first.pass(3000)
    await loaded()
    const away: Row[] = [{ words: save_of(1) }, { words: save_of(1) }]
    let asked = 0
    const second = await ready_room(away, (account, i) => i === 0 ? account : {
      ...account,
      load_hero: async () => { if (asked++ > 0) throw new Error('database is away (this line is expected)'); return hero_of('b') },
    })
    second.pass(3000)
    await loaded()
    for (const { sockets } of [first, second]) assert.ok(sockets.every((socket) => socket.close_code === 1011))
    for (const row of [...refused, ...away]) assert.equal(row.is_locked, false)
  })

  test('who leaves while the heroes are loaded is not in the trip, and is not locked', async () => {
    const rows: Row[] = [{ words: save_of(1) }, { words: save_of(1) }]
    const { sockets, pass, lobby } = await ready_room(rows)
    pass(3000)
    lobby.disconnect(sockets[1]!)
    await loaded()
    assert.equal(sockets[0]!.room.is_playing, false)
    assert.deepEqual(rows.map((row) => row.is_locked), [false, false])
  })

  test('a save that fails is tried again after the room is empty', async () => {
    const rows: Row[] = [{ words: save_of(5) }, { words: save_of(5) }]
    let failures = 2
    const { sockets, pass, say } = await ready_room(rows, (account, i) => i === 0 ? account : {
      ...account,
      save_hero: async (name, words) => { if (failures-- > 0) throw new Error('database is away (this line is expected)'); await account.save_hero!(name, words) },
    })
    pass(3000)
    await loaded()
    rows[1]!.words = null
    for (const socket of sockets) await say(socket, { t: 'leave' })
    await loaded()
    assert.equal(rows[1]!.is_locked, true)
    for (let i = 0; i < 5; i += 1) { pass(1000); await loaded() }
    assert.equal(rows[1]!.words![17], 5)
    assert.equal(rows[1]!.is_locked, false)
  })
})

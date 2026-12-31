import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { describe, test } from 'node:test'
import { CLOSE_BAD_MESSAGE, CLOSE_IDLE, CLOSE_OTHER_TAB, CLOSE_STOPPING, CODE_SIGNS, EMPTY_ROOM_MS, IDLE_ROOM_MS, MAX_ROOMS, MAX_SOCKETS, MAX_WRONG_CODES, WRONG_CODES_MS, parse_message } from './lobby_messages'
import { Lobby, type Account, type PartyHero } from './lobby'
import { MAX_PLAYERS, STEP_MS, compile_surface_wasm, type RoomSocket } from './room'
import { MSG_PARTY_STATE, PARTY_HEADER, PARTY_SAVE_WORDS, PARTY_STATE_HEADER_BYTES, PARTY_VERSION, encode_party_keys } from './party_wire'
import { read_party_offers } from './party_offers'

const SITE_DIR = path.resolve(import.meta.dirname, '..', '..')
const wasm_module = compile_surface_wasm(
  new Uint8Array(fs.readFileSync(path.resolve(SITE_DIR, '..', 'game', 'web', 'surface.wasm'))),
)

interface Seat {
  seat: number
  name: string
  hero: string
  level: number
  floor: number
  is_ready: boolean
}

class FakeSocket implements RoomSocket {
  messages: any[] = []
  bytes: Uint8Array[] = []
  close_code: number | null = null

  send(data: Uint8Array | string): void {
    if (typeof data === 'string') this.messages.push(JSON.parse(data))
    else this.bytes.push(new Uint8Array(data))
  }

  close(code?: number): void {
    this.close_code ??= code ?? 1000
  }

  get last(): any {
    return this.messages.at(-1)
  }

  get room(): {
    code: string
    me: number
    is_playing: boolean
    is_walking: boolean
    count: number
    seats: Seat[]
    helpers?: any[]
    my_offers?: { gold: number; offers: any[] } | null
  } {
    return this.messages.filter((message) => message.t === 'room').at(-1)
  }
}

const hero_of = (id: string): PartyHero => ({ name: `Hero ${id}`, avatar_id: 'moss_scout', level: 7, deepest_floor: 3 })
const account_of = (id: string): Account => ({ id, load_hero: async () => hero_of(id) })

// the heroes are loaded once more before the trip starts
const loaded = () => new Promise((resolve) => setImmediate(resolve))

// a lobby whose clock only moves when told to
function open_lobby() {
  let now = 1000
  const lobby = new Lobby(wasm_module, () => now)
  return {
    lobby,
    pass(ms: number) {
      now += ms
      lobby.advance()
    },
    connect(id: string, account = account_of(id)): FakeSocket {
      const socket = new FakeSocket()
      lobby.connect(socket, account)
      return socket
    },
    say: (socket: FakeSocket, message: unknown) => lobby.message(socket, JSON.stringify(message)),
  }
}

async function open_room(friends: string[]) {
  const game = open_lobby()
  const sockets: FakeSocket[] = []
  for (const id of friends) {
    const socket = game.connect(id)
    await game.say(socket, sockets.length === 0 ? { t: 'new' } : { t: 'join', code: sockets[0]!.room.code })
    sockets.push(socket)
  }
  return { ...game, sockets, code: sockets[0]!.room.code }
}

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

describe('lobby limits', () => {
  test('20 rooms, and an empty one goes after 5 minutes', async () => {
    const game = open_lobby()
    const sockets = Array.from({ length: MAX_ROOMS }, (_, i) => game.connect(`a${i}`))
    for (const socket of sockets) await game.say(socket, { t: 'new' })
    const late = game.connect('late')
    await game.say(late, { t: 'new' })
    assert.deepEqual(late.last, { t: 'no', why: 'rooms' })

    // who has one alone may swap it for another
    const second_tab = game.connect('a0')
    await game.say(second_tab, { t: 'new' })
    assert.equal(second_tab.last.t, 'room')
    assert.equal(game.lobby.room_count, MAX_ROOMS)

    game.lobby.disconnect(sockets[5]!)
    game.pass(EMPTY_ROOM_MS - 1)
    assert.equal(game.lobby.room_count, MAX_ROOMS)
    game.pass(1)
    assert.equal(game.lobby.room_count, MAX_ROOMS - 1)
  })

  test('an empty room can be entered again before the 5 minutes are over', async () => {
    const { sockets, code, connect, say, pass, lobby } = await open_room(['a'])
    lobby.disconnect(sockets[0]!)
    pass(EMPTY_ROOM_MS - 1)
    const back = connect('a')
    await say(back, { t: 'join', code })
    assert.equal(back.room.code, code)
    pass(EMPTY_ROOM_MS)
    assert.equal(lobby.room_count, 1)
  })

  test('one room for each account: making new ones leaves no empty ones behind', async () => {
    const game = open_lobby()
    for (let i = 0; i < 30; i += 1) {
      const socket = game.connect('a')
      await game.say(socket, { t: 'new' })
      assert.equal(game.lobby.room_count, 1)
      if (i % 2) game.lobby.disconnect(socket)
    }
  })

  test('a room where nobody does anything for 30 minutes is closed', async () => {
    const { sockets, say, pass, lobby } = await open_room(['a', 'b'])
    pass(IDLE_ROOM_MS - 1)
    await say(sockets[0]!, { t: 'hero', id: 'gold_fox' })
    pass(IDLE_ROOM_MS - 1)
    assert.equal(lobby.room_count, 1)
    pass(1)
    assert.equal(lobby.room_count, 0)
    assert.deepEqual(sockets.map((socket) => socket.close_code), [CLOSE_IDLE, CLOSE_IDLE])
  })

  test('the tenth wrong code in a minute makes the account wait a minute, in all its tabs', async () => {
    const { code, connect, say, pass } = await open_room(['a'])
    const tabs = [connect('b'), connect('b')]
    for (let i = 1; i < MAX_WRONG_CODES; i += 1) {
      await say(tabs[i % 2]!, { t: 'join', code: '22222' })
      assert.deepEqual(tabs[i % 2]!.last, { t: 'no', why: 'code' })
    }
    await say(tabs[0]!, { t: 'join', code: '22222' })
    assert.deepEqual(tabs[0]!.last, { t: 'no', why: 'wait', seconds: 60 })
    pass(WRONG_CODES_MS - 1)
    // the right code does not help now, or it could be guessed
    await say(tabs[1]!, { t: 'join', code })
    assert.deepEqual(tabs[1]!.last, { t: 'no', why: 'wait', seconds: 1 })
    // another account is free
    const c = connect('c')
    await say(c, { t: 'join', code })
    assert.equal(c.last.t, 'room')
    pass(1)
    await say(tabs[1]!, { t: 'join', code })
    assert.equal(tabs[1]!.last.t, 'room')
  })

  test('slow wrong codes are fine', async () => {
    const { connect, say, pass } = await open_room(['a'])
    const b = connect('b')
    for (let i = 0; i < 30; i += 1) {
      await say(b, { t: 'join', code: 'ZZZZZ' })
      assert.deepEqual(b.last, { t: 'no', why: 'code' })
      pass(7000)
    }
  })

  test('only a few tabs of one account, and one without a room is closed after a while', () => {
    const { lobby, connect, pass } = open_lobby()
    const tabs = Array.from({ length: MAX_SOCKETS }, () => connect('a'))
    assert.equal(lobby.can_connect('a'), false)
    assert.equal(lobby.can_connect('b'), true)
    assert.equal(connect('a').close_code, 1013)
    pass(EMPTY_ROOM_MS)
    assert.ok(tabs.every((tab) => tab.close_code === CLOSE_IDLE))
    assert.equal(lobby.can_connect('a'), true)
  })

  test('messages are checked for size and shape, a bad one closes only its sender', async () => {
    const bad = [
      '', 'x', '[]', 'null', '7', '{}', '{"t":"new","x":1}', '{"t":"join"}', '{"t":"join","code":7}',
      '{"t":"hero","id":"dragon"}', '{"t":"hero","id":"__proto__"}', '{"t":"hero","id":"gold_fox","name":"King"}',
      '{"t":"hero","id":"gold_fox","level":99}', '{"t":"ready"}', '{"t":"ready","on":1}', '{"t":"name","name":"King"}',
      `{"t":"join","code":"${'A'.repeat(100)}"}`,
    ]
    for (const raw of bad) assert.equal(parse_message(raw), null, raw)

    const { sockets, lobby, pass, say } = await open_room(['a', 'b', 'c'])
    await lobby.message(sockets[1]!, bad[9]!)
    assert.deepEqual(sockets.map((socket) => socket.close_code), [null, CLOSE_BAD_MESSAGE, null])
    assert.deepEqual(sockets[0]!.room.seats.map(({ seat }) => seat), [1, 3])

    // the same for the keys during the walk
    for (const socket of [sockets[0]!, sockets[2]!]) await say(socket, { t: 'ready', on: true })
    pass(3000)
    await loaded()
    await lobby.message(sockets[2]!, new Uint8Array(17))
    assert.equal(sockets[2]!.close_code, 1009)
    assert.equal(sockets[0]!.close_code, null)
    assert.equal(sockets[0]!.room.seats.length, 1)
  })

  test('stopping closes everybody and lets nobody in', async () => {
    const { sockets, lobby, connect } = await open_room(['a', 'b'])
    const waiting = connect('c')
    lobby.stop()
    assert.deepEqual([...sockets, waiting].map((socket) => socket.close_code), [CLOSE_STOPPING, CLOSE_STOPPING, CLOSE_STOPPING])
    assert.equal(lobby.can_connect('d'), false)
  })

  test('two tabs mid-trip: newest plays, older gets 4000 without saving, stranger with code is refused', async () => {
    const { sockets, lobby, connect, pass, say, code } = await open_room(['a', 'b'])
    for (const socket of sockets) await say(socket, { t: 'ready', on: true })
    pass(3000)
    await loaded()
    assert.equal(sockets[0]!.room.is_playing, true)

    // stranger with the room code cannot take anyone's hero
    const stranger = connect('c')
    await say(stranger, { t: 'join', code })
    assert.deepEqual(stranger.last, { t: 'no', why: 'full' })
    assert.equal(sockets[0]!.close_code, null)

    // second tab of account 'a' takes over cleanly; older tab gets CLOSE_OTHER_TAB (4000)
    const tab2 = connect('a')
    await say(tab2, { t: 'join', code })
    assert.equal(sockets[0]!.close_code, CLOSE_OTHER_TAB)
    assert.equal(tab2.room.is_playing, true)
    assert.equal(tab2.room.me, 1)
    assert.equal(tab2.room.seats.length, 2)
    assert.ok(tab2.bytes.some((b) => b[0] === MSG_PARTY_STATE))
    assert.equal(tab2.close_code, null)
  })

  test('an old socket that closes late does not take away the place of the new one', async () => {
    const { sockets, lobby, connect, pass, say, code } = await open_room(['a', 'b'])
    for (const socket of sockets) await say(socket, { t: 'ready', on: true })
    pass(3000)
    await loaded()
    for (let i = 0; i < 60; i += 1) {
      if (i % 20 === 0) lobby.heard(sockets[1]!)
      pass(100)
    }
    assert.equal(sockets[0]!.close_code, 4002)
    const back = connect('a')
    await say(back, { t: 'join', code })
    lobby.disconnect(sockets[0]!)
    const room = (lobby as any).rooms.get(code)
    assert.equal(room.members.get(1)?.socket, back)
  })

  test('explicit leave goes home at once while disconnect keeps the room for 60 s', async () => {
    const { sockets, lobby, pass, say } = await open_room(['a', 'b'])
    for (const socket of sockets) await say(socket, { t: 'ready', on: true })
    pass(3000)
    await loaded()
    // player a disconnects unexpectedly: room stays alive (still 1 room)
    lobby.disconnect(sockets[0]!)
    assert.equal(lobby.room_count, 1)
    // player b also disconnects: room stays alive until 60 s pass
    lobby.disconnect(sockets[1]!)
    assert.equal(lobby.room_count, 1)
    for (let i = 0; i < 1220; i += 1) pass(STEP_MS)
    assert.equal(lobby.room_count, 0)
  })

  test('leave message removes player from active trip immediately', async () => {
    const { sockets, lobby, pass, say } = await open_room(['a', 'b'])
    for (const socket of sockets) await say(socket, { t: 'ready', on: true })
    pass(3000)
    await loaded()
    await say(sockets[0]!, { t: 'leave' })
    await say(sockets[1]!, { t: 'leave' })
    assert.equal(lobby.room_count, 0)
  })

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

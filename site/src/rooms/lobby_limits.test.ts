// tests: how many rooms, tabs and wrong codes, bad messages, and coming back mid-trip
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { CLOSE_BAD_MESSAGE, CLOSE_IDLE, CLOSE_OTHER_TAB, CLOSE_STOPPING, MSG_PARTY_STATE, STEP_MS } from '../shared/party_protocol'
import { EMPTY_ROOM_MS, IDLE_ROOM_MS, MAX_ROOMS, MAX_SOCKETS, parse_message } from './lobby_messages'
import { MAX_WRONG_CODES, WRONG_CODES_MS } from './wrong_codes'
import { loaded, open_lobby, open_room } from './test_help'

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

})

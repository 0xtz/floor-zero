import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { describe, test } from 'node:test'
import { is_in_party, is_older_than_party, mark_in_party, unmark_in_party } from '../lib/save-hero'
import { STEP_MS, compile_surface_wasm, type RoomSocket } from './room'
import {
  CLOSE_LOST_TIMEOUT,
  LOST_AFTER_MS,
  LOST_HOME_MS,
  MSG_PARTY_STATE,
  PARTY_HEADER,
  PARTY_LOST_AT,
  PARTY_PLACES_AT,
  PARTY_SAVE_WORDS,
  PARTY_STATE_HEADER_BYTES,
  PartyGame,
  decode_party_keys,
  encode_party_keys,
} from './party_game'

const SITE_DIR = path.resolve(import.meta.dirname, '..', '..')
const wasm_module = compile_surface_wasm(
  new Uint8Array(fs.readFileSync(path.resolve(SITE_DIR, '..', 'game', 'web', 'surface.wasm'))),
)

class FakeSocket implements RoomSocket {
  bytes: Uint8Array[] = []
  json: any[] = []
  close_code: number | null = null

  send(data: Uint8Array | string): void {
    if (typeof data === 'string') this.json.push(JSON.parse(data))
    else this.bytes.push(new Uint8Array(data))
  }

  close(code?: number): void {
    this.close_code ??= code ?? 1000
  }
}

function make_save(level = 0, potions = 0): number[] {
  const words = new Array<number>(PARTY_SAVE_WORDS).fill(0)
  words[0] = 1 // SAVE_VERSION
  words[1] = level
  words[2] = 20 + level * 5
  words[5] = 1 // in town
  words[6] = 1 // floor 1
  words[18] = potions // POTION index
  return words
}

function read_latest_floats(socket: FakeSocket): Float32Array {
  const buf = socket.bytes.filter((b) => b[0] === MSG_PARTY_STATE).at(-1)!
  const num_floats = new DataView(buf.buffer, buf.byteOffset, buf.byteLength).getUint16(8, true)
  const floats = new Float32Array(num_floats)
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  for (let i = 0; i < num_floats; i += 1) {
    floats[i] = view.getFloat32(PARTY_STATE_HEADER_BYTES + i * 4, true)
  }
  return floats
}

describe('party_game', () => {
  test('bad messages and oversized payloads close only the sender, others play on', () => {
    let now = 1000
    const s1 = new FakeSocket()
    const s2 = new FakeSocket()
    const game = new PartyGame(
      wasm_module,
      [
        { account_id: 'u1', seat: 1, socket: s1, name: 'A', avatar_id: 'explorer', save_words: make_save(2), save_hero: async () => {}, unlock_account: () => {} },
        { account_id: 'u2', seat: 2, socket: s2, name: 'B', avatar_id: 'moss_scout', save_words: make_save(2), save_hero: async () => {}, unlock_account: () => {} },
      ],
      { now: () => now, seed: 42 },
    )

    assert.equal(decode_party_keys('{"bad":true}'), null)
    assert.equal(decode_party_keys(new Uint8Array(17)), null)
    assert.equal(decode_party_keys(new Uint8Array(5)), null)
    // invalid dx (3)
    const bad_dx = encode_party_keys(1, 0, 0, 1)
    bad_dx[1] = 3
    assert.equal(decode_party_keys(bad_dx), null)
    // disallowed key bit (IS_TOUCH = 32)
    assert.equal(decode_party_keys(encode_party_keys(0, 0, 32, 1)), null)

    // send oversized message from s1
    assert.equal(game.handle_message(s1, new Uint8Array(17)), false)
    assert.equal(s1.close_code, 1009)
    assert.equal(s2.close_code, null)

    // s2 keeps playing and moving
    const before_x = read_latest_floats(s2)[PARTY_HEADER]
    assert.equal(game.handle_message(s2, encode_party_keys(1, 0, 0, 1)), true)
    for (let i = 0; i < 6; i += 1) {
      now += STEP_MS
      game.advance(now)
    }
    const after_x = read_latest_floats(s2)[PARTY_HEADER]
    assert.ok(after_x > before_x)
  })

  test('rate limit closes only the spamming socket', () => {
    let now = 1000
    const s1 = new FakeSocket()
    const s2 = new FakeSocket()
    const game = new PartyGame(
      wasm_module,
      [
        { account_id: 'u1', seat: 1, socket: s1, name: 'A', avatar_id: 'explorer', save_words: make_save(1), save_hero: async () => {}, unlock_account: () => {} },
        { account_id: 'u2', seat: 2, socket: s2, name: 'B', avatar_id: 'moss_scout', save_words: make_save(1), save_hero: async () => {}, unlock_account: () => {} },
      ],
      { now: () => now, seed: 7 },
    )

    let closed = false
    for (let i = 0; i < 80; i += 1) {
      if (!game.handle_message(s1, encode_party_keys(0, 0, 0, i + 1))) {
        closed = true
        break
      }
    }
    assert.equal(closed, true)
    assert.equal(s1.close_code, 1008)
    assert.equal(s2.close_code, null)
  })

  test('taps count exactly once even when sent twice before a step', () => {
    let now = 1000
    const s1 = new FakeSocket()
    const s2 = new FakeSocket()
    const game = new PartyGame(
      wasm_module,
      [
        { account_id: 'u1', seat: 1, socket: s1, name: 'A', avatar_id: 'explorer', save_words: make_save(1, 2), save_hero: async () => {}, unlock_account: () => {} },
        { account_id: 'u2', seat: 2, socket: s2, name: 'B', avatar_id: 'moss_scout', save_words: make_save(1, 0), save_hero: async () => {}, unlock_account: () => {} },
      ],
      { now: () => now, seed: 11 },
    )
    // send TAPS_SHEET (8192) twice between two steps -> toggles open once, not open-then-closed
    const TAPS_SHEET = 8192
    assert.equal(game.handle_message(s1, encode_party_keys(0, 0, TAPS_SHEET, 1)), true)
    assert.equal(game.handle_message(s1, encode_party_keys(0, 0, TAPS_SHEET, 2)), true)
    now += STEP_MS
    game.advance(now)
    const flags = Math.round(read_latest_floats(s1)[16]!)
    assert.equal(flags & 2, 2)
  })

  test('save returns word 5 = 1 (home), retries failed DB writes, and keeps account locked until saved', async () => {
    let now = 1000
    const saves: number[][] = []
    let fail_once = true
    const unlocked: string[] = []
    const s1 = new FakeSocket()
    const s2 = new FakeSocket()
    mark_in_party('lock_u1')
    assert.equal(is_in_party('lock_u1'), true)

    const game = new PartyGame(
      wasm_module,
      [
        {
          account_id: 'lock_u1',
          seat: 1,
          socket: s1,
          name: 'A',
          avatar_id: 'explorer',
          save_words: make_save(2),
          save_hero: async (words) => {
            if (fail_once) {
              fail_once = false
              throw new Error('temporary db error')
            }
            saves.push(words)
          },
          unlock_account: () => {
            unmark_in_party('lock_u1')
            unlocked.push('lock_u1')
          },
        },
        {
          account_id: 'lock_u2',
          seat: 2,
          socket: s2,
          name: 'B',
          avatar_id: 'moss_scout',
          save_words: make_save(2),
          save_hero: async () => {},
          unlock_account: () => {},
        },
      ],
      { now: () => now, seed: 99 },
    )

    // save while in dungeon returns home state (word 5 = 1)
    const mid_save = game.read_save_words(0)!
    assert.equal(mid_save.length, PARTY_SAVE_WORDS)
    assert.equal(mid_save[5], 1)

    // explicit Leave -> first DB write fails, hero stays locked and queued for retry
    game.leave_player(s1)
    await Promise.resolve()
    await Promise.resolve()
    assert.equal(saves.length, 0)
    assert.equal(unlocked.length, 0)
    assert.equal(is_in_party('lock_u1'), true)

    // after backoff passes, retry succeeds and unlocks
    now += 2000
    game.advance(now)
    await new Promise((r) => setTimeout(r, 20))
    assert.equal(saves.length, 1)
    assert.equal(saves[0]![5], 1)
    assert.equal(unlocked.length, 1)
    assert.equal(is_in_party('lock_u1'), false)
  })

  // two players, and what was saved for each
  function open_two(
    save_hero?: (who: number, words: number[], is_final?: boolean) => Promise<void>,
    words = [make_save(2), make_save(2)],
  ) {
    let now = 1000
    const sockets = [new FakeSocket(), new FakeSocket()]
    const saves: { words: number[]; is_final: boolean }[][] = [[], []]
    const unlocked = [0, 0]
    const game = new PartyGame(wasm_module, sockets.map((socket, i) => ({
      account_id: `u${i}`, seat: i + 1, socket, name: `P${i}`, avatar_id: 'explorer', save_words: words[i]!,
      save_hero: async (saved: number[], is_final = false) => {
        await save_hero?.(i, saved, is_final)
        saves[i]!.push({ words: saved, is_final })
      },
      unlock_account: () => { unlocked[i]! += 1 },
    })), { now: () => now, seed: 5 })
    return { game, sockets, saves, unlocked, pass: (ms: number) => { now += ms; return game.advance(now) } }
  }

  test('who went home first is never saved again, also when the others end in one slow step', async () => {
    // with a scroll each of them goes home when he wants
    let word = -1
    for (let i = 18; i < 39 && word < 0; i += 1) {
      const words = make_save(2)
      words[i] = 1
      const { game, sockets, pass } = open_two(undefined, [words, make_save(2)])
      game.handle_message(sockets[0]!, encode_party_keys(0, 0, 512, 1))
      pass(STEP_MS)
      if (sockets[0]!.json.some(({ t }) => t === 'done')) word = i
    }
    assert.ok(word > 0, 'no scroll found')
    const with_scroll = () => { const words = make_save(2); words[word] = 1; return words }
    const { game, sockets, saves, unlocked, pass } = open_two(undefined, [with_scroll(), with_scroll()])
    game.handle_message(sockets[0]!, encode_party_keys(0, 0, 512, 1))
    pass(STEP_MS)
    await new Promise((resolve) => setImmediate(resolve))
    assert.deepEqual([saves[0]!.length, saves[1]!.length, ...unlocked], [1, 0, 1, 0])
    game.handle_message(sockets[1]!, encode_party_keys(0, 0, 512, 1))
    // five steps at once: in the second one nobody is down there any more
    assert.ok(pass(STEP_MS * 5) >= 1)
    await new Promise((resolve) => setImmediate(resolve))
    assert.deepEqual([saves[0]!.length, saves[1]!.length, ...unlocked], [1, 1, 1, 1])
    assert.equal(game.is_over, true)
  })

  test('stopping waits for a write on its way, and writes the newest hero after it', async () => {
    let let_go = () => {}
    let writes = 0
    const { game, sockets, saves, unlocked } = open_two(async (who) => {
      if (who !== 0) return
      writes += 1
      if (writes === 1) await new Promise<void>((resolve) => { let_go = resolve })
      if (writes === 2) throw new Error('database is away (this line is expected)')
    })
    game.leave_player(sockets[0]!)
    const stopping = game.stop_and_save()
    let is_stopped = false
    void stopping.then(() => { is_stopped = true })
    await new Promise((resolve) => setTimeout(resolve, 20))
    assert.equal(is_stopped, false)
    let_go()
    await stopping
    assert.deepEqual([saves[0]!.length, saves[1]!.length, ...unlocked], [1, 1, 1, 1])
  })

  test('a press shorter than a step still counts', () => {
    const { game, sockets, pass } = open_two()
    const swing_ms = () => read_latest_floats(sockets[0]!)[PARTY_HEADER + 4]!
    const before = swing_ms()
    game.handle_message(sockets[0]!, encode_party_keys(0, 0, 1, 1))
    game.handle_message(sockets[0]!, encode_party_keys(0, 0, 0, 2))
    pass(STEP_MS)
    assert.ok(swing_ms() < before, `${before} -> ${swing_ms()}`)
  })

  test('a browser that loaded the hero before the trip may not save over it', () => {
    const saves = ((globalThis as any).__floor_zero_party_saves ??= new Map())
    assert.equal(is_older_than_party('solo', undefined), false)
    saves.set('p', '2026-12-31 12:00:05.5+00')
    for (const based_on of [undefined, null, 7, '2026-12-31 12:00:05+00', '2026-12-31 12:00:05.49+00', '2026-12-30 23:00:00+00']) assert.equal(is_older_than_party('p', based_on), true, String(based_on))
    for (const based_on of ['2026-12-31 12:00:05.5+00', '2026-12-31 12:00:05.51+00', '2026-12-31 12:00:06+00']) assert.equal(is_older_than_party('p', based_on), false, based_on)
    saves.delete('p')
  })

  test('dead hero watches until the last friend leaves, ignores keys, and is saved once', async () => {
    const { game, sockets, saves, unlocked, pass } = open_two(undefined, [make_save(0), make_save(6)])
    // send player 0 walking toward monsters until he falls and times out (20 s) or wait max 60 s
    let saw_watching = false
    for (let i = 0; i < 1200 && !saw_watching; i += 1) {
      game.handle_message(sockets[0]!, encode_party_keys(0, -1, 0, i + 1))
      game.handle_message(sockets[1]!, encode_party_keys(0, 1, 1, i + 1))
      pass(STEP_MS)
      saw_watching = sockets[0]!.json.some((m) => m.t === 'done' && m.why === 'dead' && m.watching === true)
    }
    assert.equal(saw_watching, true, 'player 0 should fall, time out, and watch')
    await new Promise((resolve) => setImmediate(resolve))
    const saves_at_death = saves[0]!.length
    const bytes_before = sockets[0]!.bytes.length
    assert.equal(unlocked[0], 1)
    // valid key press while watching is ignored and keeps the socket open
    assert.equal(game.handle_message(sockets[0]!, encode_party_keys(1, 0, 1, 9999)), true)
    assert.equal(sockets[0]!.close_code, null)
    pass(STEP_MS)
    assert.ok(sockets[0]!.bytes.length > bytes_before)
    // watcher receives live floor view (watch_who = 1)
    const watch_floats = read_latest_floats(sockets[0]!)
    assert.equal(Math.round(watch_floats[60]!), 1)
    // when the last friend leaves, watcher gets final done and is not saved again
    game.leave_player(sockets[1]!)
    await new Promise((resolve) => setImmediate(resolve))
    assert.equal(sockets[0]!.json.some((m) => m.t === 'done' && m.why === 'dead' && !m.watching), true)
    assert.equal(saves[0]!.length, saves_at_death)
  })

  test('gone for 10 seconds: silent socket is marked lost, stays locked, and reconnects cleanly', async () => {
    const { game, sockets, saves, unlocked, pass } = open_two(undefined, [make_save(4), make_save(4)])
    // player 1 is in a hidden tab: no keys, only answers to pings. player 0 goes silent for 5 s
    for (let i = 0; i < 100; i += 1) {
      if (i % 40 === 0) game.heard(sockets[1]!)
      pass(STEP_MS)
    }
    assert.equal(sockets[0]!.close_code, CLOSE_LOST_TIMEOUT)
    assert.equal(sockets[1]!.close_code, null)
    assert.equal(Math.round(read_latest_floats(sockets[1]!)[PARTY_LOST_AT]!), 1)
    assert.equal(saves[0]!.length, 0)
    assert.equal(unlocked[0], 0)
    // 10 s later player 0 reconnects with the same account
    for (let i = 0; i < 200; i += 1) {
      if (i % 20 === 0) game.handle_message(sockets[1]!, encode_party_keys(0, 0, 0, 200 + i))
      pass(STEP_MS)
    }
    const rejoined = new FakeSocket()
    const res = game.rejoin_player('u0', rejoined)
    assert.ok(res !== null && res.seat === 1)
    game.send_state_to('u0')
    assert.equal(Math.round(read_latest_floats(rejoined)[PARTY_LOST_AT]!), 0)
    assert.equal(saves[0]!.length, 0)
    assert.equal(unlocked[0], 0)
    // player 0 keeps playing and moving
    assert.equal(game.handle_message(rejoined, encode_party_keys(1, 0, 0, 1)), true)
    pass(STEP_MS)
    assert.equal(game.is_over, false)
  })

  test('gone for 70 seconds: goes home with trip after 60 s, saved once with is_final and unlocked', async () => {
    const { game, sockets, saves, unlocked, pass } = open_two(undefined, [make_save(4), make_save(4)])
    game.remove_player(sockets[0]!)
    // at 59 s still lost in the dungeon, not saved or unlocked
    for (let i = 0; i < 1180; i += 1) {
      if (i % 20 === 0) game.handle_message(sockets[1]!, encode_party_keys(0, 0, 0, i + 1))
      pass(STEP_MS)
    }
    assert.equal(saves[0]!.length, 0)
    assert.equal(unlocked[0], 0)
    assert.equal(Math.round(read_latest_floats(sockets[1]!)[PARTY_LOST_AT]!), 1)
    // past 60 s (70 s total) player 0 is home, saved once with is_final = true, unlocked
    for (let i = 0; i < 220; i += 1) {
      if (i % 20 === 0) game.handle_message(sockets[1]!, encode_party_keys(0, 0, 0, 2000 + i))
      pass(STEP_MS)
    }
    await new Promise((resolve) => setImmediate(resolve))
    assert.equal(saves[0]!.length, 1)
    assert.equal(saves[0]![0]!.is_final, true)
    assert.equal(saves[0]![0]!.words[5], 1)
    assert.equal(unlocked[0], 1)
    assert.equal(Math.round(read_latest_floats(sockets[1]!)[PARTY_PLACES_AT]!), 3)
  })

  test('all gone: both disconnect, room finishes after 60 s, both saved once and unlocked', async () => {
    const { game, sockets, saves, unlocked, pass } = open_two(undefined, [make_save(4), make_save(4)])
    game.remove_player(sockets[0]!)
    game.remove_player(sockets[1]!)
    assert.equal(game.is_over, false)
    // still alive just before 60 s
    for (let i = 0; i < Math.floor((LOST_HOME_MS - 1000) / STEP_MS); i += 1) pass(STEP_MS)
    assert.equal(game.is_over, false)
    assert.deepEqual([saves[0]!.length, saves[1]!.length, ...unlocked], [0, 0, 0, 0])
    // past 60 s both go home and game ends
    for (let i = 0; i < 40; i += 1) pass(STEP_MS)
    await new Promise((resolve) => setImmediate(resolve))
    assert.equal(game.is_over, true)
    assert.deepEqual([saves[0]!.length, saves[1]!.length, ...unlocked], [1, 1, 1, 1])
    assert.equal(saves[0]![0]!.is_final, true)
    assert.equal(saves[1]![0]!.is_final, true)
  })

  test('gone and dead: lost weak hero dies normally, loses trip, saved once and unlocked', async () => {
    const { game, sockets, saves, unlocked, pass } = open_two(undefined, [make_save(0), make_save(6)])
    // player 0 walks into monsters without swinging until HP is low, then disconnects
    let seq = 1
    for (let i = 0; i < 1200; i += 1) {
      if (i % 20 === 0) {
        game.handle_message(sockets[0]!, encode_party_keys(0, -1, 0, seq++))
        game.handle_message(sockets[1]!, encode_party_keys(0, 0, 0, seq++))
      }
      pass(STEP_MS)
      const hp0 = read_latest_floats(sockets[0]!)[3]!
      if (hp0 === 0) break
    }
    // disconnect right as player 0 is down (> 50 px away from player 1) so he dies while lost
    assert.equal(read_latest_floats(sockets[0]!)[PARTY_PLACES_AT], 2)
    game.remove_player(sockets[0]!)
    for (let i = 0; i < 450; i += 1) {
      if (i % 20 === 0) game.handle_message(sockets[1]!, encode_party_keys(0, 0, 0, seq++))
      pass(STEP_MS)
      if (saves[0]!.length > 0) break
    }
    await new Promise((resolve) => setImmediate(resolve))
    assert.equal(saves[0]!.length, 1)
    assert.equal(saves[0]![0]!.is_final, true)
    assert.equal(saves[0]![0]!.words[5], 1)
    assert.equal(saves[0]![0]!.words[4], 0) // trip_xp lost on death
    assert.equal(unlocked[0], 1)
    assert.equal(unlocked[1], 0)
  })

  test('update (SIGTERM) with slow DB saves all heroes, tells everyone updated, and ignores already-home hero', async () => {
    let p1_tries = 0
    const { game, sockets, saves, unlocked, pass } = open_two(async (who) => {
      if (who === 0) await new Promise((resolve) => setTimeout(resolve, 60))
      if (who === 1) {
        p1_tries += 1
        if (p1_tries === 1) throw new Error('slow db blip (expected)')
        await new Promise((resolve) => setTimeout(resolve, 40))
      }
    }, [make_save(3), make_save(3)])
    pass(LOST_AFTER_MS / 5)
    const start = performance.now()
    await game.stop_and_save()
    const elapsed = performance.now() - start
    assert.ok(elapsed < 10_000, `stop_and_save took ${elapsed} ms`)
    assert.deepEqual([saves[0]!.length, saves[1]!.length, ...unlocked], [1, 1, 1, 1])
    assert.equal(saves[0]![0]!.is_final, true)
    assert.equal(saves[1]![0]!.is_final, true)
    assert.equal(sockets[0]!.json.some((m) => m.t === 'done' && m.why === 'updated'), true)
    assert.equal(sockets[1]!.json.some((m) => m.t === 'done' && m.why === 'updated'), true)
  })

  test('who was helped up and goes home later is home, not dead', async () => {
    // the scroll, see the test above
    const weak = make_save(0)
    weak[36] = 1
    const { game, sockets, saves, pass } = open_two(undefined, [weak, make_save(14)])
    const place = () => read_latest_floats(sockets[0]!)[39]
    const until = (wanted: number) => {
      for (let i = 0; i < 2400 && place() !== wanted; i += 1) {
        if (i % 20 === 0) {
          game.handle_message(sockets[0]!, encode_party_keys(0, 0, 0, i + 1))
          game.handle_message(sockets[1]!, encode_party_keys(0, 0, 0, i + 1))
        }
        pass(STEP_MS)
      }
      assert.equal(place(), wanted)
    }
    pass(STEP_MS)
    // both stay in the doorway: the monsters come, and the friend is near enough to help
    until(2)
    until(1)
    game.handle_message(sockets[0]!, encode_party_keys(0, 0, 512, 1))
    pass(STEP_MS)
    await new Promise((resolve) => setImmediate(resolve))
    assert.deepEqual(sockets[0]!.json.filter(({ t }) => t === 'done'), [{ t: 'done', why: 'home' }])
    assert.equal(saves[0]!.length, 1)
  })

  test('30 minutes of fake clock (36,000 steps) keeps wasm memory bounded', () => {
    let now = 1000
    const s1 = new FakeSocket()
    const s2 = new FakeSocket()
    const game = new PartyGame(
      wasm_module,
      [
        { account_id: 'm1', seat: 1, socket: s1, name: 'A', avatar_id: 'explorer', save_words: make_save(5), save_hero: async () => {}, unlock_account: () => {} },
        { account_id: 'm2', seat: 2, socket: s2, name: 'B', avatar_id: 'moss_scout', save_words: make_save(5), save_hero: async () => {}, unlock_account: () => {} },
      ],
      { now: () => now, seed: 1234 },
    )

    // prevent FakeSocket arrays from accumulating packets during the memory benchmark
    s1.send = () => {}
    s2.send = () => {}

    const heap_start = process.memoryUsage().heapUsed
    for (let i = 0; i < 36_000; i += 1) {
      if (i % 40 === 0) {
        const dx = (i / 40) % 2 === 0 ? 1 : -1
        game.handle_message(s1, encode_party_keys(dx, 0, 1, i + 1))
        game.handle_message(s2, encode_party_keys(-dx, 0, 1, i + 1))
      }
      now += STEP_MS
      game.advance(now)
    }
    const heap_end = process.memoryUsage().heapUsed
    const growth_mb = (heap_end - heap_start) / (1024 * 1024)
    assert.ok(growth_mb < 30, `JS heap grew too much: ${growth_mb.toFixed(1)} MB`)
    console.log(`30m fake-clock party heap delta: ${growth_mb.toFixed(2)} MB (start=${(heap_start / 1048576).toFixed(1)} MB, end=${(heap_end / 1048576).toFixed(1)} MB)`)
  })
})

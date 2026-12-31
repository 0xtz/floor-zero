import assert from 'node:assert/strict'
import { spawn, type ChildProcessByStdio } from 'node:child_process'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import type { Readable } from 'node:stream'
import { after, before, describe, test } from 'node:test'
import {
  CLIENT_MSG_BYTES,
  KEY_DOWN,
  KEY_LEFT,
  KEY_RIGHT,
  KEY_UP,
  MAX_CATCHUP_STEPS,
  MAX_PLAYERS,
  MSG_INPUT,
  MSG_STATE,
  MSG_WELCOME,
  SAFE_FLOOR,
  STALE_CLIENT_MS,
  STEP_MS,
  WalkRoom,
  compile_surface_wasm,
  decode_input,
  decode_state,
  encode_input,
  type PlayerSnapshot,
  type RoomSocket,
} from './room'

type BunWebSocketCtor = new (
  url: string,
  options?: { headers?: Record<string, string> },
) => WebSocket

const BunWebSocket = WebSocket as unknown as BunWebSocketCtor

const SITE_DIR = path.resolve(import.meta.dirname, '..', '..')
const WASM_PATH = path.resolve(SITE_DIR, '..', 'game', 'web', 'surface.wasm')

class MockSocket implements RoomSocket {
  sent: Uint8Array[] = []
  closed = false
  close_code: number | undefined
  close_reason: string | undefined

  send(data: Uint8Array | string): void {
    if (typeof data !== 'string') this.sent.push(new Uint8Array(data))
  }

  close(code?: number, reason?: string): void {
    this.closed = true
    this.close_code = code
    this.close_reason = reason
  }
}

interface RawUpgradeResponse {
  status: number
  headers: Record<string, string>
}

function raw_ws_upgrade(
  port: number,
  target: string,
  origin?: string,
): Promise<RawUpgradeResponse> {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: '127.0.0.1', port }, () => {
      const lines = [
        `GET ${target} HTTP/1.1`,
        `Host: 127.0.0.1:${port}`,
        'Upgrade: websocket',
        'Connection: Upgrade',
        'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==',
        'Sec-WebSocket-Version: 13',
        ...(origin !== undefined ? [`Origin: ${origin}`] : []),
        '',
        '',
      ]
      socket.write(lines.join('\r\n'))
    })

    let buf = Buffer.alloc(0)
    socket.on('error', reject)
    socket.on('data', (chunk) => {
      buf = Buffer.concat([buf, typeof chunk === 'string' ? Buffer.from(chunk) : chunk])
      const split = buf.indexOf('\r\n\r\n')
      if (split === -1) return
      const head = buf.subarray(0, split).toString('utf8').split('\r\n')
      const match = head[0]?.match(/^HTTP\/\d\.\d\s+(\d+)/)
      const status = match ? Number(match[1]) : 0
      const headers: Record<string, string> = {}
      for (const line of head.slice(1)) {
        const idx = line.indexOf(':')
        if (idx !== -1) {
          headers[line.slice(0, idx).trim().toLowerCase()] = line.slice(idx + 1).trim()
        }
      }
      socket.destroy()
      resolve({ status, headers })
    })
  })
}

type ServerProc = ChildProcessByStdio<null, Readable, Readable>

function start_test_server(room_test: boolean): Promise<{ proc: ServerProc; port: number }> {
  return new Promise((resolve, reject) => {
    const clean_env: Record<string, string> = {}
    for (const [k, v] of Object.entries(process.env)) {
      if (v !== undefined && k !== 'DATABASE_URL' && k !== 'BETTER_AUTH_SECRET' && k !== 'ROOM_TEST') {
        clean_env[k] = v
      }
    }
    clean_env.PORT = '0'
    // empty and not left out, or bun reads the real one from site/.env
    clean_env.DATABASE_URL = ''
    if (room_test) {
      clean_env.ROOM_TEST = '1'
    }

    const proc = spawn('bun', ['server.ts'], {
      cwd: SITE_DIR,
      env: clean_env,
      stdio: ['ignore', 'pipe', 'pipe'],
    })

    let out = ''
    let err = ''
    let settled = false

    proc.stdout.on('data', (chunk: Buffer) => {
      out += chunk.toString('utf8')
      const match = out.match(/listening on http:\/\/0\.0\.0\.0:(\d+)/)
      if (match && !settled) {
        settled = true
        resolve({ proc, port: Number(match[1]) })
      }
    })
    proc.stderr.on('data', (chunk: Buffer) => {
      err += chunk.toString('utf8')
    })
    proc.on('exit', (code) => {
      if (!settled) {
        settled = true
        reject(new Error(`server exited (${code}): ${out} ${err}`))
      }
    })
  })
}

async function stop_proc(proc: ServerProc | null): Promise<void> {
  if (!proc || proc.exitCode !== null) return
  proc.kill('SIGTERM')
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      proc.kill('SIGKILL')
      resolve()
    }, 3_000)
    proc.once('exit', () => {
      clearTimeout(timer)
      resolve()
    })
  })
}

interface WsClient {
  ws: WebSocket
  id: number
  states: Array<{ tick: number; players: PlayerSnapshot[] }>
  closed: Promise<{ code: number; reason: string }>
  send_input: (keys: number, seq: number) => void
  wait_for_state: (pred: (players: PlayerSnapshot[]) => boolean, timeout_ms?: number) => Promise<PlayerSnapshot[]>
}

function connect_client(port: number): Promise<WsClient> {
  return new Promise((resolve, reject) => {
    const ws = new BunWebSocket(`ws://127.0.0.1:${port}/ws/room-test`, {
      headers: { Origin: `http://127.0.0.1:${port}` },
    })
    ws.binaryType = 'arraybuffer'

    const states: Array<{ tick: number; players: PlayerSnapshot[] }> = []
    const waiters: Array<{
      pred: (players: PlayerSnapshot[]) => boolean
      resolve: (players: PlayerSnapshot[]) => void
    }> = []

    let my_id = 0
    let opened = false

    let resolve_closed!: (v: { code: number; reason: string }) => void
    const closed = new Promise<{ code: number; reason: string }>((res) => {
      resolve_closed = res
    })

    const timeout = setTimeout(() => {
      if (!opened) reject(new Error('Timed out waiting for welcome'))
    }, 3_000)

    ws.addEventListener('message', (event) => {
      if (!(event.data instanceof ArrayBuffer)) return
      const bytes = new Uint8Array(event.data)
      if (bytes.byteLength >= 2 && bytes[0] === MSG_WELCOME) {
        my_id = bytes[1] ?? 0
        if (!opened) {
          opened = true
          clearTimeout(timeout)
          resolve({
            ws,
            id: my_id,
            states,
            closed,
            send_input(keys: number, seq: number) {
              ws.send(encode_input(keys, seq))
            },
            wait_for_state(pred, timeout_ms = 3_000) {
              const latest = states[states.length - 1]
              if (latest && pred(latest.players)) {
                return Promise.resolve(latest.players)
              }
              return new Promise<PlayerSnapshot[]>((res, rej) => {
                const t = setTimeout(() => rej(new Error('Timed out waiting for room state')), timeout_ms)
                waiters.push({
                  pred,
                  resolve: (players) => {
                    clearTimeout(t)
                    res(players)
                  },
                })
              })
            },
          })
        }
        return
      }
      if (bytes[0] === MSG_STATE) {
        const parsed = decode_state(bytes)
        if (!parsed) return
        states.push(parsed)
        for (let i = waiters.length - 1; i >= 0; i -= 1) {
          const w = waiters[i]!
          if (w.pred(parsed.players)) {
            waiters.splice(i, 1)
            w.resolve(parsed.players)
          }
        }
      }
    })

    ws.addEventListener('close', (event) => {
      resolve_closed({ code: event.code, reason: event.reason })
      if (!opened) {
        clearTimeout(timeout)
        reject(new Error(`Closed before welcome: ${event.code} ${event.reason}`))
      }
    })

    ws.addEventListener('error', () => {
      if (!opened) {
        clearTimeout(timeout)
        reject(new Error('WebSocket error before welcome'))
      }
    })
  })
}

describe('WalkRoom unit rules', () => {
  const wasm_module = compile_surface_wasm(new Uint8Array(fs.readFileSync(WASM_PATH)))

  test('decode_input accepts valid 8-byte binary input and rejects bad lengths/shapes', () => {
    const valid = encode_input(KEY_RIGHT | KEY_UP, 42)
    assert.equal(valid.byteLength, CLIENT_MSG_BYTES)
    assert.deepEqual(decode_input(valid), { keys: KEY_RIGHT | KEY_UP, seq: 42 })

    // too long (> 16 bytes)
    assert.equal(decode_input(new Uint8Array(17)), null)
    // wrong length (not 8)
    assert.equal(decode_input(new Uint8Array(4)), null)
    assert.equal(decode_input(new Uint8Array(12)), null)
    // text / JSON rejected
    assert.equal(decode_input('{"keys":1}'), null)
    // wrong message type
    const bad_type = new Uint8Array([9, 0, 0, 0, 1, 0, 0, 0])
    assert.equal(decode_input(bad_type), null)
    // invalid key bits (> 15)
    const bad_keys = new Uint8Array([MSG_INPUT, 0x10, 0, 0, 1, 0, 0, 0])
    assert.equal(decode_input(bad_keys), null)
    // non-zero reserved bytes
    const bad_reserved = new Uint8Array([MSG_INPUT, 0, 1, 0, 1, 0, 0, 0])
    assert.equal(decode_input(bad_reserved), null)
  })

  test('a player who walks into the south or north door is put back in the middle of floor 6', () => {
    let now = 0
    const room = new WalkRoom(wasm_module, () => now)
    const sock = new MockSocket()
    const id = room.add_player(sock)
    assert.equal(id, 1)

    const start = room.snapshot()[0]!
    assert.ok(start.x > 900 && start.x < 1100, `expected centered spawn x, got ${start.x}`)
    assert.ok(start.y > 750 && start.y < 900, `expected middle of floor 6 spawn y, got ${start.y}`)

    // walk south into the exit door (town) -> should reset back to start position in the middle
    room.handle_message(sock, encode_input(KEY_DOWN, 1))
    let reset_from_south = false
    let prev_y = start.y
    for (let i = 0; i < 120; i += 1) {
      if (i % 10 === 0) room.handle_message(sock, encode_input(KEY_DOWN, i + 2))
      now += STEP_MS
      room.advance(now)
      const cur = room.snapshot()[0]!
      if (cur.y < prev_y - 200) {
        reset_from_south = true
        assert.ok(Math.abs(cur.x - start.x) < 1)
        assert.ok(Math.abs(cur.y - start.y) < 1)
        break
      }
      prev_y = cur.y
    }
    assert.equal(reset_from_south, true, 'expected south door walk to reset hero back to middle')

    // walk around the middle campfire (go right, then up, then left, then up into north stairs)
    const walk = (keys: number, steps: number, seq_start: number): boolean => {
      let seq = seq_start
      let y_before = room.snapshot()[0]!.y
      for (let i = 0; i < steps; i += 1) {
        if (i % 10 === 0) room.handle_message(sock, encode_input(keys, ++seq))
        now += STEP_MS
        room.advance(now)
        const cur = room.snapshot()[0]!
        // north door reset jumps y from ~300 back down to ~840
        if (cur.y > y_before + 300) {
          assert.ok(Math.abs(cur.x - start.x) < 1)
          assert.ok(Math.abs(cur.y - start.y) < 1)
          return true
        }
        y_before = cur.y
      }
      return false
    }

    walk(KEY_RIGHT, 25, 100)
    walk(KEY_UP, 60, 150)
    walk(KEY_LEFT, 25, 200)
    const reset_from_north = walk(KEY_UP, 100, 250)
    assert.equal(reset_from_north, true, 'expected north door walk to reset hero back to middle')
    room.stop()
  })

  test('a late server makes up at most 5 steps', () => {
    let now = 0
    const room = new WalkRoom(wasm_module, () => now)
    const sock = new MockSocket()
    room.add_player(sock)
    room.handle_message(sock, encode_input(KEY_RIGHT, 1))

    // simulate a 1000 ms stall (20 steps worth of time): must cap at 5 steps
    now += 1_000
    const ran = room.advance(now)
    assert.equal(ran, MAX_CATCHUP_STEPS)
    assert.equal(room.current_tick, MAX_CATCHUP_STEPS)

    // the next normal 50 ms tick runs exactly 1 step (no leftover debt)
    now += STEP_MS
    const next_ran = room.advance(now)
    assert.equal(next_ran, 1)
    assert.equal(room.current_tick, MAX_CATCHUP_STEPS + 1)
    room.stop()
  })

  test('a silent client is removed within 5 seconds', () => {
    let now = 0
    const room = new WalkRoom(wasm_module, () => now)
    const active = new MockSocket()
    const silent = new MockSocket()
    room.add_player(active)
    room.add_player(silent)
    assert.equal(room.player_count, 2)

    // active client keeps sending heartbeats; silent client stops
    for (let t = 0; t < STALE_CLIENT_MS; t += 1_000) {
      now += 1_000
      room.handle_message(active, encode_input(0, t + 1))
      room.advance(now)
    }
    assert.equal(room.player_count, 1)
    assert.equal(silent.closed, true)
    assert.equal(active.closed, false)
    assert.equal(room.snapshot()[0]?.id, 1)
    room.stop()
  })

  test('max 3 players enforced and invalid message closes only sender', () => {
    let now = 0
    const room = new WalkRoom(wasm_module, () => now)
    const sockets = Array.from({ length: MAX_PLAYERS }, () => new MockSocket())
    for (let i = 0; i < MAX_PLAYERS; i += 1) {
      assert.equal(room.add_player(sockets[i]!), i + 1)
    }
    assert.equal(room.add_player(new MockSocket()), null)

    // sender 2 sends a 20-byte message -> only sender 2 closes
    const ok = room.handle_message(sockets[1]!, new Uint8Array(20))
    assert.equal(ok, false)
    assert.equal(sockets[1]!.closed, true)
    assert.equal(sockets[0]!.closed, false)
    assert.equal(sockets[2]!.closed, false)
    assert.equal(room.player_count, 2)

    // remaining players keep stepping cleanly
    now += STEP_MS
    assert.equal(room.advance(now), 1)
    room.stop()
  })
})

describe('site/server.ts room_test WebSocket integration', () => {
  let room_proc: ServerProc | null = null
  let room_port = 0
  let normal_proc: ServerProc | null = null
  let normal_port = 0

  before(async () => {
    const started_room = await start_test_server(true)
    room_proc = started_room.proc
    room_port = started_room.port

    const started_normal = await start_test_server(false)
    normal_proc = started_normal.proc
    normal_port = started_normal.port
  })

  after(async () => {
    await stop_proc(room_proc)
    await stop_proc(normal_proc)
  })

  test('without ROOM_TEST=1 there is no WebSocket endpoint', async () => {
    const res = await raw_ws_upgrade(normal_port, '/ws/room-test', `http://127.0.0.1:${normal_port}`)
    assert.notEqual(res.status, 101)
    assert.equal(res.status, 404)
  })

  test('wrong or missing Origin is refused with 403', async () => {
    const no_origin = await raw_ws_upgrade(room_port, '/ws/room-test')
    assert.equal(no_origin.status, 403)

    const wrong_host = await raw_ws_upgrade(room_port, '/ws/room-test', 'http://evil.example')
    assert.equal(wrong_host.status, 403)

    const wrong_port = await raw_ws_upgrade(room_port, '/ws/room-test', 'http://127.0.0.1:9999')
    assert.equal(wrong_port.status, 403)
  })

  test('two clients join and each sees the other move, then closed client disappears within 5s', async () => {
    const a = await connect_client(room_port)
    const b = await connect_client(room_port)
    assert.notEqual(a.id, b.id)

    try {
      const initial = await b.wait_for_state((ps) => ps.length === 2)
      const a_start = initial.find((p) => p.id === a.id)!
      assert.ok(a_start)

      // player A walks right
      a.send_input(KEY_RIGHT, 1)
      const moved_for_b = await b.wait_for_state((ps) => {
        const pa = ps.find((p) => p.id === a.id)
        return pa !== undefined && pa.x > a_start.x + 20
      })
      const pa_after = moved_for_b.find((p) => p.id === a.id)!
      assert.ok(pa_after.x > a_start.x + 20)
      assert.equal(pa_after.last_seq, 1)

      // player B closes -> A sees B gone well within 5 seconds
      const closed_at = performance.now()
      b.ws.close()
      await b.closed
      await a.wait_for_state((ps) => ps.length === 1 && ps[0]?.id === a.id, 4_500)
      const gone_ms = performance.now() - closed_at
      assert.ok(gone_ms < 5_000, `expected removal < 5000 ms, got ${gone_ms}`)
    } finally {
      a.ws.close()
      b.ws.close()
      await Promise.all([a.closed, b.closed])
    }
  })

  test('fourth client is refused while 3 are connected', async () => {
    const clients = await Promise.all([
      connect_client(room_port),
      connect_client(room_port),
      connect_client(room_port),
    ])

    try {
      const fourth = await raw_ws_upgrade(room_port, '/ws/room-test', `http://127.0.0.1:${room_port}`)
      assert.equal(fourth.status, 409)
    } finally {
      for (const c of clients) c.ws.close()
      await Promise.all(clients.map((c) => c.closed))
    }
  })

  test('too long and badly shaped messages close only the sender', async () => {
    const good = await connect_client(room_port)
    const too_long = await connect_client(room_port)
    const bad_shape = await connect_client(room_port)

    try {
      await good.wait_for_state((ps) => ps.length === 3)

      // send > 16 bytes
      too_long.ws.send(new Uint8Array(24))
      const long_closed = await too_long.closed
      assert.equal(long_closed.code, 1009)

      // send badly shaped text/JSON message
      bad_shape.ws.send('{"keys":1}')
      const shape_closed = await bad_shape.closed
      assert.equal(shape_closed.code, 1002)

      // good client is undisturbed and still receives ticks
      await good.wait_for_state((ps) => ps.length === 1 && ps[0]?.id === good.id)
      const before_x = good.states[good.states.length - 1]!.players[0]!.x
      good.send_input(KEY_LEFT, 7)
      await good.wait_for_state((ps) => (ps[0]?.x ?? before_x) < before_x - 10)
    } finally {
      good.ws.close()
      await good.closed
    }
  })

  test('serves /game/room_test.html and /game/dist/room_test.js', async () => {
    const html_res = await fetch(`http://127.0.0.1:${room_port}/game/room_test.html`)
    assert.equal(html_res.status, 200)
    const html = await html_res.text()
    assert.ok(html.includes('dist/room_test.js'))

    const js_res = await fetch(`http://127.0.0.1:${room_port}/game/dist/room_test.js`)
    assert.equal(js_res.status, 200)
  })
})

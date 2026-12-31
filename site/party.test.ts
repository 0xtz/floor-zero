// friends connect to the real server.ts, with a made-up site behind it, so no database is needed
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import net from 'node:net'
import { after, before, describe, test } from 'node:test'
import { start_server } from './server'
import { CLOSE_BAD_MESSAGE, CLOSE_STOPPING } from './src/rooms/lobby'
import { MSG_PARTY_STATE } from './src/rooms/party_game'

// a site with logins and heroes but without a database: the cookie is the id of the account
const FAKE_SITE = `{
  fetch(request) {
    const id = request.headers.get('cookie')?.match(/^user=(\\w+)$/)?.[1]
    const { pathname } = new URL(request.url)
    if (pathname === '/api/auth/get-session') return Response.json(id ? { user: { id, name: 'Hero ' + id } } : null)
    if (pathname === '/api/stats') return Response.json(id
      ? { signed_in: true, user: { name: 'Hero ' + id }, stats: { avatar_id: 'iron_delver', level: 5, deepest_floor: 2 } }
      : { signed_in: false, user: null, stats: null })
    return new Response('Not Found', { status: 404 })
  },
}`

describe('/ws/party of site/server.ts', () => {
  let started: Awaited<ReturnType<typeof start_server>>
  let port = 0
  before(async () => {
    started = await start_server({ port: 0, room_test: false, save_hero: async () => {}, site_app: new Function(`return ${FAKE_SITE}`)() })
    port = started.server.port!
  })
  after(() => started.stop())

  interface Client {
    ws: WebSocket
    messages: any[]
    closed: Promise<number>
    wait_for: (is_it: (message: any) => boolean) => Promise<any>
  }

  function connect(on_port: number, id: string): Promise<Client> {
    const BunSocket = WebSocket as unknown as new (url: string, options: { headers: Record<string, string> }) => WebSocket
    const ws = new BunSocket(`ws://127.0.0.1:${on_port}/ws/party`, { headers: { origin: `http://127.0.0.1:${on_port}`, cookie: `user=${id}` } })
    const messages: any[] = []
    ws.binaryType = 'arraybuffer'
    ws.onmessage = ({ data }) => { messages.push(typeof data === 'string' ? JSON.parse(data) : { t: 'bytes', data: new Uint8Array(data) }) }
    const closed = new Promise<number>((resolve) => { ws.onclose = ({ code }) => resolve(code) })
    return new Promise((resolve, reject) => {
      ws.onerror = () => reject(new Error('refused'))
      ws.onopen = () => resolve({
        ws,
        messages,
        closed,
        async wait_for(is_it) {
          const until = performance.now() + 5000
          while (performance.now() < until) {
            const found = messages.findLast(is_it)
            if (found) return found
            await Bun.sleep(5)
          }
          throw new Error(`no such message, the last one: ${JSON.stringify(messages.at(-1))}`)
        },
      })
    })
  }
  const say = (client: Client, message: unknown) => client.ws.send(JSON.stringify(message))
  const is_room_of = (count: number) => (message: any) => message.t === 'room' && message.seats.length === count

  const ask = async (headers: Record<string, string>, method = 'GET') => {
    const response = await fetch(`http://127.0.0.1:${port}/ws/party`, {
      method,
      headers: { connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-version': '13', 'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==', ...headers },
    })
    return response.status
  }

  test('only from our own address, and only logged in', async () => {
    const origin = `http://127.0.0.1:${port}`
    assert.equal(await ask({ cookie: 'user=a' }), 403)
    assert.equal(await ask({ cookie: 'user=a', origin: 'https://evil.example' }), 403)
    assert.equal(await ask({ cookie: 'user=a', origin: 'null' }), 403)
    assert.equal(await ask({ cookie: 'user=a', origin: `http://127.0.0.1:${port + 1}` }), 403)
    // behind a proxy with https the page has another address than the server sees
    assert.equal(await ask({ cookie: 'user=a', origin, 'x-forwarded-proto': 'https' }), 403)
    assert.equal(await ask({ origin }), 401)
    assert.equal(await ask({ origin, cookie: 'user=' }), 401)
    assert.equal(await ask({ origin, cookie: 'user=a' }, 'POST'), 405)
  })

  test('the room shows what the database says, the browser only picks the picture', async () => {
    const a = await connect(port, 'a')
    const b = await connect(port, 'b')
    say(a, { t: 'new' })
    const { code } = await a.wait_for(is_room_of(1))
    say(b, { t: 'join', code })
    await b.wait_for(is_room_of(2))
    say(b, { t: 'hero', id: 'gold_fox' })
    const room = await a.wait_for((message) => message.t === 'room' && message.seats[1]?.hero === 'gold_fox')
    assert.deepEqual(room.seats, [
      { seat: 1, name: 'Hero a', hero: 'iron_delver', level: 5, floor: 2, is_ready: false },
      { seat: 2, name: 'Hero b', hero: 'gold_fox', level: 5, floor: 2, is_ready: false },
    ])

    // trying to bring an own name or level closes only the one who tries
    say(b, { t: 'hero', id: 'gold_fox', name: 'King', level: 99 })
    assert.equal(await b.closed, CLOSE_BAD_MESSAGE)
    const c = await connect(port, 'c')
    say(c, { t: 'join', code })
    await c.wait_for(is_room_of(2))
    c.ws.send('x'.repeat(5000))
    assert.ok([1006, 1009].includes(await c.closed))
    const d = await connect(port, 'd')
    say(d, { t: 'join', code })
    await d.wait_for(is_room_of(2))
    d.ws.send(new Uint8Array(17))
    assert.equal(await d.closed, CLOSE_BAD_MESSAGE)
    assert.equal(a.ws.readyState, WebSocket.OPEN)
    a.ws.close()
  })

  test('who never answers a ping is dropped, who answers stays', async () => {
    const quick = await start_server({ port: 0, room_test: false, ping_ms: 50, save_hero: async () => {}, site_app: new Function(`return ${FAKE_SITE}`)() })
    const quick_port = quick.server.port!
    const dead = net.connect(quick_port, '127.0.0.1')
    try {
      const alive = await connect(quick_port, 'a')
      say(alive, { t: 'new' })
      const { code } = await alive.wait_for(is_room_of(1))
      const say_raw = (message: unknown) => {
        const text = Buffer.from(JSON.stringify(message))
        dead.write(Buffer.concat([Buffer.from([0x81, 0x80 | text.length, 0, 0, 0, 0]), text]))
      }
      dead.on('error', () => {})
      const greeted = new Promise((resolve) => dead.once('data', resolve))
      dead.write([
        'GET /ws/party HTTP/1.1', `Host: 127.0.0.1:${quick_port}`, 'Upgrade: websocket', 'Connection: Upgrade', 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==',
        'Sec-WebSocket-Version: 13', `Origin: http://127.0.0.1:${quick_port}`, 'Cookie: user=b', '', '',
      ].join('\r\n'))
      await greeted
      say_raw({ t: 'join', code })
      await alive.wait_for(is_room_of(2))
      const is_gone = (message: any) => message.t === 'room' && message.seats.length === 1 && alive.messages.some(is_room_of(2))
      await alive.wait_for(() => alive.messages.findIndex(is_room_of(2)) < alive.messages.findLastIndex(is_gone))
      await Bun.sleep(400)
      assert.equal(alive.ws.readyState, WebSocket.OPEN)
      alive.ws.close()
    } finally {
      dead.destroy()
      await quick.stop()
    }
  })

  test('without ROOM_TEST the party works and the test page does not', async () => {
    assert.equal((await fetch(`http://127.0.0.1:${port}/ws/room-test`)).status, 404)
  })

  test('the program stops within a second with players in a room, and tells them', async () => {
    const proc = spawn('bun', ['-e', `import { run_server } from './server.ts'; await run_server({ port: 0, save_hero: async () => {}, site_app: ${FAKE_SITE} })`], {
      cwd: import.meta.dirname,
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    try {
      const own_port = await new Promise<number>((resolve) => {
        proc.stdout.on('data', (chunk: Buffer) => {
          const match = String(chunk).match(/listening on .*:(\d+)/)
          if (match) resolve(Number(match[1]))
        })
      })
      const clients = [await connect(own_port, 'a'), await connect(own_port, 'b')] as const
      say(clients[0], { t: 'new' })
      const { code } = await clients[0].wait_for(is_room_of(1))
      say(clients[1], { t: 'join', code })
      for (const client of clients) say(client, { t: 'ready', on: true })
      await clients[1].wait_for((message) => message.t === 'bytes' && message.data[0] === MSG_PARTY_STATE)

      const exited = new Promise((resolve) => proc.once('exit', resolve))
      const started_at = performance.now()
      proc.kill('SIGTERM')
      assert.deepEqual(await Promise.all(clients.map(({ closed }) => closed)), [CLOSE_STOPPING, CLOSE_STOPPING])
      for (const client of clients) {
        assert.equal(client.messages.some((m) => m.t === 'done' && m.why === 'updated'), true)
      }
      await exited
      const took = performance.now() - started_at
      assert.ok(took < 1000, `took ${took} ms`)
      assert.equal(proc.exitCode, 0)
    } finally {
      proc.kill('SIGKILL')
    }
  })
})

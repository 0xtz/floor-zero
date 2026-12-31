// the whole site and the party rooms in one Bun server
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { load_party_hero, save_hero_words } from './src/lib/save-hero'
import { mark_in_party, mark_in_party_db, refresh_party_locks_db, unmark_in_party, unmark_in_party_db, wait_for_party_clear_db } from './src/lib/party-lock'
import { type Account, Lobby, type PartyHero } from './src/rooms/lobby'
import { STEP_MS, WalkRoom, compile_surface_wasm } from './src/rooms/room'
import { read_ticket } from './src/rooms/ticket'
import { type StaticAsset, check_request_path, hash_bytes, load_static_assets, serve_static } from './static_files'

interface SiteApp {
  fetch: (request: Request) => Response | Promise<Response>
}

// what the server knows about a socket: the test page of 017, or a friend in a party room
type SocketData = { account: Account | null; last_answer_ms: number }
const SHUTDOWN_TIMEOUT_MS = 9_000
// the browser answers a ping by itself, also in a hidden tab where timers are slow.
// not left to idleTimeout of Bun: it starts again with every message we send, and in a walk that is 20 a second
// more than two in LOST_AFTER_MS of party_game.ts
const PING_MS = 2_000
const MISSED_PINGS = 4

// verify a WebSocket upgrade request came from the server's own origin
export function is_same_origin(request: Request): boolean {
  const origin = request.headers.get('origin')
  if (!origin) {
    return false
  }
  let origin_url: URL
  let req_url: URL
  try {
    origin_url = new URL(origin)
    req_url = new URL(request.url)
  } catch {
    return false
  }
  const forwarded_proto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase()
  const expected_proto =
    forwarded_proto === 'http' || forwarded_proto === 'https'
      ? `${forwarded_proto}:`
      : req_url.protocol
  const host = (request.headers.get('host') ?? req_url.host).toLowerCase()
  return origin_url.protocol === expected_proto && origin_url.host.toLowerCase() === host
}

type SaveHero = (user_id: string, name: string, words: number[], is_final?: boolean) => Promise<void>
type LoadHero = (user_id: string) => Promise<PartyHero | null>

function make_account(id: string, load_hero: LoadHero, save_hero: SaveHero): Account {
  return {
    id,
    load_hero: () => load_hero(id),
    save_hero: (name, words, is_final = false) => save_hero(id, name, words, is_final),
    lock_account: () => mark_in_party(id),
    unlock_account: () => {
      unmark_in_party(id)
      void unmark_in_party_db(id)
    },
    wait_for_db_unlock: () => wait_for_party_clear_db(id),
    lock_account_db: (hero_name) => mark_in_party_db(id, hero_name),
  }
}

// a wrong one throws, so the server does not start with it
function read_origins(list: string): Set<string> {
  return new Set(list.split(',').map((part) => part.trim()).filter(Boolean).map((part) => new URL(part).origin))
}

export async function start_server(options?: {
  port?: number
  client_dir?: string
  site_app?: SiteApp
  room_test?: boolean
  ping_ms?: number
  // the pages that may open a party socket, with commas between. with them this is only the party server: no site, no game
  rooms_origins?: string
  // for tests without a database
  load_hero?: LoadHero
  save_hero?: SaveHero
}) {
  const client_dir = options?.client_dir ?? path.resolve(import.meta.dir, 'dist', 'client')
  const real_root = fs.realpathSync(client_dir)
  const rooms_origins = read_origins(options?.rooms_origins ?? process.env.ROOMS_ORIGINS ?? '')
  const is_rooms_only = rooms_origins.size > 0
  if (is_rooms_only && (process.env.ROOMS_SECRET ?? '').length < 32) {
    throw new Error('ROOMS_SECRET must be set, the same one as on the site, 32 signs or more')
  }
  // site and rooms in one program: nobody else has to know it
  const rooms_secret = (process.env.ROOMS_SECRET ||= crypto.randomBytes(32).toString('hex'))
  // read by /api/rooms: the rooms are at the same address as the page
  if (!is_rooms_only) process.env.ROOMS_URL = '/'

  const assets: Map<string, StaticAsset> = is_rooms_only ? new Map() : load_static_assets(real_root)
  const site_app: SiteApp | null = is_rooms_only
    ? null
    : (options?.site_app ??
      // @ts-ignore vite build makes this file, it has no types
      ((await import('./dist/server/server.js')).default as SiteApp))

  const raw_port = process.env.PORT
  const port =
    options?.port !== undefined
      ? options.port
      : raw_port !== undefined && raw_port !== ''
        ? Number(raw_port)
        : 8080

  const built_wasm = path.join(real_root, 'game', 'surface.wasm')
  const wasm_bytes = new Uint8Array(
    fs.readFileSync(fs.existsSync(built_wasm) ? built_wasm : path.resolve(import.meta.dir, '..', 'game', 'web', 'surface.wasm')),
  )
  // compiled once, before the first visitor
  const wasm_module = compile_surface_wasm(wasm_bytes)
  const lobby = new Lobby(wasm_module, undefined, {
    refresh_locks: (account_ids) => refresh_party_locks_db(account_ids),
    wasm_version: hash_bytes(wasm_bytes),
  })
  const lobby_timer = setInterval(() => lobby.advance(), STEP_MS)
  lobby_timer.unref()

  const party_sockets = new Set<Bun.ServerWebSocket<SocketData>>()
  const ping_ms = options?.ping_ms ?? PING_MS
  const ping_timer = setInterval(() => {
    for (const ws of party_sockets) {
      if (performance.now() - ws.data.last_answer_ms > ping_ms * MISSED_PINGS) {
        ws.terminate()
      } else {
        ws.ping()
      }
    }
  }, ping_ms)
  ping_timer.unref()

  const is_room_test = options?.room_test ?? process.env.ROOM_TEST === '1'
  let test_room: WalkRoom | null = null
  if (is_room_test) {
    test_room = new WalkRoom(wasm_module)
    test_room.start()
  }

  function open_party_socket(request: Request, bun_server: Bun.Server<SocketData>): Response | undefined {
    if (request.method !== 'GET') {
      return new Response('Method Not Allowed', { status: 405, headers: { allow: 'GET' } })
    }
    if (lobby.stopped) {
      return new Response('The game was updated', { status: 503 })
    }
    if (is_rooms_only ? !rooms_origins.has(request.headers.get('origin') ?? '') : !is_same_origin(request)) {
      return new Response('Forbidden', { status: 403 })
    }
    const user_id = read_ticket(new URL(request.url).searchParams.get('ticket') ?? '', rooms_secret)
    if (!user_id) {
      return new Response('Log in first', { status: 401 })
    }
    const account = make_account(user_id, options?.load_hero ?? load_party_hero, options?.save_hero ?? save_hero_words)
    if (!lobby.can_connect(account.id)) {
      return new Response('Too many tabs', { status: 429 })
    }
    if (bun_server.upgrade(request, { data: { account, last_answer_ms: performance.now() } })) {
      return undefined
    }
    return new Response('WebSocket upgrade required', { status: 400 })
  }

  const server = Bun.serve<SocketData>({
    port,
    fetch(request, bun_server) {
      const path_check = check_request_path(request.url, real_root)
      if (!path_check.ok) {
        return new Response(path_check.status === 400 ? 'Bad Request' : 'Not Found', {
          status: path_check.status,
        })
      }

      const { pathname } = path_check

      if (pathname === '/ws/party') {
        return open_party_socket(request, bun_server)
      }

      if (test_room !== null && pathname === '/ws/room-test') {
        if (request.method !== 'GET') {
          return new Response('Method Not Allowed', {
            status: 405,
            headers: { allow: 'GET' },
          })
        }
        if (!is_same_origin(request)) {
          return new Response('Forbidden', { status: 403 })
        }
        if (test_room.is_full()) {
          return new Response('Room is full', { status: 409 })
        }
        const upgraded = bun_server.upgrade(request, { data: { account: null, last_answer_ms: 0 } })
        if (upgraded) {
          return undefined
        }
        return new Response('WebSocket upgrade required', { status: 400 })
      }

      if (pathname === '/health') {
        if (request.method !== 'GET' && request.method !== 'HEAD') {
          return new Response('Method Not Allowed', {
            status: 405,
            headers: { allow: 'GET, HEAD' },
          })
        }
        const headers = {
          'cache-control': 'no-store',
          'content-type': 'text/plain; charset=utf-8',
        }
        return new Response(request.method === 'HEAD' ? null : 'ok\n', {
          status: 200,
          headers,
        })
      }

      if (!site_app) {
        return new Response('Not Found', { status: 404 })
      }

      if (pathname === '/game') {
        if (request.method !== 'GET' && request.method !== 'HEAD') {
          return new Response('Method Not Allowed', {
            status: 405,
            headers: { allow: 'GET, HEAD' },
          })
        }
        return new Response(null, {
          status: 302,
          headers: { location: '/game/' },
        })
      }

      const lookup_path = pathname === '/game/' ? '/game/index.html' : pathname
      const asset = assets.get(lookup_path)
      if (asset) {
        return serve_static(request, asset)
      }

      return site_app.fetch(request)
    },
    websocket: {
      maxPayloadLength: 1024,
      open(ws) {
        if (ws.data.account) {
          party_sockets.add(ws)
          lobby.connect(ws, ws.data.account)
        } else if (!test_room || test_room.add_player(ws) === null) {
          ws.close(1013, 'Room is full')
        }
      },
      message(ws, message) {
        if (ws.data.account) {
          void lobby.message(ws, message)
        } else {
          test_room?.handle_message(ws, message)
        }
      },
      pong(ws) {
        ws.data.last_answer_ms = performance.now()
        lobby.heard(ws)
      },
      close(ws) {
        party_sockets.delete(ws)
        lobby.disconnect(ws)
        test_room?.remove_player(ws)
      },
    },
  })

  return {
    server,
    lobby,
    // first the rooms: stopping the server waits until every socket is closed
    async stop(): Promise<void> {
      clearInterval(lobby_timer)
      clearInterval(ping_timer)
      await lobby.stop_and_save()
      test_room?.stop()
      await server.stop(false)
    },
  }
}

async function close_pg_pool_if_open(): Promise<void> {
  const global_state = globalThis as {
    __floor_zero_pg_pool?: { end: () => Promise<void> }
  }
  if (global_state.__floor_zero_pg_pool) {
    await global_state.__floor_zero_pg_pool.end().catch(() => {})
  }
}

// the whole program: listens, and stops cleanly when it is told to
export async function run_server(options?: Parameters<typeof start_server>[0]): Promise<void> {
  const { server, stop } = await start_server(options)
  console.log(`listening on http://0.0.0.0:${server.port}`)

  let shutting_down = false
  const shutdown = (signal: string) => {
    if (shutting_down) {
      return
    }
    shutting_down = true
    console.log(`received ${signal}, shutting down`)

    const force_timer = setTimeout(() => {
      void server.stop(true)
      process.exit(0)
    }, SHUTDOWN_TIMEOUT_MS)
    force_timer.unref()

    void stop()
      .then(() => close_pg_pool_if_open())
      .finally(() => {
        clearTimeout(force_timer)
        process.exit(0)
      })
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'))
  process.on('SIGINT', () => shutdown('SIGINT'))
}

if (import.meta.main) {
  await run_server()
}

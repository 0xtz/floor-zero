import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { Lobby, type Account, type PartyHero } from './src/rooms/lobby'
import { compile_surface_wasm, STEP_MS, WalkRoom } from './src/rooms/room'
import {
  mark_in_party,
  mark_in_party_db,
  refresh_party_locks_db,
  save_hero_words,
  unmark_in_party,
  unmark_in_party_db,
  wait_for_party_clear_db,
} from './src/lib/save-hero'

interface SiteApp {
  fetch: (request: Request) => Response | Promise<Response>
}

// what the server knows about a socket: the test page of 017, or a friend in a party room
type SocketData = { account: Account | null; last_answer_ms: number }

interface StaticAsset {
  raw: Uint8Array
  gzip: Uint8Array | null
  brotli: Uint8Array | null
  content_type: string
  cache_control: string
  etag: string
  gzip_etag: string | null
  brotli_etag: string | null
  compressible: boolean
}

const MIME_TYPES: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
  '.webp': 'image/webp',
  '.wgsl': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
}

const COMPRESSIBLE_EXTS = new Set([
  '.css',
  '.html',
  '.js',
  '.json',
  '.mjs',
  '.svg',
  '.txt',
  '.wasm',
  '.wgsl',
])

const IMMUTABLE_CACHE = 'public, max-age=31536000, immutable'
const ART_CACHE = 'public, max-age=86400, stale-while-revalidate=604800'
const NO_CACHE = 'no-cache'
const SHUTDOWN_TIMEOUT_MS = 9_000
// the browser answers a ping by itself, also in a hidden tab where timers are slow.
// not left to idleTimeout of Bun: it starts again with every message we send, and in a walk that is 20 a second
// more than two in LOST_AFTER_MS of party_game.ts
const PING_MS = 2_000
const MISSED_PINGS = 4

function content_type_for(file_path: string): string {
  const ext = path.extname(file_path).toLowerCase()
  return MIME_TYPES[ext] ?? 'application/octet-stream'
}

function is_compressible(file_path: string): boolean {
  const ext = path.extname(file_path).toLowerCase()
  return COMPRESSIBLE_EXTS.has(ext)
}

function cache_control_for(url_path: string): string {
  if (url_path.startsWith('/assets/')) {
    return IMMUTABLE_CACHE
  }
  if (url_path.startsWith('/game/art/')) {
    return ART_CACHE
  }
  return NO_CACHE
}

function hash_bytes(bytes: Uint8Array): string {
  return crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 16)
}

// load dist/client once at startup and pre-compress text and wasm files
function load_static_assets(client_dir: string): Map<string, StaticAsset> {
  const assets = new Map<string, StaticAsset>()
  const real_root = fs.realpathSync(client_dir)

  function walk(dir: string, url_prefix: string): void {
    const entries = fs.readdirSync(dir, { withFileTypes: true })
    for (const entry of entries) {
      // never expose dot files or dot directories
      if (entry.name.startsWith('.')) {
        continue
      }
      const full_path = path.join(dir, entry.name)
      const real_path = fs.realpathSync(full_path)
      if (real_path !== real_root && !real_path.startsWith(real_root + path.sep)) {
        continue
      }
      const url_path = `${url_prefix}/${entry.name}`
      const stat = fs.statSync(real_path)
      if (stat.isDirectory()) {
        walk(real_path, url_path)
        continue
      }
      if (!stat.isFile()) {
        continue
      }

      const raw = new Uint8Array(fs.readFileSync(real_path))
      const compressible = is_compressible(real_path)
      let gzip: Uint8Array | null = null
      let brotli: Uint8Array | null = null
      if (compressible) {
        const gz = Bun.gzipSync(raw, { level: 9 })
        if (gz.byteLength < raw.byteLength) {
          gzip = gz
        }
        const br = zlib.brotliCompressSync(raw, {
          params: {
            [zlib.constants.BROTLI_PARAM_QUALITY]: 11,
            [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.byteLength,
          },
        })
        if (br.byteLength < raw.byteLength) {
          brotli = new Uint8Array(br.buffer, br.byteOffset, br.byteLength)
        }
      }
      const digest = hash_bytes(raw)

      assets.set(url_path, {
        raw,
        gzip,
        brotli,
        content_type: content_type_for(real_path),
        cache_control: cache_control_for(url_path),
        etag: `"${digest}"`,
        gzip_etag: gzip ? `"${digest}-gzip"` : null,
        brotli_etag: brotli ? `"${digest}-br"` : null,
        compressible,
      })
    }
  }

  walk(real_root, '')
  return assets
}

// extract raw pathname before WHATWG URL normalization can collapse .. or \
function extract_raw_pathname(raw_url: string): string {
  const scheme_end = raw_url.indexOf('://')
  const path_start =
    scheme_end === -1 ? 0 : raw_url.indexOf('/', scheme_end + 3)
  if (path_start === -1) {
    return '/'
  }
  let path_end = raw_url.length
  const query_index = raw_url.indexOf('?', path_start)
  if (query_index !== -1 && query_index < path_end) {
    path_end = query_index
  }
  const hash_index = raw_url.indexOf('#', path_start)
  if (hash_index !== -1 && hash_index < path_end) {
    path_end = hash_index
  }
  return raw_url.slice(path_start, path_end) || '/'
}

type PathCheck =
  | { ok: true; pathname: string }
  | { ok: false; status: 400 | 404 }

// decode and validate request path; refuse bad encodings, NUL, traversal, backslashes, %2f, and dot files
export function check_request_path(raw_url: string, real_root: string): PathCheck {
  const raw_path = extract_raw_pathname(raw_url)
  const lower_raw = raw_path.toLowerCase()

  if (lower_raw.includes('%00') || raw_path.includes('\0')) {
    return { ok: false, status: 400 }
  }
  if (
    raw_path.includes('\\') ||
    lower_raw.includes('%5c') ||
    lower_raw.includes('%2f')
  ) {
    return { ok: false, status: 404 }
  }

  let decoded: string
  try {
    decoded = decodeURIComponent(raw_path)
  } catch {
    return { ok: false, status: 400 }
  }

  if (decoded.includes('\0')) {
    return { ok: false, status: 400 }
  }
  if (decoded.includes('\\')) {
    return { ok: false, status: 404 }
  }

  for (const segment of decoded.split('/')) {
    if (segment === '.' || segment === '..' || segment.startsWith('.')) {
      return { ok: false, status: 404 }
    }
  }

  const resolved = path.resolve(real_root, '.' + decoded)
  if (resolved !== real_root && !resolved.startsWith(real_root + path.sep)) {
    return { ok: false, status: 404 }
  }

  return { ok: true, pathname: decoded }
}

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

function encoding_quality(header: string | null, target: string): number {
  if (!header) {
    return 0
  }
  for (const part of header.split(',')) {
    const pieces = part.trim().split(';')
    const coding = pieces[0]?.trim().toLowerCase()
    if (coding !== target) {
      continue
    }
    let q = 1
    for (let i = 1; i < pieces.length; i += 1) {
      const param = pieces[i]?.trim().toLowerCase() ?? ''
      if (param.startsWith('q=')) {
        const parsed = Number(param.slice(2))
        if (!Number.isNaN(parsed)) {
          q = parsed
        }
      }
    }
    return q
  }
  return 0
}

function etag_matches(header: string | null, etag: string): boolean {
  if (!header) {
    return false
  }
  const trimmed = header.trim()
  if (trimmed === '*') {
    return true
  }
  for (const part of trimmed.split(',')) {
    let candidate = part.trim()
    if (candidate.startsWith('W/')) {
      candidate = candidate.slice(2)
    }
    if (candidate === etag) {
      return true
    }
  }
  return false
}

function serve_static(request: Request, asset: StaticAsset): Response {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method Not Allowed', {
      status: 405,
      headers: { allow: 'GET, HEAD' },
    })
  }

  const accept_encoding = request.headers.get('accept-encoding')
  const br_q = asset.brotli !== null ? encoding_quality(accept_encoding, 'br') : 0
  const gz_q = asset.gzip !== null ? encoding_quality(accept_encoding, 'gzip') : 0
  // prefer brotli when tied or higher quality (it is ~23% smaller than gzip on wasm/js/css)
  const use_brotli = br_q > 0 && br_q >= gz_q
  const use_gzip = !use_brotli && gz_q > 0
  const body = use_brotli ? asset.brotli! : use_gzip ? asset.gzip! : asset.raw
  const etag =
    use_brotli && asset.brotli_etag
      ? asset.brotli_etag
      : use_gzip && asset.gzip_etag
        ? asset.gzip_etag
        : asset.etag

  const headers = new Headers({
    'cache-control': asset.cache_control,
    'content-type': asset.content_type,
    etag,
  })
  if (asset.compressible) {
    headers.set('vary', 'Accept-Encoding')
  }
  if (use_brotli) {
    headers.set('content-encoding', 'br')
  } else if (use_gzip) {
    headers.set('content-encoding', 'gzip')
  }

  if (etag_matches(request.headers.get('if-none-match'), etag)) {
    return new Response(null, { status: 304, headers })
  }

  headers.set('content-length', String(body.byteLength))
  if (request.method === 'HEAD') {
    return new Response(null, { status: 200, headers })
  }
  return new Response(body, { status: 200, headers })
}

// asks the site itself, so there is only one place that knows how logins and saves work
async function ask_site(site_app: SiteApp, target: URL, cookie: string): Promise<Record<string, any> | null> {
  const response = await site_app.fetch(new Request(target, { headers: { cookie } }))
  if (!response.ok) {
    throw new Error(`${target.pathname}: status ${response.status}`)
  }
  return (await response.json()) as Record<string, any> | null
}

type SaveHero = (user_id: string, name: string, words: number[], is_final?: boolean) => Promise<void>

// who is logged in, or null
async function find_account(site_app: SiteApp, request: Request, save_hero: SaveHero): Promise<Account | null> {
  // read now: the request is gone after the upgrade
  const { url } = request
  const cookie = request.headers.get('cookie')
  if (!cookie) {
    return null
  }
  // no refresh: the new cookie could not reach the browser from here
  const session = await ask_site(site_app, new URL('/api/auth/get-session?disableRefresh=true', url), cookie)
  const id: unknown = session?.user?.id
  if (typeof id !== 'string' || !id) {
    return null
  }
  return {
    id,
    load_hero: () => load_hero(site_app, new URL('/api/stats', url), cookie),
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

async function load_hero(site_app: SiteApp, target: URL, cookie: string): Promise<PartyHero | null> {
  const data = await ask_site(site_app, target, cookie)
  if (!data?.signed_in) {
    return null
  }
  const raw_words = data.stats?.save_words
  // no row yet: a new hero who was never saved
  return {
    name: String(data.user?.name ?? '').trim() || 'Adventurer',
    avatar_id: String(data.stats?.avatar_id ?? ''),
    level: Number(data.stats?.level ?? 0),
    deepest_floor: Number(data.stats?.deepest_floor ?? 0),
    save_words: Array.isArray(raw_words) ? raw_words : null,
  }
}

export async function start_server(options?: {
  port?: number
  client_dir?: string
  site_app?: SiteApp
  room_test?: boolean
  ping_ms?: number
  // for tests without a database
  save_hero?: SaveHero
}) {
  const client_dir = options?.client_dir ?? path.resolve(import.meta.dir, 'dist', 'client')
  const real_root = fs.realpathSync(client_dir)
  const assets = load_static_assets(real_root)

  const site_app: SiteApp =
    options?.site_app ??
    ((await import('./dist/server/server.js')).default as SiteApp)

  const raw_port = process.env.PORT
  const port =
    options?.port !== undefined
      ? options.port
      : raw_port !== undefined && raw_port !== ''
        ? Number(raw_port)
        : 8080

  const wasm_bytes =
    assets.get('/game/surface.wasm')?.raw ??
    new Uint8Array(fs.readFileSync(path.resolve(import.meta.dir, '..', 'game', 'web', 'surface.wasm')))
  // compiled once, before the first visitor
  const wasm_module = compile_surface_wasm(wasm_bytes)
  const lobby = new Lobby(wasm_module, undefined, {
    refresh_locks: (account_ids) => refresh_party_locks_db(account_ids),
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

  async function open_party_socket(request: Request, bun_server: Bun.Server<SocketData>): Promise<Response | undefined> {
    if (request.method !== 'GET') {
      return new Response('Method Not Allowed', { status: 405, headers: { allow: 'GET' } })
    }
    if (lobby.stopped) {
      return new Response('The game was updated', { status: 503 })
    }
    if (!is_same_origin(request)) {
      return new Response('Forbidden', { status: 403 })
    }
    let account: Account | null
    try {
      account = await find_account(site_app, request, options?.save_hero ?? save_hero_words)
    } catch (error) {
      console.error('party:account', error)
      return new Response('Could not check the login', { status: 503 })
    }
    if (!account) {
      return new Response('Log in first', { status: 401 })
    }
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
  // read by /api/rooms: only this server has the party rooms
  process.env.HAS_ROOMS = '1'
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

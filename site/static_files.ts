// serves the finished files: safe paths, types, cache and compression
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'

export interface StaticAsset {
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
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml; charset=utf-8',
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
  '.webmanifest',
  '.xml',
])

const IMMUTABLE_CACHE = 'public, max-age=31536000, immutable'
const ART_CACHE = 'public, max-age=86400, stale-while-revalidate=604800'
const NO_CACHE = 'no-cache'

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

export function hash_bytes(bytes: Uint8Array): string {
  return crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 16)
}

// load dist/client once at startup and pre-compress text and wasm files
export function load_static_assets(client_dir: string): Map<string, StaticAsset> {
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

export function serve_static(request: Request, asset: StaticAsset): Response {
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
  return new Response(body as Uint8Array<ArrayBuffer>, { status: 200, headers })
}

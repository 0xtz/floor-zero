import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { check_request_path } from './static_files'

interface RawResponse {
  status: number
  headers: Record<string, string>
  body: Buffer
}

// send an un-normalized HTTP/1.1 request so ../, \, %2e%2e, %2f, %00 reach the server as-is
function raw_http_request(
  port: number,
  method: string,
  raw_target: string,
  extra_headers: Record<string, string> = {},
): Promise<RawResponse> {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: '127.0.0.1', port }, () => {
      const lines = [
        `${method} ${raw_target} HTTP/1.1`,
        `Host: 127.0.0.1:${port}`,
        'Connection: close',
        ...Object.entries(extra_headers).map(([k, v]) => `${k}: ${v}`),
        '',
        '',
      ]
      socket.write(lines.join('\r\n'))
    })

    const chunks: Buffer[] = []
    socket.on('data', (chunk) => chunks.push(Buffer.from(chunk)))
    socket.on('error', reject)
    socket.on('end', () => {
      const full = Buffer.concat(chunks)
      const split = full.indexOf('\r\n\r\n')
      if (split === -1) {
        reject(new Error(`malformed HTTP response for ${raw_target}`))
        return
      }
      const head_lines = full.subarray(0, split).toString('utf8').split('\r\n')
      const status_match = head_lines[0]?.match(/^HTTP\/\d\.\d\s+(\d+)/)
      const status = status_match ? Number(status_match[1]) : 0
      const headers: Record<string, string> = {}
      for (const line of head_lines.slice(1)) {
        const idx = line.indexOf(':')
        if (idx !== -1) {
          headers[line.slice(0, idx).trim().toLowerCase()] = line.slice(idx + 1).trim()
        }
      }
      resolve({ status, headers, body: full.subarray(split + 4) })
    })
  })
}

async function wait_for_port(proc: Bun.Subprocess<'ignore', 'pipe', 'pipe'>): Promise<number> {
  const reader = proc.stdout.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) {
      throw new Error(`server exited before listening: ${buffer}`)
    }
    buffer += decoder.decode(value, { stream: true })
    const match = buffer.match(/listening on http:\/\/0\.0\.0\.0:(\d+)/)
    if (match) {
      reader.releaseLock()
      return Number(match[1])
    }
  }
}

let server_proc: Bun.Subprocess<'ignore', 'pipe', 'pipe'>
let port = 0
let sample_asset_path = ''

beforeAll(async () => {
  const assets_dir = path.resolve(import.meta.dir, 'dist', 'client', 'assets')
  const asset_files = fs.readdirSync(assets_dir)
  expect(asset_files.length).toBeGreaterThan(0)
  sample_asset_path = `/assets/${asset_files[0]}`

  // start without DATABASE_URL so /health is proven not to touch Postgres
  const clean_env: Record<string, string> = {}
  for (const [k, v] of Object.entries(process.env)) {
    if (v !== undefined && k !== 'DATABASE_URL' && k !== 'BETTER_AUTH_SECRET') {
      clean_env[k] = v
    }
  }
  clean_env.PORT = '0'
  // empty and not left out, or bun reads the real one from site/.env
  clean_env.DATABASE_URL = ''

  server_proc = Bun.spawn(['bun', 'server.ts'], {
    cwd: import.meta.dir,
    env: clean_env,
    stdout: 'pipe',
    stderr: 'pipe',
  })
  port = await wait_for_port(server_proc)
})

afterAll(async () => {
  if (server_proc && server_proc.exitCode === null) {
    server_proc.kill('SIGKILL')
    await server_proc.exited
  }
})

describe('site/server.ts', () => {
  test('GET and HEAD /health return 200 without a database', async () => {
    const get_res = await raw_http_request(port, 'GET', '/health')
    expect(get_res.status).toBe(200)
    expect(get_res.body.toString('utf8')).toBe('ok\n')

    const head_res = await raw_http_request(port, 'HEAD', '/health')
    expect(head_res.status).toBe(200)
    expect(head_res.body.byteLength).toBe(0)
  })

  test('home page is served by the built site', async () => {
    const res = await fetch(`http://127.0.0.1:${port}/`)
    expect(res.status).toBe(200)
    const html = await res.text()
    expect(html.toLowerCase()).toContain('floor zero')
  })

  test('/game/ serves index.html and /game redirects to /game/', async () => {
    const redirect_res = await raw_http_request(port, 'GET', '/game')
    expect(redirect_res.status).toBe(302)
    expect(redirect_res.headers.location).toBe('/game/')

    const res = await raw_http_request(port, 'GET', '/game/')
    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toContain('text/html')
    expect(res.headers['cache-control']).toBe('no-cache')
    expect(res.headers.etag).toBeTruthy()
    expect(res.headers.vary).toBe('Accept-Encoding')
  })

  test('/assets/* is immutable for one year', async () => {
    const res = await raw_http_request(port, 'GET', sample_asset_path)
    expect(res.status).toBe(200)
    expect(res.headers['cache-control']).toBe('public, max-age=31536000, immutable')
  })

  test('/game/art/* is cached with stale-while-revalidate', async () => {
    const res = await raw_http_request(port, 'GET', '/game/art/maps/deep_caves.webp')
    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toBe('image/webp')
    expect(res.headers['cache-control']).toBe('public, max-age=86400, stale-while-revalidate=604800')
    expect(res.headers.etag).toBeTruthy()
  })

  test('brotli is preferred over gzip when both are accepted for /game/surface.wasm', async () => {
    const br_res = await raw_http_request(port, 'GET', '/game/surface.wasm', {
      'Accept-Encoding': 'gzip, deflate, br',
    })
    expect(br_res.status).toBe(200)
    expect(br_res.headers['content-encoding']).toBe('br')
    expect(br_res.headers['content-type']).toBe('application/wasm')
    expect(br_res.headers.vary).toBe('Accept-Encoding')
    expect(br_res.headers.etag).toMatch(/-br"$/)

    const not_mod = await raw_http_request(port, 'GET', '/game/surface.wasm', {
      'Accept-Encoding': 'br',
      'If-None-Match': br_res.headers.etag!,
    })
    expect(not_mod.status).toBe(304)
  })

  test('gzip, content-type, Vary, ETag and 304 work for /game/surface.wasm', async () => {
    const raw_res = await raw_http_request(port, 'GET', '/game/surface.wasm', {
      'Accept-Encoding': 'identity',
    })
    expect(raw_res.status).toBe(200)
    expect(raw_res.headers['content-type']).toBe('application/wasm')
    expect(raw_res.headers['content-encoding']).toBeUndefined()
    expect(raw_res.headers['cache-control']).toBe('no-cache')
    expect(raw_res.headers.vary).toBe('Accept-Encoding')
    expect(raw_res.headers.etag).toBeTruthy()

    const gzip_res = await raw_http_request(port, 'GET', '/game/surface.wasm', {
      'Accept-Encoding': 'gzip',
    })
    expect(gzip_res.status).toBe(200)
    expect(gzip_res.headers['content-type']).toBe('application/wasm')
    expect(gzip_res.headers['content-encoding']).toBe('gzip')
    expect(gzip_res.headers.vary).toBe('Accept-Encoding')
    expect(gzip_res.headers.etag).toBeTruthy()
    expect(gzip_res.headers.etag).not.toBe(raw_res.headers.etag)
    expect(gzip_res.body.byteLength).toBeLessThan(raw_res.body.byteLength)

    // verify gunzipped bytes match the uncompressed body
    const gunzipped = Bun.gunzipSync(new Uint8Array(gzip_res.body))
    expect(Buffer.compare(Buffer.from(gunzipped), raw_res.body)).toBe(0)

    // 304 for both representations
    const not_mod_raw = await raw_http_request(port, 'GET', '/game/surface.wasm', {
      'Accept-Encoding': 'identity',
      'If-None-Match': raw_res.headers.etag,
    })
    expect(not_mod_raw.status).toBe(304)
    expect(not_mod_raw.body.byteLength).toBe(0)

    const not_mod_gzip = await raw_http_request(port, 'GET', '/game/surface.wasm', {
      'Accept-Encoding': 'gzip',
      'If-None-Match': gzip_res.headers.etag,
    })
    expect(not_mod_gzip.status).toBe(304)
    expect(not_mod_gzip.body.byteLength).toBe(0)

    // mismatched representation ETag must not return 304
    const mismatch = await raw_http_request(port, 'GET', '/game/surface.wasm', {
      'Accept-Encoding': 'identity',
      'If-None-Match': gzip_res.headers.etag,
    })
    expect(mismatch.status).toBe(200)
  })

  test('HEAD works on static files and non-GET/HEAD methods are rejected', async () => {
    const head_res = await raw_http_request(port, 'HEAD', '/game/index.html', {
      'Accept-Encoding': 'identity',
    })
    expect(head_res.status).toBe(200)
    expect(head_res.headers['content-type']).toContain('text/html')
    expect(Number(head_res.headers['content-length'])).toBeGreaterThan(0)
    expect(head_res.body.byteLength).toBe(0)

    for (const method of ['POST', 'PUT', 'DELETE', 'PATCH']) {
      const res = await raw_http_request(port, method, '/game/index.html')
      expect(res.status).toBe(405)
      expect(res.headers.allow).toBe('GET, HEAD')
    }
  })

  test('path safety refuses traversal, bad encodings, NUL, %2f, backslashes and dot files', async () => {
    const client_root = fs.realpathSync(path.resolve(import.meta.dir, 'dist', 'client'))
    // unit check directly on check_request_path (before Bun's own URL parser normalizes \ or ..)
    for (const bad_raw of [
      '/game/../server.js',
      '/game/%2e%2e/server.js',
      '/game/%2findex.html',
      '/game\\index.html',
      '/game/%5cindex.html',
      '/.env',
      '/game/.hidden',
    ]) {
      expect(check_request_path(`http://127.0.0.1${bad_raw}`, client_root)).toEqual({
        ok: false,
        status: 404,
      })
    }
    for (const bad_enc of ['/game/%00index.html', '/game/%ZZ']) {
      expect(check_request_path(`http://127.0.0.1${bad_enc}`, client_root)).toEqual({
        ok: false,
        status: 400,
      })
    }

    // end-to-end HTTP checks over raw TCP
    const bad_404_paths = [
      '/game/../server.js',
      '/game/../../package.json',
      '/game/%2e%2e/server.js',
      '/game/%2e%2e%2fserver.js',
      '/game/%2findex.html',
      '/game\\..\\server.js',
      '/game/%5cindex.html',
      '/.env',
      '/.git/config',
      '/game/.hidden',
    ]
    for (const bad_path of bad_404_paths) {
      const res = await raw_http_request(port, 'GET', bad_path)
      expect(res.status).toBe(404)
    }

    const bad_400_paths = ['/game/%00index.html', '/game/%ZZ']
    for (const bad_path of bad_400_paths) {
      const res = await raw_http_request(port, 'GET', bad_path)
      expect(res.status).toBe(400)
    }
  })

  test('SIGTERM stops the server cleanly within 10 seconds with exit code 0', async () => {
    const start = Date.now()
    server_proc.kill('SIGTERM')
    const exit_code = await server_proc.exited
    const elapsed_ms = Date.now() - start
    expect(exit_code).toBe(0)
    expect(elapsed_ms).toBeLessThan(10_000)
  })
})

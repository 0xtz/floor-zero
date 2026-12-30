import { betterAuth } from 'better-auth'
import { tanstackStartCookies } from 'better-auth/tanstack-start'
import { get_db_pool } from './db'
import { read_server_env } from './env'

// anybody can have an ngrok address, so they only count while the game runs on my own computer
const NGROK_ORIGINS = [
  'https://*.ngrok-free.app',
  'https://*.ngrok-free.dev',
  'https://*.ngrok.io',
  'https://*.ngrok.app',
]

function create_auth() {
  const env = read_server_env()
  if (!env) {
    throw new Error('DATABASE_URL and BETTER_AUTH_SECRET must be set on the server.')
  }

  const is_local = new URL(env.better_auth_url).hostname === 'localhost'

  return betterAuth({
    database: get_db_pool(),
    secret: env.better_auth_secret,
    baseURL: env.better_auth_url,
    trustedOrigins: [env.better_auth_url, ...(is_local ? NGROK_ORIGINS : [])],
    // counted in the database, because online there can be several copies of the server
    rateLimit: { storage: 'database' },
    emailAndPassword: {
      enabled: true,
    },
    plugins: [tanstackStartCookies()],
  })
}

let cached_auth: ReturnType<typeof create_auth> | null = null

export function get_auth() {
  if (!cached_auth) {
    cached_auth = create_auth()
  }
  return cached_auth
}

import { betterAuth } from 'better-auth'
import { tanstackStartCookies } from 'better-auth/tanstack-start'
import { get_db_pool } from './db'
import { read_server_env } from './env'

function create_auth() {
  const env = read_server_env()
  if (!env) {
    throw new Error('DATABASE_URL and BETTER_AUTH_SECRET must be set on the server.')
  }

  return betterAuth({
    database: get_db_pool(),
    secret: env.better_auth_secret,
    baseURL: env.better_auth_url,
    trustedOrigins: [
      env.better_auth_url,
      'https://*.ngrok-free.app',
      'https://*.ngrok-free.dev',
      'https://*.ngrok.io',
      'https://*.ngrok.app',
    ],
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

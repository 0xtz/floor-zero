export interface ServerEnv {
  database_url: string
  better_auth_secret: string
  better_auth_url: string
}

interface ProcessWithEnv {
  env?: Record<string, string | undefined>
}

function get_env_record(): Record<string, string | undefined> {
  const runtime = globalThis as { process?: ProcessWithEnv }
  return runtime.process?.env ?? {}
}

// reads server-only env vars for auth and db; returns null when not configured yet
export function read_server_env(): ServerEnv | null {
  const env = get_env_record()
  const database_url = env.DATABASE_URL?.trim() ?? ''
  const better_auth_secret = env.BETTER_AUTH_SECRET?.trim() ?? ''
  const better_auth_url = env.BETTER_AUTH_URL?.trim() ?? 'http://localhost:8080'

  if (!database_url || !better_auth_secret) {
    return null
  }

  return {
    database_url,
    better_auth_secret,
    better_auth_url,
  }
}

import { Pool } from 'pg'

// keep one pool per server process across hmr reloads
const global_for_pg = globalThis as { __floor_zero_pg_pool?: Pool }

export function get_db_pool(): Pool {
  if (global_for_pg.__floor_zero_pg_pool) {
    return global_for_pg.__floor_zero_pg_pool
  }

  const connection_string = process.env.DATABASE_URL?.trim()
  if (!connection_string) {
    throw new Error('DATABASE_URL is not set on the server.')
  }

  const pool = new Pool({
    connectionString: connection_string,
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  })

  global_for_pg.__floor_zero_pg_pool = pool
  return pool
}

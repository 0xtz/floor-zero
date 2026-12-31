// who is in a party: only the party server may save them, see docs/online.md
import { get_db_pool } from './db'

// a crashed server stops heartbeating; after 15 s the lock is treated as gone
export const PARTY_LOCK_STALE_SECONDS = 15
export const PARTY_LOCK_STALE_MS = PARTY_LOCK_STALE_SECONDS * 1000
// a running party says so this often
export const PARTY_HEARTBEAT_MS = 5_000
export const PARTY_COL_RETRY_MS = 60_000

// shared across server.ts and the bundled site app in the same Bun process
export const global_for_party = globalThis as {
  __floor_zero_party_accounts?: Set<string>
  __floor_zero_party_saved_col?: boolean
  __floor_zero_party_col?: { ok: boolean | null; retry_at: number; warned: boolean }
  __floor_zero_title_cols?: { ok: boolean | null; retry_at: number; warned: boolean }
}

function party_col_state() {
  global_for_party.__floor_zero_party_col ??= { ok: null, retry_at: 0, warned: false }
  return global_for_party.__floor_zero_party_col
}

export function is_undefined_column(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === '42703'
}

function mark_party_col_missing(): void {
  const state = party_col_state()
  state.ok = false
  state.retry_at = Date.now() + PARTY_COL_RETRY_MS
  if (!state.warned) {
    state.warned = true
    console.warn('db:party_col', 'hero_stats.in_party_since is missing; using memory lock only')
  }
}

export function has_database_url(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim())
}

// checks once whether hero_stats.in_party_since exists so the server works before the column is added
export async function ensure_party_col(): Promise<boolean> {
  if (!has_database_url()) return false
  const state = party_col_state()
  if (state.ok === true) return true
  if (state.ok === false && Date.now() < state.retry_at) return false
  try {
    await get_db_pool().query('SELECT in_party_since FROM hero_stats LIMIT 0')
    state.ok = true
    return true
  } catch (error) {
    if (is_undefined_column(error)) {
      mark_party_col_missing()
      return false
    }
    throw error
  }
}

// the same for hero_stats.party_saved_at. any other error is thrown: then nothing is saved and it is tried again,
// better than a save that nobody guards
export async function ensure_party_saved_col(): Promise<boolean> {
  if (global_for_party.__floor_zero_party_saved_col) return true
  try {
    await get_db_pool().query('SELECT party_saved_at FROM hero_stats LIMIT 0')
    global_for_party.__floor_zero_party_saved_col = true
    return true
  } catch (error) {
    if (!is_undefined_column(error)) throw error
    console.error('db:party_saved_col', 'hero_stats.party_saved_at is missing, an old tab can save over a party trip. run: bun run --cwd site db:migrate')
    return false
  }
}

export async function is_party_lock_fresh_db(user_id: string): Promise<boolean> {
  if (!has_database_url()) return false
  const state = party_col_state()
  if (state.ok === false && Date.now() < state.retry_at) return false
  try {
    const result = await get_db_pool().query<{ is_fresh: boolean }>(
      `SELECT (in_party_since IS NOT NULL AND in_party_since > NOW() - ($2 * INTERVAL '1 second')) AS is_fresh
       FROM hero_stats
       WHERE user_id = $1`,
      [user_id, PARTY_LOCK_STALE_SECONDS],
    )
    state.ok = true
    return Boolean(result.rows[0]?.is_fresh)
  } catch (error) {
    if (is_undefined_column(error)) {
      mark_party_col_missing()
      return false
    }
    console.error('db:party_lock_check', error)
    return false
  }
}

export async function mark_in_party_db(user_id: string, hero_name = 'Adventurer'): Promise<void> {
  if (!has_database_url()) return
  const state = party_col_state()
  if (state.ok === false && Date.now() < state.retry_at) return
  try {
    await get_db_pool().query(
      `INSERT INTO hero_stats (user_id, hero_name, in_party_since)
       VALUES ($1, $2, NOW())
       ON CONFLICT (user_id) DO UPDATE SET in_party_since = NOW()`,
      [user_id, (hero_name.trim() || 'Adventurer').slice(0, 48)],
    )
    state.ok = true
  } catch (error) {
    if (is_undefined_column(error)) {
      mark_party_col_missing()
      return
    }
    console.error('db:mark_in_party', error)
  }
}

export async function refresh_party_locks_db(user_ids: readonly string[]): Promise<void> {
  if (user_ids.length === 0 || !has_database_url()) return
  const state = party_col_state()
  if (state.ok === false && Date.now() < state.retry_at) return
  try {
    await get_db_pool().query(
      `UPDATE hero_stats SET in_party_since = NOW() WHERE user_id = ANY($1::text[])`,
      [user_ids],
    )
    state.ok = true
  } catch (error) {
    if (is_undefined_column(error)) {
      mark_party_col_missing()
      return
    }
    console.error('db:refresh_party_locks', error)
  }
}

export async function unmark_in_party_db(user_id: string): Promise<void> {
  if (!has_database_url()) return
  const state = party_col_state()
  if (state.ok === false && Date.now() < state.retry_at) return
  try {
    await get_db_pool().query(
      `UPDATE hero_stats SET in_party_since = NULL WHERE user_id = $1`,
      [user_id],
    )
    state.ok = true
  } catch (error) {
    if (is_undefined_column(error)) {
      mark_party_col_missing()
      return
    }
    console.error('db:unmark_in_party', error)
  }
}

// waits up to 15 s for an old server's lock to clear during a rolling deploy
export async function wait_for_party_clear_db(
  user_id: string,
  max_wait_ms = PARTY_LOCK_STALE_MS,
  poll_ms = 500,
): Promise<void> {
  if (!has_database_url()) return
  const deadline = Date.now() + max_wait_ms
  while (Date.now() < deadline) {
    if (!(await is_party_lock_fresh_db(user_id))) return
    const left = deadline - Date.now()
    if (left <= 0) return
    await new Promise((resolve) => setTimeout(resolve, Math.min(poll_ms, left)))
  }
}

function party_accounts(): Set<string> {
  global_for_party.__floor_zero_party_accounts ??= new Set<string>()
  return global_for_party.__floor_zero_party_accounts
}

export function is_in_party(user_id: string): boolean {
  return party_accounts().has(user_id)
}

// false when he is in one already, or his last trip is still being saved
export function mark_in_party(user_id: string): boolean {
  if (is_in_party(user_id)) return false
  party_accounts().add(user_id)
  return true
}

// a browser that loaded the hero before his trip must not save over it. based_on is the updated_at it loaded,
// party_saved_at is when a party last saved him. postgres always writes the time in the same way, so the texts compare like the times
export function is_older_than_party(party_saved_at: string | null | undefined, based_on: unknown): boolean {
  return typeof party_saved_at === 'string' && (typeof based_on !== 'string' || based_on < party_saved_at)
}

export function unmark_in_party(user_id: string): void {
  party_accounts().delete(user_id)
}

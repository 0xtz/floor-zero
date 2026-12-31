// sends the newest save to the account: waits a moment, tries again when offline, and once more when the page closes
import type { Timer } from '../types.ts'
import { read_marker, write_marker } from './marker.ts'
import type { SaveStorage, StatsRow, Words } from './types.ts'

const RETRY_BASE_MS = 2000
const RETRY_MAX_MS = 60000

export function next_retry_ms(failures: number) {
  return Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** Math.max(0, failures - 1))
}

// what sync_runner.ts and the queue know together
export interface AccountState {
  signed_in: boolean
  user_id: string | null
  last_updated_at: string | null
  // the hero of the account is the one in the game, so saves may be sent
  ready: boolean
  in_party: boolean
  closed: boolean
}
export type FetchFn = (url: string, init?: RequestInit) => Promise<Pick<Response, 'ok' | 'status' | 'json'>>

interface SaveQueueOptions {
  account: AccountState
  fetch_fn: FetchFn
  storage: SaveStorage | null
  set_timeout: (fn: () => void, ms: number) => Timer
  clear_timeout: (id: Timer) => void
  stats_url: string
  debounce_ms: number
  on_status: (text: string, is_error: boolean) => void
  on_signed_out: () => void
  // the account has a newer hero
  on_outdated: () => void
}
export function create_save_queue({
  account, fetch_fn, storage, set_timeout, clear_timeout, stats_url, debounce_ms, on_status, on_signed_out, on_outdated,
}: SaveQueueOptions) {
  let pending_words: Words | null = null
  let in_flight = false
  let in_flight_words: Words | null = null
  let in_flight_keepalive = false
  let in_flight_promise: Promise<boolean> | null = null
  let active_controller: AbortController | null = null
  // lets a newer save on pagehide ignore an aborted older save
  let save_seq = 0
  let save_timer: Timer | null = null
  let save_failures = 0

  // remembers in this browser if the account has the hero that is here
  function mark(synced: boolean) {
    const { user_id, last_updated_at } = account
    if (user_id) write_marker(storage, { user_id, synced, updated_at: last_updated_at })
  }

  function end_flight() {
    in_flight = false
    in_flight_words = null
    in_flight_keepalive = false
    active_controller = null
  }

  function clear_save_timer() {
    if (save_timer !== null) {
      clear_timeout(save_timer)
      save_timer = null
    }
  }

  function mark_local_unsynced() {
    // what this tab began with, not what another tab wrote here: it may have taken the hero after a party trip,
    // and then the older one of this tab would count as the newer save
    if (account.signed_in && account.ready && account.user_id) return mark(false)
    // not ready = the account's hero was refused, so this one is not his newer save
    const marker = read_marker(storage)
    if (marker?.synced) write_marker(storage, { ...marker, synced: false })
  }

  function schedule_save_timer(delay_ms: number) {
    clear_save_timer()
    if (account.closed || !account.signed_in || !account.ready) return
    save_timer = set_timeout(() => {
      save_timer = null
      void drain_next()
    }, delay_ms)
  }

  async function send_save(words: Words, keepalive: boolean) {
    const seq = ++save_seq
    const controller = typeof AbortController === 'function' ? new AbortController() : null
    active_controller = controller
    in_flight = true
    in_flight_words = words
    in_flight_keepalive = keepalive

    on_status('Saving...', false)
    const run = (async () => {
      try {
        const init: RequestInit = {
          method: 'POST',
          credentials: 'include',
          keepalive,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ save_words: words, based_on: account.last_updated_at }),
        }
        if (controller) init.signal = controller.signal
        const response = await fetch_fn(stats_url, init)
        if (seq !== save_seq || account.closed) return false
        if (response.status === 401) {
          end_flight()
          on_signed_out()
          return false
        }
        if (response.status === 409) {
          // the hero went down with friends, from this tab or another one: what is here is older. look at the account again
          end_flight()
          pending_words = null
          clear_save_timer()
          account.ready = false
          // so boot takes the hero of the account, and does not send this one again
          mark(true)
          on_outdated()
          return false
        }
        if (!response.ok) throw new Error(`status ${response.status}`)

        const data = await response.json().catch(() => null) as { stats?: StatsRow | null } | null
        if (seq !== save_seq || account.closed) return false
        const row = data?.stats
        if (typeof row?.user_id === 'string' && row.user_id) account.user_id = row.user_id
        if (typeof row?.updated_at === 'string') account.last_updated_at = row.updated_at

        save_failures = 0
        end_flight()

        const has_newer = pending_words !== null
        mark(!has_newer)
        if (!has_newer) {
          on_status('Saved to your account', false)
        } else if (!keepalive && account.signed_in && account.ready && save_timer === null) {
          void drain_next()
        }
        return true
      } catch (error) {
        if (seq !== save_seq || account.closed) return false
        console.error('account:save', error)
        end_flight()
        // keep newer words if any arrived while this request failed
        pending_words ??= words
        save_failures += 1
        on_status('Offline, not saved to your account', true)
        if (!keepalive) schedule_save_timer(next_retry_ms(save_failures))
        return false
      }
    })()

    in_flight_promise = run
    const ok = await run
    if (in_flight_promise === run) in_flight_promise = null
    return ok
  }

  async function drain_next() {
    if (account.closed || !account.signed_in || !account.ready || in_flight || !pending_words) return false
    const words = pending_words
    pending_words = null
    return send_save(words, false)
  }

  async function flush() {
    clear_save_timer()
    if (in_flight_promise) await in_flight_promise
    while (!account.closed && account.signed_in && account.ready && pending_words) {
      const words = pending_words
      pending_words = null
      const ok = await send_save(words, false)
      if (!ok) return false
    }
    return !pending_words && !in_flight
  }

  function pagehide() {
    if (account.closed || !account.signed_in || !account.ready) return
    clear_save_timer()
    if (in_flight && in_flight_keepalive && !pending_words) return
    const words = pending_words ?? in_flight_words
    if (!words) return
    pending_words = null
    if (active_controller) {
      active_controller.abort()
      active_controller = null
    }
    void send_save(words, true)
  }

  function on_save(words: Words) {
    if (account.closed || account.in_party || !Array.isArray(words) || words.length < 13) return
    mark_local_unsynced()
    if (!account.signed_in || !account.ready) return
    pending_words = words
    // keep the growing retry wait while offline instead of hammering every 2.5 s
    if (save_failures > 0) {
      if (save_timer === null && !in_flight) schedule_save_timer(next_retry_ms(save_failures))
      return
    }
    schedule_save_timer(debounce_ms)
  }

  function send_now(words: Words) {
    pending_words = words
    clear_save_timer()
    void drain_next()
  }

  // forgets a save that waits, one that is on its way still arrives
  function pause() {
    clear_save_timer()
    pending_words = null
  }

  // an answer that is still on its way does not count any more
  function ignore_answer() {
    save_seq++
    in_flight = false
    in_flight_words = null
  }

  function retry_now() {
    if (save_timer !== null && save_failures > 0) {
      clear_save_timer()
      void drain_next()
    }
  }

  return {
    mark, on_save, send_now, flush, pagehide, pause, ignore_answer, retry_now,
    stop_timer: clear_save_timer,
    has_pending: () => pending_words !== null || in_flight,
  }
}

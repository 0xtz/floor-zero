// keeps the hero of the account up to date. no page elements here, so the tests run without a browser
import type { Timer } from '../types.ts'
import { decide_sync } from './decide.ts'
import { clear_marker, open_storage, read_marker } from './marker.ts'
import { type AccountState, type FetchFn, create_save_queue, next_retry_ms } from './save_queue.ts'
import type { HeroChoice, Profile, SaveStorage, StatsAnswer, Words } from './types.ts'

const STATS_URL = '/api/stats'
const SAVE_DEBOUNCE_MS = 2500
const PARTY_WAIT_MS = 250
const PARTY_WAIT_MAX_MS = 4000

export interface SyncRunnerOptions {
  fetch_fn?: FetchFn
  storage?: SaveStorage | null
  set_timeout?: (fn: () => void, ms: number) => Timer
  clear_timeout?: (id: Timer) => void
  stats_url?: string
  debounce_ms?: number
  valid_avatars?: ReadonlySet<string> | null
  get_local_words: () => Words | null
  // false = the game refused the words
  on_remote_save: (words: Words) => boolean | void
  on_fresh_hero?: () => unknown
  ask_choice: (choice: HeroChoice) => Promise<'local' | 'cloud'>
  on_profile: (profile: Profile) => void
  on_status: (text: string, is_error: boolean) => void
}
export function create_sync_runner({
  fetch_fn = globalThis.fetch,
  storage = open_storage(),
  set_timeout = globalThis.setTimeout,
  clear_timeout = globalThis.clearTimeout,
  stats_url = STATS_URL,
  debounce_ms = SAVE_DEBOUNCE_MS,
  valid_avatars = null,
  get_local_words,
  on_remote_save,
  on_fresh_hero,
  ask_choice,
  on_profile,
  on_status,
}: SyncRunnerOptions) {
  const account: AccountState = { signed_in: false, user_id: null, last_updated_at: null, ready: false, in_party: false, closed: false }
  let avatar_id = 'explorer'
  let user_name = 'Guest'
  let waiting = false
  let booting = true

  let boot_timer: Timer | null = null
  let boot_failures = 0
  let party_waits = 0
  // set while the hero of the account must come, whatever is in the browser. called with true once he is here
  let on_taken: ((is_here: boolean) => void) | null = null

  const queue = create_save_queue({
    account, fetch_fn, storage, set_timeout, clear_timeout, stats_url, debounce_ms, on_status,
    on_signed_out: show_guest,
    on_outdated: () => void boot(),
  })

  function clear_boot_timer() {
    if (boot_timer !== null) {
      clear_timeout(boot_timer)
      boot_timer = null
    }
  }

  function show_guest() {
    account.signed_in = false
    account.ready = false
    account.in_party = false
    account.user_id = null
    avatar_id = 'explorer'
    queue.stop_timer()
    on_profile({ signed_in: false, user_name: 'Guest', avatar_id })
    on_status('Saved in this browser only', false)
  }

  function apply_cloud(remote_words: Words) {
    const loaded = on_remote_save(remote_words) !== false
    if (!loaded) {
      console.error('account:load', 'cloud save refused')
      on_status('Could not load account save', true)
      return false
    }
    queue.mark(true)
    account.ready = true
    on_status('Saved to your account', false)
    return true
  }

  function upload_now(words: Words | null) {
    account.ready = true
    if (!Array.isArray(words) || words.length < 13) {
      on_status('Saved to your account', false)
      return
    }
    queue.send_now(words)
  }

  function take_profile(data: StatsAnswer) {
    const next_avatar = data.stats?.avatar_id ?? ''
    if (valid_avatars ? valid_avatars.has(next_avatar) : Boolean(next_avatar)) {
      avatar_id = next_avatar
    }
    user_name = data.user?.name || 'Adventurer'
    on_profile({ signed_in: true, user_name, avatar_id })
  }

  async function boot() {
    if (account.closed) return
    clear_boot_timer()
    booting = true
    try {
      const response = await fetch_fn(stats_url, { credentials: 'include' })
      if (account.closed) return
      if (!response.ok) throw new Error(`status ${response.status}`)
      const data = await response.json() as StatsAnswer | null
      if (account.closed) return
      if (!data || typeof data.signed_in !== 'boolean') {
        throw new Error('invalid stats response')
      }

      boot_failures = 0
      if (!data.signed_in) {
        show_guest()
        end_taking(false)
        return
      }
      if (data.in_party) {
        // the server has not saved him yet, so the hero in this answer is old
        account.signed_in = true
        account.in_party = true
        account.ready = false
        queue.pause()
        take_profile(data)
        on_status('Your hero is still in the dungeon with friends', false)
        clear_boot_timer()
        boot_timer = set_timeout(() => {
          boot_timer = null
          void boot()
        }, Math.min(PARTY_WAIT_MAX_MS, PARTY_WAIT_MS * 2 ** party_waits++))
        return
      }
      account.in_party = false
      party_waits = 0

      account.signed_in = true
      account.user_id = typeof data.stats?.user_id === 'string' && data.stats.user_id
        ? data.stats.user_id
        : (typeof data.user?.id === 'string' && data.user.id ? data.user.id : null)
      const remote_words = Array.isArray(data.stats?.save_words) && data.stats.save_words.length >= 13
        ? data.stats.save_words
        : null
      const remote_updated_at = typeof data.stats?.updated_at === 'string'
        ? data.stats.updated_at
        : null
      account.last_updated_at = remote_updated_at

      take_profile(data)

      if (on_taken) {
        end_taking(remote_words !== null && apply_cloud(remote_words))
        return
      }

      const local_words = get_local_words()
      const marker = read_marker(storage)
      const choice = decide_sync({
        user_id: account.user_id,
        local_words,
        remote_words,
        remote_updated_at,
        marker,
      })

      if (choice === 'synced') {
        queue.mark(true)
        account.ready = true
        on_status('Saved to your account', false)
        return
      }

      if (choice === 'cloud') {
        apply_cloud(remote_words!)
        return
      }

      if (choice === 'fresh') {
        clear_marker(storage)
        on_fresh_hero?.()
        account.ready = true
        on_status('Saved to your account', false)
        return
      }

      if (choice === 'local') {
        upload_now(local_words)
        return
      }

      // choice === 'ask': wait for the player to pick a hero
      waiting = true
      on_status('Choose which hero to keep', false)
      const picked = await ask_choice({ local_words, remote_words })
      waiting = false
      if (account.closed) return

      if (picked === 'cloud') {
        apply_cloud(remote_words!)
      } else {
        queue.mark(false)
        upload_now(local_words)
      }
    } catch (error) {
      if (account.closed) return
      console.error('account:boot', error)
      boot_failures += 1
      on_status('Offline, not saved to your account', true)
      boot_timer = set_timeout(() => {
        boot_timer = null
        void boot()
        // after a party trip he stands still until this works, so it is tried more often
      }, on_taken ? Math.min(PARTY_WAIT_MAX_MS, next_retry_ms(boot_failures)) : next_retry_ms(boot_failures))
    } finally {
      booting = false
    }
  }

  // 'loading', 'choosing' which hero to keep, 'in_party', 'guest', 'ready', or 'failed'
  function get_state() {
    if (waiting) return 'choosing'
    if (account.in_party) return 'in_party'
    if (booting) return 'loading'
    if (account.signed_in) return account.ready ? 'ready' : 'failed'
    return boot_failures > 0 ? 'failed' : 'guest'
  }

  function retry_now() {
    if (account.closed) return
    if (boot_timer !== null) {
      void boot()
      return
    }
    queue.retry_now()
  }

  // true once the account has it
  async function save_avatar(next_id: string) {
    if (account.closed || !account.signed_in) return false
    try {
      const response = await fetch_fn(stats_url, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ avatar_id: next_id }),
      })
      if (account.closed) return false
      if (response.status === 401) {
        show_guest()
        return false
      }
      if (!response.ok) throw new Error(`status ${response.status}`)
      avatar_id = next_id
      on_profile({ signed_in: true, user_name, avatar_id })
      return true
    } catch (error) {
      console.error('account:save_avatar', error)
      return false
    }
  }

  function end_taking(is_here: boolean) {
    const tell = on_taken
    on_taken = null
    tell?.(is_here)
  }

  // after a party trip: waits until the server has saved him, then takes him, and never sends the one in the browser.
  // true once he is here, false when there is none to take
  function reload_from_account(): Promise<boolean> {
    if (account.closed) return Promise.resolve(false)
    queue.pause()
    account.ready = false
    // an answer that is still on its way is about the hero before the trip
    queue.ignore_answer()
    queue.mark(true)
    return new Promise(resolve => {
      on_taken = resolve
      void boot()
    })
  }

  function close() {
    account.closed = true
    waiting = false
    clear_boot_timer()
    queue.stop_timer()
  }

  return {
    boot,
    reload_from_account,
    // before a party starts, so the browser does not POST /api/stats mid-trip
    pause_saves: queue.pause,
    on_save: queue.on_save,
    flush: queue.flush,
    pagehide: queue.pagehide,
    retry_now,
    close,
    get_state,
    get_avatar_id: () => avatar_id,
    save_avatar,
    is_waiting: () => waiting,
    is_in_party: () => account.in_party,
    has_pending: queue.has_pending,
  }
}

// floor zero: pure sync rules and DOM-free cloud save runner so tests run in plain node
import type { Timer } from './types.ts'

// the numbers of a hero, as read_surface_save writes them
export type Words = number[]
export type SaveStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
// whose save is in this browser, and if the account has it too
export interface Marker { user_id: string; synced: boolean; updated_at: string | null }
export interface Kept { words: Words; marker: Marker | null }
export interface Profile { signed_in: boolean; user_name: string; avatar_id: string }
export interface HeroChoice { local_words: Words | null; remote_words: Words | null }
// what /api/stats answers. the edge to the server: every field is checked before it is used
interface StatsRow { user_id?: string; avatar_id?: string; save_words?: Words | null; updated_at?: string }
interface StatsAnswer { signed_in?: boolean; in_party?: boolean; user?: { id?: string; name?: string } | null; stats?: StatsRow | null }

export const STATS_URL = '/api/stats'
export const SYNC_KEY = 'floor_zero_sync'
export const SAVE_KEY = 'floor_zero_save'
export const KEPT_KEY = 'floor_zero_save_kept'
export const SAVE_DEBOUNCE_MS = 2500
export const RETRY_BASE_MS = 2000
export const RETRY_MAX_MS = 60000
export const PARTY_WAIT_MS = 250
export const PARTY_WAIT_MAX_MS = 4000

export function words_equal(a: unknown, b: unknown) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false
  }
  return true
}

// only says which helpers wait in the Guild. every hero gets it on his first visit
const OFFER_WORD = 50

// a brand new hero: level 0, no xp, stones, gold, items or play counters
export function is_fresh_hero(words: Words | null) {
  if (!Array.isArray(words) || words.length < 13) return true
  if ((words[1] ?? 0) !== 0) return false
  if ((words[3] ?? 0) !== 0 || (words[4] ?? 0) !== 0) return false
  if ((words[6] ?? 1) > 1) return false
  for (let i = 9; i <= 17 && i < words.length; i++) {
    if ((words[i] ?? 0) !== 0) return false
  }
  for (let i = 18; i < words.length; i++) {
    if (i !== OFFER_WORD && (words[i] ?? 0) !== 0) return false
  }
  return true
}

export function hero_summary(words: Words | null) {
  return {
    level: words?.[1] ?? 0,
    gold: words?.[17] ?? 0,
  }
}

export function next_retry_ms(failures: number) {
  return Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** Math.max(0, failures - 1))
}

// decides what to do on boot when signed in:
// 'synced' (same words), 'local' (keep and upload), 'cloud' (load account), 'ask', 'fresh'
export function decide_sync({ user_id, local_words, remote_words, remote_updated_at, marker }: HeroChoice & {
  user_id: string | null
  remote_updated_at: string | null
  marker: Marker | null
}): 'synced' | 'local' | 'cloud' | 'ask' | 'fresh' {
  const has_remote = Array.isArray(remote_words) && remote_words.length >= 13
  const has_local = Array.isArray(local_words) && local_words.length >= 13
  const marker_user = typeof marker?.user_id === 'string' && marker.user_id.length > 0
    ? marker.user_id
    : null
  const is_other_account = marker_user !== null && marker_user !== (user_id ?? null)

  // another account's local hero must never be uploaded to this one
  if (is_other_account) return has_remote ? 'cloud' : 'fresh'

  if (!has_remote) return 'local'
  if (has_local && words_equal(local_words, remote_words)) return 'synced'
  if (!has_local || is_fresh_hero(local_words)) return 'cloud'

  const is_same_account = marker_user !== null && marker_user === user_id
  if (is_same_account) {
    if (marker!.synced === true) return 'cloud'
    if (marker!.synced === false && marker!.updated_at != null && marker!.updated_at === remote_updated_at) {
      return 'local'
    }
  }

  return 'ask'
}

// only reading localStorage already throws when the browser blocks it
function open_storage(): SaveStorage | null {
  try { return globalThis.localStorage } catch { return null }
}

export function read_marker(storage: SaveStorage | null): Marker | null {
  try {
    const raw = storage?.getItem(SYNC_KEY)
    if (!raw) return null
    const data = JSON.parse(raw)
    if (!data || typeof data !== 'object' || typeof data.user_id !== 'string' || !data.user_id) {
      return null
    }
    return {
      user_id: data.user_id,
      synced: data.synced === true,
      updated_at: typeof data.updated_at === 'string' ? data.updated_at : null,
    }
  } catch {
    // storage may be blocked or corrupt
    return null
  }
}

export function write_marker(storage: SaveStorage | null, marker: Marker) {
  if (!marker?.user_id) return
  try {
    storage?.setItem(SYNC_KEY, JSON.stringify({
      user_id: marker.user_id,
      synced: marker.synced === true,
      updated_at: typeof marker.updated_at === 'string' ? marker.updated_at : null,
    }))
  } catch {
    // storage may be blocked
  }
}

export function clear_marker(storage: SaveStorage | null) {
  try {
    storage?.removeItem(SYNC_KEY)
  } catch {
    // storage may be blocked
  }
}

// a save this version may not know: any list of whole numbers, else null
export function parse_words(text: string | null): Words | null {
  try {
    const words: unknown = JSON.parse(text!)
    if (!Array.isArray(words) || words.length < 13) return null
    return words.every(w => Number.isInteger(w) && w >= 0 && w <= 0xffffffff) ? words : null
  } catch {
    return null
  }
}

function is_hero_text(text: string | null) {
  const words = parse_words(text)
  return words !== null && !is_fresh_hero(words)
}

// before writing: is there a hero in the browser that this tab did not load or write,
// while it has only a new one itself?
export function must_keep(stored_text: string | null, known_text: string | null) {
  return stored_text !== known_text && is_hero_text(stored_text) && !is_hero_text(known_text)
}

// a kept hero of one account must not end up in another one
export function may_come_back(kept: Kept, current_words: Words | null, marker: Marker | null) {
  const owner = kept?.marker?.user_id
  return is_fresh_hero(current_words) && Array.isArray(kept?.words)
    && (!owner || !marker || marker.user_id === owner)
}

function read_kept(storage: SaveStorage): Kept[] {
  const text = storage.getItem(KEPT_KEY)
  try {
    const list: unknown = JSON.parse(text!)
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

// the hero in this browser. load(words) puts them into the game, false = refused.
// KEPT_KEY is a list of { words, marker }: going back twice can leave two heroes
export function open_save_slot({ storage = open_storage(), load }: { storage?: SaveStorage | null; load: (words: Words) => boolean }) {
  // what this tab last loaded or wrote
  let known_text: string | null = null

  // throws when the browser cannot store it, then nothing may be written over the hero
  function keep_stored() {
    const text = storage!.getItem(SAVE_KEY)
    if (!must_keep(text, known_text)) return
    const words = parse_words(text)
    const list = read_kept(storage!)
    if (!list.some(kept => words_equal(kept?.words, words))) {
      storage!.setItem(KEPT_KEY, JSON.stringify([...list, { words, marker: read_marker(storage) }]))
    }
    // the next hero here is another one: he must not count as the newer save of that account
    clear_marker(storage)
    storage!.removeItem(SAVE_KEY)
  }

  function bring_back(current_words: Words | null) {
    const list = read_kept(storage!)
    const marker = read_marker(storage)
    const kept = list.findLast(kept => may_come_back(kept, current_words, marker) && load(kept.words))
    if (!kept) return null
    try {
      if (kept.marker) write_marker(storage, kept.marker)
      else clear_marker(storage)
      const text = JSON.stringify(kept.words)
      storage!.setItem(SAVE_KEY, text)
      known_text = text
      const rest = list.filter(other => other !== kept)
      if (rest.length) storage!.setItem(KEPT_KEY, JSON.stringify(rest))
      else storage!.removeItem(KEPT_KEY)
    } catch (error) {
      // he plays on, the copy stays
      console.error('save:bring_back', error)
    }
    return kept.words
  }

  // the loaded words, or null for a new hero
  function start() {
    if (!storage) return null
    let words: Words | null = null
    try {
      const text = storage.getItem(SAVE_KEY)
      words = parse_words(text)
      if (words && load(words)) known_text = text
      else words = null
      keep_stored()
      return bring_back(words) ?? words
    } catch (error) {
      // a hero who could not be kept stays where he is, so nobody else comes back over him
      console.error('save:start', error)
      return words
    }
  }

  function write(text: string) {
    try {
      keep_stored()
      storage!.setItem(SAVE_KEY, text)
      known_text = text
    } catch {
      // storage may be blocked or full
    }
  }

  return { start, write }
}

export interface SyncRunnerOptions {
  fetch_fn?: (url: string, init?: RequestInit) => Promise<Pick<Response, 'ok' | 'status' | 'json'>>
  storage?: SaveStorage | null
  set_timeout?: (fn: () => void, ms: number) => Timer
  clear_timeout?: (id: Timer) => void
  stats_url?: string
  debounce_ms?: number
  valid_avatars?: object | null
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
  let signed_in = false
  let user_id: string | null = null
  let last_updated_at: string | null = null
  let avatar_id = 'explorer'
  let user_name = 'Guest'
  let ready = false
  let waiting = false
  let in_party = false
  let booting = true
  let closed = false

  let pending_words: Words | null = null
  let in_flight = false
  let in_flight_words: Words | null = null
  let in_flight_keepalive = false
  let in_flight_promise: Promise<boolean> | null = null
  let active_controller: AbortController | null = null
  // lets a newer save on pagehide ignore an aborted older save
  let save_seq = 0

  let boot_timer: Timer | null = null
  let save_timer: Timer | null = null
  let boot_failures = 0
  let party_waits = 0
  // set while the hero of the account must come, whatever is in the browser. called with true once he is here
  let on_taken: ((is_here: boolean) => void) | null = null
  let save_failures = 0

  function clear_boot_timer() {
    if (boot_timer !== null) {
      clear_timeout(boot_timer)
      boot_timer = null
    }
  }

  function clear_save_timer() {
    if (save_timer !== null) {
      clear_timeout(save_timer)
      save_timer = null
    }
  }

  function show_guest() {
    signed_in = false
    ready = false
    in_party = false
    user_id = null
    avatar_id = 'explorer'
    clear_save_timer()
    on_profile({ signed_in: false, user_name: 'Guest', avatar_id })
    on_status('Saved in this browser only', false)
  }

  function mark_local_unsynced() {
    // what this tab began with, not what another tab wrote here: it may have taken the hero after a party trip,
    // and then the older one of this tab would count as the newer save
    if (signed_in && ready && user_id) {
      write_marker(storage, { user_id, synced: false, updated_at: last_updated_at })
      return
    }
    // not ready = the account's hero was refused, so this one is not his newer save
    const marker = read_marker(storage)
    if (marker?.synced) write_marker(storage, { ...marker, synced: false })
  }

  function schedule_save_timer(delay_ms: number) {
    clear_save_timer()
    if (closed || !signed_in || !ready) return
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
          body: JSON.stringify({ save_words: words, based_on: last_updated_at }),
        }
        if (controller) init.signal = controller.signal
        const response = await fetch_fn(stats_url, init)
        if (seq !== save_seq || closed) return false
        if (response.status === 401) {
          in_flight = false
          in_flight_words = null
          in_flight_keepalive = false
          active_controller = null
          show_guest()
          return false
        }
        if (response.status === 409) {
          // the hero went down with friends, from this tab or another one: what is here is older. look at the account again
          in_flight = false
          in_flight_words = null
          in_flight_keepalive = false
          active_controller = null
          pending_words = null
          clear_save_timer()
          ready = false
          // so boot takes the hero of the account, and does not send this one again
          if (user_id) write_marker(storage, { user_id, synced: true, updated_at: last_updated_at })
          void boot()
          return false
        }
        if (!response.ok) throw new Error(`status ${response.status}`)

        const data = await response.json().catch(() => null) as { stats?: StatsRow | null } | null
        if (seq !== save_seq || closed) return false
        const row = data?.stats
        if (typeof row?.user_id === 'string' && row.user_id) user_id = row.user_id
        if (typeof row?.updated_at === 'string') last_updated_at = row.updated_at

        save_failures = 0
        in_flight = false
        in_flight_words = null
        in_flight_keepalive = false
        active_controller = null

        const has_newer = pending_words !== null
        if (user_id) {
          write_marker(storage, {
            user_id,
            synced: !has_newer,
            updated_at: last_updated_at,
          })
        }
        if (!has_newer) {
          on_status('Saved to your account', false)
        } else if (!keepalive && signed_in && ready && save_timer === null) {
          void drain_next()
        }
        return true
      } catch (error) {
        if (seq !== save_seq || closed) return false
        console.error('account:save', error)
        in_flight = false
        in_flight_words = null
        in_flight_keepalive = false
        active_controller = null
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
    if (closed || !signed_in || !ready || in_flight || !pending_words) return false
    const words = pending_words
    pending_words = null
    return send_save(words, false)
  }

  async function flush() {
    clear_save_timer()
    if (in_flight_promise) await in_flight_promise
    while (!closed && signed_in && ready && pending_words) {
      const words = pending_words
      pending_words = null
      const ok = await send_save(words, false)
      if (!ok) return false
    }
    return !pending_words && !in_flight
  }

  function pagehide() {
    if (closed || !signed_in || !ready) return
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
    if (closed || in_party || !Array.isArray(words) || words.length < 13) return
    mark_local_unsynced()
    if (!signed_in || !ready) return
    pending_words = words
    // keep the growing retry wait while offline instead of hammering every 2.5 s
    if (save_failures > 0) {
      if (save_timer === null && !in_flight) schedule_save_timer(next_retry_ms(save_failures))
      return
    }
    schedule_save_timer(debounce_ms)
  }

  function apply_cloud(remote_words: Words, remote_updated_at: string | null) {
    const loaded = on_remote_save(remote_words) !== false
    if (!loaded) {
      console.error('account:load', 'cloud save refused')
      on_status('Could not load account save', true)
      return false
    }
    if (user_id) {
      write_marker(storage, {
        user_id,
        synced: true,
        updated_at: remote_updated_at,
      })
    }
    ready = true
    on_status('Saved to your account', false)
    return true
  }

  function upload_now(words: Words | null) {
    ready = true
    if (!Array.isArray(words) || words.length < 13) {
      on_status('Saved to your account', false)
      return
    }
    pending_words = words
    clear_save_timer()
    void drain_next()
  }

  async function boot() {
    if (closed) return
    clear_boot_timer()
    booting = true
    try {
      const response = await fetch_fn(stats_url, { credentials: 'include' })
      if (closed) return
      if (!response.ok) throw new Error(`status ${response.status}`)
      const data = await response.json() as StatsAnswer | null
      if (closed) return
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
        signed_in = true
        in_party = true
        ready = false
        clear_save_timer()
        pending_words = null
        const next_avatar = data.stats?.avatar_id ?? ''
        if (valid_avatars ? Object.hasOwn(valid_avatars, next_avatar) : Boolean(next_avatar)) {
          avatar_id = next_avatar
        }
        user_name = data.user?.name || 'Adventurer'
        on_profile({ signed_in: true, user_name, avatar_id })
        on_status('Your hero is still in the dungeon with friends', false)
        clear_boot_timer()
        boot_timer = set_timeout(() => {
          boot_timer = null
          void boot()
        }, Math.min(PARTY_WAIT_MAX_MS, PARTY_WAIT_MS * 2 ** party_waits++))
        return
      }
      in_party = false
      party_waits = 0

      signed_in = true
      user_id = typeof data.stats?.user_id === 'string' && data.stats.user_id
        ? data.stats.user_id
        : (typeof data.user?.id === 'string' && data.user.id ? data.user.id : null)
      const remote_words = Array.isArray(data.stats?.save_words) && data.stats.save_words.length >= 13
        ? data.stats.save_words
        : null
      const remote_updated_at = typeof data.stats?.updated_at === 'string'
        ? data.stats.updated_at
        : null
      last_updated_at = remote_updated_at

      const next_avatar = data.stats?.avatar_id ?? ''
      if (valid_avatars ? Object.hasOwn(valid_avatars, next_avatar) : Boolean(next_avatar)) {
        avatar_id = next_avatar
      }
      user_name = data.user?.name || 'Adventurer'
      on_profile({ signed_in: true, user_name, avatar_id })

      if (on_taken) {
        end_taking(remote_words !== null && apply_cloud(remote_words, remote_updated_at))
        return
      }

      const local_words = get_local_words()
      const marker = read_marker(storage)
      const choice = decide_sync({
        user_id,
        local_words,
        remote_words,
        remote_updated_at,
        marker,
      })

      if (choice === 'synced') {
        if (user_id) {
          write_marker(storage, {
            user_id,
            synced: true,
            updated_at: remote_updated_at,
          })
        }
        ready = true
        on_status('Saved to your account', false)
        return
      }

      if (choice === 'cloud') {
        apply_cloud(remote_words!, remote_updated_at)
        return
      }

      if (choice === 'fresh') {
        clear_marker(storage)
        on_fresh_hero?.()
        ready = true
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
      if (closed) return

      if (picked === 'cloud') {
        apply_cloud(remote_words!, remote_updated_at)
      } else {
        if (user_id) {
          write_marker(storage, {
            user_id,
            synced: false,
            updated_at: remote_updated_at,
          })
        }
        upload_now(local_words)
      }
    } catch (error) {
      if (closed) return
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
    if (in_party) return 'in_party'
    if (booting) return 'loading'
    if (signed_in) return ready ? 'ready' : 'failed'
    return boot_failures > 0 ? 'failed' : 'guest'
  }

  function retry_now() {
    if (closed) return
    if (boot_timer !== null) {
      void boot()
      return
    }
    if (save_timer !== null && save_failures > 0) {
      clear_save_timer()
      void drain_next()
    }
  }

  // true once the account has it
  async function save_avatar(next_id: string) {
    if (closed || !signed_in) return false
    try {
      const response = await fetch_fn(stats_url, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ avatar_id: next_id }),
      })
      if (closed) return false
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
    if (closed) return Promise.resolve(false)
    pause_saves()
    ready = false
    // an answer that is still on its way is about the hero before the trip
    save_seq++
    in_flight = false
    in_flight_words = null
    if (user_id) write_marker(storage, { user_id, synced: true, updated_at: last_updated_at })
    return new Promise(resolve => {
      on_taken = resolve
      void boot()
    })
  }

  // cancel any queued save before a party starts so the browser does not POST /api/stats mid-trip
  function pause_saves() {
    clear_save_timer()
    pending_words = null
  }

  function close() {
    closed = true
    waiting = false
    clear_boot_timer()
    clear_save_timer()
  }

  return {
    boot,
    reload_from_account,
    pause_saves,
    on_save,
    flush,
    pagehide,
    retry_now,
    close,
    get_state,
    get_avatar_id: () => avatar_id,
    save_avatar,
    is_waiting: () => waiting,
    is_in_party: () => in_party,
    has_pending: () => pending_words !== null || in_flight,
  }
}

// playing with friends: the choice at the dungeon gate, the room with its code, and fighting together in the dungeon.
// the server decides everything (site/src/rooms/lobby.ts + party_game.ts), this window shows it and sends only keys.
// must be loaded before map.ts, so that no key reaches the game while the window is open
import catalog from '../art/catalog.js'
import type { CloudSync } from './account.ts'
import type { HelperOverlay, PartyOverlays } from './map.ts'
import { KEY_BITS } from './room_view.ts'
import type { Point, Timer } from './types.ts'

// the messages of site/src/rooms/lobby.ts. the edge to the server: they come in as JSON
interface Seat { seat: number; name: string; hero: string; level: number; floor: number; is_ready: boolean }
interface HelperCard { plate: number; name: string; hero: string; role: string; rank: string; level: number; price: number }
interface RoomHelper extends HelperCard { owner_seat: number; owner_name: string }
interface HelperOffer extends HelperCard { taken: boolean }
interface RoomMessage {
  t: 'room'
  code: string
  me: number
  count: number
  is_playing: boolean
  seats: Seat[]
  helpers?: RoomHelper[]
  my_offers?: { gold: number; offers: HelperOffer[] } | null
}
interface RefusalMessage { t: 'no'; why: string; seconds?: number }
type ServerMessage =
  | RoomMessage
  | RefusalMessage
  | { t: 'hello'; version: number; wasm: string; heroes: { id: string; label: string }[] }
  | { t: 'notice'; text: string }
  | { t: 'helper_skip'; why: string; owner_name: string; name: string }
  | { t: 'done'; why?: string; watching?: boolean }
type ClientMessage =
  | { t: 'new' | 'leave' }
  | { t: 'join'; code: string }
  | { t: 'ready'; on: boolean }
  | { t: 'hero'; id: string }
  | { t: 'helper_add' | 'helper_remove'; plate: number }

// the numbers of read_surface_tick, as the server sent them at t
interface Snapshot { t: number; state: number[] }
// site/src/routes/api/rooms.ts. no url: the rooms are where the page is
interface RoomsAnswer { has_rooms: boolean; url: string | null; ticket: string | null }
interface PartyOptions {
  account: CloudSync
  // of the surface.wasm this page runs, '' when it is not known
  wasm_version?: Promise<string>
  save: () => void
  // gives back the keys of windows that were opened or closed here
  apply_state?: (floats: Float32Array, text: Uint8Array) => number
  // x, y and facing after a walk past the walls
  walk_local?: (x: number, y: number, dx: number, dy: number, ms: number) => number[] | null
  on_start?: () => void
  on_rejoin_start?: () => void
  on_other_tab?: () => void
  on_end?: () => Promise<void>
}

export const PARTY_VERSION = 4

const CODE = /^[A-HJKMNP-Z2-9]{5}$/
const PLACES = 3
// what login.tsx sends back when there was no code yet
const NO_CODE = 'new'
// same numbers as DOOR_REACH and DOOR_AWAY in dungeon/floor.blood
const GATE_REACH = 44
const GATE_AWAY = 60
// the "X With friends" hint shows this close to the gate
const GATE_HINT = 140
const IS_GATE = 3
// faster than any hero, so the question always comes before blood lets him in
const MAX_SPEED = 0.35
const LET_IN_MS = 1500
const ACCOUNT_WAIT_MS = 15_000
const ANSWER_WAIT_MS = 10_000
const CONNECT_WAIT_MS = 5000
const NO_ROOMS = 'Playing with friends is not possible here right now. Try again later.'

// wire protocol matching site/src/rooms/party_game.ts
const MSG_PARTY_KEYS = 3
const MSG_PARTY_STATE = 4
const PARTY_CLIENT_MSG_BYTES = 12
const PARTY_STATE_HEADER_BYTES = 16
const PARTY_HEADER = 62
const PARTY_PLACES_AT = 39
const PARTY_FALL_AT = 50
const PARTY_STAIRS_WAIT_AT = 58
const PARTY_STAIRS_MISS_AT = 59
const PARTY_WATCH_AT = 60
const PARTY_LOST_AT = 61
// the server sends 20 times a second. without a word for this long the connection is gone, also when the browser does not know it yet
const SILENT_MS = 5000
const REJOIN_KEY = 'floor_zero_party_room'
const RECONNECT_DELAYS_MS = [1000, 2000, 4000, 5000]
const RECONNECT_WINDOW_MS = 60_000
const TOAST_SHOW_MS = 3500
const CLOSE_SILENT = 4002
const NO_RETRY_CODES = new Set([1001, 1002, 4000, 4001])
const TICK_HEADER = 25
const PROP_SIZE = 5
const HELPER_SIZE = 8
const FOE_SIZE = 7
const STONE_SIZE = 3
const MOST_FIGHTERS = 4
const ALLOWED_PARTY_KEYS_MASK =
  1 | 2 | 4 | 8 | 16 | 64 | 128 | 256 | 512 | 2048 | 4096 | 8192 | 16384 | 32768 | 65536
const ALL_TAPS = 8 | 16 | 64 | 256 | 512 | 2048 | 4096 | 8192 | 16384

// reconciliation & interpolation constants
const INTERP_DELAY_MS = 100
const HISTORY_LIMIT = 40
const SMALL_ERR_PX = 4
const SNAP_ERR_PX = 60
const SLIDE_MS = 100
// longer than any normal lag
const WALKED_MS = 600
const DOWN = 2
const REMOTE_SNAP_PX = 300

const REFUSALS: Record<string, ((message: RefusalMessage) => string) | undefined> = {
  code: () => 'No room has this code. Check it with your friend.',
  full: () => 'This room is full. 3 friends are the most.',
  wait: ({ seconds }) => `Too many wrong codes. Try again in ${seconds} seconds.`,
  rooms: () => 'All rooms are taken. Try again in a few minutes.',
  hero: () => 'Could not load your hero. Try again.',
}
const CLOSED: Record<number, string | undefined> = {
  1001: 'The game was updated. Your hero is back in town with what he had.',
  1002: 'The room closed because of a bad message.',
  1011: 'The room stopped. Please make a new one.',
  4000: 'You opened this hero in another tab, so you left this one.',
  4001: 'Nobody did anything for a long time. The room is closed.',
}

function encode_party_keys(dx: number, dy: number, held: number, seq: number) {
  const buf = new ArrayBuffer(PARTY_CLIENT_MSG_BYTES)
  const view = new DataView(buf)
  view.setUint8(0, MSG_PARTY_KEYS)
  view.setUint8(1, dx + 1)
  view.setUint8(2, dy + 1)
  view.setUint8(3, 0)
  view.setUint32(4, held >>> 0, true)
  view.setUint32(8, seq >>> 0, true)
  return buf
}

// linearly interpolate two snapshots 100 ms in the past
function pick_interp_pair(history: Snapshot[], now: number) {
  if (history.length === 0) return null
  const late = now - INTERP_DELAY_MS
  const last = history.at(-1)!
  if (late <= history[0].t) return { a: history[0], b: history[0], part: 0 }
  if (late >= last.t) return { a: last, b: last, part: 0 }
  const i = history.findLastIndex(sample => sample.t <= late)
  const a = history[i]
  const b = history[i + 1]
  if (!a || !b || b.t === a.t) return { a: last, b: last, part: 0 }
  return { a, b, part: (late - a.t) / (b.t - a.t) }
}

function lerp_pos(ax: number, ay: number, bx: number, by: number, part: number): Point {
  if (Math.hypot(bx - ax, by - ay) > REMOTE_SNAP_PX) return [bx, by]
  return [ax + (bx - ax) * part, ay + (by - ay) * part]
}

// fixed text only. whatever comes from the server is put in with textContent
const HTML = `
  <section class="party_panel" data-view="gate">
    <h1 class="party_title">Dungeon gate</h1>
    <p class="party_text">Who goes in?</p>
    <button class="party_button is_primary" type="button" data-do="alone">Alone</button>
    <button class="party_button" type="button" data-do="friends">With friends</button>
  </section>
  <section class="party_panel" data-view="friends">
    <h1 class="party_title">With friends</h1>
    <p class="party_text">2 or 3 friends. One makes a room, the others type its code.</p>
    <button class="party_button is_primary" type="button" data-do="new">New room</button>
    <form class="party_form" novalidate>
      <label for="party_code">Code of a friend's room</label>
      <div class="party_row">
        <input id="party_code" name="code" maxlength="5" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="go" aria-describedby="party_message" />
        <button class="party_button" type="submit">Join</button>
      </div>
    </form>
    <p id="party_message" class="party_message" role="alert"></p>
    <button class="party_button is_quiet" type="button" data-do="close">Back to town</button>
  </section>
  <section class="party_panel" data-view="login">
    <h1 class="party_title">Log in first</h1>
    <p class="party_text">To play with friends your hero needs an account. After that you come right back here.</p>
    <a class="party_button is_primary">Log in</a>
    <button class="party_button is_quiet" type="button" data-do="close">Back to town</button>
  </section>
  <section class="party_panel" data-view="busy">
    <h1 class="party_title">With friends</h1>
    <p class="party_text" role="status"></p>
    <button class="party_button is_quiet" type="button" data-do="close">Back to town</button>
  </section>
  <section class="party_panel is_wide" data-view="room">
    <div class="party_top">
      <h1 class="party_title">Room <span class="party_code"></span></h1>
      <button class="party_button" type="button" data-do="copy">Copy link</button>
    </div>
    <ol class="party_places"></ol>
    <div class="party_offers" hidden>
      <div class="party_offers_top">
        <p class="party_offers_title">Hire a helper</p>
        <p class="party_offers_gold"></p>
        <button class="party_button is_quiet" type="button" data-do="cancel_hire">Cancel</button>
      </div>
      <ul class="party_offer_list"></ul>
    </div>
    <fieldset class="party_heroes">
      <legend>Your hero for this room</legend>
      <div></div>
    </fieldset>
    <p class="party_status" role="status"></p>
    <div class="party_row">
      <button class="party_button is_primary" type="button" data-do="ready">Ready</button>
      <button class="party_button is_quiet" type="button" data-do="close">Leave</button>
    </div>
  </section>
  <section class="party_panel" data-view="reload">
    <h1 class="party_title">Please reload</h1>
    <p class="party_text">The game was updated while this tab was open. Reload to play with friends.</p>
    <button class="party_button is_primary" type="button" data-do="reload">Reload</button>
  </section>
  <section class="party_panel" data-view="other_tab">
    <h1 class="party_title">Opened in another tab</h1>
    <p class="party_text">You opened this hero in another tab, so you left this one.</p>
    <button class="party_button is_primary" type="button" data-do="reload">Reload this tab</button>
  </section>
  <section class="party_walk" data-view="walk" tabindex="-1" aria-label="Floor 6 with friends">
    <div></div>
    <div class="party_bar">
      <p>Room <span class="party_code"></span></p>
      <p class="party_hint"></p>
      <button class="party_button" type="button" data-do="close">Leave</button>
    </div>
  </section>`

const STILL_AWAY = 'Your hero is still in the dungeon with friends. Go back to that tab, or wait here until he is home.'

const wait_ms = (ms: number) => new Promise<void>(resolve => { setTimeout(resolve, ms) })

function set_room_in_address(code: string) {
  const address = new URL(location.href)
  if (code) address.searchParams.set('room', code)
  else address.searchParams.delete('room')
  history.replaceState(history.state, '', address)
}

function show_picture(el: HTMLElement, hero: string) {
  const file = catalog.heroes_map[hero]?.file
  el.style.backgroundImage = file ? `url('./art/${file}')` : ''
}

const dialog = document.createElement('dialog')
dialog.id = 'party'
dialog.className = 'party'
dialog.innerHTML = HTML
document.body.append(dialog)

// compact bar shown during a live dungeon party (map.ts draws the game underneath)
const playing_bar = document.createElement('div')
playing_bar.className = 'party_playing_bar'
playing_bar.hidden = true
playing_bar.innerHTML = '<span class="party_bar_label">Room <span class="party_code"></span></span><button class="party_button" type="button">Leave</button>'
document.body.append(playing_bar)
const playing_label_el = playing_bar.querySelector('.party_bar_label')!
playing_bar.querySelector('button')!.addEventListener('click', () => {
  leave_party()
})

// banner shown to a player who lies fallen and can be helped up by a friend
const down_banner = document.createElement('div')
down_banner.className = 'party_down_banner'
down_banner.hidden = true
down_banner.setAttribute('role', 'status')
down_banner.innerHTML = '<p class="party_down_title">A friend can help you up</p><p class="party_down_time"></p><div class="party_revive_bar" hidden><div class="party_revive_fill"></div></div>'
document.body.append(down_banner)
const down_title_el = down_banner.querySelector('.party_down_title')!
const down_time_el = down_banner.querySelector('.party_down_time')!
const down_bar_el = down_banner.querySelector<HTMLElement>('.party_revive_bar')!
const down_fill_el = down_banner.querySelector<HTMLElement>('.party_revive_fill')!

// banner shown to a dead player watching friends until they return
const watch_banner = document.createElement('div')
watch_banner.className = 'party_watch_banner'
watch_banner.hidden = true
watch_banner.setAttribute('role', 'status')
document.body.append(watch_banner)

// banner shown to the player whose connection dropped while reconnecting
const lost_banner = document.createElement('div')
lost_banner.className = 'party_lost_banner'
lost_banner.hidden = true
lost_banner.setAttribute('role', 'status')
lost_banner.innerHTML = '<p class="party_lost_title">Connection lost</p><p class="party_lost_time"></p>'
document.body.append(lost_banner)
const lost_time_el = lost_banner.querySelector('.party_lost_time')!

// short notice when a friend loses connection or comes back
const party_toast = document.createElement('div')
party_toast.className = 'party_toast'
party_toast.hidden = true
party_toast.setAttribute('role', 'status')
document.body.append(party_toast)
let toast_timer: Timer | null = null

function show_party_toast(text: string) {
  party_toast.textContent = text
  party_toast.hidden = false
  // an open window covers everything outside of it
  if (dialog.open) dialog.append(party_toast)
  else document.body.append(party_toast)
  if (toast_timer) clearTimeout(toast_timer)
  toast_timer = setTimeout(() => {
    toast_timer = null
    party_toast.hidden = true
  }, TOAST_SHOW_MS)
}

function save_rejoin_code(code: string) {
  try {
    if (code) sessionStorage.setItem(REJOIN_KEY, code)
    else sessionStorage.removeItem(REJOIN_KEY)
  } catch {
    // storage may be blocked
  }
}

function read_rejoin_code() {
  try {
    return sessionStorage.getItem(REJOIN_KEY) ?? ''
  } catch {
    return ''
  }
}

function update_playing_bar() {
  if (!playing_label_el || !room) return
  playing_label_el.textContent = is_watching ? `Watching · Room ${room.code}` : `Room ${room.code}`
}

function update_party_banners() {
  if (!is_playing) {
    down_banner.hidden = true
    watch_banner.hidden = true
    return
  }
  if (is_watching) {
    down_banner.hidden = true
    watch_banner.hidden = false
    const who_name = names[watch_who]
    watch_banner.textContent = who_name ? `You died · Watching ${who_name}` : 'You died · Watching your friends'
    return
  }
  watch_banner.hidden = true
  const is_down = last_places[my_who * 2] === DOWN
  const left_ms = last_falls[my_who * 2] ?? 0
  const revive_part = last_falls[my_who * 2 + 1] ?? 0
  down_banner.hidden = !is_down || left_ms <= 0
  if (down_banner.hidden) return
  const secs = Math.ceil(left_ms / 1000)
  down_title_el.textContent = revive_part > 0 ? 'A friend is helping you up' : 'A friend can help you up'
  down_time_el.textContent = `${secs}s left`
  down_banner.classList.toggle('is_urgent', left_ms <= 5000)
  down_banner.classList.toggle('is_helping', revive_part > 0)
  down_bar_el.hidden = revive_part <= 0
  if (revive_part > 0) down_fill_el.style.width = `${Math.min(100, revive_part * 100)}%`
}

// for what is always in HTML above
const find = <T extends HTMLElement = HTMLElement>(selector: string) => dialog.querySelector<T>(selector)!
const views = [...dialog.querySelectorAll<HTMLElement>('[data-view]')]
const code_input = find<HTMLInputElement>('#party_code')
const message_el = find('.party_message')
const status_el = find('.party_status')
const ready_button = find('[data-do="ready"]')
const heroes_el = find('.party_heroes > div')
const offers_el = find('.party_offers')
const offer_list_el = find('.party_offer_list')
const offers_gold_el = find('.party_offers_gold')

let view = ''
// set by create_party, before anything here can run
let account: CloudSync = null!
let save = () => {}
let apply_party_state: NonNullable<PartyOptions['apply_state']> = () => 0
let walk_local: NonNullable<PartyOptions['walk_local']> = () => null
let on_party_start = () => {}
let on_rejoin_start = () => {}
let on_other_tab = () => {}
let on_party_end: () => Promise<void> | void = () => {}
let socket: WebSocket | null = null
// the last { t: 'room' } of the server, null outside of a room
let room: RoomMessage | null = null
let heroes: { id: string; label: string }[] = []
// true while fighting together inside the real dungeon (dialog is closed)
let is_playing = false
let is_watching = false
let is_leaving = false
let is_picking_helper = false
let is_other_tab = false
let is_reconnecting = false
let reconnect_code = ''
let reconnect_attempt = 0
let reconnect_deadline_ms = 0
let reconnect_next_ms = 0
let reconnect_timer: Timer | null = null
let reconnect_tick_timer: Timer | null = null
let my_who = 0
let watch_who = 0
let version_mismatch = false
let wasm_version = Promise.resolve('')
let my_wasm = ''
// grows with each disconnect, so a connection that was still asking for its ticket is not opened any more
let connection = 0
// grows with each try to join, so an old one that answers late does nothing
let attempt = 0
let seq = 0
let sent_dx = 0
let sent_dy = 0
let sent_held = 0
let heard_ms = 0

// latest server state + history for 100 ms late rendering of others & monsters
let last_tick_state: number[] | null = null
let last_floor = -1
let server_x = 0
let server_y = 0
let server_facing = 0
let pred_x = 0
let pred_y = 0
let pred_facing = 0
let has_pos = false
let state_history: Snapshot[] = []
let last_places: number[] = []
let last_falls: number[] = []
let last_stairs_wait_ms = 0
let last_stairs_miss_bits = 0
let last_lost_bits = 0
let has_seen_state = false
// by place, from the start of the trip: seats get empty when somebody leaves
let names: string[] = []
let seat_heroes: string[] = []
// where my hero walked here in the last moments, to compare with where the server says he is
let walked: { t: number; x: number; y: number }[] = []
let is_still = false
let window_keys = 0

function show_view(name: string) {
  if (view === name && dialog.open) return
  view = name
  for (const el of views) el.hidden = el.dataset.view !== name
  dialog.classList.toggle('is_walking', name === 'walk')
  // escape goes back to town, but must not throw anybody out of a room or override other-tab lock
  dialog.closedBy = name === 'room' || name === 'walk' || name === 'other_tab' || name === 'reload' ? 'none' : 'closerequest'
  if (!dialog.open) dialog.showModal()
  const first = name === 'friends' && code_input.value ? code_input : find(`[data-view="${name}"] :is(.is_primary, .is_quiet)`)
  first?.focus()
}

function show_friends(text = '') {
  message_el.textContent = text
  code_input.toggleAttribute('aria-invalid', false)
  show_view('friends')
}

function show_busy(text: string, can_close = true) {
  find('[data-view="busy"] .party_text').textContent = text
  find('[data-view="busy"] button').hidden = !can_close
  show_view('busy')
  if (!can_close) dialog.closedBy = 'none'
}

const is_busy_with = (text: string) => dialog.open && view === 'busy' && find('[data-view="busy"] .party_text').textContent === text

function show_login(code: string) {
  // after the hash, which login.tsx reads. the server never sees it
  find<HTMLAnchorElement>('[data-view="login"] a').href = `/login#room=${code || NO_CODE}`
  show_view('login')
}

// ---- the way into a room

function stop_reconnect() {
  is_reconnecting = false
  reconnect_code = ''
  reconnect_attempt = 0
  reconnect_deadline_ms = 0
  reconnect_next_ms = 0
  if (reconnect_timer) { clearTimeout(reconnect_timer); reconnect_timer = null }
  if (reconnect_tick_timer) { clearInterval(reconnect_tick_timer); reconnect_tick_timer = null }
  lost_banner.hidden = true
}

function update_lost_banner() {
  if (!is_reconnecting) {
    lost_banner.hidden = true
    return
  }
  const left_s = Math.max(0, Math.ceil((reconnect_deadline_ms - Date.now()) / 1000))
  const retry_s = Math.max(0, Math.ceil((reconnect_next_ms - Date.now()) / 1000))
  lost_banner.hidden = false
  lost_time_el.textContent = retry_s > 0
    ? `Trying again in ${retry_s}s · ${left_s}s left`
    : `Trying again... · ${left_s}s left`
}

function start_reconnect(code: string) {
  if (is_other_tab || is_leaving || version_mismatch) return
  if (!is_reconnecting) {
    is_reconnecting = true
    reconnect_code = code
    reconnect_attempt = 0
    reconnect_deadline_ms = Date.now() + RECONNECT_WINDOW_MS
    if (reconnect_tick_timer) clearInterval(reconnect_tick_timer)
    reconnect_tick_timer = setInterval(update_lost_banner, 250)
  }
  schedule_reconnect()
}

function schedule_reconnect() {
  if (!is_reconnecting || is_other_tab || is_leaving) return
  const now = Date.now()
  if (now >= reconnect_deadline_ms) {
    stop_reconnect()
    forget_room()
    void come_home('The connection was lost. Your hero went home with what he had.')
    return
  }
  const delay = RECONNECT_DELAYS_MS[Math.min(reconnect_attempt, RECONNECT_DELAYS_MS.length - 1)]
  reconnect_attempt += 1
  const wait = Math.min(delay, Math.max(0, reconnect_deadline_ms - now))
  reconnect_next_ms = now + wait
  update_lost_banner()
  if (reconnect_timer) clearTimeout(reconnect_timer)
  reconnect_timer = setTimeout(() => {
    reconnect_timer = null
    void try_reconnect()
  }, wait)
}

async function try_reconnect() {
  if (!is_reconnecting || is_other_tab || is_leaving) return
  if (Date.now() >= reconnect_deadline_ms) {
    stop_reconnect()
    forget_room()
    void come_home('The connection was lost. Your hero went home with what he had.')
    return
  }
  reconnect_next_ms = 0
  update_lost_banner()
  try {
    await connect()
    if (!is_reconnecting || is_other_tab || is_leaving) return
    send({ t: 'join', code: reconnect_code })
  } catch {
    if (is_reconnecting && !is_other_tab && !is_leaving && reconnect_timer === null) schedule_reconnect()
  }
}

async function try_rejoin_on_reload(code: string) {
  on_rejoin_start()
  show_busy('Rejoining your room...', false)
  save_rejoin_code(code)
  is_reconnecting = true
  reconnect_code = code
  reconnect_attempt = 0
  reconnect_deadline_ms = Date.now() + RECONNECT_WINDOW_MS
  try {
    await connect()
    if (!is_reconnecting || is_other_tab || is_leaving) return
    send({ t: 'join', code })
  } catch {
    if (is_other_tab || is_leaving) return
    // wait for account state to know if the user is signed out
    if (account.getState() === 'guest') {
      stop_reconnect()
      save_rejoin_code('')
      return show_login(code)
    }
    if (is_reconnecting && reconnect_timer === null) start_reconnect(code)
  }
}

// code is empty for a new room
async function enter(code: string) {
  const mine = ++attempt
  const is_old = () => mine !== attempt
  show_busy('Saving your hero...')
  try {
    const until = performance.now() + ACCOUNT_WAIT_MS
    while (['loading', 'choosing'].includes(account.getState())) {
      // choosing between two heroes may take as long as it wants
      if (account.getState() === 'loading' && performance.now() > until) break
      await wait_ms(100)
      if (is_old()) return
    }
    if (account.getState() === 'guest') return show_login(code)
    if (code && (account.isInParty() || account.getState() === 'in_party')) {
      return void try_rejoin_on_reload(code)
    }
    // the server reads the hero from the database, so the last save has to be there first
    save()
    const is_saved = await account.sendLastSave()
    if (is_old()) return
    if (account.getState() === 'guest') return show_login(code)
    if (!is_saved) return show_friends('Could not save your hero. Check your connection and try again.')
    show_busy(code ? 'Opening the room...' : 'Making a room...')
    await connect()
    if (is_old()) return
    send(code ? { t: 'join', code } : { t: 'new' })
    await wait_ms(ANSWER_WAIT_MS)
    if (!is_old()) show_friends('The room does not answer. Try again.')
  } catch (error) {
    console.error('party:enter', error)
    if (!is_old()) show_friends(NO_ROOMS)
  }
}

const ask_rooms = async () => await (await fetch('/api/rooms', { signal: AbortSignal.timeout(CONNECT_WAIT_MS) })).json() as RoomsAnswer

async function connect() {
  if (socket?.readyState === WebSocket.OPEN) return
  disconnect()
  const mine = connection
  my_wasm = await wasm_version
  // a new ticket each time, it is only good for a minute
  const { url, ticket } = await ask_rooms()
  if (mine !== connection) throw new Error('not wanted any more')
  if (!ticket) throw new Error('no ticket')
  const address = new URL('/ws/party', new URL(url ?? '/', location.href))
  address.protocol = address.protocol === 'https:' ? 'wss:' : 'ws:'
  address.searchParams.set('ticket', ticket)
  await new Promise<unknown>((resolve, reject) => {
    // a server without rooms may leave the question open for ever
    setTimeout(() => {
      reject(new Error('no answer'))
      if (next.readyState === WebSocket.CONNECTING) next.close()
    }, CONNECT_WAIT_MS)
    const next = new WebSocket(address)
    socket = next
    next.binaryType = 'arraybuffer'
    next.onopen = resolve
    next.onmessage = ({ data }) => { if (socket === next) receive(data) }
    next.onclose = ({ code }) => {
      reject(new Error(`closed ${code}`))
      if (socket === next) handle_close(code)
    }
  })
}

function send(message: ClientMessage | ArrayBuffer) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(message instanceof ArrayBuffer ? message : JSON.stringify(message))
}

function disconnect() {
  connection++
  const old = socket
  socket = null
  old?.close()
}

function forget_room() {
  stop_reconnect()
  room = null
  is_playing = false
  is_watching = false
  is_picking_helper = false
  offers_el.hidden = true
  watch_who = 0
  playing_bar.hidden = true
  down_banner.hidden = true
  watch_banner.hidden = true
  party_toast.hidden = true
  sent_dx = 0
  sent_dy = 0
  sent_held = 0
  last_tick_state = null
  last_floor = -1
  has_pos = false
  state_history = []
  last_places = []
  last_falls = []
  last_stairs_wait_ms = 0
  last_stairs_miss_bits = 0
  last_lost_bits = 0
  has_seen_state = false
  save_rejoin_code('')
  set_room_in_address('')
}

function leave_party() {
  is_leaving = true
  const was_playing = is_playing || is_reconnecting
  if (was_playing) send({ t: 'leave' })
  disconnect()
  forget_room()
  is_leaving = false
  if (was_playing) void come_home()
}

// the server saves him first, then he is loaded here. `text` is why it ended, when nobody expects it
async function come_home(text = '') {
  const mine = ++attempt
  // no button: nothing moves in town before he is here, and who still hits with Space would press it
  show_busy(`${text || 'Saving your hero...'} You can move again in a moment.`, false)
  await on_party_end()
  if (mine !== attempt) return
  if (text) show_friends(text)
  else dialog.close()
}

function handle_close(code: number) {
  socket = null
  if (version_mismatch) {
    stop_reconnect()
    show_view('reload')
    return
  }
  if (is_other_tab) return
  if (NO_RETRY_CODES.has(code)) {
    stop_reconnect()
    if (code === 4000) {
      is_other_tab = true
      on_other_tab()
      forget_room()
      show_view('other_tab')
      return
    }
    const was_playing = is_playing || is_reconnecting
    forget_room()
    if (was_playing) return void come_home(CLOSED[code])
    show_friends(CLOSED[code])
    return
  }
  if (is_leaving) return
  if (is_reconnecting) {
    schedule_reconnect()
    return
  }
  if (!room) {
    // it may have been waiting for an answer
    if (view === 'busy' && dialog.open) { attempt++; show_friends(CLOSED[code] ?? NO_ROOMS) }
    return
  }
  if (is_playing && !is_watching) {
    is_still = true
    start_reconnect(room.code)
    return
  }
  const was_playing = is_playing
  const old_code = room.code
  forget_room()
  if (was_playing) {
    return void come_home(CLOSED[code] ?? 'The connection was lost. Your hero went home with what he had.')
  }
  // the room itself is still there when only the connection was lost
  code_input.value = CLOSED[code] ? '' : old_code
  show_friends(CLOSED[code] ?? 'The connection was lost. Press Join to go back in.')
}

// wifi that is off closes nothing: he would stand still without a word
setInterval(() => {
  if (!is_playing || is_reconnecting || !socket || performance.now() - heard_ms < SILENT_MS) return
  disconnect()
  handle_close(CLOSE_SILENT)
}, 1000)

// ---- what the server says

function receive(data: string | ArrayBuffer) {
  if (data instanceof ArrayBuffer) {
    receive_binary(new Uint8Array(data))
    return
  }
  const message = JSON.parse(data) as ServerMessage
  if (message.t === 'hello') {
    // page and party server can come from two different releases
    if (message.version !== PARTY_VERSION || (my_wasm && message.wasm && message.wasm !== my_wasm)) {
      version_mismatch = true
      disconnect()
      show_view('reload')
      return
    }
    heroes = message.heroes
  }
  if (message.t === 'no') {
    attempt++
    if (is_reconnecting && (message.why === 'code' || message.why === 'full')) {
      stop_reconnect()
      forget_room()
      void come_home('The trip ended while you were away. Your hero is back in town with what he had.')
      return
    }
    show_friends(REFUSALS[message.why]?.(message) ?? 'That did not work. Try again.')
    if (message.why === 'code') {
      code_input.setAttribute('aria-invalid', 'true')
      code_input.focus()
      code_input.select()
    }
  }
  if (message.t === 'room') show_room(message)
  if (message.t === 'notice' && message.text) show_party_toast(message.text)
  if (message.t === 'helper_skip') {
    const why = message.why === 'gold'
      ? `${message.owner_name} could not pay`
      : message.why === 'changed'
        ? 'offers changed'
        : 'room is full'
    show_party_toast(`${message.name} stayed behind: ${why}`)
  }
  if (message.t === 'done') {
    if (message.why === 'updated') {
      stop_reconnect()
      is_leaving = true
      disconnect()
      forget_room()
      is_leaving = false
      void come_home(CLOSED[1001])
      return
    }
    if (message.watching) {
      is_watching = true
      is_still = true
      update_playing_bar()
      update_party_banners()
      return
    }
    is_leaving = true
    disconnect()
    forget_room()
    is_leaving = false
    void come_home()
  }
}

function receive_binary(bytes: Uint8Array) {
  heard_ms = performance.now()
  if (bytes.byteLength < PARTY_STATE_HEADER_BYTES) return
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (view.getUint8(0) !== MSG_PARTY_STATE) return
  my_who = view.getUint8(1)
  const num_floats = view.getUint16(8, true)
  const text_len = view.getUint16(10, true)
  if (bytes.byteLength !== PARTY_STATE_HEADER_BYTES + num_floats * 4 + text_len) return
  if (num_floats < PARTY_HEADER + TICK_HEADER) return

  // copy floats into an aligned Float32Array
  const floats = new Float32Array(num_floats)
  for (let i = 0; i < num_floats; i += 1) {
    floats[i] = view.getFloat32(PARTY_STATE_HEADER_BYTES + i * 4, true)
  }
  const text = bytes.subarray(PARTY_STATE_HEADER_BYTES + num_floats * 4, bytes.byteLength)

  const tick_state = Array.from(floats.subarray(PARTY_HEADER))
  const floor = Math.round(tick_state[10] ?? 1)
  const is_new_floor = floor !== last_floor
  last_floor = floor

  server_x = tick_state[0] ?? 0
  server_y = tick_state[1] ?? 0
  server_facing = tick_state[2] ?? 0
  last_places = Array.from(floats.subarray(PARTY_PLACES_AT, PARTY_PLACES_AT + MOST_FIGHTERS * 2))
  last_falls = Array.from(floats.subarray(PARTY_FALL_AT, PARTY_FALL_AT + MOST_FIGHTERS * 2))
  last_stairs_wait_ms = floats[PARTY_STAIRS_WAIT_AT] ?? 0
  last_stairs_miss_bits = Math.round(floats[PARTY_STAIRS_MISS_AT] ?? 0)
  watch_who = Math.round(floats[PARTY_WATCH_AT] ?? my_who)
  const next_lost_bits = Math.round(floats[PARTY_LOST_AT] ?? 0)
  if (has_seen_state && next_lost_bits !== last_lost_bits) {
    for (let i = 0; i < names.length; i += 1) {
      if (i === my_who || !names[i]) continue
      const bit = 1 << i
      if ((next_lost_bits & bit) && !(last_lost_bits & bit)) {
        show_party_toast(`${names[i]} lost the connection`)
      } else if (!(next_lost_bits & bit) && (last_lost_bits & bit)) {
        show_party_toast([1, DOWN].includes(last_places[i * 2]) ? `${names[i]} is back` : `${names[i]} went home`)
      }
    }
  }
  last_lost_bits = next_lost_bits
  has_seen_state = true

  if (!has_pos || is_new_floor) {
    pred_x = server_x
    pred_y = server_y
    pred_facing = server_facing
    has_pos = true
    state_history = []
    walked = []
  }

  last_tick_state = tick_state
  state_history.push({ t: performance.now(), state: tick_state })
  if (state_history.length > HISTORY_LIMIT) state_history.shift()

  // a window is open, he lies there, or he is dead watching: he does not walk
  is_still = is_watching || floats[16] !== 0 || last_places[my_who * 2] === DOWN
  update_playing_bar()
  update_party_banners()
  window_keys |= apply_party_state(floats, text)
}

function show_room(next: RoomMessage) {
  if (!room) {
    attempt++
    set_room_in_address(next.code)
    build_heroes()
  }
  room = next
  for (const el of dialog.querySelectorAll('.party_code')) el.textContent = room.code
  update_playing_bar()
  if (room.is_playing) return start_playing()

  const me = room.seats.find(({ seat }) => seat === room!.me)!
  const room_helpers = room.helpers ?? []
  const filled = room.seats.length + room_helpers.length
  const has_empty = filled < PLACES
  if (!has_empty) is_picking_helper = false
  let helper_cursor = 0
  find('.party_places').replaceChildren(...Array.from({ length: PLACES }, (_, i) => {
    const player = room!.seats.find(({ seat }) => seat === i + 1)
    if (player) return build_place(player, null, false)
    const helper = room_helpers[helper_cursor++] ?? null
    return build_place(null, helper, has_empty)
  }))
  render_offers(has_empty)
  heroes_el.querySelector<HTMLInputElement>(`[value="${me.hero}"]`)!.checked = true
  ready_button.textContent = me.is_ready ? 'Not ready' : 'Ready'
  ready_button.classList.toggle('is_primary', !me.is_ready)
  const status = room.count > 0 ? `Going in: ${room.count}`
    : room.seats.length < 2 ? 'Send the link or the code to a friend.'
    : me.is_ready ? 'Waiting until all are ready.'
    : 'Press Ready when you are done.'
  status_el.classList.toggle('is_counting', room.count > 0)
  if (status_el.textContent !== status) status_el.textContent = status
  show_view('room')
}

function build_place(player: Seat | null, helper: RoomHelper | null, can_add_helper: boolean) {
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, name: string, text: string) => Object.assign(document.createElement(tag), { className: name, textContent: text })
  const li = make('li', 'party_place', '')
  if (helper) {
    const is_mine = helper.owner_seat === room!.me
    li.classList.add('is_helper')
    if (is_mine) li.classList.add('is_me')
    const picture = make('span', 'party_picture', '')
    picture.setAttribute('aria-hidden', 'true')
    show_picture(picture, helper.hero)
    li.append(
      picture,
      make('bdi', 'party_name', helper.name),
      make('span', 'party_label', `${helper.role} · Rank ${helper.rank} · Lv ${helper.level}`),
      make('span', 'party_numbers', `${helper.price} gold`),
      make('span', 'party_payer', is_mine ? 'Paid by you' : `Paid by ${helper.owner_name}`),
    )
    if (is_mine) {
      const btn = make('button', 'party_button is_small is_quiet', 'Remove')
      btn.type = 'button'
      btn.dataset.removePlate = String(helper.plate)
      li.append(btn)
    }
    return li
  }
  if (!player) {
    li.classList.add('is_empty')
    li.append(make('span', '', 'Free'))
    if (can_add_helper && room?.my_offers?.offers?.length) {
      const btn = make('button', 'party_button is_small', 'Hire a helper')
      btn.type = 'button'
      btn.dataset.do = 'open_hire'
      li.append(btn)
    }
    return li
  }
  li.classList.toggle('is_ready', player.is_ready)
  li.classList.toggle('is_me', player.seat === room!.me)
  const picture = make('span', 'party_picture', '')
  picture.setAttribute('aria-hidden', 'true')
  show_picture(picture, player.hero)
  const label = heroes.find(({ id }) => id === player.hero)?.label ?? ''
  li.append(
    picture,
    make('bdi', 'party_name', player.name),
    make('span', 'party_label', player.seat === room!.me ? `${label} (you)` : label),
    make('span', 'party_numbers', `Level ${player.level} · ${player.floor > 0 ? `Floor ${player.floor}` : 'No floor yet'}`),
    make('span', 'party_ready', player.is_ready ? 'Ready' : 'Not ready'),
  )
  return li
}

function render_offers(has_empty: boolean) {
  const mine = room?.my_offers
  offers_el.hidden = !is_picking_helper || !mine || !has_empty
  if (offers_el.hidden) return
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, name: string, text: string) => Object.assign(document.createElement(tag), { className: name, textContent: text })
  offers_gold_el.textContent = `Gold: ${mine!.gold}`
  offer_list_el.replaceChildren(...mine!.offers.map((offer) => {
    const li = make('li', 'party_offer', '')
    const picture = make('span', 'party_picture', '')
    picture.setAttribute('aria-hidden', 'true')
    show_picture(picture, offer.hero)
    const can_afford = mine!.gold >= offer.price
    const btn = make('button', 'party_button is_small', offer.taken ? 'In room' : !can_afford ? 'Not enough gold' : 'Hire')
    btn.type = 'button'
    btn.disabled = offer.taken || !can_afford
    btn.dataset.hirePlate = String(offer.plate)
    li.append(
      picture,
      make('span', 'party_name', offer.name),
      make('span', 'party_label', `${offer.role} · Rank ${offer.rank}`),
      make('span', 'party_numbers', `Works at level ${offer.level} · ${offer.price} gold`),
      btn,
    )
    return li
  }))
}

function build_heroes() {
  heroes_el.replaceChildren(...heroes.map(({ id, label }) => {
    const el = document.createElement('label')
    el.className = 'party_hero'
    el.title = label
    const input = Object.assign(document.createElement('input'), { type: 'radio', name: 'party_hero', value: id })
    input.setAttribute('aria-label', label)
    const picture = document.createElement('span')
    picture.className = 'party_picture'
    show_picture(picture, id)
    el.append(input, picture)
    return el
  }))
}

// ---- fighting together in the real dungeon

function start_playing() {
  stop_reconnect()
  heard_ms = performance.now()
  // who stayed behind is told while the room closes
  document.body.append(party_toast)
  if (is_playing) {
    save_rejoin_code(room!.code)
    set_room_in_address(room!.code)
    update_playing_bar()
    playing_bar.hidden = false
    if (dialog.open) dialog.close()
    return
  }
  is_playing = true
  is_watching = false
  save_rejoin_code(room!.code)
  const sorted = [...room!.seats].sort((a, b) => a.seat - b.seat)
  names = sorted.map(({ name }) => name)
  seat_heroes = sorted.map(({ hero }) => hero)
  update_playing_bar()
  playing_bar.hidden = false
  if (dialog.open) dialog.close()
  on_party_start()
}

function send_party_keys(dx: number, dy: number, actions: number) {
  if (is_watching || is_reconnecting) return
  const held = actions & ALLOWED_PARTY_KEYS_MASK
  const taps = held & ALL_TAPS
  const steady = held & ~ALL_TAPS
  if (dx === sent_dx && dy === sent_dy && steady === sent_held && taps === 0) return
  sent_dx = dx
  sent_dy = dy
  sent_held = steady
  send(encode_party_keys(dx, dy, held, ++seq))
}

// build the state array for map.ts:
// - my own hero uses locally predicted (pred_x, pred_y, pred_facing)
// - monsters and other heroes are drawn 100 ms late between two known snapshots
function build_draw_state(now: number) {
  if (!last_tick_state) return null
  const out = last_tick_state.slice()
  if (!is_watching) {
    out[0] = pred_x
    out[1] = pred_y
    out[2] = pred_facing
  }

  const pair = pick_interp_pair(state_history, now)
  if (!pair) return out
  const { a, b, part } = pair
  const sa = a.state
  const sb = b.state

  // interpolate monsters when both snapshots have the same count
  const foe_count = Math.round(out[12] ?? 0)
  if (Math.round(sa[12] ?? 0) === foe_count && Math.round(sb[12] ?? 0) === foe_count) {
    for (let i = 0; i < foe_count; i += 1) {
      const at = TICK_HEADER + i * FOE_SIZE
      const [ix, iy] = lerp_pos(sa[at + 1], sa[at + 2], sb[at + 1], sb[at + 2], part)
      out[at + 1] = ix
      out[at + 2] = iy
    }
  }

  // interpolate friends (drawn like helpers at the end of the array)
  const stone_count = Math.round(out[19] ?? 0)
  const prop_count = Math.round(out[20] ?? 0)
  const helpers_at = TICK_HEADER + foe_count * FOE_SIZE + stone_count * STONE_SIZE + prop_count * PROP_SIZE
  const a_helpers_at = TICK_HEADER + Math.round(sa[12] ?? 0) * FOE_SIZE + Math.round(sa[19] ?? 0) * STONE_SIZE + Math.round(sa[20] ?? 0) * PROP_SIZE
  const b_helpers_at = TICK_HEADER + Math.round(sb[12] ?? 0) * FOE_SIZE + Math.round(sb[19] ?? 0) * STONE_SIZE + Math.round(sb[20] ?? 0) * PROP_SIZE
  const helper_count = Math.floor((out.length - helpers_at) / HELPER_SIZE)
  const a_count = Math.floor((sa.length - a_helpers_at) / HELPER_SIZE)
  const b_count = Math.floor((sb.length - b_helpers_at) / HELPER_SIZE)
  if (helper_count === a_count && helper_count === b_count) {
    for (let i = 0; i < helper_count; i += 1) {
      const at = helpers_at + i * HELPER_SIZE
      const aa = a_helpers_at + i * HELPER_SIZE
      const ba = b_helpers_at + i * HELPER_SIZE
      const [ix, iy] = lerp_pos(sa[aa], sa[aa + 1], sb[ba], sb[ba + 1], part)
      out[at] = ix
      out[at + 1] = iy
    }
  }

  return out
}

// friend names in the exact order write_party writes them (by place, without the viewed hero and without who is home)
function get_friend_names() {
  if (!room || !is_playing) return []
  return names.filter((_, i) => i !== watch_who && [1, DOWN].includes(last_places[i * 2]))
}

function get_party_overlays(): PartyOverlays | null {
  if (!room || !is_playing || !last_tick_state) return null
  const helpers: HelperOverlay[] = []
  for (let i = 0; i < names.length; i += 1) {
    if (i === watch_who || ![1, DOWN].includes(last_places[i * 2])) continue
    helpers.push({
      is_down: last_places[i * 2] === DOWN,
      is_lost: (last_lost_bits & (1 << i)) !== 0,
      fall_left_ms: last_falls[i * 2] ?? 0,
      revive_part: last_falls[i * 2 + 1] ?? 0,
    })
  }
  let stairs_wait_text = ''
  if (last_tick_state[9] === 2) {
    const down_names = names.filter((_, i) => last_places[i * 2] === DOWN)
    if (down_names.length > 0) {
      stairs_wait_text = `Help up ${down_names.join(', ')} first`
    } else if (last_stairs_wait_ms > 0) {
      const missing = names.filter((_, i) => (last_stairs_miss_bits & (1 << i)) !== 0)
      const secs = Math.ceil(last_stairs_wait_ms / 1000)
      stairs_wait_text = missing.length > 0 ? `Waiting for ${missing.join(', ')} · ${secs}s` : `Stairs in ${secs}s`
    }
  }
  return { helpers, stairs_wait_text }
}

// called every frame by window.ts while in a party dungeon
function tick_party(dx: number, dy: number, actions: number, ms: number) {
  send_party_keys(dx, dy, actions | window_keys)
  window_keys = 0
  if (has_pos && ms > 0) {
    // local walking prediction with exact same Blood walls and speed
    if (!is_still && (dx !== 0 || dy !== 0)) {
      const next = walk_local(pred_x, pred_y, dx, dy, ms)
      if (next) [pred_x, pred_y, pred_facing] = next
    }
    // the server is a little behind, so its place is compared with where I walked in the last moments, not with where I am.
    // <4 px from that way nothing, more: slide in 100 ms, >60 px: jump
    const now = performance.now()
    walked.push({ t: now, x: pred_x, y: pred_y })
    while (now - walked[0].t > WALKED_MS) walked.shift()
    let off_x = 0
    let off_y = 0
    let off = Infinity
    for (const { x, y } of walked) {
      const far = Math.hypot(server_x - x, server_y - y)
      if (far < off) { off = far; off_x = server_x - x; off_y = server_y - y }
    }
    if (off > SNAP_ERR_PX) {
      pred_x = server_x
      pred_y = server_y
      walked = []
    } else if (off >= SMALL_ERR_PX) {
      const part = Math.min(1, ms / SLIDE_MS)
      pred_x += off_x * part
      pred_y += off_y * part
      for (const at of walked) { at.x += off_x * part; at.y += off_y * part }
    }
  }
  return build_draw_state(performance.now())
}

// capture on window and before map.ts: keys stay in the lobby dialog while open
addEventListener('keydown', e => {
  if (!dialog.open) return
  if (e.code === 'Escape' && is_picking_helper) {
    e.preventDefault()
    is_picking_helper = false
    render_offers(true)
    find('[data-do="open_hire"]')?.focus()
  }
  e.stopImmediatePropagation()
}, { capture: true })

// ---- the buttons

async function copy_link() {
  // with index.html it also works on the dev server
  const link = `${location.origin}/game/index.html?room=${room!.code}`
  try {
    await navigator.clipboard.writeText(link)
    status_el.textContent = 'Link copied. Send it to a friend.'
  } catch {
    // some browsers only allow it with https
    status_el.textContent = link
  }
}

const ACTIONS: Record<string, (() => void) | undefined> = {
  alone: () => { dialog.close(); let_in() },
  // a guest hears it before typing anything
  friends: () => account.getState() === 'guest' ? show_login('') : show_friends(),
  new: () => { void enter('') },
  copy: () => { void copy_link() },
  open_hire: () => {
    is_picking_helper = true
    render_offers((room?.seats.length ?? 0) + (room?.helpers?.length ?? 0) < PLACES)
    offer_list_el.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
  },
  cancel_hire: () => {
    is_picking_helper = false
    render_offers(true)
    find('[data-do="open_hire"]')?.focus()
  },
  ready: () => send({ t: 'ready', on: !room!.seats.find(({ seat }) => seat === room!.me)!.is_ready }),
  reload: () => location.reload(),
  close: () => dialog.close(),
}
dialog.addEventListener('click', e => {
  const target = e.target as Element
  const hire_btn = target.closest<HTMLButtonElement>('[data-hire-plate]')
  if (hire_btn && !hire_btn.disabled) {
    send({ t: 'helper_add', plate: Number(hire_btn.dataset.hirePlate) })
    is_picking_helper = false
    render_offers(true)
    return
  }
  const remove_btn = target.closest<HTMLElement>('[data-remove-plate]')
  if (remove_btn) {
    send({ t: 'helper_remove', plate: Number(remove_btn.dataset.removePlate) })
    return
  }
  ACTIONS[target.closest<HTMLElement>('[data-do]')?.dataset.do!]?.()
})
heroes_el.addEventListener('change', e => send({ t: 'hero', id: (e.target as HTMLInputElement).value }))
code_input.addEventListener('input', () => {
  code_input.removeAttribute('aria-invalid')
  message_el.textContent = ''
})
find('.party_form').addEventListener('submit', e => {
  e.preventDefault()
  const code = code_input.value.trim().toUpperCase()
  code_input.value = code
  if (CODE.test(code)) return void enter(code)
  message_el.textContent = 'A code has 5 letters and numbers, without 0, O, 1, I and L.'
  code_input.setAttribute('aria-invalid', 'true')
  code_input.focus()
})
// for browsers without closedBy
dialog.addEventListener('cancel', e => { if (room || is_other_tab) e.preventDefault() })
// however it was closed (except when transitioning into the dungeon), that is leaving
dialog.addEventListener('close', () => {
  if (is_playing) return
  attempt++
  disconnect()
  forget_room()
})

// ---- the dungeon gate

// there are always party rooms. only when the site has lost its settings for them nobody is asked at the gate, and he can still play alone
let has_rooms = false
ask_rooms()
  .then(answer => { has_rooms = answer.has_rooms === true })
  .catch(error => console.warn('party:rooms', error))

const gate = { is_town: false, x: 0, y: 0, hero_x: 0, hero_y: 0, is_off: false, let_in_until: 0, is_asking: false }
// near the gate a hint shows: X (or a click on it) opens the friends window. walking in is alone
function ask_at_gate(e: KeyboardEvent | PointerEvent) {
  if (!gate.is_asking || dialog.open || (e as KeyboardEvent).repeat) return
  const is_key = e.type === 'keydown' && ((e as KeyboardEvent).code === 'KeyX' || (e as KeyboardEvent).code === 'Enter')
  const is_tap = e.type === 'pointerdown' && (e.target as Element).closest?.('.map_prompt')
  if (!is_key && !is_tap) return
  e.preventDefault()
  e.stopImmediatePropagation()
  is_by_button = false
  ACTIONS.friends?.()
}
for (const type of ['keydown', 'pointerdown'] as const) addEventListener(type, ask_at_gate, { capture: true })
// on a touch screen nobody walks in, blood has a button there (enter_btn)
let is_by_button = false
const find_gate_button = () => [...document.querySelectorAll<HTMLElement>('#access button')]
  .find(button => (button.getAttribute('aria-label') || button.textContent) === 'Dungeon')

function let_in() {
  gate.let_in_until = performance.now() + LET_IN_MS
  if (!is_by_button) return
  find_gate_button()?.click()
  gate.let_in_until = 0
}

function catch_gate_button(e: PointerEvent) {
  if (!has_rooms || dialog.open || !gate.is_town || performance.now() < gate.let_in_until) return
  const button = find_gate_button()
  if (!button) return
  // blood draws the button, the real one lies unseen above it and lets taps through
  const { left, right, top, bottom } = button.getBoundingClientRect()
  const is_hit = (e.target as Element).closest?.('#surface') && e.clientX >= left && e.clientX <= right && e.clientY >= top && e.clientY <= bottom
  if (e.target !== button && !is_hit) return
  e.stopImmediatePropagation()
  if (e.type !== 'click') return
  is_by_button = true
  show_view('gate')
}
for (const type of ['pointerdown', 'click'] as const) addEventListener(type, catch_gate_button, { capture: true })

// account has getState() and sendLastSave(), save() hands it what the game has now
export function create_party(options: PartyOptions) {
  ({ account, save } = options)
  if (options.wasm_version) wasm_version = options.wasm_version
  if (options.apply_state) apply_party_state = options.apply_state
  if (options.walk_local) walk_local = options.walk_local
  if (options.on_start) on_party_start = options.on_start
  if (options.on_rejoin_start) on_rejoin_start = options.on_rejoin_start
  if (options.on_other_tab) on_other_tab = options.on_other_tab
  if (options.on_end) on_party_end = options.on_end
  window.addEventListener('online', () => {
    if (is_reconnecting && !is_other_tab && !is_leaving) void try_reconnect()
  })
  const wanted = new URLSearchParams(location.search).get('room')?.toUpperCase()
  const saved_code = read_rejoin_code().toUpperCase()
  if (wanted === NO_CODE.toUpperCase()) {
    set_room_in_address('')
    show_friends()
  } else if (wanted && CODE.test(wanted)) {
    code_input.value = wanted
    if (saved_code === wanted) {
      // reloaded mid-trip: block local hero & saves from frame 1, and rejoin immediately
      on_rejoin_start()
      show_busy('Rejoining your room...', false)
      setTimeout(() => { void try_rejoin_on_reload(wanted) })
    } else {
      // after window.ts is ready: a save asks for all of it
      setTimeout(() => { void enter(wanted) })
    }
  }

  return {
    is_open: () => dialog.open,
    is_playing: () => is_playing,
    tick: tick_party,
    friend_names: get_friend_names,
    overlays: get_party_overlays,
    watch_hero: () => is_watching ? (seat_heroes[watch_who] ?? null) : null,
    // after each tick. the numbers are those of read_surface_tick
    see(state: number[]) {
      if (is_playing) return
      // the game was opened while he is still down there: nothing moves until he is home, so it says why
      const is_away = !is_reconnecting && account.isInParty()
      if (is_away && !dialog.open) show_busy(STILL_AWAY, false)
      else if (!is_away && is_busy_with(STILL_AWAY)) dialog.close()
      const [hero_x, hero_y] = state
      Object.assign(gate, { hero_x, hero_y, x: state[7], y: state[8], is_town: state[9] === IS_GATE })
      if (!gate.is_town) { gate.is_off = false; gate.let_in_until = 0 }
      else if (Math.hypot(hero_x - gate.x, hero_y - gate.y) > GATE_AWAY) gate.is_off = true
    },
    // before each tick: gives back where he walks. near the gate a hint offers friends, walking on goes in alone
    is_asking: () => gate.is_asking,
    at_gate(dx: number, dy: number, _ms: number): Point {
      gate.is_asking = false
      if (!has_rooms || !gate.is_town || dialog.open || is_playing) return [dx, dy]
      const x = gate.x - gate.hero_x
      const y = gate.y - gate.hero_y
      const to_gate = (part: number) => Math.abs(part) < 4 ? 0 : Math.sign(part)
      // "Alone" from the touch button: he goes the last steps by himself
      if (performance.now() < gate.let_in_until) return [to_gate(x), to_gate(y)]
      gate.is_asking = Math.hypot(x, y) < GATE_HINT
      return [dx, dy]
    },
  }
}

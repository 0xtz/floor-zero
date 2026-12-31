// coming in, staying connected, coming back after a cut, and leaving
import {
  CLOSE_BAD_MESSAGE, CLOSE_IDLE, CLOSE_LOST, CLOSE_OTHER_TAB, CLOSE_STOPPING, LOST_AFTER_MS, LOST_HOME_MS,
  MSG_TOWN_POS, PARTY_VERSION, type ServerMessage,
} from '../../../../site/src/shared/party_protocol.ts'
import {
  down_banner, party_toast, playing_bar, playing_copy_btn, playing_helpers_btn, playing_leave_btn, playing_watch_btn,
  reset_playing_bar_cache, show_party_toast, stop_reconnect, update_lost_banner, update_party_banners, update_playing_bar, watch_banner,
} from './banners.ts'
import { CLOSED, REFUSALS, send } from './messages.ts'
import { save_rejoin_code } from './rejoin_code.ts'
import { open_helpers_dialog, set_town_reload_handler, show_room } from './room.ts'
import { net, party, trip } from './state.ts'
import { clear_town_friends, is_seat_in_guild, receive_town_pos } from './town.ts'
import { receive_binary } from './trip.ts'
import { code_input, dialog, offers_el, set_room_in_address, show_busy, show_friends, show_login, show_view, view } from './window.ts'

// site/src/routes/api/rooms.ts. no url: the rooms are where the page is
interface RoomsAnswer { has_rooms: boolean; url: string | null; ticket: string | null }
const ACCOUNT_WAIT_MS = 15_000
const ANSWER_WAIT_MS = 10_000
const CONNECT_WAIT_MS = 5000
const NO_ROOMS = 'Playing with friends is not possible here right now. Try again later.'
const RECONNECT_DELAYS_MS = [1000, 2000, 4000, 5000]
const NO_RETRY_CODES = new Set<number>([CLOSE_STOPPING, CLOSE_BAD_MESSAGE, CLOSE_OTHER_TAB, CLOSE_IDLE])

const wait_ms = (ms: number) => new Promise<void>(resolve => { setTimeout(resolve, ms) })

async function copy_room_link() {
  if (!party.room) return
  const link = `${location.origin}/game/index.html?room=${party.room.code}`
  try {
    await navigator.clipboard.writeText(link)
    show_party_toast('Link copied. Send it to a friend.')
  } catch {
    show_party_toast(link)
  }
}

export async function toggle_ready(want?: boolean) {
  if (!party.room || party.is_playing || party.room.is_playing) return
  const me = party.room.seats.find(({ seat }) => seat === party.room!.me)
  if (!me) return
  const next = want ?? !me.is_ready
  if (next === me.is_ready) return
  if (!next) {
    send({ t: 'ready', on: false })
    return
  }
  if (party.is_saving_ready) return
  party.is_saving_ready = true
  try {
    // flush any town shopping to the account before telling the server we are ready
    net.save()
    const is_saved = await net.account.sendLastSave()
    if (!is_saved) {
      show_party_toast('Could not save your hero. Try again.')
      return
    }
    if (!party.room || party.is_playing || party.room.is_playing) return
    send({ t: 'ready', on: true })
  } finally {
    party.is_saving_ready = false
  }
}

function toggle_watch() {
  if (!party.room || !party.room.is_playing) return
  if (party.is_watching) {
    party.is_watching = false
    party.is_playing = false
    party.can_watch = true
    update_playing_bar(is_seat_in_guild)
    update_party_banners()
    return
  }
  if (!party.can_watch) return
  party.is_watching = true
  party.is_playing = true
  trip.is_still = true
  update_playing_bar(is_seat_in_guild)
  update_party_banners()
}

async function open_helpers() {
  if (!party.room || party.is_playing || party.room.is_playing || party.is_reloading) return
  if (!net.is_reconnecting_town) {
    net.save()
    const is_saved = await net.account.sendLastSave()
    if (!is_saved) {
      show_party_toast('Could not save your hero. Try again.')
      return
    }
    send({ t: 'refresh' })
  }
  open_helpers_dialog()
}

set_town_reload_handler(() => { void come_home('', true) })
playing_copy_btn.addEventListener('click', () => { void copy_room_link() })
playing_helpers_btn.addEventListener('click', () => { void open_helpers() })
playing_watch_btn.addEventListener('click', () => { toggle_watch() })
playing_leave_btn.addEventListener('click', () => { leave_party() })

function start_reconnect(code: string, is_town = false) {
  if (net.is_other_tab || net.is_leaving || net.version_mismatch) return
  if (!net.is_reconnecting) {
    net.is_reconnecting = true
    net.is_reconnecting_town = is_town
    net.reconnect_code = code
    net.reconnect_attempt = 0
    net.reconnect_deadline_ms = Date.now() + LOST_HOME_MS
    if (!is_town) {
      if (net.reconnect_tick_timer) clearInterval(net.reconnect_tick_timer)
      net.reconnect_tick_timer = setInterval(update_lost_banner, 250)
    } else {
      update_playing_bar(is_seat_in_guild)
    }
  }
  schedule_reconnect()
}

function schedule_reconnect() {
  if (!net.is_reconnecting || net.is_other_tab || net.is_leaving) return
  const now = Date.now()
  if (now >= net.reconnect_deadline_ms) {
    const was_town = net.is_reconnecting_town
    const old_code = net.reconnect_code
    stop_reconnect()
    forget_room()
    if (was_town) {
      code_input.value = old_code
      show_friends('The connection was lost. Press Join to go back in.')
    } else {
      void come_home('The connection was lost. Your hero went home with what he had.')
    }
    return
  }
  const delay = RECONNECT_DELAYS_MS[Math.min(net.reconnect_attempt, RECONNECT_DELAYS_MS.length - 1)]
  net.reconnect_attempt += 1
  const wait = Math.min(delay, Math.max(0, net.reconnect_deadline_ms - now))
  net.reconnect_next_ms = now + wait
  update_lost_banner()
  if (net.reconnect_timer) clearTimeout(net.reconnect_timer)
  net.reconnect_timer = setTimeout(() => {
    net.reconnect_timer = null
    void try_reconnect()
  }, wait)
}

export async function try_reconnect() {
  if (!net.is_reconnecting || net.is_other_tab || net.is_leaving) return
  if (Date.now() >= net.reconnect_deadline_ms) {
    const was_town = net.is_reconnecting_town
    const old_code = net.reconnect_code
    stop_reconnect()
    forget_room()
    if (was_town) {
      code_input.value = old_code
      show_friends('The connection was lost. Press Join to go back in.')
    } else {
      void come_home('The connection was lost. Your hero went home with what he had.')
    }
    return
  }
  net.reconnect_next_ms = 0
  update_lost_banner()
  try {
    await connect()
    if (!net.is_reconnecting || net.is_other_tab || net.is_leaving) return
    send({ t: 'join', code: net.reconnect_code })
  } catch {
    if (net.is_reconnecting && !net.is_other_tab && !net.is_leaving && net.reconnect_timer === null) schedule_reconnect()
  }
}

export async function try_rejoin_on_reload(code: string) {
  net.on_rejoin_start()
  net.needs_reload_on_town = true
  show_busy('Rejoining your room...', false)
  save_rejoin_code(code)
  net.is_reconnecting = true
  net.is_reconnecting_town = false
  net.reconnect_code = code
  net.reconnect_attempt = 0
  net.reconnect_deadline_ms = Date.now() + LOST_HOME_MS
  try {
    await connect()
    if (!net.is_reconnecting || net.is_other_tab || net.is_leaving) return
    send({ t: 'join', code })
  } catch {
    if (net.is_other_tab || net.is_leaving) return
    // wait for account state to know if the user is signed out
    if (net.account.getState() === 'guest') {
      stop_reconnect()
      net.needs_reload_on_town = false
      save_rejoin_code('')
      return show_login(code)
    }
    if (net.is_reconnecting && net.reconnect_timer === null) start_reconnect(code)
  }
}

// code is empty for a new room
export async function enter(code: string) {
  const mine = ++net.attempt
  const is_old = () => mine !== net.attempt
  show_busy('Saving your hero...')
  try {
    const until = performance.now() + ACCOUNT_WAIT_MS
    while (['loading', 'choosing'].includes(net.account.getState())) {
      // choosing between two heroes may take as long as it wants
      if (net.account.getState() === 'loading' && performance.now() > until) break
      await wait_ms(100)
      if (is_old()) return
    }
    if (net.account.getState() === 'guest') return show_login(code)
    if (code && (net.account.isInParty() || net.account.getState() === 'in_party')) {
      return void try_rejoin_on_reload(code)
    }
    // the server reads the hero from the database, so the last save has to be there first
    net.save()
    const is_saved = await net.account.sendLastSave()
    if (is_old()) return
    if (net.account.getState() === 'guest') return show_login(code)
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

export const ask_rooms = async () => await (await fetch('/api/rooms', { signal: AbortSignal.timeout(CONNECT_WAIT_MS) })).json() as RoomsAnswer

async function connect() {
  if (net.socket?.readyState === WebSocket.OPEN) return
  disconnect()
  const mine = net.connection
  net.my_wasm = await net.wasm_version
  // a new ticket each time, it is only good for a minute
  const { url, ticket } = await ask_rooms()
  if (mine !== net.connection) throw new Error('not wanted any more')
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
    net.socket = next
    next.binaryType = 'arraybuffer'
    next.onopen = resolve
    next.onmessage = ({ data }) => { if (net.socket === next) receive(data) }
    next.onclose = ({ code }) => {
      reject(new Error(`closed ${code}`))
      if (net.socket === next) handle_close(code)
    }
  })
}

export function disconnect() {
  net.connection++
  const old = net.socket
  net.socket = null
  old?.close()
}

export function forget_room() {
  stop_reconnect()
  clear_town_friends()
  reset_playing_bar_cache()
  net.needs_reload_on_town = false
  party.room = null
  party.is_playing = false
  party.is_reloading = false
  party.is_in_guild = false
  party.can_watch = false
  party.is_watching = false
  party.is_picking_helper = false
  party.is_saving_ready = false
  offers_el.hidden = true
  party.watch_who = 0
  playing_bar.hidden = true
  down_banner.hidden = true
  watch_banner.hidden = true
  party_toast.hidden = true
  net.sent_dx = 0
  net.sent_dy = 0
  net.sent_held = 0
  trip.last_tick_state = null
  trip.last_floor = -1
  trip.has_pos = false
  trip.state_history = []
  trip.last_places = []
  trip.last_falls = []
  trip.last_stairs_wait_ms = 0
  trip.last_stairs_miss_bits = 0
  trip.last_lost_bits = 0
  trip.has_seen_state = false
  save_rejoin_code('')
  set_room_in_address('')
}

function leave_party() {
  net.is_leaving = true
  const was_playing = party.is_playing || net.is_reconnecting
  const had_room = party.room !== null
  if (was_playing || had_room) send({ t: 'leave' })
  disconnect()
  forget_room()
  net.is_leaving = false
  if (was_playing) void come_home()
}

// the server saves him first, then he is loaded here. keeps the room open when `stay_in_room` is true
async function come_home(text = '', stay_in_room = false) {
  const mine = ++net.attempt
  party.is_reloading = true
  // no button: nothing moves in town before he is here, and who still hits with Space would press it
  show_busy(`${text || 'Saving your hero...'} You can move again in a moment.`, false)
  try {
    await net.on_party_end()
  } finally {
    if (mine === net.attempt) party.is_reloading = false
  }
  if (mine !== net.attempt) return
  if (text && !stay_in_room) show_friends(text)
  else {
    dialog.close()
    if (stay_in_room && party.room) {
      playing_bar.hidden = false
      update_playing_bar(is_seat_in_guild)
      update_party_banners()
    }
  }
}

function handle_close(code: number) {
  net.socket = null
  if (net.version_mismatch) {
    stop_reconnect()
    show_view('reload')
    return
  }
  if (net.is_other_tab) return
  if (NO_RETRY_CODES.has(code)) {
    stop_reconnect()
    if (code === CLOSE_OTHER_TAB) {
      net.is_other_tab = true
      net.on_other_tab()
      forget_room()
      show_view('other_tab')
      return
    }
    const was_playing = party.is_playing || net.is_reconnecting
    forget_room()
    if (was_playing) return void come_home(CLOSED[code])
    show_friends(CLOSED[code])
    return
  }
  if (net.is_leaving) return
  if (net.is_reconnecting) {
    schedule_reconnect()
    return
  }
  if (!party.room) {
    // it may have been waiting for an answer
    if (view === 'busy' && dialog.open) { net.attempt++; show_friends(CLOSED[code] ?? NO_ROOMS) }
    return
  }
  if (party.is_playing && !party.is_watching) {
    trip.is_still = true
    start_reconnect(party.room.code, false)
    return
  }
  if (!party.is_playing && !party.is_watching && !party.is_reloading) {
    // quiet reconnect in town: keep walking without opening a modal or pausing saves
    start_reconnect(party.room.code, true)
    return
  }
  const was_playing = party.is_playing
  const old_code = party.room.code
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
  if (!party.is_playing || net.is_reconnecting || !net.socket || performance.now() - net.heard_ms < LOST_AFTER_MS) return
  disconnect()
  handle_close(CLOSE_LOST)
}, 1000)

// ---- what the server says

function receive(data: string | ArrayBuffer) {
  if (data instanceof ArrayBuffer) {
    const bytes = new Uint8Array(data)
    if (bytes.byteLength > 0 && bytes[0] === MSG_TOWN_POS) {
      const { guild_changed } = receive_town_pos(bytes)
      if (guild_changed) update_playing_bar(is_seat_in_guild)
      return
    }
    if (party.is_playing || party.is_watching || party.can_watch) {
      receive_binary(bytes)
    }
    return
  }
  const message = JSON.parse(data) as ServerMessage
  if (message.t === 'hello') {
    // page and party server can come from two different releases
    if (message.version !== PARTY_VERSION || (net.my_wasm && message.wasm && message.wasm !== net.my_wasm)) {
      net.version_mismatch = true
      disconnect()
      show_view('reload')
      return
    }
    party.heroes = message.heroes
  }
  if (message.t === 'no') {
    net.attempt++
    if (net.is_reconnecting && (message.why === 'code' || message.why === 'full')) {
      const was_town = net.is_reconnecting_town
      stop_reconnect()
      forget_room()
      if (was_town) {
        show_friends(REFUSALS[message.why]?.(message) ?? 'The room is gone.')
      } else {
        void come_home('The trip ended while you were away. Your hero is back in town with what he had.')
      }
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
      net.is_leaving = true
      disconnect()
      forget_room()
      net.is_leaving = false
      void come_home(CLOSED[CLOSE_STOPPING])
      return
    }
    // stay in the same room back in town after the trip
    const still_in_room = party.room !== null
    const was_watching = party.is_watching
    if (message.watching) {
      party.can_watch = true
      party.is_playing = false
      party.is_watching = false
      trip.is_still = false
      void come_home('You died. Watch your friends from the bar, or wait here in town.', true)
      return
    }
    if (was_watching) {
      // the trip ended while watching: return smoothly to town in the same room
      party.is_watching = false
      party.is_playing = false
      party.can_watch = false
      update_playing_bar(is_seat_in_guild)
      update_party_banners()
      return
    }
    if (still_in_room) {
      party.is_playing = false
      party.is_watching = false
      party.can_watch = party.room?.is_playing === true
      trip.last_tick_state = null
      trip.has_pos = false
      trip.state_history = []
      void come_home('', true)
      return
    }
    net.is_leaving = true
    disconnect()
    forget_room()
    net.is_leaving = false
    void come_home()
  }
}

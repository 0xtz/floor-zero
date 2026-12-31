// the bars over the game: playing with friends, lying down, watching, connection lost
import { PLACE_DOWN } from '../../../../site/src/shared/game_exports.ts'
import type { Timer } from '../types.ts'
import { net, party, trip } from './state.ts'
import { dialog } from './window.ts'

const TOAST_SHOW_MS = 3500

// compact bar shown during a live dungeon party (the map draws the game underneath)
export const playing_bar = document.createElement('div')
playing_bar.className = 'party_playing_bar'
playing_bar.hidden = true
playing_bar.innerHTML = '<span class="party_bar_label">Room <span class="party_code"></span></span><button class="party_button" type="button">Leave</button>'
document.body.append(playing_bar)
const playing_label_el = playing_bar.querySelector('.party_bar_label')!

// banner shown to a player who lies fallen and can be helped up by a friend
export const down_banner = document.createElement('div')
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
export const watch_banner = document.createElement('div')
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
export const party_toast = document.createElement('div')
party_toast.className = 'party_toast'
party_toast.hidden = true
party_toast.setAttribute('role', 'status')
document.body.append(party_toast)
let toast_timer: Timer | null = null

export function show_party_toast(text: string) {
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

export function update_playing_bar() {
  if (!playing_label_el || !party.room) return
  playing_label_el.textContent = party.is_watching ? `Watching · Room ${party.room.code}` : `Room ${party.room.code}`
}

export function update_party_banners() {
  if (!party.is_playing) {
    down_banner.hidden = true
    watch_banner.hidden = true
    return
  }
  if (party.is_watching) {
    down_banner.hidden = true
    watch_banner.hidden = false
    const who_name = party.names[party.watch_who]
    watch_banner.textContent = who_name ? `You died · Watching ${who_name}` : 'You died · Watching your friends'
    return
  }
  watch_banner.hidden = true
  const is_down = trip.last_places[party.my_who * 2] === PLACE_DOWN
  const left_ms = trip.last_falls[party.my_who * 2] ?? 0
  const revive_part = trip.last_falls[party.my_who * 2 + 1] ?? 0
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

// ---- the way into a room

export function stop_reconnect() {
  net.is_reconnecting = false
  net.reconnect_code = ''
  net.reconnect_attempt = 0
  net.reconnect_deadline_ms = 0
  net.reconnect_next_ms = 0
  if (net.reconnect_timer) { clearTimeout(net.reconnect_timer); net.reconnect_timer = null }
  if (net.reconnect_tick_timer) { clearInterval(net.reconnect_tick_timer); net.reconnect_tick_timer = null }
  lost_banner.hidden = true
}

export function update_lost_banner() {
  if (!net.is_reconnecting) {
    lost_banner.hidden = true
    return
  }
  const left_s = Math.max(0, Math.ceil((net.reconnect_deadline_ms - Date.now()) / 1000))
  const retry_s = Math.max(0, Math.ceil((net.reconnect_next_ms - Date.now()) / 1000))
  lost_banner.hidden = false
  lost_time_el.textContent = retry_s > 0
    ? `Trying again in ${retry_s}s · ${left_s}s left`
    : `Trying again... · ${left_s}s left`
}

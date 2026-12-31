// the bars over the game: playing with friends, lying down, watching, connection lost
import { PLACE_DOWN } from '../../../../site/src/shared/game_exports.ts'
import type { Timer } from '../types.ts'
import { net, party, trip } from './state.ts'
import { dialog } from './window.ts'

const TOAST_SHOW_MS = 3500

// compact bar shown in a party room (in town and in the dungeon)
export const playing_bar = document.createElement('div')
playing_bar.className = 'party_playing_bar'
playing_bar.hidden = true
playing_bar.innerHTML =
  '<div class="party_bar_top">' +
  '<span class="party_bar_label">Room <button class="party_code_btn" type="button" title="Copy room link"><span class="party_code"></span></button></span>' +
  '<span class="party_bar_count" hidden></span>' +
  '<button class="party_button party_helpers_btn" type="button" hidden>Helpers</button>' +
  '<button class="party_button party_watch_btn" type="button" hidden>Watch</button>' +
  '<button class="party_button party_leave_btn" type="button">Leave</button>' +
  '</div>' +
  '<p class="party_bar_notice" hidden></p>' +
  '<ul class="party_bar_members"></ul>'
document.body.append(playing_bar)
const playing_label_el = playing_bar.querySelector('.party_bar_label')!
const playing_code_el = playing_bar.querySelector('.party_code')!
const playing_count_el = playing_bar.querySelector<HTMLElement>('.party_bar_count')!
const playing_notice_el = playing_bar.querySelector<HTMLElement>('.party_bar_notice')!
export const playing_copy_btn = playing_bar.querySelector<HTMLButtonElement>('.party_code_btn')!
export const playing_helpers_btn = playing_bar.querySelector<HTMLButtonElement>('.party_helpers_btn')!
export const playing_watch_btn = playing_bar.querySelector<HTMLButtonElement>('.party_watch_btn')!
export const playing_leave_btn = playing_bar.querySelector<HTMLButtonElement>('.party_leave_btn')!
const playing_members_el = playing_bar.querySelector<HTMLUListElement>('.party_bar_members')!
let last_bar_key = ''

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

export function reset_playing_bar_cache() {
  last_bar_key = ''
}

export function update_playing_bar(is_seat_in_guild?: (seat: number) => boolean) {
  const room = party.room
  if (!playing_label_el || !room) return
  const is_in_trip = party.is_playing
  const in_guild_me = party.is_in_guild && !is_in_trip
  const show_helpers = !room.is_playing && !is_in_trip && !in_guild_me
  const show_watch = !in_guild_me && ((!is_in_trip && party.can_watch && room.is_playing) || party.is_watching)
  const show_count = !in_guild_me && !room.is_playing && room.count > 0
  const show_members = !in_guild_me && !(is_in_trip && !party.is_watching)
  const notice = net.is_reconnecting_town ? 'Connection lost · Reconnecting...' : ''
  const sorted = room.seats.slice().sort((a, b) => a.seat - b.seat)
  const helpers = room.helpers ?? []
  const seat_parts = sorted.map(seat => {
    const in_guild = seat.is_in_guild || is_seat_in_guild?.(seat.seat) === true
    const status = room.is_playing
      ? seat.is_in_trip ? 'in dungeon' : in_guild ? 'in the Guild' : 'in town'
      : seat.is_ready ? 'ready' : in_guild ? 'in the Guild' : ''
    return { seat, in_guild, status }
  })
  const key = [
    room.code, room.me, room.is_playing ? 1 : 0, is_in_trip ? 1 : 0, in_guild_me ? 1 : 0,
    party.is_watching ? 1 : 0, show_helpers ? 1 : 0, show_watch ? 1 : 0,
    show_count ? room.count : 0, show_members ? 1 : 0, notice,
    ...seat_parts.map(p => `${p.seat.seat}:${p.seat.name}:${p.status}:${p.in_guild ? 1 : 0}`),
    ...helpers.map(h => `h:${h.id}:${h.name}:${h.role}:${h.owner_name}`),
  ].join('|')
  // avoid rebuilding DOM 20 times a second when nothing changed
  if (key === last_bar_key) return
  last_bar_key = key

  playing_bar.classList.toggle('is_in_guild', in_guild_me)
  playing_code_el.textContent = room.code
  playing_helpers_btn.hidden = !show_helpers
  playing_watch_btn.hidden = !show_watch
  playing_watch_btn.textContent = party.is_watching ? 'Town' : 'Watch'
  playing_count_el.hidden = !show_count
  if (show_count) playing_count_el.textContent = `Going in ${room.count}`
  playing_notice_el.hidden = !notice
  if (notice) playing_notice_el.textContent = notice

  if (show_members) {
    const items: HTMLLIElement[] = seat_parts.map(({ seat, in_guild, status }) => {
      const li = document.createElement('li')
      li.className = 'party_bar_member'
      if (seat.seat === room.me) li.classList.add('is_me')
      if (seat.is_ready && !room.is_playing) li.classList.add('is_ready')
      if (in_guild) li.classList.add('is_guild')
      const name_el = document.createElement('bdi')
      name_el.className = 'party_bar_name'
      name_el.textContent = seat.name
      li.append(name_el)
      if (status) {
        const tag = document.createElement('span')
        tag.className = 'party_bar_state'
        tag.textContent = status
        li.append(tag)
      }
      return li
    })
    if (!room.is_playing) {
      for (const h of helpers) {
        const li = document.createElement('li')
        li.className = 'party_bar_member is_helper'
        const name_el = document.createElement('bdi')
        name_el.className = 'party_bar_name'
        name_el.textContent = h.name
        const tag = document.createElement('span')
        tag.className = 'party_bar_state'
        tag.textContent = `${h.role} · ${h.owner_name}`
        li.append(name_el, tag)
        items.push(li)
      }
    }
    playing_members_el.replaceChildren(...items)
  }
  playing_members_el.hidden = !show_members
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
  net.is_reconnecting_town = false
  net.reconnect_code = ''
  net.reconnect_attempt = 0
  net.reconnect_deadline_ms = 0
  net.reconnect_next_ms = 0
  if (net.reconnect_timer) { clearTimeout(net.reconnect_timer); net.reconnect_timer = null }
  if (net.reconnect_tick_timer) { clearInterval(net.reconnect_tick_timer); net.reconnect_tick_timer = null }
  lost_banner.hidden = true
  update_playing_bar()
}

export function update_lost_banner() {
  if (!net.is_reconnecting || net.is_reconnecting_town) {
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

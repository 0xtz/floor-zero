// the room: who is here, which hero I take, and hiring a helper
import { MAX_PARTY_FIGHTERS } from '../../../../site/src/shared/blood_numbers.ts'
import { type RoomHelper, type RoomMessage, type Seat } from '../../../../site/src/shared/party_protocol.ts'
import { party_toast, playing_bar, stop_reconnect, update_playing_bar } from './banners.ts'
import { save_rejoin_code } from './rejoin_code.ts'
import { net, party } from './state.ts'
import { is_seat_in_guild, remove_missing_town_seats, reset_town_sender } from './town.ts'
import {
  dialog, heroes_el, offer_list_el, offers_el, offers_gold_el,
  set_room_in_address, show_picture,
} from './window.ts'

export function show_room(next: RoomMessage) {
  const is_new_room = !party.room
  if (is_new_room) {
    net.attempt++
    set_room_in_address(next.code)
    save_rejoin_code(next.code)
    build_heroes()
  }
  const was_playing = party.is_playing
  party.room = next
  remove_missing_town_seats(new Set(next.seats.map(({ seat }) => seat)))
  for (const el of dialog.querySelectorAll('.party_code')) el.textContent = party.room.code

  if (party.room.is_playing) {
    const me_seat = party.room.seats.find(({ seat }) => seat === party.room!.me)
    const should_play = party.is_playing || me_seat?.is_in_trip === true
    if (should_play) {
      update_playing_bar(is_seat_in_guild)
      return start_playing()
    }
    // I returned to town early while friends are still fighting
    party.can_watch = true
    document.body.append(party_toast)
    playing_bar.hidden = false
    update_playing_bar(is_seat_in_guild)
    if (dialog.open) dialog.close()
    return
  }

  // in town with the room: close the window so everyone walks in town together
  party.is_playing = false
  party.can_watch = false
  party.is_watching = false
  party.is_picking_helper = false
  party.on_town_room()
  if (is_new_room || was_playing) reset_town_sender()
  const sorted = [...party.room.seats].sort((a, b) => a.seat - b.seat)
  party.names = sorted.map(({ name }) => name)
  party.seat_heroes = sorted.map(({ hero }) => hero)
  document.body.append(party_toast)
  playing_bar.hidden = false
  update_playing_bar(is_seat_in_guild)
  if (dialog.open) dialog.close()
}

export function show_room_dialog() {
  if (!party.room) return
  const me = party.room.seats.find(({ seat }) => seat === party.room!.me)
  if (!me) return
  const room_helpers = party.room.helpers ?? []
  const filled = party.room.seats.length + room_helpers.length
  const has_empty = filled < MAX_PARTY_FIGHTERS
  if (!has_empty) party.is_picking_helper = false
  let helper_cursor = 0
  dialog.querySelector('.party_places')!.replaceChildren(...Array.from({ length: MAX_PARTY_FIGHTERS }, (_, i) => {
    const player = party.room!.seats.find(({ seat }) => seat === i + 1)
    if (player) return build_place(player, null, false)
    const helper = room_helpers[helper_cursor++] ?? null
    return build_place(null, helper, has_empty)
  }))
  render_offers(has_empty)
  heroes_el.querySelector<HTMLInputElement>(`[value="${me.hero}"]`)!.checked = true
}

function build_place(player: Seat | null, helper: RoomHelper | null, can_add_helper: boolean) {
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, name: string, text: string) => Object.assign(document.createElement(tag), { className: name, textContent: text })
  const li = make('li', 'party_place', '')
  if (helper) {
    const is_mine = helper.owner_seat === party.room!.me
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
    if (can_add_helper && party.room?.my_offers?.offers?.length) {
      const btn = make('button', 'party_button is_small', 'Hire a helper')
      btn.type = 'button'
      btn.dataset.do = 'open_hire'
      li.append(btn)
    }
    return li
  }
  li.classList.toggle('is_ready', player.is_ready)
  li.classList.toggle('is_me', player.seat === party.room!.me)
  const picture = make('span', 'party_picture', '')
  picture.setAttribute('aria-hidden', 'true')
  show_picture(picture, player.hero)
  const label = party.heroes.find(({ id }) => id === player.hero)?.label ?? ''
  li.append(
    picture,
    make('bdi', 'party_name', player.name),
    make('span', 'party_label', player.seat === party.room!.me ? `${label} (you)` : label),
    make('span', 'party_numbers', `Level ${player.level} · ${player.floor > 0 ? `Floor ${player.floor}` : 'No floor yet'}`),
    make('span', 'party_ready', player.is_ready ? 'Ready' : 'Not ready'),
  )
  return li
}

export function render_offers(has_empty: boolean) {
  const mine = party.room?.my_offers
  offers_el.hidden = !party.is_picking_helper || !mine || !has_empty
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
  heroes_el.replaceChildren(...party.heroes.map(({ id, label }) => {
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
  net.heard_ms = performance.now()
  // who stayed behind is told while the room closes
  document.body.append(party_toast)
  if (party.is_playing) {
    save_rejoin_code(party.room!.code)
    set_room_in_address(party.room!.code)
    update_playing_bar(is_seat_in_guild)
    playing_bar.hidden = false
    if (dialog.open) dialog.close()
    return
  }
  party.is_playing = true
  party.is_watching = false
  party.can_watch = false
  save_rejoin_code(party.room!.code)
  const sorted = [...party.room!.seats].sort((a, b) => a.seat - b.seat)
  party.names = sorted.map(({ name }) => name)
  party.seat_heroes = sorted.map(({ hero }) => hero)
  update_playing_bar(is_seat_in_guild)
  playing_bar.hidden = false
  if (dialog.open) dialog.close()
  party.on_party_start()
}

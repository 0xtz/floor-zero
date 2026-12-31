// the buttons of the room bar: copy the link, Helpers, Watch. and Ready, that is pressed at the gate
import { playing_copy_btn, playing_helpers_btn, playing_watch_btn, show_party_toast, update_party_banners, update_playing_bar } from './banners.ts'
import { come_home } from './connection.ts'
import { send } from './messages.ts'
import { open_helpers_dialog } from './room.ts'
import { net, party, trip } from './state.ts'
import { is_seat_in_guild } from './town.ts'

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

// what he bought in town goes to his account before the server reads him or the trip is shown
async function save_town_hero() {
  net.save()
  const is_saved = await net.account.sendLastSave()
  if (!is_saved) show_party_toast('Could not save your hero. Try again.')
  return is_saved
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
    if (!await save_town_hero()) return
    if (!party.room || party.is_playing || party.room.is_playing) return
    send({ t: 'ready', on: true })
  } finally {
    party.is_saving_ready = false
  }
}

// the trip is shown inside his own game: saves are off while he watches, and he is loaded again after it
async function toggle_watch() {
  if (!party.room?.is_playing || party.is_reloading) return
  if (party.is_watching) {
    party.is_watching = false
    party.is_playing = false
    void come_home('Back to town.', true)
    return
  }
  if (!party.can_watch || !await save_town_hero()) return
  if (!party.can_watch || party.is_playing || !party.room?.is_playing) return
  party.is_watching = true
  party.is_playing = true
  trip.is_still = true
  party.on_party_start()
  update_playing_bar(is_seat_in_guild)
  update_party_banners()
}

async function open_helpers() {
  if (!party.room || party.is_playing || party.room.is_playing || party.is_reloading) return
  if (!net.is_reconnecting_town) {
    if (!await save_town_hero()) return
    send({ t: 'refresh' })
  }
  open_helpers_dialog()
}

playing_copy_btn.addEventListener('click', () => { void copy_room_link() })
playing_helpers_btn.addEventListener('click', () => { void open_helpers() })
playing_watch_btn.addEventListener('click', () => { void toggle_watch() })

// playing with friends: what window.ts gets of it.
// the server decides everything (site/src/rooms), this only sends keys and shows the answer
import { DOOR_AWAY, IS_GUILD_ROOM } from '../../../../site/src/shared/blood_numbers.ts'
import type { Point } from '../types.ts'
import { enter, toggle_ready, try_reconnect, try_rejoin_on_reload } from './connection.ts'
import { update_playing_bar } from './banners.ts'
import { CODE, IS_GATE, gate, has_rooms } from './gate.ts'
import { read_rejoin_code } from './rejoin_code.ts'
import { type PartyOptions, net, party, trip } from './state.ts'
import { get_town_friends, is_seat_in_guild, send_my_town_pos } from './town.ts'
import { get_friend_names, get_party_overlays, tick_party } from './trip.ts'
import { NO_CODE, code_input, dialog, is_busy_with, set_room_in_address, show_busy, show_friends } from './window.ts'

// the "X With friends" / "X Ready" hint shows this close to the gate
const GATE_HINT = 140
// while in a room in town, stop just before Blood's DOOR_REACH (44 px) so walking north never enters alone
const GATE_STOP_PX = 76
// walking this far from the gate takes Ready back
const GATE_READY_LEAVE_PX = 160

const STILL_AWAY = 'Your hero is still in the dungeon with friends. Go back to that tab, or wait here until he is home.'

// account has getState() and sendLastSave(), save() hands it what the game has now
export function create_party(options: PartyOptions) {
  ({ account: net.account, save: net.save } = options)
  if (options.wasm_version) net.wasm_version = options.wasm_version
  if (options.apply_state) trip.apply_party_state = options.apply_state
  if (options.walk_local) trip.walk_local = options.walk_local
  if (options.on_start) party.on_party_start = options.on_start
  if (options.on_rejoin_start) net.on_rejoin_start = options.on_rejoin_start
  if (options.on_other_tab) net.on_other_tab = options.on_other_tab
  if (options.on_end) net.on_party_end = options.on_end
  window.addEventListener('online', () => {
    if (net.is_reconnecting && !net.is_other_tab && !net.is_leaving) void try_reconnect()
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
      net.on_rejoin_start()
      show_busy('Rejoining your room...', false)
      setTimeout(() => { void try_rejoin_on_reload(wanted) })
    } else {
      // after window.ts is ready: a save asks for all of it
      setTimeout(() => { void enter(wanted) })
    }
  }

  return {
    is_open: () => dialog.open,
    is_playing: () => party.is_playing,
    is_in_town_room: () => party.room !== null && !party.is_playing,
    tick: tick_party,
    friend_names: () => {
      if (party.is_playing) return get_friend_names()
      if (party.room) return get_town_friends().map(f => f.name)
      return []
    },
    append_town_friends: (state: number[]) => {
      if (!party.room || party.is_playing || state[9] === IS_GUILD_ROOM) return state
      const friends = get_town_friends()
      if (friends.length === 0) return state
      const out = state.slice()
      for (const friend of friends) out.push(...friend.numbers)
      return out
    },
    overlays: () => {
      if (party.is_playing) return get_party_overlays()
      if (party.room) {
        const friends = get_town_friends()
        if (friends.length === 0) return null
        return {
          helpers: friends.map(() => ({ is_down: false, is_lost: false, fall_left_ms: 0, revive_part: 0, hide_hp: true })),
          stairs_wait_text: '',
        }
      }
      return null
    },
    prompt_text: () => {
      if (!party.room || party.is_playing) return 'With friends'
      const me = party.room.seats.find(({ seat }) => seat === party.room!.me)
      return me?.is_ready ? 'Not ready' : 'Ready'
    },
    watch_hero: () => party.is_watching ? (party.seat_heroes[party.watch_who] ?? null) : null,
    // after each tick. the numbers are those of read_surface_tick
    see(state: number[]) {
      if (party.is_playing) return
      // the game was opened while he is still down there: nothing moves until he is home, so it says why
      const is_away = !net.is_reconnecting && net.account.isInParty()
      if (is_away && !dialog.open) show_busy(STILL_AWAY, false)
      else if (!is_away && is_busy_with(STILL_AWAY)) dialog.close()
      const [hero_x, hero_y, facing] = state
      const is_in_guild = state[9] === IS_GUILD_ROOM
      if (party.is_in_guild !== is_in_guild) {
        party.is_in_guild = is_in_guild
        if (party.room) update_playing_bar(is_seat_in_guild)
      }
      Object.assign(gate, { hero_x, hero_y, x: state[7], y: state[8], is_town: state[9] === IS_GATE })
      if (!gate.is_town) { gate.is_off = false; gate.let_in_until = 0 }
      else if (Math.hypot(hero_x - gate.x, hero_y - gate.y) > DOOR_AWAY) gate.is_off = true
      if (party.room && !party.is_reloading) {
        if (!party.room.is_playing && !net.is_reconnecting_town) {
          const me = party.room.seats.find(({ seat }) => seat === party.room!.me)
          if (me?.is_ready && (is_in_guild || !gate.is_town || Math.hypot(hero_x - gate.x, hero_y - gate.y) > GATE_READY_LEAVE_PX)) {
            void toggle_ready(false)
          }
        }
        if (state[10] === 0 && !net.account.isInParty() && !net.is_reconnecting_town) {
          send_my_town_pos(hero_x, hero_y, facing, is_in_guild)
        }
      }
    },
    // before each tick: gives back where he walks. near the gate a hint offers friends (or Ready in a room)
    is_asking: () => gate.is_asking,
    at_gate(dx: number, dy: number, _ms: number): Point {
      gate.is_asking = false
      if (!has_rooms || !gate.is_town || dialog.open || party.is_playing) return [dx, dy]
      const x = gate.x - gate.hero_x
      const y = gate.y - gate.hero_y
      const dist = Math.hypot(x, y)
      if (party.room) {
        // in a room: show Ready prompt near the gate, and never walk into the gate alone
        gate.is_asking = dist < GATE_HINT
        if (dy < 0 && Math.abs(x) < GATE_STOP_PX && gate.hero_y <= gate.y + GATE_STOP_PX) {
          return [dx, 0]
        }
        return [dx, dy]
      }
      const to_gate = (part: number) => Math.abs(part) < 4 ? 0 : Math.sign(part)
      // "Alone" from the touch button: he goes the last steps by himself
      if (performance.now() < gate.let_in_until) return [to_gate(x), to_gate(y)]
      gate.is_asking = dist < GATE_HINT
      return [dx, dy]
    },
  }
}

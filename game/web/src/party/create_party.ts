// playing with friends: what window.ts gets of it.
// the server decides everything (site/src/rooms), this only sends keys and shows the answer
import { DOOR_AWAY } from '../../../../site/src/shared/blood_numbers.ts'
import type { Point } from '../types.ts'
import { enter, try_reconnect, try_rejoin_on_reload } from './connection.ts'
import { CODE, IS_GATE, gate, has_rooms } from './gate.ts'
import { read_rejoin_code } from './rejoin_code.ts'
import { type PartyOptions, net, party, trip } from './state.ts'
import { get_friend_names, get_party_overlays, tick_party } from './trip.ts'
import { NO_CODE, code_input, dialog, is_busy_with, set_room_in_address, show_busy, show_friends } from './window.ts'

// the "X With friends" hint shows this close to the gate
const GATE_HINT = 140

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
    tick: tick_party,
    friend_names: get_friend_names,
    overlays: get_party_overlays,
    watch_hero: () => party.is_watching ? (party.seat_heroes[party.watch_who] ?? null) : null,
    // after each tick. the numbers are those of read_surface_tick
    see(state: number[]) {
      if (party.is_playing) return
      // the game was opened while he is still down there: nothing moves until he is home, so it says why
      const is_away = !net.is_reconnecting && net.account.isInParty()
      if (is_away && !dialog.open) show_busy(STILL_AWAY, false)
      else if (!is_away && is_busy_with(STILL_AWAY)) dialog.close()
      const [hero_x, hero_y] = state
      Object.assign(gate, { hero_x, hero_y, x: state[7], y: state[8], is_town: state[9] === IS_GATE })
      if (!gate.is_town) { gate.is_off = false; gate.let_in_until = 0 }
      else if (Math.hypot(hero_x - gate.x, hero_y - gate.y) > DOOR_AWAY) gate.is_off = true
    },
    // before each tick: gives back where he walks. near the gate a hint offers friends, walking on goes in alone
    is_asking: () => gate.is_asking,
    at_gate(dx: number, dy: number, _ms: number): Point {
      gate.is_asking = false
      if (!has_rooms || !gate.is_town || dialog.open || party.is_playing) return [dx, dy]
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

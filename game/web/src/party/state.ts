// what the party knows right now. every file here reads and changes it
import type { CloudSync } from '../account.ts'
import type { Timer } from '../types.ts'
import type { RoomMessage } from '../../../../site/src/shared/party_protocol.ts'

// the numbers of read_surface_tick, as the server sent them at t
export interface Snapshot { t: number; state: number[] }
export interface PartyOptions {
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

// the connection to the party server
export const net = {
  // set by create_party, before anything here can run
  account: null! as CloudSync,
  save: () => {},
  on_rejoin_start: () => {},
  on_other_tab: () => {},
  on_party_end: (() => {}) as () => Promise<void> | void,
  socket: null as WebSocket | null,
  is_leaving: false,
  is_other_tab: false,
  is_reconnecting: false,
  is_reconnecting_town: false,
  // true when try_rejoin_on_reload froze local saves at frame 1 before knowing if the room is in town
  needs_reload_on_town: false,
  reconnect_code: '',
  reconnect_attempt: 0,
  reconnect_deadline_ms: 0,
  reconnect_next_ms: 0,
  reconnect_timer: null as Timer | null,
  reconnect_tick_timer: null as Timer | null,
  version_mismatch: false,
  wasm_version: Promise.resolve(''),
  my_wasm: '',
  // grows with each disconnect, so a connection that was still asking for its ticket is not opened any more
  connection: 0,
  // grows with each try to join, so an old one that answers late does nothing
  attempt: 0,
  seq: 0,
  sent_dx: 0,
  sent_dy: 0,
  sent_held: 0,
  heard_ms: 0,
}

// the dungeon as the server says it, and where I am until it answers
export const trip = {
  apply_party_state: (() => 0) as NonNullable<PartyOptions['apply_state']>,
  walk_local: (() => null) as NonNullable<PartyOptions['walk_local']>,
  // latest server state + history for 100 ms late rendering of others & monsters
  last_tick_state: null as number[] | null,
  last_floor: -1,
  server_x: 0,
  server_y: 0,
  server_facing: 0,
  pred_x: 0,
  pred_y: 0,
  pred_facing: 0,
  has_pos: false,
  state_history: [] as Snapshot[],
  last_places: [] as number[],
  last_falls: [] as number[],
  last_stairs_wait_ms: 0,
  last_stairs_miss_bits: 0,
  last_lost_bits: 0,
  has_seen_state: false,
  // where my hero walked here in the last moments, to compare with where the server says he is
  walked: [] as { t: number; x: number; y: number }[],
  is_still: false,
  window_keys: 0,
}

// the room, and who is in it
export const party = {
  on_party_start: () => {},
  // the last { t: 'room' } of the server, null outside of a room
  room: null as RoomMessage | null,
  heroes: [] as { id: string; label: string }[],
  // true while fighting together inside the real dungeon (dialog is closed)
  is_playing: false,
  // true while waiting for reloadFromAccount after a trip (busy dialog must stay open)
  is_reloading: false,
  // true when I am inside the Guild Hall (room bar shrinks to one line)
  is_in_guild: false,
  // true when I died or went home early while friends are still in the dungeon
  can_watch: false,
  is_watching: false,
  is_picking_helper: false,
  is_saving_ready: false,
  my_who: 0,
  watch_who: 0,
  // by place, from the start of the trip: seats get empty when somebody leaves
  names: [] as string[],
  seat_heroes: [] as string[],
}

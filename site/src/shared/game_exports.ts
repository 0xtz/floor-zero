// what surface.wasm exports, and how much room its answers need. the browser and the party server run the same file

type ReadPlane = (handle: bigint, ptr: number, cap: number) => number
type LoadWords = (handle: bigint, ptr: number, count: number) => number

// the edge to Blood: tsc cannot check these against game/exports.
// a yes or no comes back as 0 or 1, a handle is a u64
export interface GameExports {
  memory: WebAssembly.Memory
  __wasm_call_ctors?: () => void
  __blood_last_trap_ptr?: () => number
  blood_alloc: (bytes: number, align: number) => number
  blood_free: (ptr: number, bytes: number) => void
  open_surface: (width: number, height: number, reduced: number) => bigint
  close_surface: (handle: bigint) => void
  step_surface: (handle: bigint, now_ns: bigint, kind: number, mods: number, a: number, b: number, header_ptr: number, header_words: number) => number
  edit_surface: (handle: bigint, id: bigint, now_ns: bigint, basis: bigint, command: number, anchor: number, caret: number, ptr: number, length: number) => number
  read_surface_quads: ReadPlane
  read_surface_tris: ReadPlane
  read_surface_icons: ReadPlane
  read_surface_runs: ReadPlane
  read_surface_glyphs: ReadPlane
  read_surface_strokes: ReadPlane
  read_surface_images: ReadPlane
  read_surface_clips: ReadPlane
  read_surface_text: ReadPlane
  read_surface_controls: ReadPlane
  read_surface_names: ReadPlane
  read_surface_surfaces: ReadPlane
  read_surface_save: ReadPlane
  read_surface_settings: ReadPlane
  read_surface_art: ReadPlane
  read_surface_room: ReadPlane
  // samples of game/sound, and how many were written
  read_surface_sound: (number: number, kind: number, rate: number, ptr: number, cap: number) => number
  read_surface_music: (number: number, rate: number, ptr: number, cap: number) => number
  read_surface_load: LoadWords
  read_surface_settings_load: LoadWords
  read_surface_account: LoadWords
  read_surface_look_name: (look: number, ptr: number, cap: number) => number
  read_surface_helper: (handle: bigint, look: number, level: number) => number
  read_surface_walk_to: (handle: bigint, x: number, y: number) => void
  read_surface_tick: (handle: bigint, dx: number, dy: number, held: number, ms: number, ptr: number, cap: number) => number
  read_surface_party_apply: (handle: bigint, ptr: number, count: number, text_ptr: number, text_bytes: number) => number
  read_surface_party_walk: (handle: bigint, x: number, y: number, dx: number, dy: number, ms: number, ptr: number, cap: number) => number
  read_surface_party_open: (seed: number) => bigint
  read_surface_party_close: (party: bigint) => number
  read_surface_party_offers: (save_ptr: number, save_words: number, look: number, ptr: number, cap: number, text_ptr: number, text_cap: number) => number
  read_surface_party_hire: (party: bigint, who: number, plate: number, offer_num: number) => number
  read_surface_party_join: (party: bigint, ptr: number, count: number, look: number) => number
  read_surface_party_keys: (party: bigint, who: number, dx: number, dy: number, held: number) => number
  read_surface_party_step: (party: bigint, ms: number) => number
  read_surface_party_lost: (party: bigint, who: number, is_lost: number) => number
  read_surface_party_leave: (party: bigint, who: number) => number
  read_surface_party_state: (party: bigint, who: number, ptr: number, cap: number, text_ptr: number, text_cap: number) => number
  read_surface_party_save: (party: bigint, who: number, ptr: number, cap: number) => number
}

// room for a save, the state of a party (both in numbers) and the texts of a party (in bytes)
export const SAVE_CAP = 128
// and for the tiles of a floor in bytes. the biggest is 4 x 4 pictures, 18927
export const ROOM_CAP = 32768
export const STATE_CAP = 1100
export const TEXT_CAP = 1000

// the save of a hero who has never played
export const FRESH_SAVE: readonly number[] = [1, 0, 20, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0]

// how many numbers read_surface_tick writes for each monster, stone and prop. the sizes with a name in Blood are in blood_numbers.ts
export const FOE_SIZE = 7
export const STONE_SIZE = 3
export const PROP_SIZE = 5

// how a fighter of a party is, see write_party in party/state.blood. 1 is walking
export const PLACE_DOWN = 2
export const PLACE_HOME = 3

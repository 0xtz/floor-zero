// shapes that several files use. types only, nothing in here runs

// x, y, width, height
export type Rect = Float32Array | number[]
export type Point = [number, number]
export type Timer = ReturnType<typeof setTimeout> | number

type ReadPlane = (handle: bigint, ptr: number, cap: number) => number
type LoadWords = (handle: bigint, ptr: number, count: number) => number

// what surface.wasm exports. the edge to Blood: tsc cannot check these against game/exports.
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
  read_surface_party_join: (party: bigint, ptr: number, count: number, look: number) => number
  read_surface_party_keys: (party: bigint, who: number, dx: number, dy: number, held: number) => number
  read_surface_party_step: (party: bigint, ms: number) => number
  read_surface_party_lost: (party: bigint, who: number, is_lost: number) => number
  read_surface_party_state: (party: bigint, who: number, ptr: number, cap: number, text_ptr: number, text_cap: number) => number
  read_surface_party_save: (party: bigint, who: number, ptr: number, cap: number) => number
}

export type Wakeup = { kind: 'idle' } | { kind: 'now' } | { kind: 'at'; deadline: number }

// a button or text field of the Blood UI
export interface Control {
  id: bigint
  role: number
  flags: number
  overlay: boolean
  posInSet: number
  setSize: number
  value: string
  name: string
  rect: Float32Array
}

// a place Blood keeps free for a picture, the town or the dungeon
export interface SurfaceSlot {
  slotId: number
  visible: boolean
  overlay: boolean
  rect: number[]
  radii: number[]
  clip: number[]
}

// one piece of text
export interface Run {
  x: number
  y: number
  w: number
  h: number
  bounds: Rect
  radii: number[] | null
  band: number
  size: number
  scaleY: number
  face: number
  weight: number
  align: number
  overlay: boolean
  ink: string
  text: string
}

// what one step of the game gives back to draw. the byte planes are only good until the next step
export interface Frame {
  abi: number
  quit: boolean
  selection: Point
  controls: Control[]
  surfaces: SurfaceSlot[]
  ring: boolean
  modal: boolean
  wakeup: Wakeup
  focus: bigint
  focusRev: bigint
  focusValue: string | null
  glassLayers: number
  glyphLayers: number
  memoryBytes: number
  quads: Uint8Array<ArrayBuffer>
  count: number
  tris: Uint8Array<ArrayBuffer>
  triCount: number
  icons: Uint8Array<ArrayBuffer>
  iconCount: number
  glyphs: Uint8Array<ArrayBuffer>
  glyphCount: number
  strokes: Uint8Array<ArrayBuffer>
  strokeCount: number
  images: Uint8Array<ArrayBuffer>
  imageCount: number
  clips: Uint8Array<ArrayBuffer>
  clipCount: number
  text: Uint8Array<ArrayBuffer>
  textBytes: number
  names: Uint8Array<ArrayBuffer>
  nameBytes: number
  runBytes: Uint8Array<ArrayBuffer>
  runs: Run[]
  // set by host/semantics.ts: the focus came from the mouse
  pointerFocus?: boolean
}

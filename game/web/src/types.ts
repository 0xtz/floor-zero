// shapes that several files use. types only, nothing in here runs

// x, y, width, height
export type Rect = Float32Array | number[]
export type Point = [number, number]
export type Timer = ReturnType<typeof setTimeout> | number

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

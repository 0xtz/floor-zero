// the lists of a frame (boxes, texts, buttons) as buffers in the memory of the game. each one grows when it is too small
import { STRIDE } from '../abi.ts'
import { MAX_I32, type OpenGame } from './open_game.ts'

// readFn is null for the one we write into
interface Plane {
  stride: number
  readFn: ((handle: bigint, ptr: number, cap: number) => number) | null
  ptr: number
  cap: number
}

const EMPTY_U8 = new Uint8Array(0)

function makePlane(stride: number, readFn: Plane['readFn']): Plane {
  return { stride, readFn, ptr: 0, cap: 0 }
}

export type Planes = ReturnType<typeof create_planes>
export function create_planes({ e, handle, alloc }: OpenGame) {
  function ensurePlane(plane: Plane, count: number) {
    if (!Number.isSafeInteger(count) || count < 0 || count > 0xffffffff) {
      throw RangeError(`Invalid plane count (${count})`)
    }
    if (count <= plane.cap) return
    let next = plane.cap > 0 ? plane.cap : 16
    while (next < count) next *= 2
    let bytesLen = next * plane.stride
    if (!Number.isSafeInteger(bytesLen) || bytesLen > MAX_I32) {
      const exact = count * plane.stride
      if (!Number.isSafeInteger(exact) || exact > MAX_I32) {
        throw RangeError(`Plane byte size exceeds 32-bit limit (${count} * ${plane.stride})`)
      }
      next = count
      bytesLen = exact
    }
    if (plane.ptr) {
      e.blood_free(plane.ptr, plane.cap * plane.stride)
      plane.ptr = 0
      plane.cap = 0
    }
    const ptr = alloc(bytesLen)
    plane.ptr = ptr
    plane.cap = next
  }

  // Returns the number of valid items written into `plane.ptr` (in `0..count`).
  // `read_surface_*` copies only when `cap >= n` and returns `n` (or `0` on failure),
  // so `got > plane.cap` means zero items were copied and stale heap bytes must stay hidden.
  function pull(plane: Plane, count: number) {
    if (count === 0) return 0
    ensurePlane(plane, count)
    const got = plane.readFn!(handle, plane.ptr, plane.cap) >>> 0
    if (got > plane.cap) return 0
    return got < count ? got : count
  }

  const planes = {
    quads: makePlane(STRIDE.quad, e.read_surface_quads),
    tris: makePlane(STRIDE.tri, e.read_surface_tris),
    icons: makePlane(STRIDE.icon, e.read_surface_icons),
    runs: makePlane(STRIDE.run, e.read_surface_runs),
    glyphs: makePlane(STRIDE.glyph, e.read_surface_glyphs),
    strokes: makePlane(STRIDE.stroke, e.read_surface_strokes),
    images: makePlane(STRIDE.image, e.read_surface_images),
    clips: makePlane(STRIDE.clip, e.read_surface_clips),
    text: makePlane(1, e.read_surface_text),
    controls: makePlane(STRIDE.control, e.read_surface_controls),
    names: makePlane(1, e.read_surface_names),
    surfaces: makePlane(STRIDE.surface, e.read_surface_surfaces),
    input: makePlane(1, null),
  }

  // Zero-copy view directly into Wasm linear memory. Valid only until the next `step()`,
  // `edit()`, or `close()` call, which may reuse the buffer or detach `memory.buffer` on
  // `memory.grow`. Callers keeping bytes across frames must copy with `.slice()`.
  function viewBytes(plane: Plane, count: number) {
    if (count === 0 || !plane.ptr) return EMPTY_U8
    return new Uint8Array(e.memory.buffer, plane.ptr, count * plane.stride)
  }

  function free() {
    for (const plane of Object.values(planes)) {
      if (plane.ptr) {
        e.blood_free(plane.ptr, plane.cap * plane.stride)
        plane.ptr = 0
        plane.cap = 0
      }
    }
  }

  return { ...planes, ensurePlane, pull, viewBytes, free }
}

// one number for a whole frame, to see if it changed
import { STRIDE } from '../abi.ts'
import type { Frame } from '../types.ts'

const f32Scratch = new Float32Array(1)
const u32Scratch = new Uint32Array(f32Scratch.buffer)

// Dual 32-bit FNV-1a snapshot of the rendered frame's geometry, text, and metadata planes,
// evaluated only around synchronous `EV.scroll` steps when `captureScroll` is false so unconsumed
// wheel/page-key events fall through to the host page without changing the ABI v2 wire contract.
export function frameDigest(frame: Frame) {
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  const mix = (v: number) => {
    const x = v >>> 0
    h1 = Math.imul(h1 ^ x, 0x01000193) >>> 0
    h2 = Math.imul(h2 ^ ((x >>> 16) | (x << 16)), 0x85ebca6b) >>> 0
  }
  const mixF32 = (v: number) => { f32Scratch[0] = v; mix(u32Scratch[0]) }
  const mixBytes = (view: Uint8Array, count: number, stride: number) => {
    const n = (count || 0) * stride
    mix(n)
    if (!n || !view) return
    const len = Math.min(n, view.byteLength)
    const u8 = view instanceof Uint8Array ? view : new Uint8Array((view as DataView).buffer, (view as DataView).byteOffset, len)
    let i = 0
    for (; i + 4 <= len; i += 4) {
      mix(u8[i] | (u8[i + 1] << 8) | (u8[i + 2] << 16) | (u8[i + 3] << 24))
    }
    for (; i < len; i++) mix(u8[i])
  }
  const mixStr = (s: string) => {
    if (!s) { mix(0); return }
    mix(s.length)
    for (let i = 0; i < s.length; i++) mix(s.charCodeAt(i))
  }
  mixBytes(frame.quads, frame.count, STRIDE.quad)
  mixBytes(frame.tris, frame.triCount, STRIDE.tri)
  mixBytes(frame.icons, frame.iconCount, STRIDE.icon)
  mixBytes(frame.glyphs, frame.glyphCount, STRIDE.glyph)
  mixBytes(frame.strokes, frame.strokeCount, STRIDE.stroke)
  mixBytes(frame.images, frame.imageCount, STRIDE.image)
  mixBytes(frame.clips, frame.clipCount, STRIDE.clip)
  mixBytes(frame.text, frame.textBytes, 1)
  mixBytes(frame.names, frame.nameBytes, 1)
  mixBytes(frame.runBytes, frame.runBytes ? frame.runBytes.byteLength : 0, 1)
  const runs = frame.runs
  mix(runs ? runs.length : 0)
  if (runs) {
    for (let i = 0; i < runs.length; i++) {
      const r = runs[i]
      mixF32(r.x); mixF32(r.y); mixF32(r.w); mixF32(r.h)
      if (r.bounds) { mix(1); mixF32(r.bounds[0]); mixF32(r.bounds[1]); mixF32(r.bounds[2]); mixF32(r.bounds[3]) } else mix(0)
      if (r.radii) { mix(1); mixF32(r.radii[0]); mixF32(r.radii[1]); mixF32(r.radii[2]); mixF32(r.radii[3]) } else mix(0)
      mixF32(r.size); mix(r.face); mix(r.align); mix(r.overlay ? 1 : 0)
      mixStr(r.ink); mixStr(r.text)
    }
  }
  const ctrls = frame.controls
  mix(ctrls ? ctrls.length : 0)
  if (ctrls) {
    for (let i = 0; i < ctrls.length; i++) {
      const c = ctrls[i]
      mix(Number(c.id & 0xffffffffn)); mix(Number((c.id >> 32n) & 0xffffffffn))
      mix(c.role); mix(c.flags); mix(c.posInSet || 0); mix(c.setSize || 0)
      mixF32(c.rect[0]); mixF32(c.rect[1]); mixF32(c.rect[2]); mixF32(c.rect[3])
      mixStr(c.name); mixStr(c.value)
    }
  }
  mix(frame.modal ? 1 : 0)
  const surfs = frame.surfaces
  mix(surfs ? surfs.length : 0)
  if (surfs) {
    for (let i = 0; i < surfs.length; i++) {
      const s = surfs[i]
      mix(s.slotId); mix((s.visible ? 1 : 0) | (s.overlay ? 2 : 0))
      mixF32(s.rect[0]); mixF32(s.rect[1]); mixF32(s.rect[2]); mixF32(s.rect[3])
      mixF32(s.clip[0]); mixF32(s.clip[1]); mixF32(s.clip[2]); mixF32(s.clip[3])
      if (s.radii) { mix(1); mixF32(s.radii[0]); mixF32(s.radii[1]); mixF32(s.radii[2]); mixF32(s.radii[3]) } else mix(0)
    }
  }
  mix(frame.wakeup?.kind === 'now' ? 2 : frame.wakeup?.kind === 'at' ? 1 : 0)
  return `${h1}:${h2}`
}

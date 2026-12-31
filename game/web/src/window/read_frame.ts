// reads one finished step of the game out of its memory: what to draw, and the buttons and texts
import {
  A11Y, ABI_VERSION, CTRL_OVERLAY, FLAG_HAS_FOCUS_VALUE, FLAG_MODAL, FLAG_QUIT, FLAG_RING, HEADER, HEADER_BYTES,
  STRIDE, SURFACE, SURFACE_OVERLAY, SURFACE_VISIBLE, decodeWakeup,
} from '../abi.ts'
import { readRuns } from '../render/text.ts'
import type { Control, Frame, SurfaceSlot } from '../types.ts'
import type { OpenGame } from './open_game.ts'
import type { Planes } from './planes.ts'

const decoder = new TextDecoder('utf-8', { ignoreBOM: true })

// `draw_places` draws the town, the dungeon and the pictures. it may ask the game for more memory,
// so the views of the frame are only made after it
export function create_frame_reader({ e }: OpenGame, planes: Planes, headerPtr: number, draw_places: (surfaces: SurfaceSlot[]) => void) {
  function readControls(buffer: ArrayBuffer, count: number, nameBytes: number) {
    const controls: Control[] = []
    for (let i = 0; i < count; i++) {
      const p = planes.controls.ptr + i * STRIDE.control
      const d = new DataView(buffer, p, STRIDE.control)
      const at = d.getUint32(A11Y.labelAt, true), len = d.getUint32(A11Y.labelLen, true)
      const vat = d.getUint32(A11Y.valueAt, true), vlen = d.getUint32(A11Y.valueLen, true)
      if (at + len > nameBytes || vat + vlen > nameBytes) throw Error('Invalid name range')
      const flags = d.getUint8(A11Y.flags)
      controls.push({
        id: d.getBigUint64(A11Y.id, true),
        role: d.getUint8(A11Y.role),
        flags,
        overlay: !!(flags & CTRL_OVERLAY),
        posInSet: d.getUint32(A11Y.posInSet, true),
        setSize: d.getUint32(A11Y.setSize, true),
        value: decoder.decode(new Uint8Array(buffer, planes.names.ptr + vat, vlen)),
        name: decoder.decode(new Uint8Array(buffer, planes.names.ptr + at, len)),
        rect: new Float32Array(buffer, p + A11Y.x, 4).slice(),
      })
    }
    return controls
  }

  function readSurfaces(buffer: ArrayBuffer, count: number) {
    const out: SurfaceSlot[] = []
    for (let i = 0; i < count; i++) {
      const p = planes.surfaces.ptr + i * STRIDE.surface
      const d = new DataView(buffer, p, STRIDE.surface)
      const flags = d.getUint32(SURFACE.flags, true)
      out.push({
        slotId: d.getUint32(SURFACE.slotId, true),
        visible: !!(flags & SURFACE_VISIBLE),
        overlay: !!(flags & SURFACE_OVERLAY),
        rect: [d.getFloat32(SURFACE.x, true), d.getFloat32(SURFACE.y, true), d.getFloat32(SURFACE.w, true), d.getFloat32(SURFACE.h, true)],
        radii: [d.getFloat32(SURFACE.tl, true), d.getFloat32(SURFACE.tr, true), d.getFloat32(SURFACE.br, true), d.getFloat32(SURFACE.bl, true)],
        clip: [d.getFloat32(SURFACE.clipX, true), d.getFloat32(SURFACE.clipY, true), d.getFloat32(SURFACE.clipW, true), d.getFloat32(SURFACE.clipH, true)],
      })
    }
    return out
  }

  return function read_frame(): Frame {
    const hv = new DataView(e.memory.buffer, headerPtr, HEADER_BYTES)
    const abi = hv.getUint32(HEADER.abi, true)
    if (abi !== ABI_VERSION) throw Error(`Unsupported ui_web ABI version ${abi}`)
    const flags = hv.getUint32(HEADER.flags, true)
    const wantQuads = hv.getUint32(HEADER.quads, true)
    const wantTris = hv.getUint32(HEADER.tris, true)
    const wantIcons = hv.getUint32(HEADER.icons, true)
    const wantRuns = hv.getUint32(HEADER.runs, true)
    const wantGlyphs = hv.getUint32(HEADER.glyphs, true)
    const wantStrokes = hv.getUint32(HEADER.strokes, true)
    const wantImages = hv.getUint32(HEADER.images, true)
    const wantClips = hv.getUint32(HEADER.clips, true)
    const wantText = hv.getUint32(HEADER.textBytes, true)
    const wantCtrl = hv.getUint32(HEADER.controls, true)
    const wantNames = hv.getUint32(HEADER.nameBytes, true)
    const wantSurf = hv.getUint32(HEADER.surfaces, true)
    const focus = hv.getBigUint64(HEADER.focus, true)
    const deadlineNs = hv.getBigUint64(HEADER.deadlineNs, true)
    const anchor = hv.getUint32(HEADER.selectionAnchor, true)
    const caret = hv.getUint32(HEADER.selectionCaret, true)
    const glassLayers = hv.getUint32(HEADER.glassLayers, true)
    const glyphLayers = hv.getUint32(HEADER.glyphLayers, true)
    const focusRev = hv.getBigUint64(HEADER.focusRev, true)
    const hasFocusValue = !(flags & FLAG_QUIT) && !!(flags & FLAG_HAS_FOCUS_VALUE)
    const focusValueAt = hasFocusValue ? hv.getUint32(HEADER.focusValueAt, true) : 0
    const focusValueLen = hasFocusValue ? hv.getUint32(HEADER.focusValueLen, true) : 0

    const nq = planes.pull(planes.quads, wantQuads)
    const nt = planes.pull(planes.tris, wantTris)
    const ni = planes.pull(planes.icons, wantIcons)
    const nr = planes.pull(planes.runs, wantRuns)
    const ng = planes.pull(planes.glyphs, wantGlyphs)
    const ns = planes.pull(planes.strokes, wantStrokes)
    const nim = planes.pull(planes.images, wantImages)
    const nc = planes.pull(planes.clips, wantClips)
    const ntext = planes.pull(planes.text, wantText)
    const nctrl = planes.pull(planes.controls, wantCtrl)
    const nnames = planes.pull(planes.names, wantNames)
    const nsurf = planes.pull(planes.surfaces, wantSurf)

    // Refresh memory.buffer after any blood_alloc that may have called memory.grow.
    const buffer = e.memory.buffer
    const clips = planes.viewBytes(planes.clips, nc)
    const controls = readControls(buffer, nctrl, nnames)
    const surfaces = readSurfaces(buffer, nsurf)
    const runs = readRuns(buffer, planes.runs.ptr, nr, planes.text.ptr, ntext, clips, nc)
    let focusValue: string | null = null
    if (hasFocusValue) {
      if (focusValueAt + focusValueLen > ntext) throw Error('Invalid focus value range')
      focusValue = focusValueLen > 0
        ? decoder.decode(new Uint8Array(buffer, planes.text.ptr + focusValueAt, focusValueLen))
        : ''
    }
    draw_places(surfaces)
    return {
      abi,
      quit: !!(flags & FLAG_QUIT),
      selection: [anchor, caret],
      controls,
      surfaces,
      ring: !!(flags & FLAG_RING),
      modal: !(flags & FLAG_QUIT) && !!(flags & FLAG_MODAL),
      wakeup: decodeWakeup(flags, deadlineNs),
      focus,
      focusRev,
      focusValue,
      glassLayers,
      glyphLayers,
      memoryBytes: buffer.byteLength,
      quads: planes.viewBytes(planes.quads, nq), count: nq,
      tris: planes.viewBytes(planes.tris, nt), triCount: nt,
      icons: planes.viewBytes(planes.icons, ni), iconCount: ni,
      glyphs: planes.viewBytes(planes.glyphs, ng), glyphCount: ng,
      strokes: planes.viewBytes(planes.strokes, ns), strokeCount: ns,
      images: planes.viewBytes(planes.images, nim), imageCount: nim,
      clips, clipCount: nc,
      text: planes.viewBytes(planes.text, ntext), textBytes: ntext,
      names: planes.viewBytes(planes.names, nnames), nameBytes: nnames,
      runBytes: planes.viewBytes(planes.runs, nr),
      runs,
    }
  }
}

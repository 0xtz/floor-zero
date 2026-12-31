// sorts quads, strokes and texts into the bands and layers they are drawn in
import { NO_CLIP, QUAD, QUAD_OVERLAY, QUAD_OVERLAY_BAND_MASK, QUAD_OVERLAY_BAND_SHIFT, STRIDE, STROKE } from '../abi.ts'
import type { Frame, Run } from '../types.ts'
import { instClipOk, isSuppressedQuad, suppressionTargets } from './clip.ts'
import type { BandScan, Emit, FocusTarget, ReadFlags, RunsInfo } from './types.ts'

export function validCount(view: ArrayBufferView | null, count: number, stride: number) {
  if (!ArrayBuffer.isView(view) || typeof count !== 'number' || !Number.isFinite(count) || count <= 0) {
    return 0
  }
  return Math.min(Math.floor(count), Math.floor(view.byteLength / stride))
}

export const flagBand = (flags: number) => (flags & QUAD_OVERLAY_BAND_MASK) >>> QUAD_OVERLAY_BAND_SHIFT
export const runBand = (r: Run) => (r && Number.isInteger(r.band) && r.band >= 0 && r.band <= 255) ? r.band : 0

// Matches `clip_ok` in pkg/ui/ui_clips.h: drop indexed clips past the frame's clip table.
export function strokeClipOk(clipIx: number, clipCount: number) {
  return clipIx === NO_CLIP || clipIx < clipCount
}

export function bandCount(counts: Uint32Array | null, total: number, b: number) {
  return counts ? counts[b] : (b === 0 ? total : 0)
}

export function hasRunBand(info: RunsInfo, b: number) {
  return info.count > 0 && (info.present ? info.present[b] !== 0 : b === 0)
}

function buildBandOffsets(counts: Uint32Array, maxBand: number, baseOffset: number) {
  const first = new Uint32Array(maxBand + 1)
  let acc = baseOffset
  for (let b = 0; b <= maxBand; b++) {
    first[b] = acc
    acc += counts[b]
  }
  return first
}

// Returns -1 for unfiltered (omitted/null/finite negative integer, e.g. -1), 0..255 for an
// exact band, or -2 for invalid values (NaN, +/-Infinity, non-integers, > 255, non-numbers)
// that match none.
export function parseBandFilter(band: number | null | undefined) {
  if (band == null) return -1
  if (typeof band !== 'number' || !Number.isInteger(band)) return -2
  if (band < 0) return -1
  return band <= 255 ? band : -2
}

function readQuadFlags(data: DataView, off: number, clipCount: number, field: FocusTarget | null, pointerFocus: FocusTarget | null) {
  const flags = data.getUint32(off + QUAD.flags, true)
  if (!instClipOk(flags, clipCount)) return -1
  if ((field || pointerFocus) && isSuppressedQuad(data, off, field, pointerFocus)) return -1
  return flags
}

function readStrokeCaps(data: DataView, off: number, clipCount: number) {
  if (!strokeClipOk(data.getUint32(off + STROKE.meta, true), clipCount)) return -1
  return data.getUint32(off + STROKE.meta + 8, true)
}

// Partitions a plane whose per-instance u32 flags carry QUAD_OVERLAY and QUAD_OVERLAY_BAND_MASK
// (abi_check.js pins STROKE_OVERLAY and STROKE_BAND_* to match). readFlags returns -1 to skip.
function scanBanded(view: Uint8Array, count: number, stride: number, readFlags: ReadFlags): BandScan {
  if (!count) {
    return { baseCount: 0, overlayCount: 0, direct: true, baseMaxBand: 0, ovMaxBand: 0, baseCounts: null, ovCounts: null }
  }
  const data = new DataView(view.buffer, view.byteOffset, count * stride)
  let baseCount = 0
  let overlayCount = 0
  let seenOverlay = false
  let direct = true
  let baseMaxBand = 0, ovMaxBand = 0
  let baseCounts: Uint32Array | null = null, ovCounts: Uint32Array | null = null
  for (let i = 0; i < count; i++) {
    const flags = readFlags(data, i * stride)
    if (flags < 0) {
      direct = false
      continue
    }
    const b = flagBand(flags)
    if (flags & QUAD_OVERLAY) {
      seenOverlay = true
      if (b < ovMaxBand) direct = false
      else if (b > ovMaxBand) ovMaxBand = b
      if (b > 0 && !ovCounts) {
        ovCounts = new Uint32Array(256)
        ovCounts[0] = overlayCount
      }
      if (ovCounts) ovCounts[b]++
      overlayCount++
    } else {
      if (b < baseMaxBand) direct = false
      else if (b > baseMaxBand) baseMaxBand = b
      if (b > 0 && !baseCounts) {
        baseCounts = new Uint32Array(256)
        baseCounts[0] = baseCount
      }
      if (baseCounts) baseCounts[b]++
      baseCount++
      if (seenOverlay) direct = false
    }
  }
  return { baseCount, overlayCount, direct, baseMaxBand, ovMaxBand, baseCounts, ovCounts }
}

export function scanQuads(quads: Uint8Array, count: number, clipCount: number, field: FocusTarget | null = null, pointerFocus: FocusTarget | null = null) {
  return scanBanded(quads, count, STRIDE.quad, (data, off) => readQuadFlags(data, off, clipCount, field, pointerFocus))
}

export function scanStrokes(strokes: Uint8Array, count: number, clipCount: number) {
  return scanBanded(strokes, count, STRIDE.stroke, (data, off) => readStrokeCaps(data, off, clipCount))
}

export function hasRunBox(r: Run) {
  return Number.isFinite(r.x) && Number.isFinite(r.y) &&
    Number.isFinite(r.w) && Number.isFinite(r.h) && r.w > 0 && r.h > 0
}

// Knuth TwoSum rounding residual for s = fl(a + b).
function sumError(a: number, b: number, s: number) {
  const v = s - a
  return (a - (s - v)) + (b - v)
}

// Returns true when a + aw > b + bw in exact arithmetic, or conservatively on f64 overflow,
// so cancellation or rounding never hides a parent clip that extends past the run box.
export function endExceeds(a: number, aw: number, b: number, bw: number) {
  const ae = a + aw
  const be = b + bw
  if (!Number.isFinite(ae) || !Number.isFinite(be)) return true
  if (ae !== be) return ae > be
  const aErr = sumError(a, aw, ae)
  const bErr = sumError(b, bw, be)
  return !Number.isFinite(aErr) || !Number.isFinite(bErr) || aErr > bErr
}

export function scanRuns(runs: Run[], wantOverlay: boolean) {
  const info: RunsInfo = { count: 0, minBand: 256, maxBand: 0, ordered: true, present: null }
  if (!runs || !runs.length) return info
  for (const r of runs) {
    if (!!r.overlay !== wantOverlay || !hasRunBox(r)) continue
    const b = runBand(r)
    if (b < info.maxBand) info.ordered = false
    else if (b > info.maxBand) info.maxBand = b
    if (b < info.minBand) info.minBand = b
    if (b > 0 && !info.present) {
      info.present = new Uint8Array(256)
      if (info.count > 0) info.present[0] = 1
    }
    if (info.present) info.present[b] = 1
    info.count++
  }
  return info
}

export function needsInterleave(shapeCount: number, maxShapeBand: number, runsInfo: RunsInfo | null) {
  return !!(runsInfo && shapeCount > 0 && runsInfo.count > 0 && maxShapeBand > runsInfo.minBand)
}

export function crossesLayer(baseRuns: RunsInfo | null, shapeCount: number) {
  return !!(baseRuns && shapeCount > 0 && baseRuns.count > 0)
}

export function bucketRunsByBand(runs: Run[], wantOverlay: boolean, info: RunsInfo) {
  const buckets: (Run[] | undefined)[] = new Array(Math.max(info.maxBand, 0) + 1)
  if (!runs || !runs.length || !info.count) return buckets
  for (const r of runs) {
    if (!!r.overlay !== wantOverlay || !hasRunBox(r)) continue
    const b = runBand(r)
    if (b > info.maxBand) continue
    ;(buckets[b] ??= []).push(r)
  }
  return buckets
}

export function partitionQuads(quads: Uint8Array, count: number) {
  const { baseCount, overlayCount, direct } = scanQuads(quads, count, 0x10000)
  return { baseCount, overlayCount, ordered: direct }
}

export function hasOverlayQuads(frame: Frame) {
  const count = validCount(frame.quads, frame.count, STRIDE.quad)
  if (!count) return false
  const fbClipCount = validCount(frame.clips, frame.clipCount, STRIDE.clip)
  const [field, pointerFocus] = suppressionTargets(frame)
  const data = new DataView(frame.quads.buffer, frame.quads.byteOffset, count * STRIDE.quad)
  for (let i = 0; i < count; i++) {
    const off = i * STRIDE.quad
    const flags = data.getUint32(off + QUAD.flags, true)
    if ((flags & QUAD_OVERLAY) !== 0 && instClipOk(flags, fbClipCount) &&
        !((field || pointerFocus) && isSuppressedQuad(data, off, field, pointerFocus))) {
      return true
    }
  }
  return false
}

export function buildLayerOffsets(part: BandScan) {
  const baseFirst = part.baseCounts && part.baseMaxBand > 0
    ? buildBandOffsets(part.baseCounts, part.baseMaxBand, 0)
    : null
  const ovFirst = part.ovCounts && part.ovMaxBand > 0
    ? buildBandOffsets(part.ovCounts, part.ovMaxBand, part.baseCount)
    : null
  return { baseFirst, ovFirst }
}

function scatterByBand(data: DataView, count: number, stride: number, readFlags: ReadFlags, part: BandScan, baseFirst: Uint32Array | null, ovFirst: Uint32Array | null, emit: Emit) {
  const baseCur = baseFirst ? baseFirst.slice() : null
  const ovCur = ovFirst ? ovFirst.slice() : null
  let baseSlot = 0
  let ovSlot = part.baseCount
  for (let i = 0; i < count; i++) {
    const off = i * stride
    const flags = readFlags(data, off)
    if (flags < 0) continue
    const b = flagBand(flags)
    const slot = (flags & QUAD_OVERLAY)
      ? (ovCur ? ovCur[b]++ : ovSlot++)
      : (baseCur ? baseCur[b]++ : baseSlot++)
    emit(slot, off)
  }
}

export function scatterQuadsByBand(data: DataView, count: number, clipCount: number, field: FocusTarget | null, pointerFocus: FocusTarget | null, part: BandScan, baseFirst: Uint32Array | null, ovFirst: Uint32Array | null, emit: Emit) {
  scatterByBand(data, count, STRIDE.quad, (d, off) => readQuadFlags(d, off, clipCount, field, pointerFocus), part, baseFirst, ovFirst, emit)
}

export function buildQuadBuckets(data: DataView, count: number, clipCount: number, field: FocusTarget | null, pointerFocus: FocusTarget | null, part: BandScan) {
  const { baseFirst, ovFirst } = buildLayerOffsets(part)
  const order = new Uint32Array(part.baseCount + part.overlayCount)
  scatterQuadsByBand(data, count, clipCount, field, pointerFocus, part, baseFirst, ovFirst, (slot, off) => {
    order[slot] = off
  })
  return { order, baseFirst, ovFirst }
}

export function scatterStrokesByBand(data: DataView, count: number, clipCount: number, part: BandScan, baseFirst: Uint32Array | null, ovFirst: Uint32Array | null, emit: Emit) {
  scatterByBand(data, count, STRIDE.stroke, (d, off) => readStrokeCaps(d, off, clipCount), part, baseFirst, ovFirst, emit)
}

export function buildStrokeBuckets(data: DataView, count: number, clipCount: number, part: BandScan) {
  const { baseFirst, ovFirst } = buildLayerOffsets(part)
  const order = new Uint32Array(part.baseCount + part.overlayCount)
  scatterStrokesByBand(data, count, clipCount, part, baseFirst, ovFirst, (slot, off) => {
    order[slot] = off
  })
  return { order, baseFirst, ovFirst }
}

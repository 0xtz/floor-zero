// draws a whole frame on a 2d canvas
import { QUAD, STRIDE } from '../abi.ts'
import type { Run } from '../types.ts'
import {
  bandCount, bucketRunsByBand, buildLayerOffsets, buildQuadBuckets, buildStrokeBuckets, crossesLayer,
  hasRunBand, needsInterleave, scanQuads, scanRuns, scanStrokes, validCount,
} from './bands.ts'
import { reset2dPaintState, suppressionTargets } from './clip.ts'
import { createQuadPainter } from './quads.ts'
import { createStrokePainter } from './strokes.ts'
import { labels, paintRunBand } from './text.ts'
import type { Buckets, Ctx, Draw, Layer, Renderer, RunsInfo } from './types.ts'

// floor zero: only the hud is drawn here, canvas 2d is enough for it. no WebGPU: a browser that loses
// its graphics card (sleep, laptops with two cards) would stop the whole game
export async function renderer(back: HTMLCanvasElement, overlay: HTMLCanvasElement | null = null): Promise<Renderer> {
  const canvas = back.cloneNode() as HTMLCanvasElement
  back.replaceWith(canvas)
  const ctx = canvas.getContext('2d')!
  let ovCtx: Ctx | null = null
  if (overlay) {
    const ovCanvas = overlay.cloneNode() as HTMLCanvasElement
    overlay.replaceWith(ovCanvas)
    ovCtx = ovCanvas.getContext('2d')
  }
  let overlayDirty = false
  let baseDirty = false
  const draw: Draw = (frame, w, h, scale, targets = null) => {
    const baseInk = targets?.baseInk ?? null
    const overlayInk = targets?.overlayInk ?? null
    const showShapes = targets?.showShapes !== false
    const showLabels = targets?.showLabels !== false
    const count = validCount(frame.quads, frame.count, STRIDE.quad)
    const strokeCount = validCount(frame.strokes, frame.strokeCount, STRIDE.stroke)
    const fbClipCount = validCount(frame.clips, frame.clipCount, STRIDE.clip)
    const [field, pointerFocus] = suppressionTargets(frame)
    const part = scanQuads(frame.quads, count, fbClipCount, field, pointerFocus)
    const strokePart = scanStrokes(frame.strokes, strokeCount, fbClipCount)
    const data = count > 0 ? new DataView(frame.quads.buffer, frame.quads.byteOffset, count * STRIDE.quad) : null
    const strokeData = strokeCount > 0 ? new DataView(frame.strokes.buffer, frame.strokes.byteOffset, strokeCount * STRIDE.stroke) : null
    const baseShapeCount = part.baseCount + strokePart.baseCount
    const ovShapeCount = part.overlayCount + strokePart.overlayCount
    const baseBandMax = Math.max(part.baseMaxBand, strokePart.baseMaxBand)
    const ovBandMax = Math.max(part.ovMaxBand, strokePart.ovMaxBand)
    let quadBuckets: Buckets | null = null
    const ensureQuadBuckets = () => {
      if (!quadBuckets && data) {
        quadBuckets = part.direct
          ? { order: null, ...buildLayerOffsets(part) }
          : buildQuadBuckets(data, count, fbClipCount, field, pointerFocus, part)
      }
      return quadBuckets
    }
    let strokeBuckets: Buckets | null = null
    const ensureStrokeBuckets = () => {
      if (!strokeBuckets && strokeData) {
        strokeBuckets = strokePart.direct
          ? { order: null, ...buildLayerOffsets(strokePart) }
          : buildStrokeBuckets(strokeData, strokeCount, fbClipCount, strokePart)
      }
      return strokeBuckets
    }
    const composite2dLayer = (target: Ctx, wantOverlay: boolean, runsInfo: RunsInfo | null = null, runBuckets: (Run[] | undefined)[] | null = null) => {
      const qTotal = wantOverlay ? part.overlayCount : part.baseCount
      const sTotal = wantOverlay ? strokePart.overlayCount : strokePart.baseCount
      const hasRuns = !!(runsInfo && runsInfo.count > 0)
      if (!qTotal && !sTotal && !hasRuns) return
      const qBase = wantOverlay ? part.baseCount : 0
      const sBase = wantOverlay ? strokePart.baseCount : 0
      const drawQuad = qTotal ? createQuadPainter(target, frame, data!, fbClipCount, field, pointerFocus, scale) : null
      const drawStroke = sTotal ? createStrokePainter(target, frame, strokeData!, fbClipCount) : null
      const emitQuads = (qOrder: Uint32Array | null, start: number, n: number) => {
        for (let k = 0; k < n; k++) {
          const p = qOrder ? qOrder[start + k] : (start + k) * STRIDE.quad
          drawQuad!(p, data!.getUint32(p + QUAD.flags, true))
        }
      }
      const emitStrokes = (sOrder: Uint32Array | null, start: number, n: number) => {
        for (let k = 0; k < n; k++) {
          drawStroke!(sOrder ? sOrder[start + k] : (start + k) * STRIDE.stroke)
        }
      }
      if (!sTotal && !hasRuns) {
        emitQuads(part.direct ? null : ensureQuadBuckets()!.order, qBase, qTotal)
        return
      }
      if (!qTotal && !hasRuns) {
        emitStrokes(strokePart.direct ? null : ensureStrokeBuckets()!.order, sBase, sTotal)
        return
      }
      const qb = qTotal ? ensureQuadBuckets() : null
      const sb = sTotal ? ensureStrokeBuckets() : null
      const qCounts = wantOverlay ? part.ovCounts : part.baseCounts
      const sCounts = wantOverlay ? strokePart.ovCounts : strokePart.baseCounts
      const qFirst = qb ? (wantOverlay ? qb.ovFirst : qb.baseFirst) : null
      const sFirst = sb ? (wantOverlay ? sb.ovFirst : sb.baseFirst) : null
      const qOrder = qb?.order ?? null
      const sOrder = sb?.order ?? null
      const qMax = qTotal ? (wantOverlay ? part.ovMaxBand : part.baseMaxBand) : 0
      const sMax = sTotal ? (wantOverlay ? strokePart.ovMaxBand : strokePart.baseMaxBand) : 0
      const top = Math.max(qMax, sMax, hasRuns ? runsInfo!.maxBand : 0)
      for (let b = 0; b <= top; b++) {
        const qn = bandCount(qCounts, qTotal, b)
        if (qn > 0) emitQuads(qOrder, qFirst ? qFirst[b] : qBase, qn)
        const sn = bandCount(sCounts, sTotal, b)
        if (sn > 0) emitStrokes(sOrder, sFirst ? sFirst[b] : sBase, sn)
        if (hasRuns && hasRunBand(runsInfo!, b)) paintRunBand(target, runBuckets?.[b], scale)
      }
    }
    const drawShapes2dLayer = (target: Ctx, layer: Layer, clear: boolean) => {
      target.setTransform(scale, 0, 0, scale, 0, 0)
      if (clear) target.clearRect(0, 0, w, h)
      if (layer !== 'overlay' && baseShapeCount > 0) composite2dLayer(target, false)
      if (layer !== 'base' && ovShapeCount > 0) composite2dLayer(target, true)
    }
    if (ovCtx) {
      const baseRuns = baseInk ? scanRuns(frame.runs, false) : null
      const ovRuns = overlayInk ? scanRuns(frame.runs, true) : null
      const baseInterleave = needsInterleave(baseShapeCount, baseBandMax, baseRuns)
      const ovInterleave = needsInterleave(ovShapeCount, ovBandMax, ovRuns)
      if (showShapes && showLabels && baseInterleave) {
        if (baseDirty) {
          ctx.setTransform(scale, 0, 0, scale, 0, 0)
          ctx.clearRect(0, 0, w, h)
          baseDirty = false
        }
        baseInk!.setTransform(scale, 0, 0, scale, 0, 0)
        baseInk!.clearRect(0, 0, w, h)
        const baseRunBuckets = bucketRunsByBand(frame.runs, false, baseRuns!)
        composite2dLayer(baseInk!, false, baseRuns, baseRunBuckets)
      } else {
        drawShapes2dLayer(ctx, 'base', true)
        baseDirty = baseShapeCount > 0
        if (baseInk) labels(baseInk, frame.runs, w, h, scale, 'base', true)
      }
      if (showShapes && showLabels && ovInterleave) {
        if (overlayDirty) {
          ovCtx.setTransform(scale, 0, 0, scale, 0, 0)
          ovCtx.clearRect(0, 0, w, h)
          overlayDirty = false
        }
        overlayInk!.setTransform(scale, 0, 0, scale, 0, 0)
        overlayInk!.clearRect(0, 0, w, h)
        const ovRunBuckets = bucketRunsByBand(frame.runs, true, ovRuns!)
        composite2dLayer(overlayInk!, true, ovRuns, ovRunBuckets)
      } else {
        const hasOv = ovShapeCount > 0
        if (hasOv || overlayDirty) {
          drawShapes2dLayer(ovCtx, 'overlay', true)
          overlayDirty = hasOv
        }
        if (overlayInk) labels(overlayInk, frame.runs, w, h, scale, 'overlay', true)
      }
      return baseInterleave || ovInterleave
    }
    const baseRuns = baseInk ? scanRuns(frame.runs, false) : null
    const ovRuns = baseInk ? scanRuns(frame.runs, true) : null
    const baseInterleave = needsInterleave(baseShapeCount, baseBandMax, baseRuns)
    const ovInterleave = needsInterleave(ovShapeCount, ovBandMax, ovRuns)
    const crossLayer = crossesLayer(baseRuns, ovShapeCount)
    if (!baseInk) {
      drawShapes2dLayer(ctx, 'all', true)
      baseDirty = (baseShapeCount + ovShapeCount) > 0
      return false
    }
    if (showShapes && showLabels && (baseInterleave || ovInterleave || crossLayer)) {
      if (baseDirty) {
        ctx.setTransform(scale, 0, 0, scale, 0, 0)
        ctx.clearRect(0, 0, w, h)
        baseDirty = false
      }
      baseInk.setTransform(scale, 0, 0, scale, 0, 0)
      baseInk.clearRect(0, 0, w, h)
      const baseRunBuckets = bucketRunsByBand(frame.runs, false, baseRuns!)
      const ovRunBuckets = bucketRunsByBand(frame.runs, true, ovRuns!)
      composite2dLayer(baseInk, false, baseRuns, baseRunBuckets)
      composite2dLayer(baseInk, true, ovRuns, ovRunBuckets)
    } else {
      drawShapes2dLayer(ctx, 'all', true)
      baseDirty = (baseShapeCount + ovShapeCount) > 0
      labels(baseInk, frame.runs, w, h, scale, 'all', true)
    }
    return baseInterleave || ovInterleave || crossLayer
  }
  return ['Canvas 2D', draw, () => {}]
}

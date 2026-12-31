// draws a whole frame, with WebGPU or on a 2d canvas
import { QUAD, STRIDE } from '../abi.ts'
import type { Run } from '../types.ts'
import {
  bandCount, bucketRunsByBand, buildLayerOffsets, buildQuadBuckets, buildStrokeBuckets, crossesLayer,
  hasRunBand, needsInterleave, scanQuads, scanRuns, scanStrokes, validCount,
} from './bands.ts'
import { reset2dPaintState, suppressionTargets } from './clip.ts'
import { shapePass } from './gpu.ts'
import { createQuadPainter } from './quads.ts'
import { createStrokePainter } from './strokes.ts'
import { labels, load, paintRunBand } from './text.ts'
import type { Buckets, Ctx, Draw, GpuLayer, GpuTarget, Layer, Renderer, RunsInfo } from './types.ts'

// floor zero: only the hud is drawn here, canvas 2d is enough for it, and a browser that
// loses its graphics card (sleep, laptops with two cards) would stop the whole game
const USE_GPU: boolean = false

export async function renderer(back: HTMLCanvasElement, fail: (err: unknown) => void, overlay: HTMLCanvasElement | null = null): Promise<Renderer> {
  if (USE_GPU && navigator.gpu) {
    let device: GPUDevice | null = null
    let destroyed = false
    try {
      const adapter = await navigator.gpu.requestAdapter()
      if (!adapter) throw Error('No WebGPU adapter')
      device = await adapter.requestDevice()
      if (!device) throw Error('No WebGPU device')
      const format = navigator.gpu.getPreferredCanvasFormat()
      const wgsl = await (await load(new URL('../ui.wgsl', import.meta.url))).text()
      const passApi = await shapePass(device, wgsl, format)
      const gpu = back.getContext('webgpu')
      if (!gpu) throw Error('No WebGPU context')
      gpu.configure({ device, format, alphaMode: 'premultiplied' })
      let overlayGpu: GPUCanvasContext | null = null
      if (overlay) {
        overlayGpu = overlay.getContext('webgpu')
        if (!overlayGpu) throw Error('No WebGPU overlay context')
        overlayGpu.configure({ device, format, alphaMode: 'premultiplied' })
      }
      const acquireTarget = (ctx: GPUCanvasContext, canvas: HTMLCanvasElement): GpuTarget | null => {
        const cw = canvas.width, ch = canvas.height
        if (!(Number.isFinite(cw) && cw >= 1 && Number.isFinite(ch) && ch >= 1)) return null
        const tex = ctx.getCurrentTexture()
        const tw = tex.width ?? cw, th = tex.height ?? ch
        if (!(Number.isFinite(tw) && tw >= 1 && Number.isFinite(th) && th >= 1)) return null
        return { view: tex.createView(), width: Math.floor(tw), height: Math.floor(th) }
      }
      device.lost?.then?.(() => {
        if (!destroyed) fail(Error('The browser lost the graphics card.'))
      })
      let overlayDirty = false
      const draw: Draw = (frame, w, h, scale, targets = null) => {
        if (destroyed) return false
        const baseInk = targets?.baseInk ?? null
        const overlayInk = targets?.overlayInk ?? null
        const showShapes = targets?.showShapes !== false
        const showLabels = targets?.showLabels !== false
        const prep = passApi.prepare(frame, w, h, scale, back.width, back.height)
        const { part, baseFirst, ovFirst, strokePart, strokeBaseFirst, strokeOvFirst } = prep
        const baseShapes = part.baseCount + strokePart.baseCount
        const ovShapes = part.overlayCount + strokePart.overlayCount
        const baseBandMax = Math.max(part.baseMaxBand, strokePart.baseMaxBand)
        const ovBandMax = Math.max(part.ovMaxBand, strokePart.ovMaxBand)
        const makeLayer = (wantOverlay: boolean): GpuLayer => ({
          qBase: wantOverlay ? part.baseCount : 0,
          qFirst: wantOverlay ? ovFirst : baseFirst,
          qCounts: wantOverlay ? part.ovCounts : part.baseCounts,
          qTotal: wantOverlay ? part.overlayCount : part.baseCount,
          qMax: wantOverlay ? part.ovMaxBand : part.baseMaxBand,
          sBase: wantOverlay ? strokePart.baseCount : 0,
          sFirst: wantOverlay ? strokeOvFirst : strokeBaseFirst,
          sCounts: wantOverlay ? strokePart.ovCounts : strokePart.baseCounts,
          sTotal: wantOverlay ? strokePart.overlayCount : strokePart.baseCount,
          sMax: wantOverlay ? strokePart.ovMaxBand : strokePart.baseMaxBand,
        })
        const baseLayer = makeLayer(false)
        const ovLayer = makeLayer(true)
        // When a shape in a higher band sits above an earlier text run in the same layer, each
        // active band is rendered to the layer's WebGPU canvas and composited onto the 2D labels
        // canvas (drawImage) before that band's text runs, then the WebGPU canvas is cleared so it
        // does not double-show behind #labels. This leaves surface.children and the 2-context limit
        // unchanged; WebGPU<->2D compositing occurs in sRGB matching the 2D text canvas.
        const compositeBands = (canvas: HTMLCanvasElement, view: GpuTarget | null, inkCtx: Ctx, layer: GpuLayer, runsInfo: RunsInfo, runBuckets: (Run[] | undefined)[]) => {
          const top = Math.max(layer.qMax, layer.sMax, runsInfo.maxBand)
          let pendingLo = -1
          let pendingHi = -1
          const submitRange = (lo: number, hi: number) => {
            passApi.submitLayers(view, [{ ...layer, loBand: lo, hiBand: hi }])
            if ((canvas.width ?? 1) > 0 && (canvas.height ?? 1) > 0) {
              inkCtx.save()
              try {
                inkCtx.setTransform(1, 0, 0, 1, 0, 0)
                reset2dPaintState(inkCtx)
                inkCtx.drawImage(canvas, 0, 0)
              } finally {
                inkCtx.restore()
              }
            }
          }
          const flush = () => {
            if (pendingLo < 0) return
            submitRange(pendingLo, pendingHi)
            pendingLo = -1
            pendingHi = -1
          }
          const include = (b: number) => {
            if (pendingLo < 0) pendingLo = b
            pendingHi = b
          }
          for (let b = 0; b <= top; b++) {
            const qn = bandCount(layer.qCounts, layer.qTotal, b)
            const sn = bandCount(layer.sCounts, layer.sTotal, b)
            const hasShapes = qn > 0 || sn > 0
            if (hasRunBand(runsInfo, b)) {
              if (hasShapes) include(b)
              flush()
              paintRunBand(inkCtx, runBuckets?.[b], scale)
            } else if (hasShapes) {
              include(b)
            }
          }
          flush()
        }
        const compositeLayer = (canvas: HTMLCanvasElement, view: GpuTarget | null, inkCtx: Ctx, layer: GpuLayer, runsInfo: RunsInfo, runBuckets: (Run[] | undefined)[]) => {
          inkCtx.setTransform(scale, 0, 0, scale, 0, 0)
          inkCtx.clearRect(0, 0, w, h)
          compositeBands(canvas, view, inkCtx, layer, runsInfo, runBuckets)
          passApi.submitLayers(view, [])
        }
        const baseRuns = baseInk ? scanRuns(frame.runs, false) : null
        const baseInterleave = needsInterleave(baseShapes, baseBandMax, baseRuns)
        if (overlayGpu) {
          const ovRuns = overlayInk ? scanRuns(frame.runs, true) : null
          const ovInterleave = needsInterleave(ovShapes, ovBandMax, ovRuns)
          const doBase = showShapes && showLabels && baseInterleave
          const doOv = showShapes && showLabels && ovInterleave
          if (!doBase && !doOv) {
            const baseView = acquireTarget(gpu, back)
            const hasOv = ovShapes > 0
            const ovView = (hasOv || overlayDirty) ? acquireTarget(overlayGpu, overlay!) : null
            if (baseView || ovView) {
              try {
                const command = device!.createCommandEncoder()
                if (baseView) passApi.encodeLayers(command, baseView, [baseLayer])
                if (ovView) passApi.encodeLayers(command, ovView, [ovLayer])
                device!.queue.submit([command.finish()])
              } finally {
                passApi.flushRetired()
              }
            }
            overlayDirty = hasOv && !!ovView
            if (baseInk) labels(baseInk, frame.runs, w, h, scale, 'base', true)
            if (overlayInk) labels(overlayInk, frame.runs, w, h, scale, 'overlay', true)
          } else {
            const baseView = acquireTarget(gpu, back)
            if (doBase) {
              const baseRunBuckets = bucketRunsByBand(frame.runs, false, baseRuns!)
              compositeLayer(back, baseView, baseInk!, baseLayer, baseRuns!, baseRunBuckets)
            } else {
              passApi.submitLayers(baseView, [baseLayer])
              if (baseInk) labels(baseInk, frame.runs, w, h, scale, 'base', true)
            }
            if (doOv) {
              const ovView = acquireTarget(overlayGpu, overlay!)
              const ovRunBuckets = bucketRunsByBand(frame.runs, true, ovRuns!)
              compositeLayer(overlay!, ovView, overlayInk!, ovLayer, ovRuns!, ovRunBuckets)
              overlayDirty = false
            } else {
              const hasOv = ovShapes > 0
              if (hasOv || overlayDirty) {
                const ovView = acquireTarget(overlayGpu, overlay!)
                if (ovView) passApi.submitLayers(ovView, [ovLayer])
                overlayDirty = hasOv && !!ovView
              }
              if (overlayInk) labels(overlayInk, frame.runs, w, h, scale, 'overlay', true)
            }
          }
          return baseInterleave || ovInterleave
        }
        const baseView = acquireTarget(gpu, back)
        const ovRuns = baseInk ? scanRuns(frame.runs, true) : null
        const ovInterleave = needsInterleave(ovShapes, ovBandMax, ovRuns)
        const crossLayer = crossesLayer(baseRuns, ovShapes)
        if (showShapes && showLabels && baseInk && (baseInterleave || ovInterleave || crossLayer)) {
          const baseRunBuckets = bucketRunsByBand(frame.runs, false, baseRuns!)
          const ovRunBuckets = bucketRunsByBand(frame.runs, true, ovRuns!)
          baseInk.setTransform(scale, 0, 0, scale, 0, 0)
          baseInk.clearRect(0, 0, w, h)
          compositeBands(back, baseView, baseInk, baseLayer, baseRuns!, baseRunBuckets)
          compositeBands(back, baseView, baseInk, ovLayer, ovRuns!, ovRunBuckets)
          passApi.submitLayers(baseView, [])
        } else {
          passApi.submitLayers(baseView, [baseLayer, ovLayer])
          if (baseInk) labels(baseInk, frame.runs, w, h, scale, 'all', true)
        }
        return baseInterleave || ovInterleave || crossLayer
      }
      const destroy = () => {
        if (destroyed) return
        destroyed = true
        try { overlayGpu?.unconfigure?.() } catch {}
        try { gpu.unconfigure?.() } catch {}
        try { passApi.destroy?.() } catch {}
        try { device?.destroy?.() } catch {}
        device = null
      }
      return ['WebGPU', draw, destroy]
    } catch (err) {
      destroyed = true
      try { device?.destroy?.() } catch {}
      console.warn('Using Canvas 2D:', (err as Error).message)
    }
  }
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

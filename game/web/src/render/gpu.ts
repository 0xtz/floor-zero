// draws boxes and lines with WebGPU
import { BINDING, STRIDE } from '../abi.ts'
import type { Frame } from '../types.ts'
import { bandCount, buildLayerOffsets, scanQuads, scanStrokes, scatterQuadsByBand, scatterStrokesByBand, validCount } from './bands.ts'
import { suppressionTargets } from './clip.ts'
import type { GpuLayer, GpuTarget } from './types.ts'

// Converts linear-premultiplied (C_lin * a, a) loaded from an *-srgb offscreen target
// (hardware sRGB -> linear decode and [0, 1] blend clamping) into sRGB-encoded premultiplied
// (sRGB(C_lin) * a, a) as expected by WebGPU canvas alphaMode: 'premultiplied' and Canvas 2D
// drawImage. Writing directly to an *-srgb swapchain view stores sRGB(C_lin * a).
const PRESENT_WGSL = `
@group(0) @binding(0) var src: texture_2d<f32>;

@vertex
fn present_vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4<f32> {
  let x = f32((i << 1u) & 2u) * 2.0 - 1.0;
  let y = f32(i & 2u) * 2.0 - 1.0;
  return vec4<f32>(x, y, 0.0, 1.0);
}

fn lin_to_srgb(c: vec3<f32>) -> vec3<f32> {
  let lo = c * 12.92;
  let hi = 1.055 * pow(max(c, vec3<f32>(0.0031308)), vec3<f32>(1.0 / 2.4)) - 0.055;
  return select(hi, lo, c <= vec3<f32>(0.0031308));
}

@fragment
fn present_fs(@builtin(position) pos: vec4<f32>) -> @location(0) vec4<f32> {
  let p = textureLoad(src, vec2<i32>(pos.xy), 0);
  if (!(p.a > 0.0)) {
    return vec4<f32>(0.0);
  }
  let a = min(p.a, 1.0);
  let straight = clamp(p.rgb / p.a, vec3<f32>(0.0), vec3<f32>(1.0));
  return vec4<f32>(min(lin_to_srgb(straight) * a, vec3<f32>(a)), a);
}
`

function hasLayerDraws(layers: GpuLayer[]) {
  for (const layer of layers) {
    if (!layer.qTotal && !layer.sTotal) continue
    const max = Math.max(layer.qMax, layer.sMax)
    const lo = layer.loBand ?? 0
    const hi = Math.min(layer.hiBand ?? max, max)
    for (let b = lo; b <= hi; b++) {
      if (bandCount(layer.qCounts, layer.qTotal, b) > 0) return true
      if (bandCount(layer.sCounts, layer.sTotal, b) > 0) return true
    }
  }
  return false
}

// Identical shader, uniforms, instance stride and blend to pkg/ui/linux/wgpu_linux.c,
// rendered into a fixed-point *-srgb offscreen target (matching native [0, 1] blend clamping)
// and encoded to sRGB-premultiplied on present.
// Storage and clip buffers double on demand and upload directly from Wasm linear memory
// when quads and strokes are base-before-overlay in ascending draw bands and every indexed
// clip fits in the frame's clips (staging interleaved or band-decreasing frames in stable
// (overlay, band) order and dropping out-of-range indexed clips like inst_clip_ok/clip_ok).
export async function shapePass(device: GPUDevice, code: string, presentFormat: GPUTextureFormat) {
  if (presentFormat !== 'bgra8unorm' && presentFormat !== 'rgba8unorm') {
    throw Error(`Unsupported WebGPU canvas format: ${presentFormat}`)
  }
  const linearFormat = presentFormat + '-srgb' as GPUTextureFormat
  const module = device.createShaderModule({ code })
  const presentModule = device.createShaderModule({ code: PRESENT_WGSL })
  const over: GPUBlendComponent = { operation: 'add', srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }
  const linearTargets = [{ format: linearFormat, blend: { color: over, alpha: over } }]
  const pipeline = await device.createRenderPipelineAsync({
    layout: 'auto',
    vertex: { module, entryPoint: 'quad_vs' },
    fragment: { module, entryPoint: 'quad_fs', targets: linearTargets },
  })
  const strokePipeline = await device.createRenderPipelineAsync({
    layout: 'auto',
    vertex: { module, entryPoint: 'stroke_vs' },
    fragment: { module, entryPoint: 'stroke_fs', targets: linearTargets },
  })
  const presentPipeline = await device.createRenderPipelineAsync({
    layout: 'auto',
    vertex: { module: presentModule, entryPoint: 'present_vs' },
    fragment: {
      module: presentModule,
      entryPoint: 'present_fs',
      targets: [{ format: presentFormat }],
    },
  })
  const allocate = (size: number, usage: number) => device.createBuffer({ size, usage: usage | GPUBufferUsage.COPY_DST })
  const uniforms = allocate(STRIDE.uniforms, GPUBufferUsage.UNIFORM)
  const uniformBuf = new ArrayBuffer(STRIDE.uniforms)
  const uniformF32 = new Float32Array(uniformBuf)
  const uniformU32 = new Uint32Array(uniformBuf)
  let quadCap = 128, clipCap = 16, frameIx = 0
  let storage = allocate(quadCap * STRIDE.quad, GPUBufferUsage.STORAGE)
  let clips = allocate(clipCap * STRIDE.clip, GPUBufferUsage.STORAGE)
  const targetPx = allocate(STRIDE.targetPx, GPUBufferUsage.UNIFORM)
  const targetPxBuf = new ArrayBuffer(STRIDE.targetPx)
  const targetPxF32 = new Float32Array(targetPxBuf)
  let staging = new Uint8Array(0)
  const bind = () => device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [
      { binding: BINDING.uniforms, resource: { buffer: uniforms } },
      { binding: BINDING.quads, resource: { buffer: storage } },
      { binding: BINDING.clips, resource: { buffer: clips } },
      { binding: BINDING.targetPx, resource: { buffer: targetPx } },
    ],
  })
  let group = bind()
  let strokeCap = 0, strokeStorage: GPUBuffer | null = null, strokeStaging = new Uint8Array(0), strokeGroup: GPUBindGroup | null = null
  const bindStrokes = () => device.createBindGroup({
    layout: strokePipeline.getBindGroupLayout(0),
    entries: [
      { binding: BINDING.uniforms, resource: { buffer: uniforms } },
      { binding: BINDING.clips, resource: { buffer: clips } },
      { binding: BINDING.strokes, resource: { buffer: strokeStorage! } },
      { binding: BINDING.targetPx, resource: { buffer: targetPx } },
    ],
  })

  const prepare = (frame: Frame, width: number, height: number, scale: number, pxW: number, pxH: number) => {
    const quadCount = validCount(frame.quads, frame.count, STRIDE.quad)
    const strokeCount = validCount(frame.strokes, frame.strokeCount, STRIDE.stroke)
    const fbClipCount = validCount(frame.clips, frame.clipCount, STRIDE.clip)
    const [field, pointerFocus] = suppressionTargets(frame)
    const part = scanQuads(frame.quads, quadCount, fbClipCount, field, pointerFocus)
    const strokePart = scanStrokes(frame.strokes, strokeCount, fbClipCount)
    const validQuads = part.baseCount + part.overlayCount
    const validStrokes = strokePart.baseCount + strokePart.overlayCount

    let rebind = false
    if (validQuads > quadCap) {
      while (quadCap < validQuads) quadCap *= 2
      storage.destroy()
      storage = allocate(quadCap * STRIDE.quad, GPUBufferUsage.STORAGE)
      rebind = true
    }
    let clipsGrew = false
    if (fbClipCount > clipCap) {
      while (clipCap < fbClipCount) clipCap *= 2
      clips.destroy()
      clips = allocate(clipCap * STRIDE.clip, GPUBufferUsage.STORAGE)
      rebind = true
      clipsGrew = true
    }
    if (rebind) group = bind()

    let rebindStrokes = false
    if (validStrokes > strokeCap) {
      strokeCap = Math.max(64, strokeCap)
      while (strokeCap < validStrokes) strokeCap *= 2
      strokeStorage?.destroy?.()
      strokeStorage = allocate(strokeCap * STRIDE.stroke, GPUBufferUsage.STORAGE)
      rebindStrokes = true
    }
    if (strokeStorage && (rebindStrokes || clipsGrew)) strokeGroup = bindStrokes()

    uniformF32[0] = width
    uniformF32[1] = height
    uniformF32[2] = scale
    uniformU32[3] = frameIx++ >>> 0
    device.queue.writeBuffer(uniforms, 0, uniformBuf)
    targetPxF32[0] = pxW
    targetPxF32[1] = pxH
    device.queue.writeBuffer(targetPx, 0, targetPxBuf)

    const { baseFirst, ovFirst } = buildLayerOffsets(part)
    const { baseFirst: strokeBaseFirst, ovFirst: strokeOvFirst } = buildLayerOffsets(strokePart)

    if (validQuads > 0) {
      if (part.direct) {
        device.queue.writeBuffer(storage, 0, frame.quads.buffer, frame.quads.byteOffset, validQuads * STRIDE.quad)
      } else {
        const totalBytes = validQuads * STRIDE.quad
        if (staging.byteLength < totalBytes) {
          let cap = Math.max(128 * STRIDE.quad, staging.byteLength)
          while (cap < totalBytes) cap *= 2
          staging = new Uint8Array(cap)
        }
        const data = new DataView(frame.quads.buffer, frame.quads.byteOffset, quadCount * STRIDE.quad)
        const srcBytes = new Uint8Array(frame.quads.buffer, frame.quads.byteOffset, quadCount * STRIDE.quad)
        scatterQuadsByBand(data, quadCount, fbClipCount, field, pointerFocus, part, baseFirst, ovFirst, (slot, srcOff) => {
          staging.set(srcBytes.subarray(srcOff, srcOff + STRIDE.quad), slot * STRIDE.quad)
        })
        device.queue.writeBuffer(storage, 0, staging.buffer, 0, totalBytes)
      }
    }
    if (validStrokes > 0) {
      if (strokePart.direct) {
        device.queue.writeBuffer(strokeStorage!, 0, frame.strokes.buffer, frame.strokes.byteOffset, validStrokes * STRIDE.stroke)
      } else {
        const totalBytes = validStrokes * STRIDE.stroke
        if (strokeStaging.byteLength < totalBytes) {
          let cap = Math.max(64 * STRIDE.stroke, strokeStaging.byteLength)
          while (cap < totalBytes) cap *= 2
          strokeStaging = new Uint8Array(cap)
        }
        const data = new DataView(frame.strokes.buffer, frame.strokes.byteOffset, strokeCount * STRIDE.stroke)
        const srcBytes = new Uint8Array(frame.strokes.buffer, frame.strokes.byteOffset, strokeCount * STRIDE.stroke)
        scatterStrokesByBand(data, strokeCount, fbClipCount, strokePart, strokeBaseFirst, strokeOvFirst, (slot, srcOff) => {
          strokeStaging.set(srcBytes.subarray(srcOff, srcOff + STRIDE.stroke), slot * STRIDE.stroke)
        })
        device.queue.writeBuffer(strokeStorage!, 0, strokeStaging.buffer, 0, totalBytes)
      }
    }
    if (fbClipCount > 0) {
      device.queue.writeBuffer(clips, 0, frame.clips.buffer, frame.clips.byteOffset, fbClipCount * STRIDE.clip)
    }
    return { part, baseFirst, ovFirst, strokePart, strokeBaseFirst, strokeOvFirst }
  }

  let offTex: GPUTexture | null = null, offView: GPUTextureView | null = null, offGroup: GPUBindGroup | null = null, offW = 0, offH = 0
  const retiredTex: GPUTexture[] = []
  const flushRetired = () => {
    while (retiredTex.length) {
      try { retiredTex.pop()!.destroy?.() } catch {}
    }
  }
  const ensureOffscreen = (w: number, h: number) => {
    if (offTex && offW === w && offH === h) return { view: offView, group: offGroup }
    const scoped = typeof device.pushErrorScope === 'function'
      && typeof device.popErrorScope === 'function'
    if (scoped) {
      device.pushErrorScope('out-of-memory')
      device.pushErrorScope('validation')
    }
    let tex: GPUTexture | null = null, view: GPUTextureView | null = null, nextGroup: GPUBindGroup | null = null
    try {
      tex = device.createTexture({
        size: [w, h],
        format: linearFormat,
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
      })
      view = tex.createView()
      nextGroup = device.createBindGroup({
        layout: presentPipeline.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: view }],
      })
    } catch (err) {
      try { tex?.destroy?.() } catch {}
      throw err
    } finally {
      if (scoped) {
        // Evict asynchronously on OOM/validation so a transient failure is not cached forever;
        // draw() is synchronous through queue.submit(), so this never runs mid-encoder.
        const created = tex
        const evict = (err: GPUError | null) => {
          if (!err || !created || offTex !== created) return
          offTex = null
          offView = null
          offGroup = null
          offW = 0
          offH = 0
          try { created.destroy?.() } catch {}
        }
        Promise.resolve(device.popErrorScope()).then(evict, () => {})
        Promise.resolve(device.popErrorScope()).then(evict, () => {})
      }
    }
    if (offTex) retiredTex.push(offTex)
    offTex = tex
    offView = view
    offGroup = nextGroup
    offW = w
    offH = h
    return { view: offView, group: offGroup }
  }

  const encodeLayers = (command: GPUCommandEncoder, dst: GpuTarget | null, layers: GpuLayer[]) => {
    if (!dst) return
    if (!hasLayerDraws(layers)) {
      const clear = command.beginRenderPass({ colorAttachments: [{
        view: dst.view, loadOp: 'clear', clearValue: [0, 0, 0, 0], storeOp: 'store',
      }] })
      clear.end()
      return
    }
    const off = ensureOffscreen(dst.width, dst.height)
    const pass = command.beginRenderPass({ colorAttachments: [{
      view: off.view!, loadOp: 'clear', clearValue: [0, 0, 0, 0], storeOp: 'store',
    }] })
    let activeKind: 'quad' | 'stroke' | null = null
    let pending: { kind: 'quad' | 'stroke'; first: number; count: number } | null = null
    const flush = () => {
      if (!pending) return
      if (activeKind !== pending.kind) {
        pass.setPipeline(pending.kind === 'quad' ? pipeline : strokePipeline)
        pass.setBindGroup(0, pending.kind === 'quad' ? group : strokeGroup)
        activeKind = pending.kind
      }
      pass.draw(6, pending.count, 0, pending.first)
      pending = null
    }
    const queue = (kind: 'quad' | 'stroke', first: number, count: number) => {
      if (pending && pending.kind === kind && pending.first + pending.count === first) {
        pending.count += count
        return
      }
      flush()
      pending = { kind, first, count }
    }
    for (const layer of layers) {
      if (!layer.qTotal && !layer.sTotal) continue
      const max = Math.max(layer.qMax, layer.sMax)
      const lo = layer.loBand ?? 0
      const hi = Math.min(layer.hiBand ?? max, max)
      if (lo > hi) continue
      for (let b = lo; b <= hi; b++) {
        const qn = bandCount(layer.qCounts, layer.qTotal, b)
        if (qn > 0) queue('quad', layer.qFirst ? layer.qFirst[b] : layer.qBase, qn)
        const sn = bandCount(layer.sCounts, layer.sTotal, b)
        if (sn > 0) queue('stroke', layer.sFirst ? layer.sFirst[b] : layer.sBase, sn)
      }
    }
    flush()
    pass.end()
    const present = command.beginRenderPass({ colorAttachments: [{
      view: dst.view, loadOp: 'clear', clearValue: [0, 0, 0, 0], storeOp: 'store',
    }] })
    present.setPipeline(presentPipeline)
    present.setBindGroup(0, off.group)
    present.draw(3)
    present.end()
  }

  const submitLayers = (dst: GpuTarget | null, layers: GpuLayer[]) => {
    if (!dst) return
    try {
      const command = device.createCommandEncoder()
      encodeLayers(command, dst, layers)
      device.queue.submit([command.finish()])
    } finally {
      flushRetired()
    }
  }

  const destroy = () => {
    flushRetired()
    try { offTex?.destroy?.() } catch {}
    offTex = null
    offView = null
    offGroup = null
    offW = 0
    offH = 0
    try { uniforms.destroy?.() } catch {}
    try { storage.destroy?.() } catch {}
    try { clips.destroy?.() } catch {}
    try { targetPx.destroy?.() } catch {}
    try { strokeStorage?.destroy?.() } catch {}
  }
  return { prepare, encodeLayers, submitLayers, flushRetired, destroy }
}

// starts a surface: loads it, runs its frames and hands it the events. one long function, it shares its variables
import { load } from '../render/text.ts'
import { renderer } from '../render/renderer.ts'
import type { Frame, Point, Timer } from '../types.ts'
import { type GameWindow, openWindow } from '../window.ts'
import {
  type MaybeFake, clampI32, el, ev, focus, isFocusVisible, isInputElement, isInteractiveOutside,
  isNavKey, isNodeComposing, isTextTarget, posFinite, setText,
} from './events.ts'
import { frameDigest } from './frame_digest.ts'
import { createAnnouncer, ensureHostStyle, ensureLiveRegions, ensureOverlayCanvases } from './page_parts.ts'
import { type OnUserFocus, semantics } from './semantics.ts'

interface StartOptions { captureScroll?: boolean }
type Announce = ReturnType<typeof createAnnouncer>['announce']
export interface Teardown { (): void; announce?: Announce }

// Browsers wrap `setTimeout` delays past signed 32-bit int max to 1 ms.
export const MAX_TIMEOUT_MS = 2_147_483_647

export function clampTimeoutMs(delayMs: number) {
  if (typeof delayMs !== 'number' || Number.isNaN(delayMs) || delayMs <= 0) return 0
  if (!Number.isFinite(delayMs) || delayMs >= MAX_TIMEOUT_MS) return MAX_TIMEOUT_MS
  return Math.ceil(delayMs)
}

export async function start(opts: StartOptions = {}): Promise<Teardown> {
  // the check below throws when one is missing
  const surface = el('surface')!, access = el('access')!, back = el<HTMLCanvasElement>('back')!, labelsEl = el<HTMLCanvasElement>('labels')!
  const missing = [
    ['#surface', surface],
    ['#access', access],
    ['#back', back],
    ['#labels', labelsEl],
  ].filter(([, node]) => !node).map(([id]) => id)
  if (missing.length) {
    throw Error(`Missing required surface element: ${missing.join(', ')}`)
  }
  const captureScroll = opts?.captureScroll !== undefined
    ? !!opts.captureScroll : surface.dataset.captureScroll === 'true'
  const fixedHeight = surface.dataset.height && surface.dataset.height !== 'auto'
    ? posFinite(Number(surface.dataset.height)) : 0
  if (fixedHeight > 0) surface.style.height = `${fixedHeight}px`
  const ink = labelsEl.getContext('2d')!
  const { overlayBack, overlayLabels, accessOverlay, createdIds: createdOverlayIds } = ensureOverlayCanvases(surface, access)
  const overlayInk = overlayLabels.getContext('2d')
  let releaseHostStyle = () => {}
  let createdLiveIds: string[] = []
  let announcer = createAnnouncer(null, null)
  const removeCreatedOverlays = () => {
    announcer.destroy()
    for (const id of createdOverlayIds) el(id)?.remove()
    for (const id of createdLiveIds) el(id)?.remove()
    releaseHostStyle()
  }
  try {
    releaseHostStyle = ensureHostStyle()
    const live = ensureLiveRegions(surface)
    createdLiveIds = live.createdIds
    announcer = createAnnouncer(live.polite, live.assertive)
  } catch (err) {
    removeCreatedOverlays()
    throw err
  }

  let startupLoss: unknown = null
  let runtimeReady = false
  const onDeviceLost = (err: unknown) => {
    if (!runtimeReady) {
      startupLoss ??= err
      return
    }
    failRuntime(err, true)
  }
  const [wasmRes, renRes] = await Promise.allSettled([
    load('surface.wasm'),
    renderer(back, onDeviceLost, overlayBack),
  ])
  let destroyRenderer = renRes.status === 'fulfilled' ? renRes.value[2] : () => {}
  if (wasmRes.status === 'rejected') { destroyRenderer(); removeCreatedOverlays(); throw wasmRes.reason }
  if (renRes.status === 'rejected') { removeCreatedOverlays(); throw renRes.reason }
  if (startupLoss) { destroyRenderer(); removeCreatedOverlays(); throw startupLoss }
  const bytes = wasmRes.value
  const [kind, draw] = renRes.value
  let width = 0, height = fixedHeight || posFinite(surface.clientHeight) || 134
  let scale = 1, serial = 0, sendSeq = 0, raf = 0, timer: Timer = 0, pointer: number | null = null, pointerCaptured = false
  let detachWindowPointer: (() => void) | null = null, observer: ResizeObserver | null = null, sync: ReturnType<typeof semantics> | null = null, tornDown = false
  let lastInputWasPointer = false, bloodPointerMode = false
  let blurredSinceInput = false, syncKeyModeOnFocus = false
  let lastFrame: Frame | null = null, lastStepNow = 0
  let showShapes = el<HTMLInputElement>('back-toggle')?.checked !== false, showLabels = el<HTMLInputElement>('labels-toggle')?.checked !== false, lastInterleaved = false
  function applyShapesVis() {
    const vis = showShapes ? 'visible' : 'hidden'
    const backEl = el('back')
    if (backEl) backEl.style.visibility = vis
    const ov = el('overlay')
    if (ov) ov.style.visibility = vis
    access.classList.toggle('no-shapes', !showShapes)
    accessOverlay.classList.toggle('no-shapes', !showShapes)
  }
  function applyLabelsVis() {
    const vis = showLabels ? 'visible' : 'hidden'
    const lbl = el('labels')
    if (lbl) lbl.style.visibility = vis
    const ovl = el('overlay-labels')
    if (ovl) ovl.style.visibility = vis
  }
  const cleanups: (() => void)[] = []
  const listen = <E extends Event>(target: EventTarget | null, type: string, fn: (e: E) => void, opts?: AddEventListenerOptions) => {
    if (!target) return
    target.addEventListener(type, fn as EventListener, opts)
    cleanups.push(() => target.removeEventListener(type, fn as EventListener, opts))
  }
  let ui: GameWindow
  try {
    ui = await openWindow(bytes, posFinite(surface.clientWidth), height, matchMedia('(prefers-reduced-motion: reduce)').matches, () => send())
  } catch (err) {
    destroyRenderer()
    removeCreatedOverlays()
    throw err
  }
  if (startupLoss) {
    destroyRenderer()
    removeCreatedOverlays()
    try { ui?.close() } catch {}
    throw startupLoss
  }
  runtimeReady = true

  function clearSchedule() {
    if (raf) { cancelAnimationFrame(raf); raf = 0 }
    if (timer) { clearTimeout(timer); timer = 0 }
  }

  function paint(frame: Frame) {
    lastInterleaved = !!draw(frame, width, height, scale, { baseInk: ink, overlayInk, showShapes, showLabels })
  }

  function releasePointer() {
    if (detachWindowPointer) {
      const detach = detachWindowPointer
      detachWindowPointer = null
      detach()
    }
    if (pointer === null) return
    const id = pointer
    const wasCaptured = pointerCaptured
    pointer = null
    pointerCaptured = false
    if (!wasCaptured || typeof surface.releasePointerCapture !== 'function') return
    try {
      if (typeof surface.hasPointerCapture !== 'function' || surface.hasPointerCapture(id)) {
        surface.releasePointerCapture(id)
      }
    } catch {}
  }

  function teardown() {
    if (tornDown) return
    tornDown = true
    lastFrame = null
    lastInterleaved = false
    releasePointer()
    observer?.disconnect()
    clearSchedule()
    sync?.destroy()
    while (cleanups.length) cleanups.pop()!()
    destroyRenderer()
    while (access.firstChild) access.firstChild.remove()
    while (accessOverlay.firstChild) accessOverlay.firstChild.remove()
    removeCreatedOverlays()
    try { ui?.close() } catch {}
  }

  function failRuntime(err: unknown, forceTeardown = false) {
    lastFrame = null
    lastInterleaved = false
    if (forceTeardown || ui?.dead) teardown()
    else clearSchedule()
    fail(err)
  }

  function send(type = 0, mods = 0, a = 0, b = 0, now = performance.now()): Frame | null {
    const syncFocusKeyMode = syncKeyModeOnFocus
    syncKeyModeOnFocus = false
    if (tornDown || ui.dead) return null
    const mySeq = ++sendSeq
    let frame!: Frame
    lastFrame = null
    lastInterleaved = false
    try {
      let preQuit = false
      if (type === ev.down) {
        bloodPointerMode = true
        blurredSinceInput = false
      } else if (type === ev.key) {
        lastInputWasPointer = false
        bloodPointerMode = false
        blurredSinceInput = false
      } else if (type === ev.access && mods === focus && syncFocusKeyMode && bloodPointerMode
          && (a !== 0 || b !== 0)) {
        // Post-blur keyboard focus (such as address-bar Tab with no keydown) drops JS
        // pointer mode inside onfocus; sync Blood's last_was_pointer before focusing.
        bloodPointerMode = false
        frame = ui.step(now, ev.key, 0, 0, 0)
        preQuit = !!frame.quit
      }
      lastStepNow = now
      if (!preQuit) frame = ui.step(now, type, mods, a, b)
      if (frame.quit) {
        setText('status', 'Closed')
        setText('counter', `${++serial} · closed`)
        teardown()
        return null
      }
      lastFrame = frame
      frame.pointerFocus = lastInputWasPointer
      paint(frame)
      sync!(frame, type === ev.down)
    } catch (err) {
      failRuntime(err, serial === 0)
      return null
    }
    if (tornDown || ui.dead) return null
    if (sendSeq !== mySeq) return lastFrame
    const state = frame.wakeup.kind === 'now' ? 'moving' : frame.wakeup.kind === 'at' ? 'waiting' : 'at rest'
    setText('counter', `${++serial} · ${state}`)
    setText('stats', `${frame.count} shapes · ${frame.runs.length} labels · ${frame.controls.length} HTML controls`)
    clearSchedule()
    if (frame.wakeup.kind === 'now') {
      raf = requestAnimationFrame(() => { raf = 0; send() })
    } else if (frame.wakeup.kind === 'at') {
      const waitMs = clampTimeoutMs(frame.wakeup.deadline - performance.now())
      timer = setTimeout(() => { timer = 0; send() }, waitMs)
    }
    return frame
  }

  function repaintIfInterleaved() {
    if (!lastInterleaved || !lastFrame || tornDown || ui.dead || !(width > 0 && height > 0)) return
    try {
      paint(lastFrame)
    } catch (err) {
      failRuntime(err)
    }
  }

  // Reuses the same timestamp for the preceding `EV.move` and `EV.scroll` so `route_event_tick`
  // never injects a `Tick` between them; an unconsumed scroll leaves `FrameBuffers` untouched.
  function dispatchScroll(movePt: Point | null, sx: number, sy: number) {
    const now = movePt ? performance.now() : lastStepNow
    if (movePt && !send(ev.move, 0, movePt[0], movePt[1], now)) return false
    if (tornDown || ui.dead) return false
    const before = !captureScroll && lastFrame ? frameDigest(lastFrame) : null
    const after = send(ev.scroll, 0, sx, sy, now)
    if (!after) return false
    return captureScroll || (before !== null && frameDigest(after) !== before)
  }

  function resize() {
    if (tornDown || ui.dead) return
    const nextW = posFinite(surface.clientWidth)
    const nextH = fixedHeight || posFinite(surface.clientHeight)
    const rawDpr = typeof devicePixelRatio === 'number' ? posFinite(devicePixelRatio) : 0
    const nextS = Math.min(rawDpr || 1, 3)
    if (!nextW || !nextH || (nextW === width && nextH === height && nextS === scale)) return
    width = nextW
    height = nextH
    scale = nextS
    for (const canvas of surface.querySelectorAll('canvas')) {
      canvas.width = Math.round(width * scale)
      canvas.height = Math.round(height * scale)
    }
    send(ev.resize, 0, Math.round(width * 16), Math.round(height * 16))
  }

  function readPoint(e: MouseEvent): Point | null {
    const box = surface.getBoundingClientRect()
    const bw = posFinite(box?.width)
    const bh = posFinite(box?.height)
    if (!bw || !bh) return null
    const x = Math.round(16 * (e.clientX - box.left) * width / bw)
    const y = Math.round(16 * (e.clientY - box.top) * height / bh)
    return Number.isFinite(x) && Number.isFinite(y) ? [x, y] : null
  }

  function point(type: number, e: MouseEvent) {
    const pt = readPoint(e)
    if (!pt) return false
    send(type, 0, pt[0], pt[1])
    return true
  }

  // floor zero: a finger moving up or down scrolls the list under it, and then presses nothing
  const PAN_START = 8 * 16
  let panFrom: Point | null = null
  let panning = false
  function panTouch(e: PointerEvent) {
    const pt = readPoint(e)
    if (!panFrom || !pt) return false
    const dx = pt[0] - panFrom[0]
    const dy = pt[1] - panFrom[1]
    if (!panning && (Math.abs(dy) < PAN_START || Math.abs(dy) < Math.abs(dx))) return false
    if (dy === 0) return panning
    const moved = dispatchScroll(pt, 0, dy)
    if (moved && !panning) {
      panning = true
      send(ev.cancel)
    }
    if (panning) panFrom = pt
    return panning
  }

  try {
    const hasTabIndex = (typeof surface.getAttribute === 'function'
      ? surface.getAttribute('tabindex')
      : (surface as MaybeFake).attrs?.tabindex) != null
    const addAttrOnce = (node: MaybeFake, name: string, val: string) => {
      const had = (typeof node.getAttribute === 'function' ? node.getAttribute(name) : node.attrs?.[name]) != null
      if (!had && typeof node.setAttribute === 'function') {
        node.setAttribute(name, val)
        cleanups.push(() => node.removeAttribute?.(name))
      }
    }
    if (!hasTabIndex && typeof surface.setAttribute === 'function') {
      surface.setAttribute('tabindex', '-1')
      cleanups.push(() => surface.removeAttribute?.('tabindex'))
    }
    addAttrOnce(back, 'aria-hidden', 'true')
    addAttrOnce(labelsEl, 'aria-hidden', 'true')
    for (const c of [access, accessOverlay]) {
      addAttrOnce(c, 'translate', 'no')
      if (c.classList && !c.classList.contains('notranslate')) {
        c.classList.add('notranslate')
        cleanups.push(() => c.classList.remove('notranslate'))
      }
    }
    const resolveFocusMode: OnUserFocus = (node, input, fromTab, ambiguous = false) => {
      const postBlur = blurredSinceInput
      blurredSinceInput = false
      if (postBlur && lastInputWasPointer
          && (fromTab || (!input && !ambiguous && isFocusVisible(node)))) {
        lastInputWasPointer = false
        syncKeyModeOnFocus = bloodPointerMode
      }
      return { pointerMode: lastInputWasPointer, postBlur }
    }
    sync = semantics(access, accessOverlay, send, (id, op, anchor, caret, text, basis) => {
      if (tornDown || ui.dead) return false
      lastFrame = null
      lastInterleaved = false
      try {
        const ok = ui.edit(performance.now(), id, op, anchor, caret, text, basis)
        send()
        return ok
      } catch (err) {
        failRuntime(err)
        return false
      }
    }, () => lastInputWasPointer, resolveFocusMode)
    setText('status', `Blood / Wasm / ${kind}`)
    setText('renderer', kind === 'WebGPU' ? 'WebGPU uses the shared WGSL shader' : 'Canvas 2D draws the shapes here')
    const onPointerUp = (e: PointerEvent) => {
      if (pointer === null || pointer !== e.pointerId) return
      releasePointer()
      if (panning || !point(ev.up, e)) send(ev.cancel)
      panning = false
    }
    const onPointerCancel = (e: PointerEvent) => {
      if (pointer === null || e.pointerId !== pointer) return
      releasePointer()
      send(ev.cancel)
    }
    // Clear post-blur and pending-Tab state on any pointerdown (including outside #surface)
    // without forwarding external clicks to Blood.
    listen(window, 'pointerdown', () => {
      if (tornDown) return
      blurredSinceInput = false
      sync?.noteTab(false)
    }, { capture: true })
    listen(surface, 'pointerdown', (e: PointerEvent) => {
      if (tornDown) return
      lastInputWasPointer = true
      blurredSinceInput = false
      sync?.noteTab(false)
      access.classList.add('pointer-focus')
      accessOverlay.classList.add('pointer-focus')
      if (pointer !== null || e.button !== 0 || !e.isPrimary) return
      if (isInputElement(e.target)) {
        if (point(ev.down, e)) send(ev.cancel)
        return
      }
      e.preventDefault()
      const pt = readPoint(e)
      if (!pt) return
      let captured = false
      if (typeof surface.setPointerCapture === 'function') {
        try {
          surface.setPointerCapture(e.pointerId)
          captured = true
        } catch {}
      }
      pointer = e.pointerId
      pointerCaptured = captured
      panFrom = e.pointerType === 'touch' ? pt : null
      panning = false
      if (!captured) {
        const capture = { capture: true }
        window.addEventListener('pointerup', onPointerUp, capture)
        window.addEventListener('pointercancel', onPointerCancel, capture)
        detachWindowPointer = () => {
          window.removeEventListener('pointerup', onPointerUp, capture)
          window.removeEventListener('pointercancel', onPointerCancel, capture)
        }
      }
      const frame = send(ev.down, 0, pt[0], pt[1])
      if (frame && !tornDown && !access.contains(e.target as Node) && !accessOverlay.contains(e.target as Node)
          && (!frame.focus || (!access.contains(document.activeElement) && !accessOverlay.contains(document.activeElement)))
          && document.activeElement !== surface) {
        sync?.focusEl(surface, true)
      }
    })
    listen(surface, 'pointermove', (e: PointerEvent) => {
      if (isInputElement(e.target)) return
      if (pointer !== null && e.pointerId === pointer && panTouch(e)) return
      if (e.isPrimary && (pointer === null || e.pointerId === pointer)) point(ev.move, e)
    })
    listen(surface, 'pointerup', onPointerUp)
    listen(surface, 'pointerleave', () => { if (pointer === null) send(ev.move, 0, -16, -16) })
    listen(surface, 'lostpointercapture', onPointerCancel)
    // floor zero: a lost graphics card empties the canvases, so draw the hud again when it is back
    for (const canvas of surface.querySelectorAll('canvas')) listen(canvas, 'contextrestored', () => send())
    listen(surface, 'pointercancel', onPointerCancel)
    listen(surface, 'wheel', (e: WheelEvent) => {
      if (tornDown || ui.dead || e.defaultPrevented || e.ctrlKey || e.metaKey) return
      if (!Number.isFinite(e.deltaX) || !Number.isFinite(e.deltaY)) return
      const mult = e.deltaMode === 1 ? 24 : e.deltaMode === 2 ? (height || 600) : 1
      // EV_SCROLL uses content-motion sign (+a content right, +b content down); DOM wheel is viewport-offset.
      const dx = -e.deltaX * mult
      const dy = -e.deltaY * mult
      if (!Number.isFinite(dx) || !Number.isFinite(dy)) return
      const sx = clampI32(dx * 16)
      const sy = clampI32(dy * 16)
      if ((dx === 0 && dy === 0) || (sx === 0 && sy === 0)) return
      if (dispatchScroll(readPoint(e), sx, sy)) e.preventDefault()
    }, { passive: false })
    const isRootTarget = (node: EventTarget | null) => !node || node === window || node === document
      || (document.body != null && node === document.body)
      || (document.documentElement != null && node === document.documentElement)
    const inSurface = (node: EventTarget | null) => !!node && (surface.contains(node as Node) || access.contains(node as Node) || accessOverlay.contains(node as Node))
    listen(window, 'keydown', (e: KeyboardEvent) => {
      if (tornDown || ui.dead) return
      const noMod = !e.metaKey && !e.ctrlKey && !e.altKey
      const isTab = noMod && !e.isComposing && !e.defaultPrevented && e.key === 'Tab'
        && e.keyCode !== 229 && !isNodeComposing(e.target)
      sync?.noteTab(isTab ? e : false)
      let needKeyModeSync = false
      if (noMod && !e.isComposing && !e.defaultPrevented && (e.key === 'Tab' || (!isTextTarget(e.target) && isNavKey(e.key)))) {
        needKeyModeSync = lastInputWasPointer || bloodPointerMode
        lastInputWasPointer = false
        blurredSinceInput = false
        access.classList.remove('pointer-focus')
        accessOverlay.classList.remove('pointer-focus')
      }
      const syncKeyMode = () => {
        if (needKeyModeSync && !tornDown && !ui.dead) {
          needKeyModeSync = false
          send(ev.key, 0, 0)
        }
      }
      if (e.defaultPrevented || !noMod || e.isComposing) return
      if (isTextTarget(e.target)) { syncKeyMode(); return }
      if (e.key === 'PageDown' || e.key === 'PageUp') {
        syncKeyMode()
        if (e.shiftKey) return
        const active = document.activeElement
        if (active && !isRootTarget(active) && !inSurface(active)) return
        if (!inSurface(e.target) && !(captureScroll && isRootTarget(e.target))) return
        // PageDown scrolls the viewport down -> negative EV_SCROLL content-motion delta.
        const delta = (e.key === 'PageDown' ? -1 : 1) * Math.round((height || 600) * 0.85)
        const sy = clampI32(delta * 16)
        if (sy === 0) return
        if (dispatchScroll([Math.round(width * 8), Math.round(height * 8)], 0, sy)) {
          e.preventDefault()
        }
        return
      }
      if (access.contains(e.target as Node) || accessOverlay.contains(e.target as Node)) { syncKeyMode(); return }
      const active = document.activeElement
      const targetIn = inSurface(e.target)
      const activeIn = inSurface(active)
      const ownsKeys = (targetIn || (captureScroll && isRootTarget(e.target)))
        && (!active || activeIn || (captureScroll && isRootTarget(active)))
        && (targetIn || !isInteractiveOutside(e.target))
        && (!active || activeIn || !isInteractiveOutside(active))
      if (!ownsKeys) { syncKeyMode(); return }
      if (e.key === 'Escape') {
        e.preventDefault()
        if (!e.repeat) send(ev.key, e.shiftKey ? 2 : 0, 27)
        else syncKeyMode()
      } else if (typeof e.key === 'string' && e.key.length === 1) {
        e.preventDefault()
        if (!e.repeat) send(ev.key, e.shiftKey ? 2 : 0, e.key.codePointAt(0)!)
        else syncKeyMode()
      } else {
        syncKeyMode()
      }
    })
    listen(window, 'blur', () => {
      sync?.noteTab(false)
      releasePointer()
      send(ev.cancel)
      blurredSinceInput = true
    })
    observer = new ResizeObserver(resize)
    observer.observe(surface)
    listen(window, 'resize', resize)
    listen(window, 'pagehide', (e: PageTransitionEvent) => {
      if (e.persisted) return
      teardown()
    })
    listen(el('back-toggle'), 'change', e => {
      showShapes = !!(e.target as HTMLInputElement).checked
      applyShapesVis()
      repaintIfInterleaved()
    })
    listen(el('labels-toggle'), 'change', e => {
      showLabels = !!(e.target as HTMLInputElement).checked
      applyLabelsVis()
      repaintIfInterleaved()
    })
    showShapes = el<HTMLInputElement>('back-toggle')?.checked !== false
    showLabels = el<HTMLInputElement>('labels-toggle')?.checked !== false
    listen(el('inspect'), 'change', e => {
      access.classList.toggle('inspect', (e.target as HTMLInputElement).checked)
      accessOverlay.classList.toggle('inspect', (e.target as HTMLInputElement).checked)
    })
    ;(teardown as Teardown).announce = announcer.announce
    if (!showShapes) applyShapesVis()
    if (!showLabels) applyLabelsVis()
    resize()
    return teardown
  } catch (err) {
    teardown()
    throw err
  }
}

export function fail(err: unknown) {
  setText('status', 'Preview unavailable')
  const errEl = el<HTMLDialogElement>('error')
  if (errEl) {
    el('error_detail')!.textContent = (err as Error | null)?.message ?? String(err)
    if (!errEl.open) errEl.showModal()
  }
}

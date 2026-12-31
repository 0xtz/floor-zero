// real page elements for everything Blood draws: focus, clicks, keys and screen readers. one long function, it shares its variables
import { A11Y_FLAG, CTRL_OVERLAY, EDIT_OP, ROLE } from '../abi.ts'
import { type Commit, type EditorParts, bindEditor } from '../editor.ts'
import type { Frame, Timer } from '../types.ts'
import {
  type AccessNode, encoder, ev, focus, isEditableTarget, isFocusVisible, isInputElement, isNavKey,
  isNodeComposing, isTextTarget, keyCode, press,
} from './events.ts'

type Send = (type?: number, mods?: number, a?: number, b?: number, now?: number) => Frame | null
interface FocusMode { pointerMode: boolean; postBlur: boolean }
export type OnUserFocus = (node: AccessNode, input: boolean, fromTab: boolean, ambiguous: boolean) => FocusMode

// The DOM is a keyboard and accessibility surface split between base (`#access`) and overlay
// (`#access-overlay`) containers. Pointer hits are resolved inside Window.input, even when
// controls cross in the middle of a spring.
export function semantics(
  access: HTMLElement, accessOverlay: HTMLElement | null, send: Send, commit: Commit,
  getPointerMode: (() => boolean) | null = null, onUserFocus: OnUserFocus | null = null,
) {
  const containers = accessOverlay ? [access, accessOverlay] : [access]
  const nodes = new Map<bigint, AccessNode>()
  const pendingMoves = new Map<bigint, { host: HTMLElement; idx: number }>()
  const pendingBlurDrops = new Map<HTMLElement, { id: bigint; timer: Timer | null }>()
  const parked = new Set<bigint>()
  let syncing = false, destroyed = false, lastFocus = 0n, syncedFocus = 0n, blurring: HTMLElement | null = null
  let lastSyncOwned = false, hadExternalBlur = false
  let focusVisibleSupported = false, unverifiedPointerFocus: HTMLElement | null = null
  const focusEl = (el: HTMLElement | null, pointerMode = !!(getPointerMode && getPointerMode())) => {
    if (!el || typeof el.focus !== 'function') return
    if (!pointerMode) {
      unverifiedPointerFocus = null
      el.focus({ preventScroll: true })
      return
    }
    const wasActive = typeof document !== 'undefined' && document.activeElement === el
    let probing = !focusVisibleSupported
    try {
      el.focus(focusVisibleSupported
        ? { preventScroll: true, focusVisible: false }
        : {
          preventScroll: true,
          get focusVisible() { if (probing) focusVisibleSupported = true; return false },
        })
    } finally {
      probing = false
    }
    // Browsers without FocusOptions.focusVisible ignore it, and Chromium skips updating
    // :focus-visible when focus() targets the already-active element.
    const stale = !focusVisibleSupported || (wasActive && isFocusVisible(el))
    unverifiedPointerFocus = stale ? el : null
  }
  let pendingTab: KeyboardEvent | null = null, pendingTabTimer: Timer | null = null
  const noteTab = (evOrOn: KeyboardEvent | false) => {
    if (pendingTabTimer !== null && typeof clearTimeout === 'function') {
      clearTimeout(pendingTabTimer)
      pendingTabTimer = null
    }
    pendingTab = (evOrOn && !destroyed) ? evOrOn : null
    // Sequential focus navigation runs as the keydown default action (after microtasks,
    // before the next task), so expire an unconsumed Tab on a 0 ms timer.
    if (pendingTab && typeof setTimeout === 'function') {
      pendingTabTimer = setTimeout(() => {
        pendingTabTimer = null
        pendingTab = null
      }, 0)
    }
  }
  let modalOpen = false, modalReturnId = 0n, modalReturnEl: HTMLElement | null = null
  let prevAccessInert = false, prevAccessAriaHidden: string | null = null
  let prevOverlayRole: string | null = null, prevOverlayAriaModal: string | null = null, prevOverlayTabIndex: string | null = null, prevOverlayAriaLabel: string | null = null
  const restoreModalAttrs = () => {
    if (!modalOpen || !accessOverlay) return
    modalOpen = false
    access.inert = !!prevAccessInert
    if (prevAccessAriaHidden === null) access.removeAttribute?.('aria-hidden')
    else access.setAttribute?.('aria-hidden', prevAccessAriaHidden)
    if (prevOverlayRole === null) accessOverlay.removeAttribute?.('role')
    else accessOverlay.setAttribute?.('role', prevOverlayRole)
    if (prevOverlayAriaModal === null) accessOverlay.removeAttribute?.('aria-modal')
    else accessOverlay.setAttribute?.('aria-modal', prevOverlayAriaModal)
    if (prevOverlayTabIndex === null) accessOverlay.removeAttribute?.('tabindex')
    else accessOverlay.setAttribute?.('tabindex', prevOverlayTabIndex)
    if (prevOverlayAriaLabel === null) accessOverlay.removeAttribute?.('aria-label')
    else accessOverlay.setAttribute?.('aria-label', prevOverlayAriaLabel)
  }
  const action = (kind: number, id: bigint) => send(ev.access, kind, Number(id & 0xffffffffn), Number(id >> 32n))
  const inAccess = (target: EventTarget | null) => !!target && containers.some(c => c.contains(target as Node))
  const setClass = (name: string, on: boolean) => { for (const c of containers) c.classList.toggle(name, on) }
  const parkNode = (b: AccessNode) => {
    b.dataset.offscreen = '1'
    b.style.position = 'fixed'
    b.style.left = '-9999px'
    b.style.top = '-9999px'
    b.style.width = '1px'
    b.style.height = '1px'
    b.style.opacity = '0'
    b.style.pointerEvents = 'none'
    b.style.overflow = 'hidden'
    b.style.transform = ''
  }
  const unparkNode = (b: AccessNode) => {
    delete b.dataset.offscreen
    b.style.position = ''
    b.style.left = ''
    b.style.top = ''
    b.style.width = ''
    b.style.height = ''
    b.style.opacity = ''
    b.style.pointerEvents = ''
    b.style.overflow = ''
  }
  const clearBlurDrop = (b: HTMLElement) => {
    const entry = pendingBlurDrops.get(b)
    if (!entry) return undefined
    pendingBlurDrops.delete(b)
    if (entry.timer !== null && typeof clearTimeout === 'function') clearTimeout(entry.timer)
    return entry.id
  }
  const dropNode = (id: bigint, b: AccessNode) => {
    parked.delete(id)
    pendingMoves.delete(id)
    clearBlurDrop(b)
    if (unverifiedPointerFocus === b) unverifiedPointerFocus = null
    if (nodes.get(id) === b) nodes.delete(id)
    b.remove()
  }
  const scheduleBlurDrop = (id: bigint, b: AccessNode) => {
    if (!inAccess(b)) {
      const shouldClear = !syncing && lastFocus === id && !inAccess(document.activeElement)
      dropNode(id, b)
      if (shouldClear) action(focus, 0n)
      return
    }
    clearBlurDrop(b)
    // Keep `b` attached until `focusout` bubbles to `#access` / `#access-overlay` so an
    // external blur emits `action(focus, 0n)` before detaching; sweep on a macrotask (not a
    // microtask, which browsers run between `blur` and `focusout` while `activeElement` is
    // `body`) if a synthetic `blur` fires without a matching `focusout`.
    const entry: { id: bigint; timer: Timer | null } = { id, timer: null }
    pendingBlurDrops.set(b, entry)
    if (typeof setTimeout === 'function') {
      entry.timer = setTimeout(() => {
        entry.timer = null
        if (destroyed || pendingBlurDrops.get(b) !== entry) return
        pendingBlurDrops.delete(b)
        if (!syncing && parked.has(id) && nodes.get(id) === b && !b.isComposing?.() && document.activeElement !== b) {
          const shouldClear = lastFocus === id && !inAccess(document.activeElement)
          dropNode(id, b)
          if (shouldClear) action(focus, 0n)
        }
      }, 0)
    }
  }
  const dropParked = (id: bigint, b: AccessNode) => {
    if (blurring === b) {
      scheduleBlurDrop(id, b)
      return
    }
    const shouldClear = !syncing && lastFocus === id && !inAccess(document.activeElement)
    dropNode(id, b)
    if (shouldClear) action(focus, 0n)
  }

  function insertPreservingFocus(b: AccessNode, host: HTMLElement, ref: ChildNode | null, pointerMode?: boolean) {
    const wasFocused = document.activeElement === b
    let saved: { start: number; end: number; dir: HTMLInputElement['selectionDirection'] | undefined } | null = null, savedScroll: number | null = null
    if (wasFocused) {
      if (typeof b.setSelectionRange === 'function' && b.selectionStart != null && b.selectionEnd != null) {
        saved = { start: b.selectionStart, end: b.selectionEnd, dir: b.selectionDirection }
      }
      if (typeof b.scrollLeft === 'number') savedScroll = b.scrollLeft
    }
    b.setReparenting?.(true)
    try {
      host.insertBefore(b, ref)
      if (wasFocused) {
        focusEl(b, pointerMode)
        if (saved) b.setSelectionRange!(saved.start, saved.end, saved.dir!)
        if (savedScroll !== null) b.scrollLeft = savedScroll
      }
    } finally {
      b.setReparenting?.(false)
    }
  }

  function flushPendingMove(id: bigint, b: AccessNode) {
    const pending = pendingMoves.get(id)
    if (!pending || destroyed || nodes.get(id) !== b || b.isComposing?.()) return
    pendingMoves.delete(id)
    const { host, idx } = pending
    const ref = host.children[idx] ?? null
    if (b.parentNode === host && (ref === b || b.nextSibling === ref)) return
    const prevSyncing = syncing
    syncing = true
    try {
      insertPreservingFocus(b, host, ref === b ? b.nextSibling : ref)
    } finally {
      syncing = prevSyncing
    }
  }

  function create(id: bigint, input: boolean) {
    const b = document.createElement(input ? 'input' : 'button') as AccessNode
    if (input) {
      b.syncEditor = bindEditor(
        b as unknown as HTMLInputElement & EditorParts,
        id,
        (cid, op, anchor, caret, text, basis) => {
          if (destroyed || nodes.get(id) !== b) return
          return commit(cid, op, anchor, caret, text, basis)
        },
        () => {
          if (destroyed || nodes.get(id) !== b) return
          if (parked.has(id) && !b.isComposing?.() && (document.activeElement !== b || lastFocus !== id)) {
            dropParked(id, b)
            return
          }
          flushPendingMove(id, b)
        },
      )
      const prevBlur = b.onblur
      b.onblur = (e: FocusEvent) => {
        const prevBlurring = blurring
        blurring = b
        try {
          (prevBlur as ((e: FocusEvent) => void) | null)?.(e)
        } finally {
          blurring = prevBlurring
        }
        if (!syncing && parked.has(id) && nodes.get(id) === b && !b.isComposing?.() && !pendingBlurDrops.has(b)) {
          scheduleBlurDrop(id, b)
        }
      }
    } else b.type = 'button'
    b.dataset.id = id.toString(16).padStart(16, '0')
    b.onfocus = () => {
      if (syncing) return
      const fromTab = !!pendingTab
        && !(typeof pendingTab === 'object' && pendingTab.defaultPrevented)
      noteTab(false)
      hadExternalBlur = false
      clearBlurDrop(b)
      for (const pid of [...parked]) {
        if (pid === id) continue
        const pb = nodes.get(pid)
        if (pb && !pb.isComposing?.()) dropNode(pid, pb)
      }
      const preValue = input ? b.value : ''
      const preSelectedAll = input && preValue.length > 0
        && b.selectionStart === 0 && b.selectionEnd === preValue.length
      const ambiguous = !fromTab && unverifiedPointerFocus === b
      if (fromTab || unverifiedPointerFocus !== b) unverifiedPointerFocus = null
      const focusMode = onUserFocus ? onUserFocus(b, input, fromTab, ambiguous) : null
      const pointerMode = focusMode
        ? focusMode.pointerMode
        : !!(getPointerMode && getPointerMode())
      const postBlur = !!(focusMode && focusMode.postBlur)
      setClass('pointer-focus', pointerMode)
      action(focus, id)
      if (input && !destroyed && nodes.get(id) === b && !b.readOnly && !b.isComposing?.()) {
        const end = encoder.encode(b.value).length
        const selectAll = (!pointerMode || postBlur)
          && (fromTab || (preSelectedAll && b.value === preValue))
        commit(id, EDIT_OP.select, selectAll ? 0 : end, end, '', b.syncEditor!.rev())
      }
    }
    if (!input) b.onclick = () => action(press, id)
    nodes.set(id, b)
    return b
  }

  const onFocusOut = (e: FocusEvent) => {
    const target = e.target as AccessNode
    const dropId = target ? clearBlurDrop(target) : undefined
    // Window blur keeps activeElement === target; in-page blur (e.g. clicking a div) moves it.
    const leftTarget = !!e.relatedTarget
      || (typeof document !== 'undefined' && document.activeElement !== target)
    if (!syncing && leftTarget && target === unverifiedPointerFocus) {
      unverifiedPointerFocus = null
    }
    if (!syncing && !inAccess(e.relatedTarget) && e.relatedTarget !== access.parentNode) {
      hadExternalBlur = true
    }
    const emitClear = !syncing && !inAccess(e.relatedTarget) && (dropId === undefined || lastFocus === dropId)
    if (dropId !== undefined && !syncing && parked.has(dropId) && !target.isComposing?.() && nodes.get(dropId) === target) {
      dropNode(dropId, target)
    }
    if (emitClear) action(focus, 0n)
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.metaKey || e.altKey || e.ctrlKey || e.isComposing) {
      noteTab(false)
      return
    }
    const wasPointer = !!(getPointerMode && getPointerMode())
    if (isTextTarget(e.target)) {
      if (isNodeComposing(e.target) || e.keyCode === 229) {
        noteTab(false)
        return
      }
      const forward = inAccess(e.target) && (
        (e.key === 'Escape' && isEditableTarget(e.target)) ||
        (e.key === 'Enter' && isInputElement(e.target))
      )
      if (forward) {
        noteTab(false)
        e.preventDefault()
        setClass('pointer-focus', false)
        if (!e.repeat) send(ev.key, e.shiftKey ? 2 : 0, keyCode(e.key))
        else if (wasPointer) send(ev.key, 0, 0)
        return
      }
      if (e.key === 'Tab') {
        setClass('pointer-focus', false)
        noteTab(e)
        if (wasPointer) send(ev.key, 0, 0)
      } else {
        noteTab(false)
      }
      return
    }
    noteTab(e.key === 'Tab' && e.keyCode !== 229 ? e : false)
    const code = keyCode(e.key)
    if (code || isNavKey(e.key)) setClass('pointer-focus', false)
    if (!code) {
      // Emit zero-key sentinel when switching from pointer to keyboard so Blood clears
      // pointer modality without preventing native Tab/Shift+Tab or arrow navigation.
      if (wasPointer && isNavKey(e.key)) send(ev.key, 0, 0)
      return
    }
    e.preventDefault()
    if (!e.repeat) send(ev.key, e.shiftKey ? 2 : 0, code)
    else if (wasPointer) send(ev.key, 0, 0)
  }
  for (const c of containers) {
    c.addEventListener('focusout', onFocusOut)
    c.onkeydown = onKeyDown
  }

  const sync = (frame: Frame, pointerDown: boolean) => {
    const prevSyncing = syncing
    syncing = true
    let clearedParkedFocus = false
    let restoredFocusId = 0n
    const active = document.activeElement as AccessNode | null
    const prevFocus = lastFocus
    const nextFocus = frame.focus ?? 0n
    const surfaceEl = access.parentNode as HTMLElement | null
    const isSurfaceOwned = (node: Element | null) => !!node && (inAccess(node) || (surfaceEl != null && node === surfaceEl))
    const activeWasOwned = isSurfaceOwned(active)
    const activeWasInBase = !!(active && access.contains(active))
    const activeWasInAccess = inAccess(active)
    const activeComposing = !!(activeWasInAccess && active!.isComposing?.())
    // Capture the active control's ID before control reconciliation drops occluded/removed nodes.
    let activeId = 0n
    if (activeWasInAccess) {
      for (const [id, b] of nodes) {
        if (b === active) { activeId = id; break }
      }
    }
    if (activeWasOwned) hadExternalBlur = false
    try {
      lastFocus = nextFocus
      const pointerFocus = !!(pointerDown || frame.pointerFocus || (getPointerMode && getPointerMode()))
      setClass('blood-focus', !!frame.ring && !pointerFocus)
      if (pointerFocus) setClass('pointer-focus', true)
      else if (getPointerMode || frame.pointerFocus === false || frame.ring || !frame.focus) setClass('pointer-focus', false)
      const live = new Set<bigint>()
      let baseIx = 0, ovIx = 0
      for (const c of frame.controls) {
        live.add(c.id)
        const isOverlay = !!(c.flags & CTRL_OVERLAY)
        const host = (isOverlay && accessOverlay) ? accessOverlay : access
        const idx = host === accessOverlay ? ovIx++ : baseIx++
        const input = c.role === ROLE.textField
        let b: AccessNode | null | undefined = nodes.get(c.id)
        if (b && input !== isInputElement(b)) { dropNode(c.id, b); b = null }
        b ??= create(c.id, input)
        if (parked.delete(c.id)) {
          clearBlurDrop(b)
          unparkNode(b)
        }
        const [x, y, w, h] = c.rect
        b.style.transform = `translate3d(${x}px,${y}px,0)`
        b.style.width = `${w}px`
        b.style.height = `${h}px`
        const disabled = !!(c.flags & A11Y_FLAG.disabled)
        if (b.disabled !== disabled) b.disabled = disabled
        const readOnly = !!(c.flags & A11Y_FLAG.readOnly)
        if (input) {
          if (b.readOnly !== readOnly) b.readOnly = readOnly
          // Match View.field: empty editable fields show their label as hint;
          // read-only fields stay blank. A11yNode carries field_label only.
          const placeholder = readOnly ? '' : (c.name ?? '')
          if (b.placeholder !== placeholder) b.placeholder = placeholder
        }
        if (b.ariaLabel !== c.name) b.ariaLabel = c.name
        if (input) b.syncEditor!(c, frame)
        const isPlainButton = !input && c.role !== ROLE.switch
        if (isPlainButton && (c.flags & A11Y_FLAG.selectable)) b.ariaPressed = String(!!(c.flags & A11Y_FLAG.selected))
        else b.removeAttribute('aria-pressed')
        // Only emit aria-expanded="true" on plain buttons: the 6-bit A11Y_FLAG ABI has no EXPANDABLE
        // bit, and ARIA 1.2 disallows aria-expanded on textbox/switch (and aria-posinset/aria-setsize
        // on button/switch/checkbox/textbox; posInSet/setSize stay decoded for Phase 1 set roles).
        if (isPlainButton && (c.flags & A11Y_FLAG.expanded)) b.setAttribute('aria-expanded', 'true')
        else b.removeAttribute('aria-expanded')
        b.removeAttribute('aria-posinset')
        b.removeAttribute('aria-setsize')
        const isMixedSwitch = c.role === ROLE.switch && c.value === 'mixed'
        if (c.role === ROLE.switch) {
          const wantRole = isMixedSwitch ? 'checkbox' : 'switch'
          const checked = isMixedSwitch ? 'mixed' : String(!!(c.flags & A11Y_FLAG.checked))
          if (b.role !== wantRole) b.role = wantRole
          if (b.ariaChecked !== checked) b.ariaChecked = checked
        } else if (b.role) {
          b.removeAttribute('role')
          b.removeAttribute('aria-checked')
        }
        const desc = !input && c.value && c.value !== c.name && !isMixedSwitch ? c.value : ''
        if (desc) b.setAttribute('aria-description', desc)
        else b.removeAttribute('aria-description')
        const ref = host.children[idx] ?? null
        if (b.parentNode === host && (ref === b || b.nextSibling === ref)) {
          pendingMoves.delete(c.id)
        } else if (b.parentNode && typeof host.moveBefore === 'function' && b.isConnected && host.isConnected && (!b.getRootNode || !host.getRootNode || b.getRootNode() === host.getRootNode())) {
          pendingMoves.delete(c.id)
          b.setReparenting?.(true)
          try {
            host.moveBefore(b, ref === b ? b.nextSibling : ref)
          } finally {
            b.setReparenting?.(false)
          }
        } else if (b.parentNode && b.isComposing?.()) {
          pendingMoves.set(c.id, { host, idx })
        } else {
          pendingMoves.delete(c.id)
          insertPreservingFocus(b, host, ref === b ? b.nextSibling : ref, pointerFocus)
        }
      }
      for (const [id, b] of nodes) {
        if (live.has(id)) continue
        if (isInputElement(b) && frame.focus === id && frame.focusValue === null) {
          if (!b.readOnly) b.readOnly = true
          b.cancelComposition?.(false)
        }
        const composing = !!b.isComposing?.()
        if (isEditableTarget(b) && (composing || (document.activeElement === b && frame.focus === id))) {
          pendingMoves.delete(id)
          if (!parked.has(id)) {
            parked.add(id)
            parkNode(b)
          }
          if (frame.focus === id && frame.focusValue !== undefined && frame.focusValue !== null) {
            if (b.readOnly) b.readOnly = false
            b.syncEditor!({ value: frame.focusValue }, frame)
          }
          continue
        }
        if (parked.has(id) && !composing && frame.focus === id && !inAccess(document.activeElement)) {
          clearedParkedFocus = true
        }
        dropNode(id, b)
      }
      const activeStillComposing = !!(activeWasInAccess && active!.isComposing?.())
      const wantModal = !!(frame.modal && accessOverlay)
      let modalJustOpened = false
      let modalRestoreTarget: HTMLElement | null = null
      let modalRestoreId = 0n
      if (wantModal && !modalOpen) {
        modalOpen = true
        modalJustOpened = true
        prevAccessInert = !!access.inert
        prevAccessAriaHidden = access.getAttribute?.('aria-hidden') ?? null
        prevOverlayRole = accessOverlay!.getAttribute?.('role') ?? null
        prevOverlayAriaModal = accessOverlay!.getAttribute?.('aria-modal') ?? null
        prevOverlayTabIndex = accessOverlay!.getAttribute?.('tabindex') ?? null
        prevOverlayAriaLabel = accessOverlay!.getAttribute?.('aria-label') ?? null
        modalReturnId = 0n
        modalReturnEl = null
        if (active && (activeWasInBase || (surfaceEl != null && active === surfaceEl))) {
          modalReturnEl = active
          modalReturnId = activeId
        } else if (activeWasInAccess) {
          modalReturnEl = surfaceEl ?? null
        }
        access.inert = true
        access.setAttribute?.('aria-hidden', 'true')
        accessOverlay!.setAttribute?.('role', 'dialog')
        accessOverlay!.setAttribute?.('aria-modal', 'true')
        if (prevOverlayAriaLabel === null && accessOverlay!.getAttribute?.('aria-labelledby') == null) {
          accessOverlay!.setAttribute?.('aria-label', 'Dialog')
        }
      } else if (!wantModal && modalOpen) {
        restoreModalAttrs()
        const savedId = modalReturnId
        const savedEl = modalReturnEl
        modalReturnId = 0n
        modalReturnEl = null
        const body = typeof document !== 'undefined' ? document.body : null
        const docEl = typeof document !== 'undefined' ? document.documentElement : null
        const canRestore = !activeStillComposing && (
          activeWasOwned || (lastSyncOwned && !hadExternalBlur && (active == null || active === body || active === docEl))
        )
        if (canRestore && (nextFocus === 0n || nextFocus === savedId)) {
          const byId = savedId !== 0n && !parked.has(savedId) ? nodes.get(savedId) ?? null : null
          let cand = (savedId !== 0n ? byId : savedEl) as AccessNode | null
          if (!cand || cand.dataset?.offscreen === '1' || cand.disabled || cand.isConnected === false || !isSurfaceOwned(cand)) {
            cand = (surfaceEl ?? null) as AccessNode | null
          }
          if (cand && typeof cand.focus === 'function') {
            modalRestoreTarget = cand
            if (byId && cand === byId) modalRestoreId = savedId
          }
        }
      }

      const focusMoved = nextFocus !== prevFocus
      if (focusMoved) syncedFocus = 0n
      const target = nextFocus !== 0n && !parked.has(nextFocus) ? nodes.get(nextFocus) ?? null : null
      const targetUsable = !!(target && !target.disabled && (!modalOpen || !access.contains(target)))
      const effectiveComposing = activeStillComposing && !(modalOpen && activeWasInBase)
      const focusDom = (el: AccessNode | HTMLElement | null) => {
        if (!el || typeof el.focus !== 'function') return
        ;(el as AccessNode).setReparenting?.(true)
        try {
          focusEl(el, pointerFocus)
        } finally {
          ;(el as AccessNode).setReparenting?.(false)
        }
      }
      const focusOverlayFallback = () => {
        if (!accessOverlay) return
        const firstOv = ([...(accessOverlay.children ?? [])] as AccessNode[]).find(ch => !ch.disabled && !ch.dataset?.offscreen && typeof ch.focus === 'function')
        if (firstOv) {
          if (document.activeElement !== firstOv) focusDom(firstOv)
          for (const [id, b] of nodes) {
            if (b === firstOv) { syncedFocus = id; if (nextFocus !== id) restoredFocusId = id; break }
          }
        } else if (typeof accessOverlay.focus === 'function') {
          if (prevOverlayTabIndex === null) accessOverlay.setAttribute?.('tabindex', '-1')
          if (document.activeElement !== accessOverlay) focusDom(accessOverlay)
        } else if (surfaceEl && document.activeElement !== surfaceEl) {
          focusDom(surfaceEl)
        }
      }
      if (pointerDown) {
        if (targetUsable) {
          focusEl(target, true)
          syncedFocus = nextFocus
        } else if (modalJustOpened && activeWasInBase) {
          focusOverlayFallback()
        }
      } else if (!effectiveComposing) {
        if (targetUsable && syncedFocus !== nextFocus && activeWasOwned) {
          if (document.activeElement !== target) focusDom(target)
          syncedFocus = nextFocus
        } else if (targetUsable && document.activeElement === target) {
          syncedFocus = nextFocus
        } else if (modalJustOpened && activeWasOwned && (!accessOverlay!.contains(active) || active!.isConnected === false)) {
          focusOverlayFallback()
        } else if (modalRestoreTarget && document.activeElement !== modalRestoreTarget) {
          focusDom(modalRestoreTarget)
          if (modalRestoreId !== 0n) {
            syncedFocus = modalRestoreId
            if (nextFocus === 0n) restoredFocusId = modalRestoreId
          }
        } else if (focusMoved && nextFocus === 0n && activeWasInAccess) {
          if (modalOpen) focusOverlayFallback()
          else if (surfaceEl && typeof surfaceEl.focus === 'function') focusDom(surfaceEl)
          else active!.blur?.()
        } else if (modalOpen && activeWasOwned && (!accessOverlay!.contains(document.activeElement) || document.activeElement?.isConnected === false)) {
          focusOverlayFallback()
        }
      }
      lastSyncOwned = isSurfaceOwned(document.activeElement)
    } finally {
      syncing = prevSyncing
    }
    if (clearedParkedFocus && !destroyed && !syncing) action(focus, 0n)
    else if (restoredFocusId !== 0n && !destroyed && !syncing) action(focus, restoredFocusId)
  }
  sync.noteTab = noteTab
  sync.focusEl = focusEl
  sync.destroy = () => {
    destroyed = true
    unverifiedPointerFocus = null
    noteTab(false)
    restoreModalAttrs()
    lastSyncOwned = false
    hadExternalBlur = false
    modalReturnId = 0n
    modalReturnEl = null
    for (const c of containers) {
      c.removeEventListener('focusout', onFocusOut)
      c.onkeydown = null
    }
    for (const b of [...pendingBlurDrops.keys()]) clearBlurDrop(b)
    for (const id of [...parked]) nodes.get(id)?.remove()
    parked.clear()
    pendingMoves.clear()
    nodes.clear()
  }
  return sync
}

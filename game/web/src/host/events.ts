// small questions about keys, focus and page elements
import { A11Y_ACT, EV } from '../abi.ts'
import type { EditorParts, EditorSync } from '../editor.ts'

// a control of the hidden HTML copy of the Blood UI. the input parts are only there on a text field
export type AccessNode = HTMLButtonElement & EditorParts & { syncEditor?: EditorSync }
  & Partial<Pick<HTMLInputElement, 'readOnly' | 'placeholder' | 'selectionStart' | 'selectionEnd' | 'selectionDirection' | 'setSelectionRange'>>
// tests without a browser give elements that only have attrs
export type MaybeFake = HTMLElement & { attrs?: Record<string, string | undefined> }

export const encoder = new TextEncoder()

export const ev = { resize: EV.resize, move: EV.move, down: EV.down, up: EV.up, scroll: EV.scroll, key: EV.key, cancel: EV.blur, access: EV.a11yAction }
export const press = A11Y_ACT.press, focus = A11Y_ACT.focus
export const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T | null
export const setText = (id: string, text: string) => { const n = el(id); if (n) n.textContent = text }
export const posFinite = (v: number) => Number.isFinite(v) && v > 0 ? v : 0
export const clampI32 = (v: number) => v > 0x7fffffff ? 0x7fffffff : v < -0x80000000 ? -0x80000000 : (Math.round(v) || 0)
export const isInputElement = (node: EventTarget | null) => !!node && (typeof HTMLInputElement !== 'undefined' ? node instanceof HTMLInputElement : (node as Element).tagName === 'INPUT')
export const isEditableTarget = (node: EventTarget | null) => isInputElement(node) || (!!node && ((node as HTMLElement).tagName === 'TEXTAREA' || !!(node as HTMLElement).isContentEditable))
export const isTextTarget = (node: EventTarget | null) => isEditableTarget(node) || (!!node && (node as Element).tagName === 'SELECT')
export const isNodeComposing = (node: EventTarget | null) => typeof (node as AccessNode | null)?.isComposing === 'function' && !!(node as AccessNode).isComposing!()
export const isFocusVisible = (node: Element) => {
  if (typeof node?.matches !== 'function') return false
  try { return !!node.matches(':focus-visible') } catch { return false }
}
const INTERACTIVE_SELECTOR = 'a,button,summary,details,input,textarea,select,[contenteditable]:not([contenteditable="false"]),[tabindex]:not([tabindex="-1"])'
const INTERACTIVE_TAGS = new Set(['A', 'BUTTON', 'SUMMARY', 'DETAILS', 'INPUT', 'TEXTAREA', 'SELECT'])
export const isInteractiveOutside = (node: EventTarget | null) => {
  for (let cur = node as MaybeFake | null; cur; cur = cur.parentNode as MaybeFake | null) {
    if (typeof cur.closest === 'function') return !!cur.closest(INTERACTIVE_SELECTOR)
    if (INTERACTIVE_TAGS.has(cur.tagName) || cur.isContentEditable) return true
    const ce = cur.attrs?.contenteditable
    if (ce !== undefined && ce !== 'false') return true
    const ti = cur.attrs?.tabindex ?? (typeof cur.tabIndex === 'number' && cur.tabIndex >= 0 ? String(cur.tabIndex) : undefined)
    if (ti !== undefined && ti !== '' && ti !== '-1') return true
  }
  return false
}
export const isNavKey = (key: string) => typeof key === 'string' && (
  key === 'Tab' || key === 'Enter' || key === ' ' ||
  key.startsWith('Arrow') || key === 'Home' || key === 'End' || key === 'PageUp' || key === 'PageDown'
)
export const keyCode = (key: string): number => key === 'Enter' ? 13
  : key === 'Escape' ? 27
  : typeof key === 'string' && key.length === 1 ? key.codePointAt(0)!
  : 0

// Browsers wrap `setTimeout` delays past signed 32-bit int max to 1 ms.
const MAX_TIMEOUT_MS = 2_147_483_647

export function clampTimeoutMs(delayMs: number) {
  if (typeof delayMs !== 'number' || Number.isNaN(delayMs) || delayMs <= 0) return 0
  if (!Number.isFinite(delayMs) || delayMs >= MAX_TIMEOUT_MS) return MAX_TIMEOUT_MS
  return Math.ceil(delayMs)
}

// how far a turn of the wheel scrolls, in 1/16 pixels. null for nothing
export function wheelSteps(e: WheelEvent, height: number): [number, number] | null {
  if (!Number.isFinite(e.deltaX) || !Number.isFinite(e.deltaY)) return null
  const mult = e.deltaMode === 1 ? 24 : e.deltaMode === 2 ? (height || 600) : 1
  // EV_SCROLL uses content-motion sign (+a content right, +b content down); DOM wheel is viewport-offset.
  const dx = -e.deltaX * mult
  const dy = -e.deltaY * mult
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return null
  const sx = clampI32(dx * 16)
  const sy = clampI32(dy * 16)
  if ((dx === 0 && dy === 0) || (sx === 0 && sy === 0)) return null
  return [sx, sy]
}

export const isRootTarget = (node: EventTarget | null) => !node || node === window || node === document
  || (document.body != null && node === document.body)
  || (document.documentElement != null && node === document.documentElement)

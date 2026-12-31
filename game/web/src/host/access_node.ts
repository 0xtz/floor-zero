// what one page element of the game looks like from outside: its place, its words for screen readers, and hiding it
import { A11Y_FLAG, ROLE } from '../abi.ts'
import type { Control, Frame } from '../types.ts'
import type { AccessNode } from './events.ts'

// out of sight, but it keeps the focus
export const parkNode = (b: AccessNode) => {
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

export const unparkNode = (b: AccessNode) => {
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

export function dressNode(b: AccessNode, c: Control, input: boolean, frame: Frame) {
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
}

// remembers attributes, to put them back later. one that was not there is removed again
export function keepAttrs(list: [HTMLElement, string][]) {
  const old = list.map(([node, name]) => ({ node, name, value: node.getAttribute?.(name) ?? null }))
  return {
    was: (node: HTMLElement, name: string) => old.find(one => one.node === node && one.name === name)?.value ?? null,
    restore() {
      for (const { node, name, value } of old) {
        if (value === null) node.removeAttribute?.(name)
        else node.setAttribute?.(name, value)
      }
    },
  }
}

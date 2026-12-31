// the question at the dungeon gate, and the buttons of the window
import { DOOR_AWAY, DOOR_REACH, MAX_PARTY_FIGHTERS } from '../../../../site/src/shared/blood_numbers.ts'
import { CODE_LENGTH, CODE_SIGNS } from '../../../../site/src/shared/party_protocol.ts'
import { ask_rooms, disconnect, enter, forget_room, toggle_ready } from './connection.ts'
import { send } from './messages.ts'
import { render_offers } from './room.ts'
import { net, party } from './state.ts'
import { code_input, dialog, find, heroes_el, message_el, offer_list_el, show_friends, show_login, show_view, status_el } from './window.ts'

export const CODE = new RegExp(`^[${CODE_SIGNS}]{${CODE_LENGTH}}$`)
export const IS_GATE = 3
const LET_IN_MS = 1500

// capture on window and before map/keys.ts: keys stay in the lobby dialog while open
addEventListener('keydown', e => {
  if (!dialog.open) return
  if (e.code === 'Escape' && party.is_picking_helper) {
    e.preventDefault()
    party.is_picking_helper = false
    render_offers(true)
    find('[data-do="open_hire"]')?.focus()
  }
  e.stopImmediatePropagation()
}, { capture: true })

// ---- the buttons

async function copy_link() {
  // with index.html it also works on the dev server
  const link = `${location.origin}/game/index.html?room=${party.room!.code}`
  try {
    await navigator.clipboard.writeText(link)
    status_el.textContent = 'Link copied. Send it to a friend.'
  } catch {
    // some browsers only allow it with https
    status_el.textContent = link
  }
}

const ACTIONS: Record<string, (() => void) | undefined> = {
  alone: () => { dialog.close(); let_in() },
  // a guest hears it before typing anything
  friends: () => net.account.getState() === 'guest' ? show_login('') : show_friends(),
  new: () => { void enter('') },
  copy: () => { void copy_link() },
  open_hire: () => {
    party.is_picking_helper = true
    render_offers((party.room?.seats.length ?? 0) + (party.room?.helpers?.length ?? 0) < MAX_PARTY_FIGHTERS)
    offer_list_el.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
  },
  cancel_hire: () => {
    party.is_picking_helper = false
    render_offers(true)
    find('[data-do="open_hire"]')?.focus()
  },
  ready: () => send({ t: 'ready', on: !party.room!.seats.find(({ seat }) => seat === party.room!.me)!.is_ready }),
  reload: () => location.reload(),
  close: () => dialog.close(),
}
dialog.addEventListener('click', e => {
  const target = e.target as Element
  const hire_btn = target.closest<HTMLButtonElement>('[data-hire-plate]')
  if (hire_btn && !hire_btn.disabled) {
    send({ t: 'helper_add', plate: Number(hire_btn.dataset.hirePlate) })
    party.is_picking_helper = false
    render_offers(true)
    return
  }
  const remove_btn = target.closest<HTMLElement>('[data-remove-plate]')
  if (remove_btn) {
    send({ t: 'helper_remove', plate: Number(remove_btn.dataset.removePlate) })
    return
  }
  ACTIONS[target.closest<HTMLElement>('[data-do]')?.dataset.do!]?.()
})
heroes_el.addEventListener('change', e => send({ t: 'hero', id: (e.target as HTMLInputElement).value }))
code_input.addEventListener('input', () => {
  code_input.removeAttribute('aria-invalid')
  message_el.textContent = ''
})
find('.party_form').addEventListener('submit', e => {
  e.preventDefault()
  const code = code_input.value.trim().toUpperCase()
  code_input.value = code
  if (CODE.test(code)) return void enter(code)
  message_el.textContent = 'A code has 5 letters and numbers, without 0, O, 1, I and L.'
  code_input.setAttribute('aria-invalid', 'true')
  code_input.focus()
})
// for browsers without closedBy
dialog.addEventListener('cancel', e => { if (party.room || net.is_other_tab) e.preventDefault() })
// however it was closed (except when standing in a room in town or fighting in a dungeon), that is leaving
dialog.addEventListener('close', () => {
  if (party.is_playing || party.room) return
  net.attempt++
  disconnect()
  forget_room()
})

// ---- the dungeon gate

// there are always party rooms. only when the site has lost its settings for them nobody is asked at the gate, and he can still play alone
export let has_rooms = false
ask_rooms()
  .then(answer => { has_rooms = answer.has_rooms === true })
  .catch(error => console.warn('party:rooms', error))

export const gate = { is_town: false, x: 0, y: 0, hero_x: 0, hero_y: 0, is_off: false, let_in_until: 0, is_asking: false }
// near the gate a hint shows: X (or a click on it) opens the friends window. walking in is alone
function ask_at_gate(e: KeyboardEvent | PointerEvent) {
  if (!gate.is_asking || dialog.open || (e as KeyboardEvent).repeat) return
  const is_key = e.type === 'keydown' && ((e as KeyboardEvent).code === 'KeyX' || (e as KeyboardEvent).code === 'Enter')
  const is_tap = e.type === 'pointerdown' && (e.target as Element).closest?.('.map_prompt')
  if (!is_key && !is_tap) return
  e.preventDefault()
  e.stopImmediatePropagation()
  if (party.room && !party.is_playing) {
    void toggle_ready()
    return
  }
  is_by_button = false
  ACTIONS.friends?.()
}
for (const type of ['keydown', 'pointerdown'] as const) addEventListener(type, ask_at_gate, { capture: true })
// on a touch screen nobody walks in, blood has a button there (enter_btn)
let is_by_button = false
const find_gate_button = () => [...document.querySelectorAll<HTMLElement>('#access button')]
  .find(button => (button.getAttribute('aria-label') || button.textContent) === 'Dungeon')

function let_in() {
  gate.let_in_until = performance.now() + LET_IN_MS
  if (!is_by_button) return
  find_gate_button()?.click()
  gate.let_in_until = 0
}

function catch_gate_button(e: PointerEvent) {
  if (!has_rooms || dialog.open || !gate.is_town || performance.now() < gate.let_in_until) return
  const button = find_gate_button()
  if (!button) return
  // blood draws the button, the real one lies unseen above it and lets taps through
  const { left, right, top, bottom } = button.getBoundingClientRect()
  const is_hit = (e.target as Element).closest?.('#surface') && e.clientX >= left && e.clientX <= right && e.clientY >= top && e.clientY <= bottom
  if (e.target !== button && !is_hit) return
  e.stopImmediatePropagation()
  if (e.type !== 'click') return
  is_by_button = true
  show_view('gate')
}
for (const type of ['pointerdown', 'click'] as const) addEventListener(type, catch_gate_button, { capture: true })

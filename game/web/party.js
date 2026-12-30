// playing with friends: the choice at the dungeon gate, the room with its code, and walking together.
// the server decides everything (site/src/rooms/lobby.ts), this window shows it and sends what is pressed.
// must be loaded before map.js, so that no key reaches the game while the window is open
import catalog from './art/catalog.js'
import { create_room_view, encode_input, KEY_BITS } from './room_view.js'

const CODE = /^[A-HJKMNP-Z2-9]{5}$/
const PLACES = 4
// what login.tsx sends back when there was no code yet
const NO_CODE = 'new'
// same numbers as DOOR_REACH and DOOR_AWAY in dungeon.blood
const GATE_REACH = 44
const GATE_AWAY = 60
const IS_GATE = 3
// faster than any hero, so the question always comes before blood lets him in
const MAX_SPEED = 0.35
const LET_IN_MS = 1500
const ACCOUNT_WAIT_MS = 15_000
const ANSWER_WAIT_MS = 10_000
const CONNECT_WAIT_MS = 5000
const NO_ROOMS = 'Playing with friends is not possible here right now. Try again later.'

const REFUSALS = {
  code: () => 'No room has this code. Check it with your friend.',
  full: () => 'This room is full. 4 friends are the most.',
  wait: ({ seconds }) => `Too many wrong codes. Try again in ${seconds} seconds.`,
  rooms: () => 'All rooms are taken. Try again in a few minutes.',
  hero: () => 'Could not load your hero. Try again.',
}
const CLOSED = {
  1001: 'The game was updated, so the room is gone. Please make a new one.',
  1011: 'The room stopped. Please make a new one.',
  4000: 'You opened a room in another tab, so you left this one.',
  4001: 'Nobody did anything for a long time. The room is closed.',
}

// fixed text only. whatever comes from the server is put in with textContent
const HTML = `
  <section class="party_panel" data-view="gate">
    <h1 class="party_title">Dungeon gate</h1>
    <p class="party_text">Who goes in?</p>
    <button class="party_button is_primary" type="button" data-do="alone">Alone</button>
    <button class="party_button" type="button" data-do="friends">With friends</button>
  </section>
  <section class="party_panel" data-view="friends">
    <h1 class="party_title">With friends</h1>
    <p class="party_text">2 to 4 friends. One makes a room, the others type its code.</p>
    <button class="party_button is_primary" type="button" data-do="new">New room</button>
    <form class="party_form" novalidate>
      <label for="party_code">Code of a friend's room</label>
      <div class="party_row">
        <input id="party_code" name="code" maxlength="5" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="go" aria-describedby="party_message" />
        <button class="party_button" type="submit">Join</button>
      </div>
    </form>
    <p id="party_message" class="party_message" role="alert"></p>
    <button class="party_button is_quiet" type="button" data-do="close">Back to town</button>
  </section>
  <section class="party_panel" data-view="login">
    <h1 class="party_title">Log in first</h1>
    <p class="party_text">To play with friends your hero needs an account. After that you come right back here.</p>
    <a class="party_button is_primary">Log in</a>
    <button class="party_button is_quiet" type="button" data-do="close">Back to town</button>
  </section>
  <section class="party_panel" data-view="busy">
    <h1 class="party_title">With friends</h1>
    <p class="party_text" role="status"></p>
    <button class="party_button is_quiet" type="button" data-do="close">Back to town</button>
  </section>
  <section class="party_panel is_wide" data-view="room">
    <div class="party_top">
      <h1 class="party_title">Room <span class="party_code"></span></h1>
      <button class="party_button" type="button" data-do="copy">Copy link</button>
    </div>
    <ol class="party_places"></ol>
    <fieldset class="party_heroes">
      <legend>Your hero for this room</legend>
      <div></div>
    </fieldset>
    <p class="party_status" role="status"></p>
    <div class="party_row">
      <button class="party_button is_primary" type="button" data-do="ready">Ready</button>
      <button class="party_button is_quiet" type="button" data-do="close">Leave</button>
    </div>
  </section>
  <section class="party_walk" data-view="walk" tabindex="-1" aria-label="Floor 6 with friends">
    <div></div>
    <div class="party_bar">
      <p>Room <span class="party_code"></span></p>
      <p class="party_hint"></p>
      <button class="party_button" type="button" data-do="close">Leave</button>
    </div>
  </section>`

const wait_ms = ms => new Promise(resolve => { setTimeout(resolve, ms) })

function set_room_in_address(code) {
  const address = new URL(location.href)
  if (code) address.searchParams.set('room', code)
  else address.searchParams.delete('room')
  history.replaceState(history.state, '', address)
}

function show_picture(el, hero) {
  const file = catalog.heroes_map[hero]?.file
  el.style.backgroundImage = file ? `url('./art/${file}')` : ''
}

const dialog = document.createElement('dialog')
dialog.id = 'party'
dialog.className = 'party'
dialog.innerHTML = HTML
document.body.append(dialog)

const find = selector => dialog.querySelector(selector)
const views = [...dialog.querySelectorAll('[data-view]')]
const code_input = find('#party_code')
const message_el = find('.party_message')
const status_el = find('.party_status')
const ready_button = find('[data-do="ready"]')
const copy_button = find('[data-do="copy"]')
const walk_el = find('.party_walk')
const heroes_el = find('.party_heroes > div')

let view = ''
let account = null
let save = () => {}
let socket = null
// the last { t: 'room' } of the server, null outside of a room
let room = null
let heroes = []
let walk = null
// grows with each try to join, so an old one that answers late does nothing
let attempt = 0
let seq = 0
let sent_keys = 0
const held = new Set()
let finger_keys = 0

function show_view(name) {
  if (view === name && dialog.open) return
  view = name
  for (const el of views) el.hidden = el.dataset.view !== name
  dialog.classList.toggle('is_walking', name === 'walk')
  // escape goes back to town, but must not throw anybody out of a room
  dialog.closedBy = name === 'room' || name === 'walk' ? 'none' : 'closerequest'
  if (!dialog.open) dialog.showModal()
  const first = name === 'friends' && code_input.value ? code_input : name === 'walk' ? walk_el : find(`[data-view="${name}"] :is(.is_primary, .is_quiet)`)
  first.focus()
}

function show_friends(text = '') {
  message_el.textContent = text
  code_input.toggleAttribute('aria-invalid', false)
  show_view('friends')
}

function show_busy(text) {
  find('[data-view="busy"] .party_text').textContent = text
  show_view('busy')
}

function show_login(code) {
  // after the hash, which login.tsx reads. the server never sees it
  find('[data-view="login"] a').href = `/login#room=${code || NO_CODE}`
  show_view('login')
}

// ---- the way into a room

// code is empty for a new room
async function enter(code) {
  const mine = ++attempt
  const is_old = () => mine !== attempt
  show_busy('Saving your hero...')
  try {
    const until = performance.now() + ACCOUNT_WAIT_MS
    while (['loading', 'choosing'].includes(account.getState())) {
      // choosing between two heroes may take as long as it wants
      if (account.getState() === 'loading' && performance.now() > until) break
      await wait_ms(100)
      if (is_old()) return
    }
    if (account.getState() === 'guest') return show_login(code)
    // the server reads the hero from the database, so the last save has to be there first
    save()
    const is_saved = await account.sendLastSave()
    if (is_old()) return
    if (account.getState() === 'guest') return show_login(code)
    if (!is_saved) return show_friends('Could not save your hero. Check your connection and try again.')
    show_busy(code ? 'Opening the room...' : 'Making a room...')
    await connect()
    if (is_old()) return
    send(code ? { t: 'join', code } : { t: 'new' })
    await wait_ms(ANSWER_WAIT_MS)
    if (!is_old()) show_friends('The room does not answer. Try again.')
  } catch (error) {
    console.error('party:enter', error)
    if (!is_old()) show_friends(NO_ROOMS)
  }
}

function connect() {
  if (socket?.readyState === WebSocket.OPEN) return
  disconnect()
  return new Promise((resolve, reject) => {
    // the dev server (vite) has no rooms, and leaves the question open for ever
    setTimeout(() => {
      reject(new Error('no answer'))
      if (next.readyState === WebSocket.CONNECTING) next.close()
    }, CONNECT_WAIT_MS)
    const next = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/ws/party`)
    socket = next
    next.binaryType = 'arraybuffer'
    next.onopen = resolve
    next.onmessage = ({ data }) => { if (socket === next) receive(data) }
    next.onclose = ({ code }) => {
      reject(new Error(`closed ${code}`))
      if (socket === next) handle_close(code)
    }
  })
}

function send(message) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(message instanceof ArrayBuffer ? message : JSON.stringify(message))
}

function disconnect() {
  const old = socket
  socket = null
  old?.close()
}

function forget_room() {
  room = null
  walk = null
  held.clear()
  finger_keys = 0
  sent_keys = 0
  set_room_in_address('')
}

function handle_close(code) {
  socket = null
  if (!room) {
    // it may have been waiting for an answer
    if (view === 'busy' && dialog.open) { attempt++; show_friends(CLOSED[code] ?? NO_ROOMS) }
    return
  }
  const old_code = room.code
  forget_room()
  // the room itself is still there when only the connection was lost
  code_input.value = CLOSED[code] ? '' : old_code
  show_friends(CLOSED[code] ?? 'The connection was lost. Press Join to go back in.')
}

// ---- what the server says

function receive(data) {
  if (data instanceof ArrayBuffer) {
    walk?.receive(new Uint8Array(data))
    return
  }
  const message = JSON.parse(data)
  if (message.t === 'hello') heroes = message.heroes
  if (message.t === 'no') {
    attempt++
    show_friends(REFUSALS[message.why]?.(message) ?? 'That did not work. Try again.')
    if (message.why === 'code') {
      code_input.setAttribute('aria-invalid', 'true')
      code_input.focus()
      code_input.select()
    }
  }
  if (message.t === 'room') show_room(message)
}

function show_room(next) {
  if (!room) {
    attempt++
    set_room_in_address(next.code)
    build_heroes()
  }
  room = next
  for (const el of dialog.querySelectorAll('.party_code')) el.textContent = room.code
  if (room.is_walking) return start_walk()

  const me = room.seats.find(({ seat }) => seat === room.me)
  find('.party_places').replaceChildren(...Array.from({ length: PLACES }, (_, i) => build_place(room.seats.find(({ seat }) => seat === i + 1))))
  heroes_el.querySelector(`[value="${me.hero}"]`).checked = true
  ready_button.textContent = me.is_ready ? 'Not ready' : 'Ready'
  ready_button.classList.toggle('is_primary', !me.is_ready)
  const status = room.count > 0 ? `Going in: ${room.count}`
    : room.seats.length < 2 ? 'Send the link or the code to a friend.'
    : me.is_ready ? 'Waiting until all are ready.'
    : 'Press Ready when you are done.'
  status_el.classList.toggle('is_counting', room.count > 0)
  if (status_el.textContent !== status) status_el.textContent = status
  show_view('room')
}

function build_place(player) {
  const make = (tag, name, text) => Object.assign(document.createElement(tag), { className: name, textContent: text })
  const li = make('li', 'party_place', '')
  if (!player) {
    li.classList.add('is_empty')
    li.textContent = 'Free'
    return li
  }
  li.classList.toggle('is_ready', player.is_ready)
  li.classList.toggle('is_me', player.seat === room.me)
  const picture = make('span', 'party_picture', '')
  picture.setAttribute('aria-hidden', 'true')
  show_picture(picture, player.hero)
  const label = heroes.find(({ id }) => id === player.hero)?.label ?? ''
  li.append(
    picture,
    make('bdi', 'party_name', player.name),
    make('span', 'party_label', player.seat === room.me ? `${label} (you)` : label),
    make('span', 'party_numbers', `Level ${player.level} · ${player.floor > 0 ? `Floor ${player.floor}` : 'No floor yet'}`),
    make('span', 'party_ready', player.is_ready ? 'Ready' : 'Not ready'),
  )
  return li
}

function build_heroes() {
  heroes_el.replaceChildren(...heroes.map(({ id, label }) => {
    const el = document.createElement('label')
    el.className = 'party_hero'
    el.title = label
    const input = Object.assign(document.createElement('input'), { type: 'radio', name: 'party_hero', value: id })
    input.setAttribute('aria-label', label)
    const picture = document.createElement('span')
    picture.className = 'party_picture'
    show_picture(picture, id)
    el.append(input, picture)
    return el
  }))
}

// ---- walking together

function start_walk() {
  if (walk) return
  walk = create_room_view({
    viewport_el: walk_el,
    world_el: walk_el.firstElementChild,
    get_look: id => room.seats.find(({ seat }) => seat === id) ?? { hero: 'explorer', name: '' },
  })
  find('.party_hint').textContent = matchMedia('(pointer: coarse)').matches ? 'Hold a finger where you want to go' : 'Walk: WASD or arrows'
  show_view('walk')
  const mine = walk
  requestAnimationFrame(function draw(now) {
    if (walk !== mine) return
    walk.draw(now)
    requestAnimationFrame(draw)
  })
}

// only changes are sent. the server's own ping keeps the connection open, also in a hidden tab
function send_keys() {
  if (!walk) return
  let keys = finger_keys
  for (const code of held) keys |= KEY_BITS[code]
  if (keys === sent_keys) return
  sent_keys = keys
  send(encode_input(keys, ++seq))
}

function point_finger(e) {
  const me = walk?.players.get(walk.my_id)
  if (!me || me.drawn_x === null || !(e.buttons & 1) || e.target.closest('.party_bar')) {
    finger_keys = 0
  } else {
    const feet = me.shadow.getBoundingClientRect()
    const x = e.clientX - (feet.left + feet.width / 2)
    const y = e.clientY - (feet.top + feet.height / 2)
    const far = Math.hypot(x, y)
    // 8 ways, as with the keys
    const bits = (part, less, more) => Math.abs(part) < far * 0.38 ? 0 : part < 0 ? less : more
    finger_keys = far < 24 ? 0 : bits(x, KEY_BITS.ArrowLeft, KEY_BITS.ArrowRight) | bits(y, KEY_BITS.ArrowUp, KEY_BITS.ArrowDown)
  }
  send_keys()
}
for (const type of ['pointerdown', 'pointermove']) walk_el.addEventListener(type, point_finger)
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { finger_keys = 0; send_keys() })

// capture on window and before map.js: the keys stay in this window, also while the code is typed
addEventListener('keydown', e => {
  if (!dialog.open) return
  e.stopImmediatePropagation()
  if (!walk || !KEY_BITS[e.code] || e.ctrlKey || e.metaKey || e.altKey) return
  e.preventDefault()
  held.add(e.code)
  send_keys()
}, { capture: true })
addEventListener('keyup', e => { if (held.delete(e.code)) send_keys() }, { capture: true })
addEventListener('blur', () => { held.clear(); finger_keys = 0; send_keys() })

// ---- the buttons

async function copy_link() {
  // with index.html it also works on the dev server
  const link = `${location.origin}/game/index.html?room=${room.code}`
  try {
    await navigator.clipboard.writeText(link)
    status_el.textContent = 'Link copied. Send it to a friend.'
  } catch {
    // some browsers only allow it with https
    status_el.textContent = link
  }
}

const ACTIONS = {
  alone: () => { dialog.close(); let_in() },
  // a guest hears it before typing anything
  friends: () => account.getState() === 'guest' ? show_login('') : show_friends(),
  new: () => { void enter('') },
  copy: () => { void copy_link() },
  ready: () => send({ t: 'ready', on: !room.seats.find(({ seat }) => seat === room.me).is_ready }),
  close: () => dialog.close(),
}
dialog.addEventListener('click', e => ACTIONS[e.target.closest('[data-do]')?.dataset.do]?.())
heroes_el.addEventListener('change', e => send({ t: 'hero', id: e.target.value }))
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
dialog.addEventListener('cancel', e => { if (room) e.preventDefault() })
// however it was closed, that is leaving
dialog.addEventListener('close', () => {
  attempt++
  disconnect()
  forget_room()
})

// ---- the dungeon gate

// without party rooms (Vercel, the dev server) nobody is asked at the gate
let has_rooms = false
fetch('/api/rooms')
  .then(response => response.json())
  .then(answer => { has_rooms = answer.has_rooms === true })
  .catch(error => console.warn('party:rooms', error))

const gate = { is_town: false, x: 0, y: 0, hero_x: 0, hero_y: 0, is_off: false, let_in_until: 0 }
// on a touch screen nobody walks in, blood has a button there (enter_btn)
let is_by_button = false
const find_gate_button = () => [...document.querySelectorAll('#access button')]
  .find(button => (button.getAttribute('aria-label') || button.textContent) === 'Dungeon')

function let_in() {
  gate.let_in_until = performance.now() + LET_IN_MS
  if (!is_by_button) return
  find_gate_button()?.click()
  gate.let_in_until = 0
}

function catch_gate_button(e) {
  if (!has_rooms || dialog.open || !gate.is_town || performance.now() < gate.let_in_until) return
  const button = find_gate_button()
  if (!button) return
  // blood draws the button, the real one lies unseen above it and lets taps through
  const { left, right, top, bottom } = button.getBoundingClientRect()
  const is_hit = e.target.closest?.('#surface') && e.clientX >= left && e.clientX <= right && e.clientY >= top && e.clientY <= bottom
  if (e.target !== button && !is_hit) return
  e.stopImmediatePropagation()
  if (e.type !== 'click') return
  is_by_button = true
  show_view('gate')
}
for (const type of ['pointerdown', 'click']) addEventListener(type, catch_gate_button, { capture: true })

// account has getState() and sendLastSave(), save() hands it what the game has now
export function create_party(options) {
  ({ account, save } = options)
  const wanted = new URLSearchParams(location.search).get('room')?.toUpperCase()
  if (wanted === NO_CODE.toUpperCase()) {
    set_room_in_address('')
    show_friends()
  } else if (wanted && CODE.test(wanted)) {
    code_input.value = wanted
    // after window.js is ready: a save asks for all of it
    setTimeout(() => { void enter(wanted) })
  }

  return {
    is_open: () => dialog.open,
    // after each tick. the numbers are those of read_surface_tick
    see(state) {
      const [hero_x, hero_y] = state
      Object.assign(gate, { hero_x, hero_y, x: state[7], y: state[8], is_town: state[9] === IS_GATE })
      if (!gate.is_town) { gate.is_off = false; gate.let_in_until = 0 }
      else if (Math.hypot(hero_x - gate.x, hero_y - gate.y) > GATE_AWAY) gate.is_off = true
    },
    // before each tick: gives back where he walks. just before blood would let him in, it asks first
    at_gate(dx, dy, ms) {
      if (!has_rooms || !gate.is_town || !gate.is_off || dialog.open) return [dx, dy]
      const x = gate.x - gate.hero_x
      const y = gate.y - gate.hero_y
      const to_gate = part => Math.abs(part) < 4 ? 0 : Math.sign(part)
      // "Alone": he goes the last steps by himself
      if (performance.now() < gate.let_in_until) return [to_gate(x), to_gate(y)]
      const is_near = Math.hypot(x, y) < GATE_REACH + 4 + ms * MAX_SPEED
      if (!is_near || dx * x + dy * y <= 0) return [dx, dy]
      is_by_button = false
      show_view('gate')
      return [0, 0]
    },
  }
}

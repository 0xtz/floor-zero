import { create_room_view, encode_input, KEY_BITS, MSG_STATE, MSG_WELCOME } from './room_view.ts'

const HEARTBEAT_MS = 1000
const HEROES = ['explorer', 'ember_blade', 'moss_scout', 'lantern_sage']

// all of these are in room_test.html
const status_el = document.getElementById('status')!
const players_count_el = document.getElementById('players_count')!
const ping_el = document.getElementById('ping')!
const max_gap_el = document.getElementById('max_gap')!

// Optional synthetic lag (?lag=150) for local lag checks; 0 in normal use.
const url_params = new URLSearchParams(location.search)
const added_lag_ms = Math.max(0, Number(url_params.get('lag')) || 0)

let my_id = 0
let status_text = 'Connecting...'
let held_keys = 0
let seq = 0
let last_acked_seq = 0
let ping_ms: number | null = null
let last_msg_at = 0
let max_gap_ms = 0

const sent_at = new Map<number, number>()
const view = create_room_view({
  viewport_el: document.getElementById('viewport')!,
  world_el: document.getElementById('world')!,
  get_look: id => ({ hero: HEROES[(id - 1) % HEROES.length], name: id === my_id ? `P${id} (you)` : `P${id}` }),
})
const held_codes = new Set<string>()

function set_status(text: string, is_error = false) {
  status_text = text
  status_el.textContent = text
  status_el.classList.toggle('is_error', is_error)
}

function handle_server_bytes(bytes: Uint8Array) {
  const type = view.receive(bytes)
  if (type === MSG_WELCOME) {
    my_id = view.my_id
    set_status(`Connected · Player ${my_id}`)
  }
  if (type !== MSG_STATE) return

  const now = performance.now()
  if (last_msg_at > 0) max_gap_ms = Math.max(max_gap_ms, now - last_msg_at)
  last_msg_at = now

  const last_seq = view.players.get(my_id)?.last_seq ?? 0
  if (last_seq > last_acked_seq) {
    const sent = sent_at.get(last_seq)
    if (sent !== undefined) ping_ms = Math.max(0, now - sent)
    last_acked_seq = last_seq
    for (const k of sent_at.keys()) {
      if (k <= last_acked_seq) sent_at.delete(k)
    }
  }

  players_count_el.textContent = `${view.players.size} / 4`
  if (ping_ms !== null) ping_el.textContent = `${Math.round(ping_ms)} ms`
  if (max_gap_ms > 0) max_gap_el.textContent = `${Math.round(max_gap_ms)} ms`
}

function draw_frame(now: number) {
  requestAnimationFrame(draw_frame)
  view.draw(now)
}

const ws_proto = location.protocol === 'https:' ? 'wss:' : 'ws:'
const socket = new WebSocket(`${ws_proto}//${location.host}/ws/room-test`)
socket.binaryType = 'arraybuffer'

function send_input() {
  if (socket.readyState !== WebSocket.OPEN) return
  seq = (seq + 1) >>> 0
  if (seq === 0) seq = 1
  sent_at.set(seq, performance.now())
  if (sent_at.size > 64) {
    const oldest = sent_at.keys().next().value
    if (oldest !== undefined) sent_at.delete(oldest)
  }
  const payload = encode_input(held_keys, seq)
  if (added_lag_ms > 0) {
    setTimeout(() => {
      if (socket.readyState === WebSocket.OPEN) socket.send(payload)
    }, Math.round(added_lag_ms / 2))
  } else {
    socket.send(payload)
  }
}

function recompute_keys() {
  let next = 0
  for (const code of held_codes) {
    next |= KEY_BITS[code] ?? 0
  }
  if (next !== held_keys) {
    held_keys = next
    send_input()
  }
}

socket.addEventListener('open', () => {
  send_input()
})

socket.addEventListener('message', event => {
  if (!(event.data instanceof ArrayBuffer)) return
  const bytes = new Uint8Array(event.data)
  if (added_lag_ms > 0) {
    const copy = bytes.slice()
    setTimeout(() => handle_server_bytes(copy), Math.round(added_lag_ms / 2))
  } else {
    handle_server_bytes(bytes)
  }
})

socket.addEventListener('close', event => {
  if (event.code === 1013) {
    set_status('Room is full (max 3)', true)
  } else if (my_id === 0) {
    set_status('Could not join room', true)
  } else {
    set_status('Disconnected', true)
  }
})

socket.addEventListener('error', () => {
  set_status('Connection error', true)
})

const heartbeat_timer = setInterval(() => {
  if (socket.readyState === WebSocket.OPEN) {
    send_input()
  }
}, HEARTBEAT_MS)

addEventListener('beforeunload', () => {
  clearInterval(heartbeat_timer)
  socket.close()
})

addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  if (!(e.code in KEY_BITS)) return
  e.preventDefault()
  held_codes.add(e.code)
  recompute_keys()
})

addEventListener('keyup', e => {
  if (!(e.code in KEY_BITS)) return
  held_codes.delete(e.code)
  recompute_keys()
})

addEventListener('blur', () => {
  if (held_codes.size === 0) return
  held_codes.clear()
  recompute_keys()
})

// Read-only state for automated browser checks.
;(window as Window & { __room_test?: object }).__room_test = {
  get my_id() {
    return my_id
  },
  get status() {
    return status_text
  },
  get ping_ms() {
    return ping_ms
  },
  get max_gap_ms() {
    return max_gap_ms
  },
  get max_remote_step_px() {
    return view.max_remote_step_px
  },
  reset_metrics() {
    max_gap_ms = 0
    view.max_remote_step_px = 0
  },
  get players() {
    return [...view.players.values()].map(p => ({
      id: p.id,
      x: p.drawn_x,
      y: p.drawn_y,
      server_x: p.latest?.x ?? 0,
      server_y: p.latest?.y ?? 0,
      facing: p.latest?.facing ?? 0,
    }))
  },
}

requestAnimationFrame(draw_frame)

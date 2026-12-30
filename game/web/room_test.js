import catalog from './art/catalog.js'

// Wire constants matching site/src/rooms/room.ts (raw binary, little-endian).
const MSG_WELCOME = 0
const MSG_INPUT = 1
const MSG_STATE = 2

const KEY_LEFT = 1
const KEY_RIGHT = 2
const KEY_UP = 4
const KEY_DOWN = 8

const HEARTBEAT_MS = 1000
const INTERP_DELAY_MS = 100
const SNAP_DISTANCE_PX = 300
const HISTORY_LIMIT = 40

// Floor 6 map dimensions (42 x 28 tiles of 48 px)
const WORLD_WIDTH = 2016
const WORLD_HEIGHT = 1344
const HERO_PX = 64
const WALK_POSE_PX = 15
const ROW = [0, 1, 2, 2] // down, up, right, left (flipped right)
const FACE_LEFT = 3

const HERO_SKINS = [
  { name: 'explorer', tall: 47 },
  { name: 'ember_blade', tall: 53 },
  { name: 'moss_scout', tall: 47 },
  { name: 'lantern_sage', tall: 56 },
]

const KEY_BITS = {
  ArrowLeft: KEY_LEFT,
  KeyA: KEY_LEFT,
  ArrowRight: KEY_RIGHT,
  KeyD: KEY_RIGHT,
  ArrowUp: KEY_UP,
  KeyW: KEY_UP,
  ArrowDown: KEY_DOWN,
  KeyS: KEY_DOWN,
}

const viewport_el = document.getElementById('viewport')
const world_el = document.getElementById('world')
const status_el = document.getElementById('status')
const players_count_el = document.getElementById('players_count')
const ping_el = document.getElementById('ping')
const max_gap_el = document.getElementById('max_gap')

// Optional synthetic lag (?lag=150) for local lag checks; 0 in normal use.
const url_params = new URLSearchParams(location.search)
const added_lag_ms = Math.max(0, Number(url_params.get('lag')) || 0)

let my_id = 0
let status_text = 'Connecting...'
let held_keys = 0
let seq = 0
let last_acked_seq = 0
let ping_ms = null
let last_msg_at = 0
let max_gap_ms = 0
let max_remote_step_px = 0

const sent_at = new Map()
const players = new Map() // id -> { id, latest, history, el, shadow, tag, sheet, scale, last_x, last_y, walked_px, drawn_x, drawn_y }
const held_codes = new Set()

function set_status(text, is_error = false) {
  status_text = text
  status_el.textContent = text
  status_el.classList.toggle('is_error', is_error)
}

function encode_input(keys, counter) {
  const buf = new Uint8Array(8)
  const view = new DataView(buf.buffer)
  view.setUint8(0, MSG_INPUT)
  view.setUint8(1, keys & 0xff)
  view.setUint16(2, 0, true)
  view.setUint32(4, counter >>> 0, true)
  return buf
}

function create_player_view(id) {
  const skin = HERO_SKINS[(id - 1) % HERO_SKINS.length]
  const sheet = catalog.heroes_map[skin.name]
  const scale = HERO_PX / skin.tall
  const cell = sheet.cell * scale

  const shadow = document.createElement('div')
  shadow.className = 'hero_shadow'
  world_el.append(shadow)

  const el = document.createElement('div')
  el.className = 'hero_sprite'
  Object.assign(el.style, {
    width: `${cell}px`,
    height: `${cell}px`,
    backgroundImage: `url('./art/${sheet.file}')`,
    backgroundSize: `${4 * cell}px auto`,
  })
  world_el.append(el)

  const tag = document.createElement('div')
  tag.className = `hero_tag${id === my_id ? ' is_me' : ''}`
  tag.textContent = id === my_id ? `P${id} (you)` : `P${id}`
  world_el.append(tag)

  return {
    id,
    latest: null,
    history: [],
    el,
    shadow,
    tag,
    sheet,
    scale,
    last_x: null,
    last_y: null,
    walked_px: 0,
    drawn_x: 0,
    drawn_y: 0,
  }
}

function remove_player_view(player) {
  player.el.remove()
  player.shadow.remove()
  player.tag.remove()
}

function handle_server_bytes(bytes) {
  if (bytes.byteLength < 2) return
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const type = view.getUint8(0)

  if (type === MSG_WELCOME) {
    my_id = view.getUint8(1)
    set_status(`Connected · Player ${my_id}`)
    for (const p of players.values()) {
      p.tag.className = `hero_tag${p.id === my_id ? ' is_me' : ''}`
      p.tag.textContent = p.id === my_id ? `P${p.id} (you)` : `P${p.id}`
    }
    return
  }

  if (type !== MSG_STATE || bytes.byteLength < 4) return
  const count = view.getUint8(1)
  if (bytes.byteLength !== 4 + count * 16) return

  const now = performance.now()
  if (last_msg_at > 0) {
    const gap = now - last_msg_at
    if (gap > max_gap_ms) max_gap_ms = gap
  }
  last_msg_at = now

  const seen_ids = new Set()
  for (let i = 0; i < count; i += 1) {
    const off = 4 + i * 16
    const id = view.getUint8(off)
    const facing = view.getUint8(off + 1)
    const x = view.getFloat32(off + 4, true)
    const y = view.getFloat32(off + 8, true)
    const last_seq = view.getUint32(off + 12, true)
    seen_ids.add(id)

    let player = players.get(id)
    if (!player) {
      player = create_player_view(id)
      players.set(id, player)
    }

    const sample = { t: now, x, y, facing }
    player.latest = sample
    player.history.push(sample)
    if (player.history.length > HISTORY_LIMIT) {
      player.history.splice(0, player.history.length - HISTORY_LIMIT)
    }

    if (id === my_id && last_seq > last_acked_seq) {
      const sent = sent_at.get(last_seq)
      if (sent !== undefined) {
        ping_ms = Math.max(0, now - sent)
      }
      last_acked_seq = last_seq
      for (const k of sent_at.keys()) {
        if (k <= last_acked_seq) sent_at.delete(k)
      }
    }
  }

  for (const [id, player] of [...players.entries()]) {
    if (!seen_ids.has(id)) {
      remove_player_view(player)
      players.delete(id)
    }
  }

  players_count_el.textContent = `${players.size} / 4`
  if (ping_ms !== null) ping_el.textContent = `${Math.round(ping_ms)} ms`
  if (max_gap_ms > 0) max_gap_el.textContent = `${Math.round(max_gap_ms)} ms`
}

// Interpolate remote players 100 ms behind live snapshots.
function sample_remote(player, now) {
  const hist = player.history
  if (hist.length === 0) return null
  if (hist.length === 1) return hist[0]

  const render_time = now - INTERP_DELAY_MS
  if (render_time <= hist[0].t) return hist[0]
  const last = hist[hist.length - 1]
  if (render_time >= last.t) return last

  for (let i = hist.length - 1; i > 0; i -= 1) {
    const a = hist[i - 1]
    const b = hist[i]
    if (a.t <= render_time && render_time <= b.t) {
      const dist = Math.hypot(b.x - a.x, b.y - a.y)
      if (dist > SNAP_DISTANCE_PX || b.t === a.t) {
        return b
      }
      const alpha = (render_time - a.t) / (b.t - a.t)
      return {
        x: a.x + (b.x - a.x) * alpha,
        y: a.y + (b.y - a.y) * alpha,
        facing: b.facing,
      }
    }
  }
  return last
}

function camera(at, view, room) {
  return room <= view
    ? Math.round((room - view) / 2)
    : Math.round(Math.min(Math.max(at - view / 2, 0), room - view))
}

function draw_frame(now) {
  requestAnimationFrame(draw_frame)

  let cam_target_x = WORLD_WIDTH / 2
  let cam_target_y = 840

  for (const player of players.values()) {
    // Own hero: drawn directly as the server says so lag is visible on purpose.
    // Other heroes: drawn 100 ms late, interpolated between two known snapshots.
    const pos = player.id === my_id ? player.latest : sample_remote(player, now)
    if (!pos) continue

    const prev_x = player.last_x
    const prev_y = player.last_y
    const moved = prev_x === null ? 0 : Math.hypot(pos.x - prev_x, pos.y - prev_y)

    if (player.id !== my_id && prev_x !== null && moved < SNAP_DISTANCE_PX && moved > max_remote_step_px) {
      max_remote_step_px = moved
    }

    player.walked_px = moved > 0.25 && moved < SNAP_DISTANCE_PX ? player.walked_px + moved : 0
    player.last_x = pos.x
    player.last_y = pos.y
    player.drawn_x = pos.x
    player.drawn_y = pos.y

    if (player.id === my_id) {
      cam_target_x = pos.x
      cam_target_y = pos.y
    }

    const x = Math.round(pos.x)
    const y = Math.round(pos.y)
    const cell = player.sheet.cell * player.scale
    const feet = (player.sheet.feet / player.sheet.cell) * cell
    const pose = player.walked_px > 0 ? (Math.floor(player.walked_px / WALK_POSE_PX) + 1) % 4 : 0
    const row = ROW[pos.facing] ?? 0

    player.shadow.style.transform = `translate(${x}px, ${y}px) scale(0.68)`
    player.shadow.style.zIndex = String(Math.max(1, y - 1))

    player.el.style.backgroundPosition = `${-pose * cell}px ${-row * cell}px`
    player.el.style.transform = `translate(${x - cell / 2}px, ${y - feet}px) scaleX(${pos.facing === FACE_LEFT ? -1 : 1})`
    player.el.style.zIndex = String(y)

    player.tag.style.transform = `translate(${x}px, ${y - HERO_PX - 6}px) translate(-50%, -100%)`
    player.tag.style.zIndex = String(y + 1)
  }

  const zoom = Math.max(viewport_el.clientWidth / 1920, viewport_el.clientHeight / 1344, 0.96)
  const cam_x = camera(cam_target_x, viewport_el.clientWidth / zoom, WORLD_WIDTH)
  const cam_y = camera(cam_target_y, viewport_el.clientHeight / zoom, WORLD_HEIGHT)
  world_el.style.transform = `scale(${zoom}) translate(${-cam_x}px, ${-cam_y}px)`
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
    set_status('Room is full (max 4)', true)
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
window.__room_test = {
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
    return max_remote_step_px
  },
  reset_metrics() {
    max_gap_ms = 0
    max_remote_step_px = 0
  },
  get players() {
    return [...players.values()].map(p => ({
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

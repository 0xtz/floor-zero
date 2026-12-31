// draws the players who walk together on floor 6, from the numbers of site/src/rooms/room.ts.
// used by party.ts and room_test.ts, the styles are in party.css
import catalog from '../art/catalog.js'
import { get_zoom } from './zoom.ts'

export const MSG_WELCOME = 0
export const MSG_STATE = 2
const MSG_INPUT = 1

const KEY_LEFT = 1
const KEY_RIGHT = 2
const KEY_UP = 4
const KEY_DOWN = 8
export const KEY_BITS: Record<string, number | undefined> = {
  ArrowLeft: KEY_LEFT, KeyA: KEY_LEFT,
  ArrowRight: KEY_RIGHT, KeyD: KEY_RIGHT,
  ArrowUp: KEY_UP, KeyW: KEY_UP,
  ArrowDown: KEY_DOWN, KeyS: KEY_DOWN,
}

const INTERP_DELAY_MS = 100
const SNAP_DISTANCE_PX = 300
const HISTORY_LIMIT = 40
// floor 6: 42 x 28 tiles of 48 px, see .room_world in party.css
const WORLD_WIDTH = 2016
const WORLD_HEIGHT = 1344
const WALK_POSE_PX = 15
const ROW = [0, 1, 2, 2] // down, up, right, left (right, flipped)
const FACE_LEFT = 3
const HERO_PX = 64
// same as in map.ts. 020 draws the party there, then this goes away
const HERO_TALL: Record<string, number> = { explorer: 47, moss_scout: 47, iron_delver: 50, ember_blade: 53, lantern_sage: 56, rose_blade: 50, dawn_patron: 44, pack_scout: 55, spark_runner: 46, forge_smith: 47, dusk_blade: 46, gold_fox: 45, wind_rapier: 45, gold_captain: 50, green_archmage: 43, axe_bulwark: 53, twin_blades: 43, giant_sword: 44 }

interface Place { x: number; y: number; facing: number }
interface Sample extends Place { t: number }
interface Player {
  id: number
  latest: Sample | null
  last_seq: number
  history: Sample[]
  el: HTMLElement
  shadow: HTMLElement
  tag: HTMLElement
  cell: number
  feet: number
  walked_px: number
  drawn_x: number | null
  drawn_y: number | null
}
interface RoomViewOptions {
  viewport_el: HTMLElement
  world_el: HTMLElement
  get_look: (id: number) => { hero: string; name: string }
}

export function encode_input(keys: number, seq: number) {
  const view = new DataView(new ArrayBuffer(8))
  view.setUint8(0, MSG_INPUT)
  view.setUint8(1, keys)
  view.setUint32(4, seq, true)
  return view.buffer
}

const make = (parent: HTMLElement, name: string) => {
  const el = document.createElement('div')
  el.className = name
  parent.append(el)
  return el
}

// others are drawn 100 ms late, between two known places
function sample_late(history: Sample[], now: number): Place {
  const late = now - INTERP_DELAY_MS
  const last = history.at(-1)!
  if (late <= history[0].t) return history[0]
  if (late >= last.t) return last
  const i = history.findLastIndex(sample => sample.t <= late)
  const a = history[i]
  const b = history[i + 1]
  if (b.t === a.t || Math.hypot(b.x - a.x, b.y - a.y) > SNAP_DISTANCE_PX) return b
  const part = (late - a.t) / (b.t - a.t)
  return { x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part, facing: b.facing }
}

const camera = (at: number, view: number, room: number) => room <= view
  ? Math.round((room - view) / 2)
  : Math.round(Math.min(Math.max(at - view / 2, 0), room - view))

// get_look(id) = { hero, name } of a player
export function create_room_view({ viewport_el, world_el, get_look }: RoomViewOptions) {
  world_el.className = 'room_world'
  world_el.replaceChildren()
  make(world_el, 'room_fire_glow')
  make(world_el, 'room_fire')
  make(world_el, 'room_arch')
  const players = new Map<number, Player>()

  function add_player(id: number): Player {
    const { hero, name } = get_look(id)
    const sheet = catalog.heroes_map[hero]!
    const scale = HERO_PX / HERO_TALL[hero]
    const cell = sheet.cell * scale
    const shadow = make(world_el, 'room_shadow')
    const el = make(world_el, 'room_hero')
    Object.assign(el.style, {
      width: `${cell}px`,
      height: `${cell}px`,
      backgroundImage: `url('./art/${sheet.file}')`,
      backgroundSize: `${4 * cell}px auto`,
    })
    const tag = make(world_el, `room_tag${id === view.my_id ? ' is_me' : ''}`)
    tag.textContent = name
    return { id, latest: null, last_seq: 0, history: [], el, shadow, tag, cell, feet: sheet.feet * scale, walked_px: 0, drawn_x: null, drawn_y: null }
  }

  function remove_player(player: Player) {
    player.el.remove()
    player.shadow.remove()
    player.tag.remove()
    players.delete(player.id)
  }

  function read_state(bytes: Uint8Array, data: DataView) {
    const now = performance.now()
    const count = data.getUint8(1)
    if (bytes.byteLength !== 4 + count * 16) return
    const seen = new Set<number>()
    for (let at = 4; at < bytes.byteLength; at += 16) {
      const id = data.getUint8(at)
      seen.add(id)
      if (!players.has(id)) players.set(id, add_player(id))
      const player = players.get(id)!
      player.latest = { t: now, facing: data.getUint8(at + 1), x: data.getFloat32(at + 4, true), y: data.getFloat32(at + 8, true) }
      player.last_seq = data.getUint32(at + 12, true)
      player.history.push(player.latest)
      if (player.history.length > HISTORY_LIMIT) player.history.shift()
    }
    for (const player of [...players.values()]) if (!seen.has(player.id)) remove_player(player)
  }

  function draw_player(player: Player, now: number) {
    // my own hero is drawn as the server says, on purpose: 020 hides the lag
    const { x: exact_x, y: exact_y, facing } = player.id === view.my_id ? player.latest! : sample_late(player.history, now)
    const moved = player.drawn_x === null ? 0 : Math.hypot(exact_x - player.drawn_x, exact_y - player.drawn_y!)
    if (player.id !== view.my_id && moved < SNAP_DISTANCE_PX) view.max_remote_step_px = Math.max(view.max_remote_step_px, moved)
    player.walked_px = moved > 0.25 && moved < SNAP_DISTANCE_PX ? player.walked_px + moved : 0
    player.drawn_x = exact_x
    player.drawn_y = exact_y

    const x = Math.round(exact_x)
    const y = Math.round(exact_y)
    const pose = player.walked_px > 0 ? (Math.floor(player.walked_px / WALK_POSE_PX) + 1) % 4 : 0
    player.shadow.style.transform = `translate(${x}px, ${y}px) scale(0.68)`
    player.shadow.style.zIndex = String(Math.max(1, y - 1))
    player.el.style.backgroundPosition = `${-pose * player.cell}px ${-(ROW[facing] ?? 0) * player.cell}px`
    player.el.style.transform = `translate(${x - player.cell / 2}px, ${y - player.feet}px) scaleX(${facing === FACE_LEFT ? -1 : 1})`
    player.el.style.zIndex = String(y)
    player.tag.style.transform = `translate(${x}px, ${y - HERO_PX - 6}px) translate(-50%, -100%)`
    player.tag.style.zIndex = String(y + 1)
  }

  const view = {
    my_id: 0,
    players,
    // for the lag checks of the test page
    max_remote_step_px: 0,
    // takes one message of the server and gives back its type
    receive(bytes: Uint8Array) {
      if (bytes.byteLength < 2) return null
      const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
      const type = data.getUint8(0)
      if (type === MSG_WELCOME) {
        view.my_id = data.getUint8(1)
        for (const player of [...players.values()]) remove_player(player)
      }
      if (type === MSG_STATE && bytes.byteLength >= 4) read_state(bytes, data)
      return type
    },
    draw(now: number) {
      for (const player of players.values()) draw_player(player, now)
      const me = players.get(view.my_id)
      const zoom = Math.max(viewport_el.clientWidth / 1920, viewport_el.clientHeight / WORLD_HEIGHT, 0.96) * (get_zoom() / 100)
      const cam_x = camera(me?.drawn_x ?? WORLD_WIDTH / 2, viewport_el.clientWidth / zoom, WORLD_WIDTH)
      const cam_y = camera(me?.drawn_y ?? 840, viewport_el.clientHeight / zoom, WORLD_HEIGHT)
      world_el.style.transform = `scale(${zoom}) translate(${-cam_x}px, ${-cam_y}px)`
    },
  }
  return view
}

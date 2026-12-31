// Up to 3 players walk on floor 6 (safe floor): the test page of 017 and the party rooms of lobby.ts.
// One compiled surface.wasm module is shared; each player owns one instance.

// Indexes into the f32 array written by `read_surface_tick`
// (see `read_surface_tick` in game/exports/hero.blood and `draw` in game/web/src/map/draw.ts).
export const TICK_INDEX = {
  X: 0,
  Y: 1,
  FACING: 2,
  FLOOR: 10,
} as const

export const SAFE_FLOOR = 6
// for now. a dungeon in Blood has room for 4. PLACES in game/web/src/party/room.ts is the same number
export const MAX_PLAYERS = 3
export const STEP_MS = 50
export const MAX_CATCHUP_STEPS = 5
export const MAX_CLIENT_MSG_BYTES = 16
export const CLIENT_MSG_BYTES = 8
export const STALE_CLIENT_MS = 4_000

// Wire message types (raw binary, little-endian, no JSON).
export const MSG_WELCOME = 0
export const MSG_INPUT = 1
export const MSG_STATE = 2

// Held movement key bits sent by the browser in MSG_INPUT byte 1.
export const KEY_LEFT = 1
export const KEY_RIGHT = 2
export const KEY_UP = 4
export const KEY_DOWN = 8
const VALID_KEYS_MASK = KEY_LEFT | KEY_RIGHT | KEY_UP | KEY_DOWN

const SAVE_CAP = 128
const TICK_CAP = 1024

// 13-word OLD_SAVE_WORDS layout accepted by `read_save` in game/hero/save.blood:
// [version=1, level=0, hp=20, xp=0, trip_xp=0, in_town=0, floor=6, ...zeros]
const FLOOR_6_SAVE = new Uint32Array([1, 0, 20, 0, 0, 0, SAFE_FLOOR, 0, 0, 0, 0, 0, 0])

interface SurfaceExports {
  memory: WebAssembly.Memory
  __wasm_call_ctors?: () => void
  blood_alloc: (size: number, align: number) => number
  blood_free: (ptr: number, size: number) => void
  open_surface: (width: number, height: number, reduced: number) => bigint
  close_surface: (handle: bigint) => void
  read_surface_load: (handle: bigint, ptr: number, len: number) => number
  read_surface_tick: (
    handle: bigint,
    dx: number,
    dy: number,
    held: number,
    ms: number,
    out_ptr: number,
    out_len: number,
  ) => number
}

export interface RoomSocket {
  send: (data: Uint8Array | string) => void
  close: (code?: number, reason?: string) => void
}

export interface PlayerSnapshot {
  id: number
  facing: number
  x: number
  y: number
  last_seq: number
}

export interface DecodedInput {
  keys: number
  seq: number
}

export class PlayerSurface {
  private readonly exports: SurfaceExports
  private readonly handle: bigint
  private readonly save_ptr: number
  private readonly tick_ptr: number
  private closed = false

  x = 0
  y = 0
  facing = 0
  floor = SAFE_FLOOR

  constructor(module: WebAssembly.Module) {
    const instance = new WebAssembly.Instance(module, {})
    const e = instance.exports as unknown as SurfaceExports
    if (typeof e.__wasm_call_ctors === 'function') {
      e.__wasm_call_ctors()
    }
    const handle = e.open_surface(960, 540, 0)
    if (!handle) {
      throw new Error('Failed to open surface.wasm instance')
    }
    const save_ptr = e.blood_alloc(SAVE_CAP * 4, 16) >>> 0
    const tick_ptr = e.blood_alloc(TICK_CAP * 4, 16) >>> 0
    if (!save_ptr || !tick_ptr) {
      if (save_ptr) e.blood_free(save_ptr, SAVE_CAP * 4)
      if (tick_ptr) e.blood_free(tick_ptr, TICK_CAP * 4)
      e.close_surface(handle)
      throw new Error('Failed to allocate surface.wasm buffers')
    }

    this.exports = e
    this.handle = handle
    this.save_ptr = save_ptr
    this.tick_ptr = tick_ptr

    this.reset_to_safe_floor()
  }

  // load the floor 6 save and walk up from the south arch into the middle of the room
  reset_to_safe_floor(): void {
    if (this.closed) {
      return
    }
    const e = this.exports
    new Uint32Array(e.memory.buffer, this.save_ptr, FLOOR_6_SAVE.length).set(FLOOR_6_SAVE)
    const loaded = e.read_surface_load(this.handle, this.save_ptr, FLOOR_6_SAVE.length)
    if (!loaded) {
      throw new Error('surface.wasm refused floor 6 save')
    }
    this.run_tick(0, 0, 0)
    // surface.wasm spawns at the south arch (y ~ 1272); walk north into the open middle (~840)
    for (let i = 0; i < 80 && this.y > 840; i += 1) {
      this.run_tick(0, -1, STEP_MS)
    }
  }

  step(keys: number, ms: number): void {
    if (this.closed) {
      return
    }
    const dx = ((keys & KEY_RIGHT) !== 0 ? 1 : 0) - ((keys & KEY_LEFT) !== 0 ? 1 : 0)
    const dy = ((keys & KEY_DOWN) !== 0 ? 1 : 0) - ((keys & KEY_UP) !== 0 ? 1 : 0)
    this.run_tick(dx, dy, ms)
    // walking into the north or south door leaves floor 6: put them back in the middle
    if (this.floor !== SAFE_FLOOR) {
      this.reset_to_safe_floor()
    }
  }

  private run_tick(dx: number, dy: number, ms: number): void {
    const e = this.exports
    const count = e.read_surface_tick(this.handle, dx, dy, 0, ms, this.tick_ptr, TICK_CAP) >>> 0
    if (count <= TICK_INDEX.FLOOR) {
      throw new Error(`surface.wasm tick returned too few numbers (${count})`)
    }
    const state = new Float32Array(e.memory.buffer, this.tick_ptr, count)
    this.x = state[TICK_INDEX.X] ?? 0
    this.y = state[TICK_INDEX.Y] ?? 0
    this.facing = Math.round(state[TICK_INDEX.FACING] ?? 0)
    this.floor = Math.round(state[TICK_INDEX.FLOOR] ?? 0)
  }

  close(): void {
    if (this.closed) {
      return
    }
    this.closed = true
    const e = this.exports
    e.close_surface(this.handle)
    e.blood_free(this.save_ptr, SAVE_CAP * 4)
    e.blood_free(this.tick_ptr, TICK_CAP * 4)
  }
}

export function compile_surface_wasm(bytes: Uint8Array): WebAssembly.Module {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  const module = new WebAssembly.Module(copy)
  if (WebAssembly.Module.imports(module).length > 0) {
    throw new Error('Unexpected surface.wasm imports')
  }
  return module
}

export function encode_welcome(player_id: number): Uint8Array<ArrayBuffer> {
  const buf = new Uint8Array(new ArrayBuffer(2))
  buf[0] = MSG_WELCOME
  buf[1] = player_id & 0xff
  return buf
}

export function encode_input(keys: number, seq: number): Uint8Array<ArrayBuffer> {
  const buf = new Uint8Array(new ArrayBuffer(CLIENT_MSG_BYTES))
  const view = new DataView(buf.buffer)
  view.setUint8(0, MSG_INPUT)
  view.setUint8(1, keys & 0xff)
  view.setUint16(2, 0, true)
  view.setUint32(4, seq >>> 0, true)
  return buf
}

// returns null if the message is too long, not binary, or has an invalid shape
export function decode_input(raw: Uint8Array | ArrayBuffer | string): DecodedInput | null {
  if (typeof raw === 'string') {
    return null
  }
  const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw)
  if (bytes.byteLength > MAX_CLIENT_MSG_BYTES || bytes.byteLength !== CLIENT_MSG_BYTES) {
    return null
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const type = view.getUint8(0)
  const keys = view.getUint8(1)
  const reserved = view.getUint16(2, true)
  if (type !== MSG_INPUT || (keys & ~VALID_KEYS_MASK) !== 0 || reserved !== 0) {
    return null
  }
  const seq = view.getUint32(4, true)
  return { keys, seq }
}

// Header: 4 bytes [type=2 (u8), count (u8), tick (u16 le)]
// Per player: 16 bytes [id (u8), facing (u8), pad=0 (u16), x (f32 le), y (f32 le), last_seq (u32 le)]
export function encode_state(tick: number, players: readonly PlayerSnapshot[]): Uint8Array<ArrayBuffer> {
  const buf = new Uint8Array(new ArrayBuffer(4 + players.length * 16))
  const view = new DataView(buf.buffer)
  view.setUint8(0, MSG_STATE)
  view.setUint8(1, players.length & 0xff)
  view.setUint16(2, tick & 0xffff, true)
  for (let i = 0; i < players.length; i += 1) {
    const p = players[i]!
    const off = 4 + i * 16
    view.setUint8(off, p.id & 0xff)
    view.setUint8(off + 1, p.facing & 0xff)
    view.setUint16(off + 2, 0, true)
    view.setFloat32(off + 4, p.x, true)
    view.setFloat32(off + 8, p.y, true)
    view.setUint32(off + 12, p.last_seq >>> 0, true)
  }
  return buf
}

export function decode_state(bytes: Uint8Array): { tick: number; players: PlayerSnapshot[] } | null {
  if (bytes.byteLength < 4) {
    return null
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (view.getUint8(0) !== MSG_STATE) {
    return null
  }
  const count = view.getUint8(1)
  if (bytes.byteLength !== 4 + count * 16) {
    return null
  }
  const tick = view.getUint16(2, true)
  const players: PlayerSnapshot[] = []
  for (let i = 0; i < count; i += 1) {
    const off = 4 + i * 16
    players.push({
      id: view.getUint8(off),
      facing: view.getUint8(off + 1),
      x: view.getFloat32(off + 4, true),
      y: view.getFloat32(off + 8, true),
      last_seq: view.getUint32(off + 12, true),
    })
  }
  return { tick, players }
}

interface ConnectedPlayer {
  id: number
  socket: RoomSocket
  surface: PlayerSurface
  keys: number
  last_seq: number
  last_seen_ms: number
}

export class WalkRoom {
  private readonly module: WebAssembly.Module
  private readonly now_fn: () => number
  private readonly stale_ms: number
  private readonly players = new Map<RoomSocket, ConnectedPlayer>()
  private readonly used_ids = new Set<number>()
  private timer: ReturnType<typeof setInterval> | null = null
  private last_time_ms: number
  private accumulator_ms = 0
  private tick_count = 0

  // stale_ms: how long a client may be silent. Infinity when the server's own pings watch the connection
  constructor(module: WebAssembly.Module, now_fn: () => number = () => performance.now(), stale_ms = STALE_CLIENT_MS) {
    this.module = module
    this.now_fn = now_fn
    this.stale_ms = stale_ms
    this.last_time_ms = now_fn()
  }

  get player_count(): number {
    return this.players.size
  }

  get current_tick(): number {
    return this.tick_count
  }

  is_full(): boolean {
    return this.players.size >= MAX_PLAYERS
  }

  start(): void {
    if (this.timer !== null) {
      return
    }
    this.last_time_ms = this.now_fn()
    this.accumulator_ms = 0
    this.timer = setInterval(() => {
      this.advance(this.now_fn())
    }, STEP_MS)
    if (typeof this.timer === 'object' && 'unref' in this.timer && typeof this.timer.unref === 'function') {
      this.timer.unref()
    }
  }

  stop(): void {
    if (this.timer !== null) {
      clearInterval(this.timer)
      this.timer = null
    }
    for (const socket of [...this.players.keys()]) {
      this.remove_player(socket)
      try {
        socket.close(1001, 'Server stopping')
      } catch {
        // socket already closed
      }
    }
  }

  private allocate_id(wanted: number | undefined): number | null {
    if (wanted !== undefined) {
      if (this.used_ids.has(wanted)) {
        return null
      }
      this.used_ids.add(wanted)
      return wanted
    }
    for (let id = 1; id <= MAX_PLAYERS; id += 1) {
      if (!this.used_ids.has(id)) {
        this.used_ids.add(id)
        return id
      }
    }
    return null
  }

  add_player(socket: RoomSocket, wanted_id?: number): number | null {
    if (this.is_full()) {
      return null
    }
    const id = this.allocate_id(wanted_id)
    if (id === null) {
      return null
    }
    let surface: PlayerSurface
    try {
      surface = new PlayerSurface(this.module)
    } catch (err) {
      this.used_ids.delete(id)
      console.error('room:add_player', err)
      return null
    }

    const player: ConnectedPlayer = {
      id,
      socket,
      surface,
      keys: 0,
      last_seq: 0,
      last_seen_ms: this.now_fn(),
    }
    this.players.set(socket, player)

    try {
      socket.send(encode_welcome(id))
      socket.send(this.build_state_packet())
    } catch {
      this.remove_player(socket)
      return null
    }
    return id
  }

  remove_player(socket: RoomSocket): boolean {
    const player = this.players.get(socket)
    if (!player) {
      return false
    }
    this.players.delete(socket)
    this.used_ids.delete(player.id)
    player.surface.close()
    return true
  }

  // returns false when the message is invalid and the sender was closed
  handle_message(socket: RoomSocket, raw: Uint8Array | ArrayBuffer | string): boolean {
    const player = this.players.get(socket)
    if (!player) {
      return false
    }
    const decoded = decode_input(raw)
    if (decoded === null) {
      const code =
        typeof raw !== 'string' && raw.byteLength > MAX_CLIENT_MSG_BYTES ? 1009 : 1002
      this.remove_player(socket)
      try {
        socket.close(code, 'Invalid message')
      } catch {
        // already closed
      }
      return false
    }
    player.keys = decoded.keys
    player.last_seq = decoded.seq
    player.last_seen_ms = this.now_fn()
    return true
  }

  // advances the room to `now_ms`, running at most MAX_CATCHUP_STEPS (5) steps of 50 ms
  advance(now_ms: number): number {
    // drop silent clients so others see them leave within 5 seconds
    for (const [socket, player] of [...this.players.entries()]) {
      if (now_ms - player.last_seen_ms >= this.stale_ms) {
        this.remove_player(socket)
        try {
          socket.close(1000, 'Timed out')
        } catch {
          // already closed
        }
      }
    }

    const elapsed = Math.max(0, now_ms - this.last_time_ms)
    this.last_time_ms = now_ms
    this.accumulator_ms += elapsed

    let steps = Math.floor(this.accumulator_ms / STEP_MS)
    if (steps === 0) {
      return 0
    }
    if (steps > MAX_CATCHUP_STEPS) {
      steps = MAX_CATCHUP_STEPS
      this.accumulator_ms = 0
    } else {
      this.accumulator_ms -= steps * STEP_MS
    }

    for (let s = 0; s < steps; s += 1) {
      for (const player of this.players.values()) {
        player.surface.step(player.keys, STEP_MS)
      }
      this.tick_count = (this.tick_count + 1) & 0xffff
    }

    if (this.players.size > 0) {
      const packet = this.build_state_packet()
      for (const socket of [...this.players.keys()]) {
        try {
          socket.send(packet)
        } catch {
          this.remove_player(socket)
        }
      }
    }

    return steps
  }

  snapshot(): PlayerSnapshot[] {
    const list: PlayerSnapshot[] = []
    for (const player of this.players.values()) {
      list.push({
        id: player.id,
        facing: player.surface.facing,
        x: player.surface.x,
        y: player.surface.y,
        last_seq: player.last_seq,
      })
    }
    list.sort((a, b) => a.id - b.id)
    return list
  }

  private build_state_packet(): Uint8Array {
    return encode_state(this.tick_count, this.snapshot())
  }
}

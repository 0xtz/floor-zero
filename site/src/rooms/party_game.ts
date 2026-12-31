// Runs one real Floor Zero party dungeon on the server using the exact same surface.wasm exports as solo play.
// Browsers send only keys; this class steps the party 20 times a second, sends each player their own state,
// and saves heroes to the database on every new floor and when each player finishes, leaves, or disconnects.
import crypto from 'node:crypto'
import { AVATAR_OPTIONS } from '../lib/avatars'
import { MAX_CATCHUP_STEPS, STEP_MS, type RoomSocket } from './room'

export const PARTY_VERSION = 4

export const MSG_PARTY_KEYS = 3
export const MSG_PARTY_STATE = 4

export const PARTY_CLIENT_MSG_BYTES = 12
export const MAX_PARTY_CLIENT_BYTES = 16
export const PARTY_STATE_HEADER_BYTES = 16

export const PARTY_SAVE_WORDS = 65
export const PARTY_HEADER = 62
export const PARTY_PLACES_AT = 39
export const PARTY_FALL_AT = 50
export const PARTY_STAIRS_WAIT_AT = 58
export const PARTY_STAIRS_MISS_AT = 59
export const PARTY_WATCH_AT = 60
export const PARTY_LOST_AT = 61
export const PARTY_FLOOR_OFFSET = PARTY_HEADER + 10
export const PARTY_HP_OFFSET = 3

export const LOST_AFTER_MS = 5_000
export const LOST_HOME_MS = 60_000
export const PARTY_HEARTBEAT_MS = 5_000
export const CLOSE_LOST_TIMEOUT = 4002

const SAVE_CAP = 128
const STATE_CAP = 1100
const TEXT_CAP = 1000

// same bitmasks as game/hero/tick.blood
export const ALLOWED_PARTY_KEYS_MASK =
  1 | 2 | 4 | 8 | 16 | 64 | 128 | 256 | 512 | 2048 | 4096 | 8192 | 16384 | 32768 | 65536

// input rate limit: up to 60 key messages/second with a short burst allowance
const RATE_WINDOW_MS = 1000
const MAX_MSGS_PER_WINDOW = 60

// retry backoff for failed database writes
const RETRY_BASE_MS = 1000
const RETRY_MAX_MS = 10_000
// the server is stopping: tries this often, and is done before SHUTDOWN_TIMEOUT_MS of server.ts
const STOP_TRIES = 10
const STOP_RETRY_MS = 500
const STOP_MAX_MS = 7_500

// place status values from write_party in game/party/state.blood
const PLACE_DOWN = 2
const PLACE_HOME = 3

const DEFAULT_SAVE_WORDS = new Uint32Array([1, 0, 20, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0])

const LOOK_INDEX_BY_ID = new Map(AVATAR_OPTIONS.map((item, idx) => [item.id, idx]))

export function look_index_for(avatar_id: string): number {
  return LOOK_INDEX_BY_ID.get(avatar_id) ?? 0
}

interface PartyWasmExports {
  memory: WebAssembly.Memory
  __wasm_call_ctors?: () => void
  blood_alloc: (size: number, align: number) => number
  blood_free: (ptr: number, size: number) => void
  read_surface_party_open: (seed: number) => bigint
  read_surface_party_offers: (
    save_ptr: number,
    save_len: number,
    look: number,
    out_ptr: number,
    out_len: number,
    text_ptr: number,
    text_len: number,
  ) => number
  read_surface_party_hire: (handle: bigint, who: number, plate: number, want_offer: number) => number
  read_surface_party_join: (handle: bigint, ptr: number, len: number, look: number) => number
  read_surface_party_keys: (handle: bigint, who: number, dx: number, dy: number, held: number) => number
  read_surface_party_step: (handle: bigint, ms: number) => number
  read_surface_party_state: (
    handle: bigint,
    who: number,
    out_ptr: number,
    out_len: number,
    text_ptr: number,
    text_len: number,
  ) => number
  read_surface_party_save: (handle: bigint, who: number, out_ptr: number, out_len: number) => number
  read_surface_party_lost: (handle: bigint, who: number, is_lost: number) => number
  read_surface_party_leave: (handle: bigint, who: number) => number
  read_surface_party_close: (handle: bigint) => number
}

export interface DecodedPartyKeys {
  dx: number
  dy: number
  held: number
  seq: number
}

export interface PartyPlayerInput {
  account_id: string
  seat: number
  socket: RoomSocket
  name: string
  avatar_id: string
  level?: number
  deepest_floor?: number
  save_words: number[] | null
  save_hero: (words: number[], is_final?: boolean) => Promise<void>
  unlock_account: () => void
}

export interface PartyOffer {
  plate: number
  look: number
  hero: string
  name: string
  role: string
  rank: string
  level: number
  price: number
}

export interface PlayerOffers {
  gold: number
  offer_num: number
  hero_level: number
  offers: PartyOffer[]
}

export interface PartyHelperInput {
  owner_account_id: string
  owner_seat: number
  owner_name: string
  plate: number
  offer_num: number
  name: string
}

export interface SkippedHelper {
  owner_seat: number
  owner_name: string
  name: string
  why: 'gold' | 'changed' | 'full'
}

export interface PartyGameOptions {
  seed?: number
  now?: () => number
  on_empty?: () => void
  refresh_locks?: (account_ids: string[]) => Promise<void>
  helpers?: readonly PartyHelperInput[]
}

const OFFER_WORDS_OUT = 19
const offer_instances = new WeakMap<
  WebAssembly.Module,
  { exports: PartyWasmExports; save_ptr: number; out_ptr: number; text_ptr: number }
>()

// asks surface.wasm directly for a player's Guild offers and available gold (never recomputed in TS)
export function read_party_offers(
  module: WebAssembly.Module,
  save_words: readonly number[] | null | undefined,
  avatar_id: string,
): PlayerOffers | null {
  let cached = offer_instances.get(module)
  if (!cached) {
    const instance = new WebAssembly.Instance(module, {})
    const e = instance.exports as unknown as PartyWasmExports
    if (typeof e.__wasm_call_ctors === 'function') e.__wasm_call_ctors()
    const save_ptr = e.blood_alloc(SAVE_CAP * 4, 16) >>> 0
    const out_ptr = e.blood_alloc(OFFER_WORDS_OUT * 4, 16) >>> 0
    const text_ptr = e.blood_alloc(256, 16) >>> 0
    if (!save_ptr || !out_ptr || !text_ptr) return null
    cached = { exports: e, save_ptr, out_ptr, text_ptr }
    offer_instances.set(module, cached)
  }
  const { exports: e, save_ptr, out_ptr, text_ptr } = cached
  const words = save_words && save_words.length >= 13 ? save_words : [...DEFAULT_SAVE_WORDS]
  if (words.length > SAVE_CAP) return null
  new Uint32Array(e.memory.buffer, save_ptr, words.length).set(words)
  const look = look_index_for(avatar_id)
  const count = e.read_surface_party_offers(save_ptr, words.length, look, out_ptr, OFFER_WORDS_OUT, text_ptr, 256) >>> 0
  if (count !== OFFER_WORDS_OUT) return null
  const out = new Uint32Array(e.memory.buffer, out_ptr, OFFER_WORDS_OUT)
  const text_len = out[2] ?? 0
  const raw_text = new TextDecoder().decode(new Uint8Array(e.memory.buffer, text_ptr, text_len))
  const lines = raw_text.trimEnd().split('\n')
  const offers: PartyOffer[] = []
  for (let plate = 0; plate < 3; plate += 1) {
    const at = 4 + plate * 5
    const o_look = out[at] ?? 0
    const [name = '', role = '', rank = ''] = (lines[plate] ?? '').split('\t')
    offers.push({
      plate,
      look: o_look,
      hero: AVATAR_OPTIONS[o_look]?.id ?? AVATAR_OPTIONS[0].id,
      name,
      role,
      rank,
      level: out[at + 3] ?? 0,
      price: out[at + 4] ?? 0,
    })
  }
  return {
    gold: out[0] ?? 0,
    offer_num: out[1] ?? 0,
    hero_level: out[3] ?? 0,
    offers,
  }
}

// returns null if the message is invalid, too long, not binary, or has unknown key bits
export function decode_party_keys(raw: Uint8Array | ArrayBuffer | string): DecodedPartyKeys | null {
  if (typeof raw === 'string') {
    return null
  }
  const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw)
  if (bytes.byteLength > MAX_PARTY_CLIENT_BYTES || bytes.byteLength !== PARTY_CLIENT_MSG_BYTES) {
    return null
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const type = view.getUint8(0)
  const dx_raw = view.getUint8(1)
  const dy_raw = view.getUint8(2)
  const reserved = view.getUint8(3)
  const held = view.getUint32(4, true)
  const seq = view.getUint32(8, true)
  if (type !== MSG_PARTY_KEYS || dx_raw > 2 || dy_raw > 2 || reserved !== 0) {
    return null
  }
  if ((held & ~ALLOWED_PARTY_KEYS_MASK) !== 0) {
    return null
  }
  return { dx: dx_raw - 1, dy: dy_raw - 1, held, seq }
}

export function encode_party_keys(dx: number, dy: number, held: number, seq: number): Uint8Array<ArrayBuffer> {
  const buf = new Uint8Array(new ArrayBuffer(PARTY_CLIENT_MSG_BYTES))
  const view = new DataView(buf.buffer)
  view.setUint8(0, MSG_PARTY_KEYS)
  view.setUint8(1, dx + 1)
  view.setUint8(2, dy + 1)
  view.setUint8(3, 0)
  view.setUint32(4, held >>> 0, true)
  view.setUint32(8, seq >>> 0, true)
  return buf
}

export function encode_party_state(
  who: number,
  tick: number,
  last_seq: number,
  floats: Float32Array,
  text: Uint8Array,
): Uint8Array<ArrayBuffer> {
  const total = PARTY_STATE_HEADER_BYTES + floats.length * 4 + text.byteLength
  const buf = new Uint8Array(new ArrayBuffer(total))
  const view = new DataView(buf.buffer)
  view.setUint8(0, MSG_PARTY_STATE)
  view.setUint8(1, who & 0xff)
  view.setUint16(2, tick & 0xffff, true)
  view.setUint32(4, last_seq >>> 0, true)
  view.setUint16(8, floats.length & 0xffff, true)
  view.setUint16(10, text.byteLength & 0xffff, true)
  view.setUint32(12, 0, true)
  const float_bytes = new Uint8Array(floats.buffer, floats.byteOffset, floats.byteLength)
  buf.set(float_bytes, PARTY_STATE_HEADER_BYTES)
  if (text.byteLength > 0) {
    buf.set(text, PARTY_STATE_HEADER_BYTES + floats.length * 4)
  }
  return buf
}

interface PartyPlayerState {
  account_id: string
  seat: number
  who: number
  socket: RoomSocket
  name: string
  avatar_id: string
  level: number
  deepest_floor: number
  save_hero: (words: number[], is_final?: boolean) => Promise<void>
  unlock_account: () => void
  last_seq: number
  rate_window_ms: number
  rate_count: number
  last_msg_ms: number
  was_down: boolean
  is_watching: boolean
  is_done: boolean
  is_connected: boolean
  is_lost: boolean
  lost_since_ms: number | null
  unlocked: boolean
  // latest save words queued for retry if a DB write fails
  pending_save: number[] | null
  // the write that is on its way
  saving: Promise<void> | null
  save_failures: number
  next_retry_ms: number
}

function send_json(socket: RoomSocket, message: unknown): void {
  try {
    socket.send(JSON.stringify(message))
  } catch {
    // socket already closed
  }
}

export class PartyGame {
  private readonly exports: PartyWasmExports
  private readonly handle: bigint
  private readonly save_ptr: number
  private readonly state_ptr: number
  private readonly text_ptr: number
  private readonly now_fn: () => number
  private readonly on_empty?: () => void
  private readonly refresh_locks?: (account_ids: string[]) => Promise<void>
  private readonly players_by_socket = new Map<RoomSocket, PartyPlayerState>()
  private readonly players: PartyPlayerState[] = []
  private last_time_ms: number
  private last_heartbeat_ms: number
  private accumulator_ms = 0
  private tick_count = 0
  private last_floor = 0
  private is_closed = false
  private is_finished = false
  public readonly skipped_helpers: SkippedHelper[] = []

  constructor(module: WebAssembly.Module, inputs: readonly PartyPlayerInput[], options: PartyGameOptions = {}) {
    if (inputs.length === 0) {
      throw new Error('Cannot start an empty party')
    }
    this.now_fn = options.now ?? (() => performance.now())
    this.on_empty = options.on_empty
    this.refresh_locks = options.refresh_locks
    this.last_time_ms = this.now_fn()
    this.last_heartbeat_ms = this.last_time_ms

    const instance = new WebAssembly.Instance(module, {})
    const e = instance.exports as unknown as PartyWasmExports
    if (typeof e.__wasm_call_ctors === 'function') {
      e.__wasm_call_ctors()
    }
    const seed = options.seed ?? crypto.randomInt(1, 2_147_483_646)
    const handle = e.read_surface_party_open(seed >>> 0)
    if (!handle) {
      throw new Error('Failed to open Blood party instance')
    }
    const save_ptr = e.blood_alloc(SAVE_CAP * 4, 16) >>> 0
    const state_ptr = e.blood_alloc(STATE_CAP * 4, 16) >>> 0
    const text_ptr = e.blood_alloc(TEXT_CAP, 16) >>> 0
    if (!save_ptr || !state_ptr || !text_ptr) {
      if (save_ptr) e.blood_free(save_ptr, SAVE_CAP * 4)
      if (state_ptr) e.blood_free(state_ptr, STATE_CAP * 4)
      if (text_ptr) e.blood_free(text_ptr, TEXT_CAP)
      e.read_surface_party_close(handle)
      throw new Error('Failed to allocate party wasm buffers')
    }

    this.exports = e
    this.handle = handle
    this.save_ptr = save_ptr
    this.state_ptr = state_ptr
    this.text_ptr = text_ptr

    try {
      const sorted = [...inputs].sort((a, b) => a.seat - b.seat)
      for (const input of sorted) {
        const words = input.save_words && input.save_words.length >= 13
          ? input.save_words
          : [...DEFAULT_SAVE_WORDS]
        new Uint32Array(e.memory.buffer, save_ptr, words.length).set(words)
        const look = look_index_for(input.avatar_id)
        const who = e.read_surface_party_join(handle, save_ptr, words.length, look)
        if (who < 0) {
          throw new Error(`Blood party refused save for seat ${input.seat}`)
        }
        const player: PartyPlayerState = {
          account_id: input.account_id,
          seat: input.seat,
          who,
          socket: input.socket,
          name: input.name,
          avatar_id: input.avatar_id,
          level: input.level ?? words[1] ?? 0,
          deepest_floor: input.deepest_floor ?? (words.length >= 44 ? words[43] ?? 0 : 0),
          save_hero: input.save_hero,
          unlock_account: input.unlock_account,
          last_seq: 0,
          rate_window_ms: this.last_time_ms,
          rate_count: 0,
          last_msg_ms: this.last_time_ms,
          was_down: false,
          is_watching: false,
          is_done: false,
          is_connected: true,
          is_lost: false,
          lost_since_ms: null,
          unlocked: false,
          pending_save: null,
          saving: null,
          save_failures: 0,
          next_retry_ms: 0,
        }
        this.players.push(player)
        this.players_by_socket.set(input.socket, player)
      }
      // hire placed helpers from freshly loaded saves before starting the dungeon
      const paid_owners = new Set<PartyPlayerState>()
      let hired_count = 0
      const words_by_account = new Map(sorted.map((input) => [input.account_id, input.save_words]))
      for (const helper of options.helpers ?? []) {
        const owner = this.players.find((p) => p.account_id === helper.owner_account_id)
        if (!owner) {
          this.skipped_helpers.push({ owner_seat: helper.owner_seat, owner_name: helper.owner_name, name: helper.name, why: 'full' })
          continue
        }
        const ok = Boolean(e.read_surface_party_hire(handle, owner.who, helper.plate, helper.offer_num))
        if (ok) {
          hired_count += 1
          paid_owners.add(owner)
          continue
        }
        let why: 'gold' | 'changed' | 'full' = 'gold'
        if (this.players.length + hired_count >= 3) {
          why = 'full'
        } else {
          const fresh_offers = read_party_offers(module, words_by_account.get(owner.account_id), owner.avatar_id)
          if (!fresh_offers || fresh_offers.offer_num !== helper.offer_num) why = 'changed'
          else {
            const target = fresh_offers.offers[helper.plate]
            why = target && fresh_offers.gold < target.price ? 'gold' : 'changed'
          }
        }
        this.skipped_helpers.push({ owner_seat: owner.seat, owner_name: helper.owner_name, name: helper.name, why })
      }
      // first step starts the trip on floor 1
      const alive = e.read_surface_party_step(handle, 0)
      if (!alive) {
        throw new Error('Blood party did not start')
      }
      this.broadcast_and_check_saves()
      // persist deducted gold immediately so a floor 1 crash cannot refund a hired helper
      for (const owner of paid_owners) {
        if (!owner.is_done) this.queue_save(owner)
      }
    } catch (error) {
      this.close_wasm()
      throw error
    }
  }

  get current_tick(): number {
    return this.tick_count
  }

  get current_floor(): number {
    return this.last_floor
  }

  // includes lost players still played by the computer
  get active_count(): number {
    let count = 0
    for (const p of this.players) {
      if (!p.is_done) count += 1
    }
    return count
  }

  get connected_count(): number {
    let count = 0
    for (const p of this.players) {
      if (!p.is_done && p.is_connected) count += 1
    }
    return count
  }

  has_account(account_id: string): boolean {
    if (this.is_closed || this.is_finished) return false
    return this.players.some((p) => p.account_id === account_id && !p.is_done)
  }

  get_seats() {
    return this.players.map((p) => ({
      seat: p.seat,
      name: p.name,
      hero: p.avatar_id,
      level: p.level,
      floor: p.deepest_floor,
      is_ready: true,
    }))
  }

  get has_pending_saves(): boolean {
    for (const p of this.players) {
      if (p.pending_save !== null || p.saving) return true
    }
    return false
  }

  get is_over(): boolean {
    return this.is_finished
  }

  get_who(socket: RoomSocket): number | null {
    return this.players_by_socket.get(socket)?.who ?? null
  }

  // returns false when the message is invalid or too frequent and the sender was closed
  handle_message(socket: RoomSocket, raw: Uint8Array | ArrayBuffer | string): boolean {
    const player = this.players_by_socket.get(socket)
    if (!player || this.is_closed) {
      return false
    }
    if (player.is_done && !player.is_watching) {
      return false
    }
    const now = this.now_fn()
    if (now - player.rate_window_ms >= RATE_WINDOW_MS) {
      player.rate_window_ms = now
      player.rate_count = 0
    }
    player.rate_count += 1
    if (player.rate_count > MAX_MSGS_PER_WINDOW) {
      this.remove_player(socket)
      try {
        socket.close(1008, 'Too many messages')
      } catch {
        // already closed
      }
      return false
    }

    const decoded = decode_party_keys(raw)
    if (decoded === null) {
      const code =
        typeof raw !== 'string' && raw.byteLength > MAX_PARTY_CLIENT_BYTES ? 1009 : 1002
      this.remove_player(socket)
      try {
        socket.close(code, 'Invalid message')
      } catch {
        // already closed
      }
      return false
    }

    if (player.is_watching) {
      player.last_msg_ms = now
      return true
    }

    // blood remembers every press until the next step, so a short one is never lost and a tap counts once
    player.last_msg_ms = now
    this.exports.read_surface_party_keys(this.handle, player.who, decoded.dx, decoded.dy, decoded.held)
    player.last_seq = decoded.seq
    return true
  }

  // his browser answered a ping. a hidden tab does that too, but draws nothing and sends no keys
  heard(socket: RoomSocket): void {
    const player = this.players_by_socket.get(socket)
    if (player) player.last_msg_ms = this.now_fn()
  }

  // unexpected socket close: mark the player lost so the computer plays him for 60 s instead of sending him home
  remove_player(socket: RoomSocket): boolean {
    const player = this.players_by_socket.get(socket)
    if (!player) {
      return false
    }
    if (player.is_watching) {
      player.is_connected = false
      player.is_watching = false
      this.players_by_socket.delete(socket)
      return true
    }
    if (player.is_done) {
      player.is_connected = false
      this.players_by_socket.delete(socket)
      return true
    }
    this.mark_lost(player, this.now_fn(), false)
    return true
  }

  // explicit Leave button: go home right away (not a lost connection)
  leave_player(socket: RoomSocket): boolean {
    const player = this.players_by_socket.get(socket)
    if (!player) {
      return false
    }
    player.is_connected = false
    player.is_watching = false
    player.is_lost = false
    player.lost_since_ms = null
    this.players_by_socket.delete(socket)
    if (!player.is_done && !this.is_closed) {
      this.send_home(player)
    }
    if (this.active_count === 0 && !this.is_finished) {
      this.finish_watchers()
      this.is_finished = true
      this.on_empty?.()
    }
    return true
  }

  // reattaches the same logged-in account (verified by server session) to its running hero
  rejoin_player(account_id: string, next_socket: RoomSocket): { seat: number; old_socket: RoomSocket | null } | null {
    if (this.is_closed || this.is_finished) return null
    const player = this.players.find((p) => p.account_id === account_id && !p.is_done)
    if (!player) return null
    const old_socket = player.is_connected && player.socket !== next_socket ? player.socket : null
    if (old_socket) {
      this.players_by_socket.delete(old_socket)
    }
    player.socket = next_socket
    player.is_connected = true
    player.is_lost = false
    player.lost_since_ms = null
    player.last_msg_ms = this.now_fn()
    this.players_by_socket.set(next_socket, player)
    this.exports.read_surface_party_lost(this.handle, player.who, 0)
    return { seat: player.seat, old_socket }
  }

  // sends the player's latest snapshot immediately after rejoining
  send_state_to(account_id: string): void {
    if (this.is_closed) return
    const player = this.players.find((p) => p.account_id === account_id && !p.is_done && p.is_connected)
    if (!player) return
    const e = this.exports
    const num_floats = e.read_surface_party_state(
      this.handle,
      player.who,
      this.state_ptr,
      STATE_CAP,
      this.text_ptr,
      TEXT_CAP,
    ) >>> 0
    if (num_floats < PARTY_HEADER) return
    const floats = new Float32Array(e.memory.buffer, this.state_ptr, num_floats).slice()
    const text_len = Math.min(TEXT_CAP, Math.round(floats[0] ?? 0))
    const text = new Uint8Array(e.memory.buffer, this.text_ptr, text_len).slice()
    try {
      player.socket.send(encode_party_state(player.who, this.tick_count, player.last_seq, floats, text))
    } catch {
      this.remove_player(player.socket)
    }
  }

  // advances the party to `now_ms`, running at most MAX_CATCHUP_STEPS steps of STEP_MS
  advance(now_ms: number): number {
    if (this.is_closed) {
      return 0
    }
    // retry any failed DB saves that are due
    for (const p of this.players) {
      if (p.pending_save !== null && !p.saving && now_ms >= p.next_retry_ms) {
        void this.flush_player_save(p)
      }
    }

    if (this.is_finished) {
      if (!this.has_pending_saves) {
        this.close_wasm()
      }
      return 0
    }

    // mark silent sockets lost after 5 s, and send lost heroes home after 60 s
    for (const p of this.players) {
      if (p.is_done) continue
      if (p.is_connected && !p.is_watching && now_ms - p.last_msg_ms >= LOST_AFTER_MS) {
        this.mark_lost(p, now_ms, true)
      }
      if (p.is_lost && p.lost_since_ms !== null && now_ms - p.lost_since_ms >= LOST_HOME_MS) {
        this.send_home(p)
      }
    }

    if (this.active_count === 0 && !this.is_finished) {
      this.finish_watchers()
      this.is_finished = true
      this.on_empty?.()
      return 0
    }

    // keep DB in_party_since fresh so a rolling deploy knows this party is alive
    if (this.refresh_locks && now_ms - this.last_heartbeat_ms >= PARTY_HEARTBEAT_MS) {
      this.last_heartbeat_ms = now_ms
      const ids = this.players.filter((p) => !p.is_done).map((p) => p.account_id)
      if (ids.length > 0) void this.refresh_locks(ids).catch(() => {})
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

    let alive = true
    for (let s = 0; s < steps; s += 1) {
      alive = Boolean(this.exports.read_surface_party_step(this.handle, STEP_MS))
      this.tick_count = (this.tick_count + 1) & 0xffff
      if (!alive) {
        break
      }
    }

    // nobody is down there any more: this finds everybody at home. who was home before is not saved again,
    // he may be further by now
    this.broadcast_and_check_saves()
    return steps
  }

  // called on SIGTERM or room stop: save everybody, tell them the game was updated, and close within 10 s
  async stop_and_save(): Promise<void> {
    const notify_list: PartyPlayerState[] = []
    if (!this.is_finished && !this.is_closed) {
      this.finish_watchers('updated')
      this.is_finished = true
      for (const p of this.players) {
        if (!p.is_done) {
          if (p.is_connected) notify_list.push(p)
          this.send_home(p)
        }
      }
    }
    const deadline = performance.now() + STOP_MAX_MS
    const wait_until = (promise: Promise<void>) => {
      const left = deadline - performance.now()
      if (left <= 0) return Promise.resolve()
      return Promise.race([
        promise,
        new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, left)
          if (typeof timer === 'object' && 'unref' in timer) timer.unref()
        }),
      ])
    }
    await Promise.all(this.players.map(async (p) => {
      for (let i = 0; i < STOP_TRIES && (p.saving || p.pending_save !== null); i += 1) {
        if (performance.now() >= deadline) break
        await wait_until(p.saving ?? this.flush_player_save(p))
        // wait only after a failed one
        if (p.pending_save !== null && !p.saving && performance.now() < deadline) {
          const pause = Math.min(STOP_RETRY_MS, Math.max(0, deadline - performance.now()))
          if (pause > 0) await new Promise((resolve) => setTimeout(resolve, pause))
        }
      }
      if (p.pending_save !== null) console.error('party:save', `gave up on ${p.account_id}`, JSON.stringify(p.pending_save))
    }))
    for (const p of notify_list) {
      if (p.is_connected) {
        send_json(p.socket, { t: 'done', why: 'updated' })
      }
    }
    this.close_wasm()
  }

  read_save_words(who: number): number[] | null {
    if (this.is_closed) {
      return null
    }
    const e = this.exports
    const count = e.read_surface_party_save(this.handle, who, this.save_ptr, SAVE_CAP) >>> 0
    if (count === 0) {
      return null
    }
    return [...new Uint32Array(e.memory.buffer, this.save_ptr, count)]
  }

  private mark_lost(player: PartyPlayerState, now_ms: number, close_socket: boolean): void {
    if (player.is_done || player.is_lost || this.is_closed) return
    const stale = player.socket
    player.is_connected = false
    player.is_lost = true
    player.lost_since_ms = now_ms
    this.players_by_socket.delete(stale)
    try {
      this.exports.read_surface_party_lost(this.handle, player.who, 1)
    } catch (error) {
      console.error('party:lost', error)
    }
    if (close_socket) {
      try {
        stale.close(CLOSE_LOST_TIMEOUT, 'Connection timed out')
      } catch {
        // already closed
      }
    }
  }

  // who goes, for whatever reason, goes home with what he has. when even blood fails here,
  // the database still has him as he was on the last new floor
  private send_home(player: PartyPlayerState): void {
    player.is_done = true
    player.is_lost = false
    player.lost_since_ms = null
    try {
      this.exports.read_surface_party_leave(this.handle, player.who)
      this.queue_save(player)
    } catch (error) {
      console.error('party:leave', error)
      this.unlock_if_done(player)
    }
  }

  private queue_save(player: PartyPlayerState): void {
    const words = this.read_save_words(player.who)
    if (!words) {
      console.error('party:save', `could not read save words for ${player.account_id}`)
      this.unlock_if_done(player)
      return
    }
    player.pending_save = words
    player.next_retry_ms = 0
    if (!player.saving) {
      void this.flush_player_save(player)
    }
  }

  private flush_player_save(player: PartyPlayerState): Promise<void> {
    if (player.saving) return player.saving
    const words = player.pending_save
    if (words === null) return Promise.resolve()
    player.pending_save = null
    player.saving = (async () => {
      let is_saved = false
      const is_final = player.is_done
      try {
        await player.save_hero(words, is_final)
        is_saved = true
        player.save_failures = 0
        player.next_retry_ms = 0
      } catch (error) {
        console.error('party:save', `failed to save ${player.account_id}, will retry`, error)
        // keep the newest save words so nothing is lost
        player.pending_save ??= words
        player.save_failures += 1
        player.next_retry_ms = this.now_fn() + Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** (player.save_failures - 1))
      }
      player.saving = null
      // newer words arrived while saving
      if (is_saved && player.pending_save !== null) await this.flush_player_save(player)
      else this.unlock_if_done(player)
    })()
    return player.saving
  }

  private unlock_if_done(player: PartyPlayerState): void {
    if (!player.is_done || player.unlocked || player.pending_save !== null || player.saving) {
      return
    }
    player.unlocked = true
    player.unlock_account()
  }

  private finish_watchers(why: 'dead' | 'updated' = 'dead'): void {
    for (const p of this.players) {
      if (!p.is_watching) continue
      p.is_watching = false
      if (p.is_connected) {
        send_json(p.socket, { t: 'done', why })
      }
    }
  }

  private broadcast_and_check_saves(): void {
    const e = this.exports
    let current_floor = this.last_floor
    const newly_dead: PartyPlayerState[] = []
    const states = new Map<PartyPlayerState, { floats: Float32Array; text: Uint8Array }>()

    for (const p of this.players) {
      if (p.is_done && !p.is_watching) {
        continue
      }
      const num_floats = e.read_surface_party_state(
        this.handle,
        p.who,
        this.state_ptr,
        STATE_CAP,
        this.text_ptr,
        TEXT_CAP,
      ) >>> 0
      if (num_floats < PARTY_HEADER) {
        continue
      }
      // recreate typed views after every wasm call in case memory grew
      const floats = new Float32Array(e.memory.buffer, this.state_ptr, num_floats).slice()
      const text_len = Math.min(TEXT_CAP, Math.round(floats[0] ?? 0))
      const text = new Uint8Array(e.memory.buffer, this.text_ptr, text_len).slice()

      const floor = Math.round(floats[PARTY_FLOOR_OFFSET] ?? 0)
      if (floor > current_floor) {
        current_floor = floor
      }

      if (p.is_watching) {
        states.set(p, { floats, text })
        continue
      }

      const place = Math.round(floats[PARTY_PLACES_AT + p.who * 2] ?? 0)
      const was_down = p.was_down
      // who was helped up is not dead when he goes home later
      p.was_down = place === PLACE_DOWN

      if (place === PLACE_HOME) {
        const is_dead = was_down || new TextDecoder().decode(text).startsWith('You died.')
        p.is_done = true
        p.is_lost = false
        p.lost_since_ms = null
        this.queue_save(p)
        if (is_dead) {
          newly_dead.push(p)
          states.set(p, { floats, text })
        } else if (p.is_connected) {
          send_json(p.socket, { t: 'done', why: 'home' })
        }
        continue
      }

      states.set(p, { floats, text })
    }

    const active = this.active_count
    // dead players watch from the room while at least one friend is still down there
    for (const p of newly_dead) {
      if (active > 0 && p.is_connected) {
        p.is_watching = true
        send_json(p.socket, { t: 'done', why: 'dead', watching: true })
      } else if (p.is_connected) {
        send_json(p.socket, { t: 'done', why: 'dead' })
      }
    }

    if (active === 0) {
      this.finish_watchers()
    } else {
      for (const [p, { floats, text }] of states) {
        if ((!p.is_done || p.is_watching) && p.is_connected) {
          try {
            p.socket.send(encode_party_state(p.who, this.tick_count, p.last_seq, floats, text))
          } catch {
            this.remove_player(p.socket)
          }
        }
      }
    }

    // new floor reached: save every hero still in the dungeon (including lost ones) as if they went home now
    const is_new_floor = this.last_floor > 0 && current_floor > this.last_floor
    if (current_floor > 0) {
      this.last_floor = current_floor
    }
    if (is_new_floor) {
      for (const p of this.players) {
        if (!p.is_done) {
          this.queue_save(p)
        }
      }
    }

    if (this.active_count === 0 && !this.is_finished) {
      this.finish_watchers()
      this.is_finished = true
      this.on_empty?.()
    }
  }

  private close_wasm(): void {
    if (this.is_closed) {
      return
    }
    this.is_closed = true
    const e = this.exports
    e.read_surface_party_close(this.handle)
    e.blood_free(this.save_ptr, SAVE_CAP * 4)
    e.blood_free(this.state_ptr, STATE_CAP * 4)
    e.blood_free(this.text_ptr, TEXT_CAP)
  }
}

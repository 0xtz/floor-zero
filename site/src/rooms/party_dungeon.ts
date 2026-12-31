// one party in the compiled game: opens it, and turns the calls of surface.wasm into words, texts and answers
import crypto from 'node:crypto'
import { PARTY_HEADER } from '../shared/blood_numbers'
import { type GameExports, SAVE_CAP, STATE_CAP, TEXT_CAP } from '../shared/game_exports'
import { look_index_for } from './party_offers'
import { open_exports } from './room'

// what one player sees
export interface DungeonState { floats: Float32Array; text: Uint8Array }

export class PartyDungeon {
  private readonly exports: GameExports
  private readonly handle: bigint
  private readonly save_ptr: number
  private readonly state_ptr: number
  private readonly text_ptr: number
  private closed = false

  constructor(module: WebAssembly.Module, seed = crypto.randomInt(1, 2_147_483_646)) {
    const e = open_exports(module)
    const handle = e.read_surface_party_open(seed >>> 0)
    if (!handle) {
      throw new Error('Failed to open Blood party instance')
    }
    this.exports = e
    this.handle = handle
    this.save_ptr = e.blood_alloc(SAVE_CAP * 4, 16) >>> 0
    this.state_ptr = e.blood_alloc(STATE_CAP * 4, 16) >>> 0
    this.text_ptr = e.blood_alloc(TEXT_CAP, 16) >>> 0
    if (!this.save_ptr || !this.state_ptr || !this.text_ptr) {
      this.close()
      throw new Error('Failed to allocate party wasm buffers')
    }
  }

  get is_closed(): boolean {
    return this.closed
  }

  // which fighter he is, below 0 when the game refuses his save
  join(save_words: readonly number[], avatar_id: string): number {
    const e = this.exports
    new Uint32Array(e.memory.buffer, this.save_ptr, save_words.length).set(save_words)
    return e.read_surface_party_join(this.handle, this.save_ptr, save_words.length, look_index_for(avatar_id))
  }

  hire(who: number, plate: number, offer_num: number): boolean {
    return Boolean(this.exports.read_surface_party_hire(this.handle, who, plate, offer_num))
  }

  // blood remembers every press until the next step, so a short one is never lost and a tap counts once
  keys(who: number, dx: number, dy: number, held: number): void {
    this.exports.read_surface_party_keys(this.handle, who, dx, dy, held)
  }

  // false when nobody is down there any more
  step(ms: number): boolean {
    return Boolean(this.exports.read_surface_party_step(this.handle, ms))
  }

  // a lost player is played by the computer
  set_lost(who: number, is_lost: boolean): void {
    this.exports.read_surface_party_lost(this.handle, who, is_lost ? 1 : 0)
  }

  leave(who: number): void {
    this.exports.read_surface_party_leave(this.handle, who)
  }

  read_state(who: number): DungeonState | null {
    const e = this.exports
    const count = e.read_surface_party_state(this.handle, who, this.state_ptr, STATE_CAP, this.text_ptr, TEXT_CAP) >>> 0
    if (count < PARTY_HEADER) {
      return null
    }
    // new views after every call, the memory may have grown
    const floats = new Float32Array(e.memory.buffer, this.state_ptr, count).slice()
    const text_len = Math.min(TEXT_CAP, Math.round(floats[0] ?? 0))
    return { floats, text: new Uint8Array(e.memory.buffer, this.text_ptr, text_len).slice() }
  }

  read_save(who: number): number[] | null {
    if (this.closed) {
      return null
    }
    const e = this.exports
    const count = e.read_surface_party_save(this.handle, who, this.save_ptr, SAVE_CAP) >>> 0
    return count === 0 ? null : [...new Uint32Array(e.memory.buffer, this.save_ptr, count)]
  }

  close(): void {
    if (this.closed) {
      return
    }
    this.closed = true
    const e = this.exports
    e.read_surface_party_close(this.handle)
    if (this.save_ptr) e.blood_free(this.save_ptr, SAVE_CAP * 4)
    if (this.state_ptr) e.blood_free(this.state_ptr, STATE_CAP * 4)
    if (this.text_ptr) e.blood_free(this.text_ptr, TEXT_CAP)
  }
}

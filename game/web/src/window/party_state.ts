// a party trip runs on the server: puts its state into the game here, and walks my own hero until the server answers
import { STATE_CAP, TEXT_CAP } from '../../../../site/src/shared/game_exports.ts'
import type { OpenGame } from './open_game.ts'

export function open_party_state({ e, handle, guard, alloc, is_dead }: OpenGame, redraw: () => void) {
  let state_ptr = 0
  let text_ptr = 0
  return {
    apply(floats: Float32Array, text: Uint8Array) {
      if (is_dead()) return 0
      state_ptr ||= guard(() => alloc(STATE_CAP * 4))
      text_ptr ||= guard(() => alloc(TEXT_CAP))
      if (floats.length > STATE_CAP || text.byteLength > TEXT_CAP) return 0
      new Float32Array(e.memory.buffer, state_ptr, floats.length).set(floats)
      if (text.byteLength > 0) new Uint8Array(e.memory.buffer, text_ptr, text.byteLength).set(text)
      const keys = guard(() => e.read_surface_party_apply(handle, state_ptr, floats.length, text_ptr, text.byteLength))
      if (keys >= 0) redraw()
      // a window closed or opened with the mouse, the server has to hear it too
      return Math.max(0, keys)
    },
    walk(x: number, y: number, dx: number, dy: number, ms: number) {
      if (is_dead()) return null
      state_ptr ||= guard(() => alloc(STATE_CAP * 4))
      const ok = !!guard(() => e.read_surface_party_walk(handle, x, y, dx, dy, ms, state_ptr, 3))
      if (!ok) return null
      return [...new Float32Array(e.memory.buffer, state_ptr, 3)]
    },
    free() {
      if (state_ptr) e.blood_free(state_ptr, STATE_CAP * 4)
      if (text_ptr) e.blood_free(text_ptr, TEXT_CAP)
    },
  }
}

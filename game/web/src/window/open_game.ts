// one open game in WebAssembly: its handle, and memory for what goes in and out
import { type GameExports, SAVE_CAP } from '../../../../site/src/shared/game_exports.ts'
import { formatTrap } from '../trap.ts'

export const MAX_I32 = 0x7fffffff

export type OpenGame = ReturnType<typeof open_game>
export function open_game(e: GameExports, width: number, height: number, reduced: boolean) {
  let dead = false

  // Only a genuine Wasm trap (`WebAssembly.RuntimeError`) poisons the instance as dead;
  // JS-side validation or allocation errors leave the surface usable.
  function guard<T>(fn: () => T): T {
    if (dead) throw Error('Blood Wasm surface trapped and must be reopened')
    try {
      return fn()
    } catch (err) {
      if (err instanceof WebAssembly.RuntimeError) {
        dead = true
        throw formatTrap(e, err)
      }
      throw err
    }
  }

  function alloc(bytesLen: number) {
    if (!Number.isSafeInteger(bytesLen) || bytesLen <= 0 || bytesLen > MAX_I32) {
      throw RangeError(`Wasm allocation size exceeds 32-bit limit (${bytesLen} bytes)`)
    }
    const ptr = e.blood_alloc(bytesLen, 16) >>> 0
    if (!ptr) throw Error(`Wasm allocation failed (${bytesLen} bytes)`)
    if (ptr + bytesLen > e.memory.buffer.byteLength) {
      throw RangeError(`Wasm allocation out of bounds (${bytesLen} bytes at ${ptr})`)
    }
    return ptr
  }

  if (typeof e.__wasm_call_ctors === 'function') guard(() => e.__wasm_call_ctors!())
  const handle = guard(() => e.open_surface(width, height, reduced ? 1 : 0))
  if (!handle) throw Error('Failed to open window')
  // a small buffer for a save, the settings, a name. whoever uses it is done with it before the next one does
  const save_ptr = guard(() => alloc(SAVE_CAP * 4))

  return {
    e, handle, save_ptr, guard, alloc,
    is_dead: () => dead,
    close() {
      dead = true
      e.close_surface(handle)
      e.blood_free(save_ptr, SAVE_CAP * 4)
    },
  }
}

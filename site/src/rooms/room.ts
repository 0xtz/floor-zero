// what the party rooms and the dungeon of a party share: how many players, how fast, and the compiled game

import type { GameExports } from '../shared/game_exports'

// after a slow moment at most this many steps are made up for
export const MAX_CATCHUP_STEPS = 5
// longer messages close the connection
export const MAX_CLIENT_MSG_BYTES = 16

export interface RoomSocket {
  send: (data: Uint8Array | string) => void
  close: (code?: number, reason?: string) => void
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

// a new game in its own memory
export function open_exports(module: WebAssembly.Module): GameExports {
  const e = new WebAssembly.Instance(module, {}).exports as unknown as GameExports
  e.__wasm_call_ctors?.()
  return e
}

// loads the compiled game, and counts which version it is
import type { GameExports } from '../../../../site/src/shared/game_exports.ts'

// the same as hash_bytes in site/server.ts. '' where the browser cannot count it (http from another computer)
export async function read_wasm_version(source: Response | BufferSource) {
  if (!globalThis.crypto?.subtle) return ''
  const bytes = source instanceof Response ? await source.clone().arrayBuffer() : source
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(digest.subarray(0, 8), byte => byte.toString(16).padStart(2, '0')).join('')
}

export async function load_wasm(source: Response | BufferSource): Promise<GameExports> {
  let compiled: WebAssembly.WebAssemblyInstantiatedSource
  if (typeof Response !== 'undefined' && source instanceof Response) {
    if (typeof WebAssembly.instantiateStreaming === 'function') {
      try {
        compiled = await WebAssembly.instantiateStreaming(source.clone(), {})
      } catch {
        compiled = await WebAssembly.instantiate(await source.arrayBuffer(), {})
      }
    } else {
      compiled = await WebAssembly.instantiate(await source.arrayBuffer(), {})
    }
  } else {
    compiled = await WebAssembly.instantiate(source as BufferSource, {})
  }
  const { module, instance: { exports: e } } = compiled as unknown as { module: WebAssembly.Module; instance: { exports: GameExports } }
  if (WebAssembly.Module.imports(module).length) throw Error('Unexpected imports')
  return e
}

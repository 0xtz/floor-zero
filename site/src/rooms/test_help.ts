// for the tests of the party server: the real game, and a socket that remembers what it was sent
import fs from 'node:fs'
import path from 'node:path'
import type { RoomMessage } from '../shared/party_protocol'
import { type RoomSocket, compile_surface_wasm } from './room'

export const wasm_module = compile_surface_wasm(
  new Uint8Array(fs.readFileSync(path.resolve(import.meta.dirname, '..', '..', '..', 'game', 'web', 'surface.wasm'))),
)

export class FakeSocket implements RoomSocket {
  messages: any[] = []
  bytes: Uint8Array[] = []
  close_code: number | null = null

  send(data: Uint8Array | string): void {
    if (typeof data === 'string') this.messages.push(JSON.parse(data))
    else this.bytes.push(new Uint8Array(data))
  }

  close(code?: number): void {
    this.close_code ??= code ?? 1000
  }

  get last(): any {
    return this.messages.at(-1)
  }

  get room(): RoomMessage {
    return this.messages.filter((message) => message.t === 'room').at(-1)
  }
}

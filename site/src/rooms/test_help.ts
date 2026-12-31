// for the tests of the party server: the real game, and a socket that remembers what it was sent
import fs from 'node:fs'
import path from 'node:path'
import type { RoomMessage } from '../shared/party_protocol'
import { Lobby } from './lobby'
import type { Account, PartyHero } from './party_room'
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

export const hero_of = (id: string): PartyHero => ({ name: `Hero ${id}`, avatar_id: 'moss_scout', level: 7, deepest_floor: 3 })
export const account_of = (id: string): Account => ({ id, load_hero: async () => hero_of(id) })

// the heroes are loaded once more before the trip starts
export const loaded = () => new Promise((resolve) => setImmediate(resolve))

// a lobby whose clock only moves when told to
export function open_lobby() {
  let now = 1000
  const lobby = new Lobby(wasm_module, () => now)
  return {
    lobby,
    pass(ms: number) {
      now += ms
      lobby.advance()
    },
    connect(id: string, account = account_of(id)): FakeSocket {
      const socket = new FakeSocket()
      lobby.connect(socket, account)
      return socket
    },
    say: (socket: FakeSocket, message: unknown) => lobby.message(socket, JSON.stringify(message)),
  }
}

export async function open_room(friends: string[]) {
  const game = open_lobby()
  const sockets: FakeSocket[] = []
  for (const id of friends) {
    const socket = game.connect(id)
    await game.say(socket, sockets.length === 0 ? { t: 'new' } : { t: 'join', code: sockets[0]!.room.code })
    sockets.push(socket)
  }
  return { ...game, sockets, code: sockets[0]!.room.code }
}

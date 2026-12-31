// the texts for what the party server says, and sending. the messages themselves are in site/src/shared/party_protocol.ts
import { CLOSE_BAD_MESSAGE, CLOSE_BROKEN, CLOSE_IDLE, CLOSE_OTHER_TAB, CLOSE_STOPPING, type ClientMessage, type RefusalMessage } from '../../../../site/src/shared/party_protocol.ts'
import { net } from './state.ts'

export const REFUSALS: Record<string, ((message: RefusalMessage) => string) | undefined> = {
  code: () => 'No room has this code. Check it with your friend.',
  full: () => 'This room is full. 3 friends are the most.',
  wait: ({ seconds }) => `Too many wrong codes. Try again in ${seconds} seconds.`,
  rooms: () => 'All rooms are taken. Try again in a few minutes.',
  hero: () => 'Could not load your hero. Try again.',
}
export const CLOSED: Record<number, string | undefined> = {
  [CLOSE_STOPPING]: 'The game was updated. Your hero is back in town with what he had.',
  [CLOSE_BAD_MESSAGE]: 'The room closed because of a bad message.',
  [CLOSE_BROKEN]: 'The room stopped. Please make a new one.',
  [CLOSE_OTHER_TAB]: 'You opened this hero in another tab, so you left this one.',
  [CLOSE_IDLE]: 'Nobody did anything for a long time. The room is closed.',
}

export function send(message: ClientMessage | Uint8Array<ArrayBuffer>) {
  if (net.socket?.readyState === WebSocket.OPEN) net.socket.send(message instanceof Uint8Array ? message : JSON.stringify(message))
}

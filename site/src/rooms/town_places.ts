// where friends stand in town: only a picture, checked and sent on to the others in the same room
import { TOWN_POS_IN_GUILD, encode_town_pos } from '../shared/party_protocol'
import { type Member, type PartyRoom, show_room } from './party_room'
import { decode_town_pos } from './party_wire'

// a browser sends 10 a second. after a hang many come together: above the first limit only the newest is kept
const DROP_PER_SEC = 15
const CLOSE_PER_SEC = 100
const WINDOW_MS = 1000

function send_place(room: PartyRoom, member: Member, place: Uint8Array, now: number): void {
  const is_in_guild = (place[6]! & TOWN_POS_IN_GUILD) !== 0
  const guild_changed = Boolean(member.is_in_guild) !== is_in_guild
  member.town_pos = place
  member.is_in_guild = is_in_guild
  room.last_active_ms = now
  for (const other of room.members.values()) {
    if (other === member || room.game?.is_player_active(other.account.id)) continue
    try { other.socket.send(place) } catch { /* closed */ }
  }
  if (guild_changed) show_room(room)
}

// null when it is fine
export function relay_town_pos(room: PartyRoom, member: Member, raw: Uint8Array, now: number): 'bad' | 'spam' | null {
  if (now - (member.pos_window_ms ?? -Infinity) >= WINDOW_MS) {
    member.pos_window_ms = now
    member.pos_count = 0
  }
  member.pos_count = (member.pos_count ?? 0) + 1
  if (member.pos_count > CLOSE_PER_SEC) return 'spam'
  const at = decode_town_pos(raw)
  if (!at) return 'bad'
  const place = encode_town_pos(member.seat, at.x, at.y, at.facing, at.is_walking, at.is_in_guild)
  if (member.pos_count > DROP_PER_SEC) {
    member.pending_town_pos = place
    return null
  }
  member.pending_town_pos = null
  send_place(room, member, place, now)
  return null
}

// the newest place that was held back, so where somebody stops always arrives
export function flush_town_pos(room: PartyRoom, now: number): void {
  for (const member of room.members.values()) {
    const place = member.pending_town_pos
    if (!place || now - (member.pos_window_ms ?? 0) < WINDOW_MS) continue
    member.pending_town_pos = null
    member.pos_window_ms = now
    member.pos_count = 1
    send_place(room, member, place, now)
  }
}

// one player of a party that runs: what the lobby gives, and what the trip remembers about him
import type { Seat } from '../shared/party_protocol'
import type { PartyHelperInput } from './hire_helpers'
import type { SavedPlayer } from './party_saves'
import type { RoomSocket } from './room'

export interface PartyGameOptions {
  seed?: number
  now?: () => number
  on_empty?: () => void
  on_player_done?: () => void
  refresh_locks?: (account_ids: string[]) => Promise<void>
  helpers?: readonly PartyHelperInput[]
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

export interface PartyPlayerState extends SavedPlayer {
  seat: number
  who: number
  socket: RoomSocket
  name: string
  avatar_id: string
  level: number
  deepest_floor: number
  last_seq: number
  rate_window_ms: number
  rate_count: number
  last_msg_ms: number
  was_down: boolean
  is_watching: boolean
  is_connected: boolean
  is_lost: boolean
  lost_since_ms: number | null
}

export function new_player(input: PartyPlayerInput, who: number, words: readonly number[], now_ms: number): PartyPlayerState {
  return {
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
    rate_window_ms: now_ms,
    rate_count: 0,
    last_msg_ms: now_ms,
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
}

export function seats_of(players: readonly PartyPlayerState[]): Seat[] {
  return players.map((p) => ({
    seat: p.seat,
    name: p.name,
    hero: p.avatar_id,
    level: p.level,
    floor: p.deepest_floor,
    is_ready: true,
  }))
}

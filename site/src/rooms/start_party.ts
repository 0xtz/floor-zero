// from a full room to a running dungeon: locks the accounts, loads the heroes again, starts the party
import { PartyGame } from './party_game'
import { send } from './lobby_messages'
import { type Member, type PartyHero, type PartyRoom, show_room } from './party_room'

interface StartOptions {
  module: WebAssembly.Module
  now: () => number
  refresh_locks?: (account_ids: string[]) => Promise<void>
  is_stopped: () => boolean
  add_game: (game: PartyGame) => void
  delete_room: (room: PartyRoom) => void
  break_room: (room: PartyRoom) => void
  refresh_room?: (room: PartyRoom) => Promise<void>
}

// 3, 2, 1 is over: locks the accounts, then takes everybody as he is in the database now.
// since he joined, another tab may have played on
export async function start_party(room: PartyRoom, lobby: StartOptions): Promise<void> {
  if (room.is_starting) return
  const members = [...room.members.values()]
  const locked: Member[] = []
  const unlock_all = () => { for (const { account } of locked) account.unlock_account?.() }
  for (const member of members) {
    if (member.account.lock_account?.() === false) {
      // his last trip is still being saved: the next advance tries again
      unlock_all()
      return
    }
    locked.push(member)
  }
  room.is_starting = true
  let fresh: (PartyHero | null)[] | null = null
  try {
    // during a rolling deploy, wait up to 15 s for an old server to finish saving and clear in_party_since
    await Promise.all(members.map(({ account }) => account.wait_for_db_unlock?.()))
    fresh = await Promise.all(members.map(({ account }) => account.load_hero()))
    if (fresh && !fresh.includes(null)) {
      await Promise.all(members.map(({ account, hero }) => account.lock_account_db?.(hero.name)))
    }
  } catch (error) {
    console.error('lobby:start_party', error)
  }
  room.is_starting = false
  // somebody left or came, or is not ready any more
  const is_same = !lobby.is_stopped() && room.count_ends_ms !== null && lobby.now() >= room.count_ends_ms
    && members.length === room.members.size && members.every((member) => room.members.get(member.seat) === member)
  if (!is_same) return unlock_all()
  if (!fresh || fresh.includes(null)) {
    unlock_all()
    for (const member of members) {
      member.is_ready = false
      send(member.socket, { t: 'no', why: 'hero' })
    }
    lobby.break_room(room)
    return
  }
  room.count_ends_ms = null
  room.count = 0
  try {
    const game: PartyGame = new PartyGame(
      lobby.module,
      members.map((member, i) => ({
        account_id: member.account.id,
        seat: member.seat,
        socket: member.socket,
        name: member.hero.name,
        avatar_id: member.hero.avatar_id,
        level: member.hero.level,
        deepest_floor: member.hero.deepest_floor,
        save_words: fresh[i]!.save_words ?? null,
        save_hero: async (words: number[], is_final = false) => {
          await member.account.save_hero?.(member.hero.name, words, is_final)
        },
        unlock_account: () => { member.account.unlock_account?.() },
      })),
      {
        now: lobby.now,
        refresh_locks: lobby.refresh_locks,
        helpers: room.helpers,
        on_player_done: () => {
          if (room.game === game) show_room(room)
        },
        on_empty: () => {
          if (room.game === game) {
            room.game = null
            room.helpers = []
            room.count_ends_ms = null
            room.count = 0
            for (const member of room.members.values()) {
              member.is_ready = false
            }
          }
          if (room.members.size === 0) lobby.delete_room(room)
          else {
            show_room(room)
            void lobby.refresh_room?.(room)
          }
        },
      },
    )
    room.game = game
    lobby.add_game(game)
    for (const skip of game.skipped_helpers) {
      for (const member of room.members.values()) {
        send(member.socket, { t: 'helper_skip', name: skip.name, owner_name: skip.owner_name, why: skip.why })
      }
    }
    show_room(room)
  } catch (error) {
    console.error('lobby:start_party', error)
    if (!room.game) unlock_all()
    lobby.break_room(room)
  }
}

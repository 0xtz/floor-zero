// reads a hero of the room again: in town he shops and levels up after he joined
import { VALID_AVATAR_IDS } from '../shared/avatars'
import { MAX_NAME_SIGNS } from './lobby_messages'
import { type PlayerOffers, read_party_offers } from './party_offers'
import { type Member, type PartyHero, type PartyRoom, refresh_helpers } from './party_room'

export function load_offers(module: WebAssembly.Module, hero: PartyHero): PlayerOffers | null {
  try {
    return read_party_offers(module, hero.save_words ?? null, hero.avatar_id)
  } catch (error) {
    console.error('lobby:offers', error)
    return null
  }
}

async function read_again(module: WebAssembly.Module, room: PartyRoom, member: Member): Promise<void> {
  try {
    const fresh = await member.account.load_hero()
    if (!fresh || room.members.get(member.seat) !== member) return
    // keep the hero picture chosen for this room
    const chosen = member.hero.avatar_id
    member.hero = {
      ...fresh,
      name: [...fresh.name].slice(0, MAX_NAME_SIGNS).join(''),
      avatar_id: VALID_AVATAR_IDS.has(chosen) ? chosen : fresh.avatar_id,
    }
    member.offers = load_offers(module, member.hero)
    refresh_helpers(room, member)
  } catch (error) {
    console.error('lobby:refresh_member', error)
  }
}

// one at a time for each player, so nobody can flood the database. the trip itself always starts from a new read
export function refresh_member(module: WebAssembly.Module, room: PartyRoom, member: Member): Promise<void> {
  member.refreshing ??= read_again(module, room, member).finally(() => { member.refreshing = null })
  return member.refreshing
}

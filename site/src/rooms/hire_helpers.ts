// takes the helpers of the room along when the trip starts, and lets their owners pay
import { MAX_PARTY_FIGHTERS } from '../shared/blood_numbers'
import type { ServerMessage } from '../shared/party_protocol'
import type { PartyDungeon } from './party_dungeon'
import { read_party_offers } from './party_offers'
import type { PartyPlayerInput, PartyPlayerState } from './party_player'

export interface PartyHelperInput {
  owner_account_id: string
  owner_seat: number
  owner_name: string
  plate: number
  offer_num: number
  name: string
}

export type SkippedHelper = Omit<Extract<ServerMessage, { t: 'helper_skip' }>, 't'> & { owner_seat: number }

// gives back who paid, and which helpers cannot come and why
export function hire_helpers(
  module: WebAssembly.Module, dungeon: PartyDungeon, players: readonly PartyPlayerState[],
  inputs: readonly PartyPlayerInput[], helpers: readonly PartyHelperInput[],
) {
  const skipped: SkippedHelper[] = []
  const paid_owners = new Set<PartyPlayerState>()
  let hired_count = 0
  const words_by_account = new Map(inputs.map((input) => [input.account_id, input.save_words]))
  for (const helper of helpers) {
    const owner = players.find((p) => p.account_id === helper.owner_account_id)
    if (!owner) {
      skipped.push({ owner_seat: helper.owner_seat, owner_name: helper.owner_name, name: helper.name, why: 'full' })
      continue
    }
    const ok = dungeon.hire(owner.who, helper.plate, helper.offer_num)
    if (ok) {
      hired_count += 1
      paid_owners.add(owner)
      continue
    }
    let why: SkippedHelper['why'] = 'gold'
    if (players.length + hired_count >= MAX_PARTY_FIGHTERS) {
      why = 'full'
    } else {
      const fresh_offers = read_party_offers(module, words_by_account.get(owner.account_id), owner.avatar_id)
      if (!fresh_offers || fresh_offers.offer_num !== helper.offer_num) why = 'changed'
      else {
        const target = fresh_offers.offers[helper.plate]
        why = target && fresh_offers.gold < target.price ? 'gold' : 'changed'
      }
    }
    skipped.push({ owner_seat: owner.seat, owner_name: helper.owner_name, name: helper.name, why })
  }
  return { paid_owners, skipped }
}

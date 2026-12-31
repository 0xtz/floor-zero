// tests: town friend interpolation and Guild hiding. run: bun game/web/src/party/town.test.ts
import assert from 'node:assert/strict'
import { encode_town_pos } from '../../../../site/src/shared/party_protocol.ts'
import { party } from './state.ts'
import {
  clear_town_friends, get_town_friends, is_seat_in_guild, receive_town_pos, reset_town_sender,
} from './town.ts'

clear_town_friends()
reset_town_sender()
party.room = {
  t: 'room',
  code: 'AB3CD',
  me: 1,
  count: 0,
  is_playing: false,
  seats: [
    { seat: 1, name: 'Alice', hero: 'explorer', level: 0, floor: 0, is_ready: false },
    { seat: 2, name: 'Bob', hero: 'moss_scout', level: 0, floor: 0, is_ready: false },
  ],
}
party.is_playing = false

// Bob moves from x=900 to x=1000 between t=1000 and t=1100
assert.equal(receive_town_pos(encode_town_pos(2, 900, 780, 2, true, false), 1000).ok, true)
assert.equal(receive_town_pos(encode_town_pos(2, 1000, 780, 2, true, false), 1100).ok, true)

// at now=1170 -> late=1050 (halfway between 1000 and 1100 -> x=950)
const mid = get_town_friends(1170)
assert.equal(mid.length, 1)
assert.equal(mid[0]!.name, 'Bob')
assert.equal(mid[0]!.numbers[0], 950)
assert.equal(mid[0]!.numbers[1], 780)
assert.equal(mid[0]!.numbers[2], 2)
assert.equal(mid[0]!.numbers[6], 1) // WALKS

// Bob enters the Guild: hidden from town, guild flag set
const entered = receive_town_pos(encode_town_pos(2, 1098, 792, 1, false, true), 1200)
assert.equal(entered.guild_changed, true)
assert.equal(is_seat_in_guild(2), true)
assert.equal(get_town_friends(1320).length, 0)

// Bob leaves the Guild: visible again at his new spot
const left = receive_town_pos(encode_town_pos(2, 1098, 792, 0, false, false), 1400)
assert.equal(left.guild_changed, true)
assert.equal(is_seat_in_guild(2), false)
const back = get_town_friends(1520)
assert.equal(back.length, 1)
assert.equal(back[0]!.numbers[0], 1098)

clear_town_friends()
party.room = null

console.log('town.test.ts: all checks passed')

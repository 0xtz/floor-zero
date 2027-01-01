// run: bun game/web/src/map/hit_feel.test.ts
import assert from 'node:assert/strict'
import { FOE_AIM, FOE_BLOCKED, FOE_CHARGE, FOE_CHILLED, FOE_HURT, FOE_STUNNED, HOLDS_JUMP, HOLDS_SWING } from '../../../../site/src/shared/blood_numbers.ts'
import { LOOK_PX, add_shake, follow, new_follow, new_shake, shake_offset } from './camera.ts'
import { EARLY_MS, early_bits, forget_early, press_early } from './early.ts'
import { CATCH_MS, draw_held, held_swing, new_feel, stop_foe, track_foes, type FoeFeel } from './hit_feel.ts'

// kind, x, y, way, state, state_ms, hp
const foe = (kind: number, state: number, state_ms: number, hp: number) => [kind, 0, 0, 0, state, state_ms, hp]

// the dead one leaves the list: the others keep their own hp
const feels: FoeFeel[] = []
track_foes(feels, [...foe(0, 4, 590, 0), ...foe(0, 1, 0, 1), ...foe(0, 1, 0, 0.5)])
const second = feels[1]
assert.deepEqual(track_foes(feels, [...foe(0, 1, 16, 1), ...foe(0, 21, 16, 0.5)]).hurt, [])
assert.equal(feels[0], second)
assert.deepEqual(track_foes(feels, [...foe(0, 2, 0, 1), ...foe(0, 1, 32, 0.25)]).hurt, [1])
assert.equal(track_foes(feels, [...foe(0, 3, 0, 1), ...foe(0, 1, 48, 0.25)]).is_strike, true)

// a hit on armour is told apart from a real one
const armoured: FoeFeel[] = []
track_foes(armoured, foe(0, 1, 0, 1))
assert.deepEqual(track_foes(armoured, foe(0, 1 + FOE_CHILLED + FOE_BLOCKED, 16, 0.9)), { hurt: [], blocked: [0], is_strike: false, slams: [], crashes: [] })

// a slam is felt once, as it lands
const golem: FoeFeel[] = []
track_foes(golem, foe(0, 8, 880, 1))
assert.deepEqual(track_foes(golem, foe(0, 9, 0, 1)).slams, [0])
assert.deepEqual(track_foes(golem, foe(0, 9, 16, 1)).slams, [])

// so is a charge that ends at a wall, also while it is hit and cold
const brute: FoeFeel[] = []
track_foes(brute, foe(0, FOE_AIM, 780, 1))
const charging = track_foes(brute, foe(0, FOE_CHARGE, 0, 1))
assert.deepEqual([charging.is_strike, charging.crashes], [true, []])
assert.deepEqual(track_foes(brute, foe(0, FOE_STUNNED + FOE_HURT + FOE_CHILLED, 0, 0.9)).crashes, [0])
assert.deepEqual(track_foes(brute, foe(0, FOE_STUNNED, 16, 0.9)).crashes, [])

// held still, then caught up without a jump
const feel = new_feel(0, 1, 0, 1)
draw_held(feel, 0, 100, 50, 0, 1)
stop_foe(feel, 16, 60)
assert.deepEqual([draw_held(feel, 16, 130, 50, 2, 1).x, feel.row], [100, 2])
assert.deepEqual([draw_held(feel, 70, 130, 50, 0, 3).x, feel.row, feel.pose], [100, 2, 1])
assert.equal(draw_held(feel, 76 + CATCH_MS / 2, 130, 50, 0, 3).x, 115)
assert.equal(draw_held(feel, 76 + CATCH_MS, 130, 50, 0, 3).x, 130)

const stop = { at: 0, ms: 100, held_at: 10 }
assert.equal(held_swing(stop, 50, 60), 10)
assert.equal(held_swing(stop, 100 + CATCH_MS, 160), 160)
assert.equal(held_swing(stop, 50, 0), 0)

// he walks right for 2 s: every frame rate ends up in the same place
const walk = (ms: number) => {
  const f = new_follow()
  follow(f, 0, 0, 0, 800, 600, true)
  for (let now = ms; now <= 2000; now += ms) follow(f, now, now * 0.2, 0, 800, 600, false)
  return f
}
const [fast, slow] = [walk(5), walk(40)]
assert(Math.abs(fast.off_x - slow.off_x) < 1, `${fast.off_x} ${slow.off_x}`)
assert(fast.off_x > 20 - LOOK_PX && fast.off_x < LOOK_PX && Number.isInteger(fast.shown_x))
follow(fast, 2016, 2000, 0, 800, 600, false)
assert.equal(fast.shown_x, 0, 'a big jump snaps')

const shake = new_shake()
add_shake(shake, 0, 5, 180)
add_shake(shake, 10, 3, 120)
assert.equal(shake.px, 5)
assert.deepEqual(shake_offset(shake, 180), [0, 0])

press_early(HOLDS_SWING | HOLDS_JUMP, 1000)
assert.equal(early_bits(1000 + EARLY_MS - 1), HOLDS_SWING | HOLDS_JUMP)
assert.equal(early_bits(1000 + EARLY_MS), 0)
press_early(HOLDS_SWING, 2000)
forget_early()
assert.equal(early_bits(2001), 0)
console.log('ok')

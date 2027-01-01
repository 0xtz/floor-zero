// run: bun game/web/src/map/weapon_trail.test.ts
import assert from 'node:assert/strict'
import { SWING_MS } from '../../../../site/src/shared/blood_numbers.ts'
import catalog from '../../art/catalog.js'
import { TRAIL_END_MS, TRAIL_SIZE, WEAPONS, new_beat, next_beat, swing_pose, trail_ends, trail_pixel } from './weapon_trail.ts'

// everyone who can fight has a weapon, and its trail fits in the picture
const fighters = Object.keys(catalog.heroes_map).filter(name => name.endsWith('_1')).map(name => name.slice(0, -2))
assert.deepEqual(Object.keys(WEAPONS).sort(), fighters.sort())

const half = TRAIL_SIZE / 2
const count = (name: string, head: number, tail: number, is_power: boolean, where = (_x: number, _y: number) => true) => {
  let found = 0
  for (let y = -half; y <= half; y++) for (let x = -half; x <= half; x++) if (where(x, y) && trail_pixel(WEAPONS[name]!, x, y, head, tail, is_power) > 0) found++
  return found
}
for (const name of fighters) {
  assert(count(name, 1, 0, false) > 40, `${name} has a trail`)
  assert(count(name, 1, 0, false, x => x > 0) > count(name, 1, 0, false, x => x < 0), `${name} swings ahead`)
  assert.equal(count(name, 1, 1, false), 0, `${name}: it ends`)
  for (const is_power of [false, true]) assert.equal(count(name, 1, 0, is_power, (x, y) => Math.max(Math.abs(x), Math.abs(y)) >= half - 1), 0, `${name} is cut off`)
}
assert(count('axe_bulwark', 1, 0, false) > count('rose_blade', 1, 0, false) * 2, 'an axe is heavier')
assert.equal(count('wind_rapier', 1, 0, false, x => x < 0), 0, 'a rapier only goes ahead')

for (const name of ['green_archmage', 'dawn_patron']) {
  assert.equal(count(name, 1, 0, false, x => x < 5), 0, `${name} casts from the tip of the staff, no cut`)
  assert(count(name, 1, 0.9, false) < count(name, 1, 0, false), `${name}: the light fades`)
}

assert.deepEqual([0, 40, 80, 300, SWING_MS - 1].map(swing_pose), [0, 1, 2, 3, 3])
assert.deepEqual(trail_ends(0), { head: 0, tail: 0 })
assert.deepEqual(trail_ends(TRAIL_END_MS), { head: 1, tail: 1 })

// some swings have a trail, by luck, and it stays the same through a whole swing
const beat = new_beat()
const swing = (luck: number, is_power = false) => {
  const shown = [0, 16, 75, 75, 70, 200, SWING_MS].map(ms => next_beat(beat, ms, is_power, () => luck))
  assert.equal(new Set(shown).size, 1, 'it does not change during a swing')
  return shown[0]
}
assert.deepEqual([0.9, 0.9, 0.9, 0.9, 0.9].map(luck => swing(luck)), [false, false, false, true, false], 'never more than 3 plain')
assert.deepEqual([0, 0, 0, 0].map(luck => swing(luck)), [true, true, false, true], 'never more than 2 trails')
assert.equal(swing(0.9, true), true, 'a Power Strike always has one')
assert.equal(swing(0.9), false)
console.log('ok')

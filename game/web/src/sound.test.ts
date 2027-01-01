// run after ./run.sh build: bun game/web/src/sound.test.ts
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { MUSIC_COUNT, SOUND_COUNT, VOICE_COUNT, VOICE_GOBLIN, VOICE_KINDS } from '../../../site/src/shared/blood_numbers.ts'
import type { GameExports } from '../../../site/src/shared/game_exports.ts'
import { MUSIC, SOUNDS, find_sounds, make_music, make_sound, type Heard, type SoundName } from './sound.ts'

const { instance } = await WebAssembly.instantiate(readFileSync(new URL('../surface.wasm', import.meta.url)), {})
const e = instance.exports as unknown as GameExports
e.__wasm_call_ctors?.()

const RATE = 48000
const peak = (samples: Float32Array) => samples.reduce((most, value) => {
  assert(Number.isFinite(value))
  return Math.max(most, Math.abs(value))
}, 0)
// 0 is the same sound, 1 has nothing in common
const unlike = (a: Float32Array, b: Float32Array) => {
  let ab = 0, aa = 0, bb = 0
  for (let i = 0; i < Math.min(a.length, b.length); i++) { ab += a[i] * b[i]; aa += a[i] ** 2; bb += b[i] ** 2 }
  return 1 - Math.abs(ab) / Math.sqrt(aa * bb)
}
const MANY: SoundName[] = ['step', 'swing', 'hit', 'hurt', 'monster_attack', 'monster_fall', 'wall_crack', 'clank', 'stone_pickup']

assert.equal(Object.keys(SOUNDS).length, SOUND_COUNT)
const started = performance.now()
const made = Object.entries(SOUNDS).map(([name, number]) => {
  const kinds: Float32Array[] = []
  for (let samples; (samples = make_sound(e, number, kinds.length, RATE)).length;) kinds.push(samples)
  return [name as SoundName, kinds] as const
})
console.log('all effects', Math.round(performance.now() - started), 'ms to make')
for (const [name, kinds] of made) {
  assert(kinds.length >= (MANY.includes(name) ? 4 : 2), `${name}: ${kinds.length} kinds`)
  kinds.forEach((samples, i) => {
    const loudest = peak(samples)
    assert(loudest > 0.1 && loudest < 0.95, `${name} ${loudest}`)
    assert(samples[0] === 0 && samples.at(-1) === 0, `${name} clicks`)
    for (const other of kinds.slice(i + 1)) assert(unlike(samples, other) > 0.03, `${name}: two kinds alike`)
  })
}
for (const [name, kinds] of made) if (name.startsWith('monster_')) assert.equal(kinds.length, VOICE_COUNT * VOICE_KINDS, name)
for (const wrong of [SOUND_COUNT, 1000, -1]) assert.equal(make_sound(e, wrong, 0, RATE).length, 0)
assert.equal(make_sound(e, SOUNDS.hit, 99, RATE).length, 0)
assert.equal(make_sound(e, SOUNDS.hit, 0, 0).length, 0)
assert.equal(make_music(e, MUSIC_COUNT, 24000).length, 0)

// making them again takes the same memory again
const memory = e.memory.buffer.byteLength
for (const [name, number] of Object.entries(MUSIC)) {
  const started_music = performance.now()
  const samples = make_music(e, number, 24000)
  console.log(name, Math.round(performance.now() - started_music), 'ms to make')
  const loudest = peak(samples)
  assert(loudest > 0.1 && loudest < 0.95 && samples.length >= 40 * 24000, `${name} ${loudest}`)
  // the loop has no jump where it starts over
  assert(Math.abs(samples[0] - samples.at(-1)!) < 0.05, `${name} seam`)
}
const grown = e.memory.buffer.byteLength
assert(grown < memory + 40e6, `memory grew by ${grown - memory}`)
for (let i = 0; i < 2; i++) {
  for (const number of Object.values(MUSIC)) make_music(e, number, 24000)
  for (const number of Object.values(SOUNDS)) make_sound(e, number, 0, RATE)
}
assert.equal(e.memory.buffer.byteLength, grown, 'memory grows for ever')

const still: Heard = { floor: 1, height: 0, swing_ms: 380, is_power: 0, safe_ms: 0, fall_ms: 0, power_part: 0, stones: 0, explosions: 0, bolts: 0, glows: 0, chests: 0, foes: [] }
const hears = (old: Partial<Heard>, now: Partial<Heard>, names: string[]) => assert.deepEqual([...find_sounds({ ...still, ...old }, { ...still, ...now }).keys()].sort(), names.sort())
hears({}, {}, [])
hears({ stones: 3 }, { floor: 2 }, [])
hears({}, { height: 2 }, ['jump'])
hears({ height: 2 }, {}, ['land'])
hears({}, { swing_ms: 0 }, ['swing'])
hears({ swing_ms: 0 }, { swing_ms: 16 }, [])
hears({}, { swing_ms: 0, is_power: 1 }, ['power_strike'])
hears({}, { safe_ms: 600 }, ['hurt'])
hears({}, { safe_ms: 600, fall_ms: 16 }, ['fall'])
hears({ stones: 1 }, {}, ['stone_pickup'])
hears({}, { glows: 1 }, ['power_ready'])
hears({ glows: 1 }, {}, [])
hears({}, { bolts: 1 }, ['bolt'])
hears({}, { chests: 1 }, ['chest_open'])
hears({}, { dash: 1 }, ['dash'])
hears({ stairs_state: 1 }, { stairs_state: 2 }, ['stairs_open'])
hears({ stairs_state: 2 }, { stairs_state: 2 }, [])
hears({ rush_state: 0 }, { rush_state: 1 }, ['rush_horn'])
hears({ rush_state: 1 }, { rush_state: 1 }, [])
hears({ rush_state: 1 }, { rush_state: 2 }, [])
hears({}, { shots: 1 }, ['shot'])
hears({}, { rings: 1 }, ['ring'])
hears({ heals: 0, is_guard: false }, { heals: 1, is_guard: false }, ['heal'])
hears({ chills: 0 }, { chills: 1 }, ['chill'])
hears({ is_guard: false, is_rage: true }, { is_guard: true, is_rage: false }, ['guard'])
hears({ is_guard: true, is_rage: false }, { is_guard: false, is_rage: true }, ['rage'])
const foe = (state: number, state_ms = 0, hp = 1) => ({ state, state_ms, hp })
hears({ foes: [foe(1)] }, { foes: [foe(1), foe(5)] }, ['wall_crack'])
hears({ foes: [foe(1)] }, { foes: [foe(4, 0, 0)] }, ['hit', 'monster_fall'])
hears({ foes: [foe(2, 440)] }, { foes: [foe(3)] }, ['monster_attack'])
hears({ foes: [foe(2, 440)] }, { foes: [foe(6)] }, ['monster_attack'])
hears({ foes: [foe(6, 300)] }, { foes: [foe(3)] }, [])
hears({ foes: [foe(1)] }, { foes: [foe(8)] }, ['monster_windup'])
hears({ foes: [foe(8, 890)] }, { foes: [foe(9)] }, ['slam'])
hears({ foes: [foe(1)] }, { foes: [foe(10)] }, ['monster_windup'])
hears({ foes: [foe(10, 790)] }, { foes: [foe(11)] }, ['monster_attack'])
hears({ foes: [foe(11, 900)] }, { foes: [foe(3)] }, [])
hears({ foes: [foe(11, 900)] }, { foes: [foe(12)] }, ['slam'])
// the first one is gone, the other two did nothing new
hears({ foes: [foe(4, 590, 0), foe(2, 10), foe(1, 0, 0.5)] }, { foes: [foe(2, 26), foe(1, 0, 0.5)] }, [])
hears({ foes: [foe(4, 590, 0), foe(4, 100, 0)] }, { foes: [foe(4, 116, 0)] }, [])
assert.equal(find_sounds({ ...still, foes: [foe(1)] }, { ...still, foes: [{ ...foe(2), voice: VOICE_GOBLIN }] }).get('monster_windup'), VOICE_GOBLIN)
console.log('ok')

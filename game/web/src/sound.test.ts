// run: bun game/web/src/sound.test.ts
import assert from 'node:assert/strict'
import { MUSIC, SOUNDS, find_sounds, make_music, make_samples, note_hz, type Heard } from './sound.ts'

const peak = (samples: Float32Array) => samples.reduce((most, value) => {
  assert(Number.isFinite(value))
  return Math.max(most, Math.abs(value))
}, 0)
for (const [name, layers] of Object.entries(SOUNDS)) {
  const loudest = peak(make_samples(layers, 48000))
  assert(loudest > 0.1 && loudest <= 1, `${name} ${loudest}`)
}
assert.equal(note_hz('A4'), 440)
for (const [name, song] of Object.entries(MUSIC)) {
  assert.equal(song.melody.notes.trim().split(/\s+/).length, song.chords.length * 8, `${name}: 8 steps a bar`)
  const started = performance.now()
  const loudest = peak(make_music(song, 24000))
  console.log(name, 'peak', loudest.toFixed(2), Math.round(performance.now() - started), 'ms to make')
  assert(loudest > 0.2 && loudest <= 1, `${name} ${loudest}`)
}

const still: Heard = { floor: 1, height: 0, swing_ms: 380, is_power: 0, safe_ms: 0, fall_ms: 0, power_part: 0, stones: 0, explosions: 0, bolts: 0, glows: 0, chests: 0, foes: [] }
const hears = (old: Partial<Heard>, now: Partial<Heard>, names: string[]) => assert.deepEqual([...find_sounds({ ...still, ...old }, { ...still, ...now })].sort(), names.sort())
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
// the first one is gone, the other two did nothing new
hears({ foes: [foe(4, 590, 0), foe(2, 10), foe(1, 0, 0.5)] }, { foes: [foe(2, 26), foe(1, 0, 0.5)] }, [])
hears({ foes: [foe(4, 590, 0), foe(4, 100, 0)] }, { foes: [foe(4, 116, 0)] }, [])
console.log('ok')

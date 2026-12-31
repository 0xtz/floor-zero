// a party through the exports a server calls: 4 players go down together, bad calls are refused, a step takes less than 1 ms.
// run: bun game/web/src/party.test.ts
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { GameExports } from './types.ts'

const STEP_MS = 50
// 30 minutes of play
const STEPS = 36000
const KEY = { swing: 1, power: 2, v: 32768, z: 65536 }
// see write_party in party/state.blood
const PARTY_HEADER = 62, PLACES_AT = 39, TICK_HEADER = 25, FOE = 7
const OUT_WORDS = 1200, TEXT_BYTES = 1024

const module = new WebAssembly.Module(readFileSync(new URL('../surface.wasm', import.meta.url)))
const { exports: e } = new WebAssembly.Instance(module, {}) as unknown as { exports: GameExports }
e.__wasm_call_ctors?.()
const ptr = e.blood_alloc(OUT_WORDS * 4, 16) >>> 0
const text_ptr = e.blood_alloc(TEXT_BYTES, 16) >>> 0

const join = (party: bigint, words: number[], look: number) => {
  new Uint32Array(e.memory.buffer, ptr, words.length).set(words)
  return e.read_surface_party_join(party, ptr, words.length, look)
}
const state_of = (party: bigint, who: number) => new Float32Array(e.memory.buffer, ptr, e.read_surface_party_state(party, who, ptr, OUT_WORDS, text_ptr, TEXT_BYTES) >>> 0).slice()
const text_of = (view: Float32Array) => new TextDecoder().decode(new Uint8Array(e.memory.buffer, text_ptr, view[0])).split('\n')
const save_of = (party: bigint, who: number) => [...new Uint32Array(e.memory.buffer, ptr, e.read_surface_party_save(party, who, ptr, OUT_WORDS) >>> 0)]

function make_save(level: number) {
  const words = new Array(53).fill(0)
  words[0] = 1
  words[1] = level
  words[2] = 100000
  words[5] = 1
  words[6] = 1
  words[10] = 10
  words[38] = level * 2
  return words
}
function open_party(seed: number, levels: number[]) {
  const party = e.read_surface_party_open(seed)
  assert(party !== 0n)
  levels.forEach((level, i) => assert.equal(join(party, make_save(level), i), i))
  return party
}

// bad calls. a trap would end this test, and on a server all parties of this instance
{
  const party = open_party(1, [2, 3])
  for (const handle of [0n, 1n, 2n ** 64n - 1n, e.open_surface(1280, 720, 1)]) {
    assert.equal(join(handle, make_save(1), 0), -1)
    assert(!e.read_surface_party_keys(handle, 0, 0, 0, 0) && !e.read_surface_party_step(handle, STEP_MS))
    assert(!e.read_surface_party_lost(handle, 0, 1))
    assert.equal(state_of(handle, 0).length + save_of(handle, 0).length, 0)
    assert(!e.read_surface_party_close(handle))
  }
  for (const words of [[], [1], make_save(1).slice(0, 52), [...make_save(1), 0], make_save(1).fill(0xffffffff), make_save(1).fill(0), make_save(5000)]) assert.equal(join(party, words, 0), -1)
  assert.equal(join(party, make_save(1), 18), -1)
  assert.equal(join(party, make_save(1), -1), -1)
  for (const [who, dx, dy, held] of [[2, 0, 0, 0], [-1, 0, 0, 0], [0, 2, 0, 0], [0, 0, -2, 0], [0, 0, 0, 131072], [0, 0, 0, -1]]) assert(!e.read_surface_party_keys(party, who, dx, dy, held))
  assert.equal(state_of(party, 2).length + save_of(party, 2).length, 0)
  assert(!e.read_surface_party_lost(party, 2, 1))
  assert.equal(e.read_surface_party_state(party, 0, ptr, 10, text_ptr, TEXT_BYTES) + e.read_surface_party_state(party, 0, ptr, OUT_WORDS, text_ptr, 2) + e.read_surface_party_save(party, 0, ptr, 52), 0)
  // the party is as good as before
  assert(e.read_surface_party_step(party, 0xffffffff))
  assert.equal(join(party, make_save(1), 0), -1)
  assert.equal(state_of(party, 0)[PLACES_AT + 2], 1)
  assert.equal(text_of(state_of(party, 1))[0], 'Floor 1 · defeat 7 · level 0+')
  assert.equal(save_of(party, 1)[1], 3)
  assert(e.read_surface_party_close(party) && !e.read_surface_party_close(party) && !e.read_surface_party_step(party, STEP_MS))
}

// 4 strong heroes who fight all the time, only the steps are timed. a new party when nobody is left, or on the safe floor, where nothing happens
const open_full = (seed: number) => open_party(seed, [7, 8, 9, 10])
let party = open_full(1), parties = 1, memory = 0, deepest = 0
const times: number[] = []
for (let step = 0; step < STEPS; step++) {
  for (let who = 0; who < 4 && step % 4 === 0; who++) {
    const view = state_of(party, who).slice(PARTY_HEADER)
    const foes = Array.from({ length: view[9] === 3 ? 0 : view[12] }, (_, i) => ({ dx: view[TICK_HEADER + i * FOE + 1] - view[0], dy: view[TICK_HEADER + i * FOE + 2] - view[1] }))
    foes.sort((a, b) => Math.hypot(a.dx, a.dy) - Math.hypot(b.dx, b.dy))
    // open stairs: up to them now and then
    const goal = view[9] === 2 && step % 1200 > 800 ? { dx: view[7] - view[0], dy: view[8] - view[1] } : foes[0] ?? { dx: 0, dy: 0 }
    const way = (far: number) => Math.abs(far) < 20 ? 0 : Math.sign(far)
    assert(e.read_surface_party_keys(party, who, way(goal.dx), way(goal.dy), KEY.swing | KEY.power | KEY.v | KEY.z))
    deepest = Math.max(deepest, view[10])
  }
  const started = performance.now()
  const is_on = e.read_surface_party_step(party, STEP_MS)
  times.push(performance.now() - started)
  if (!is_on || state_of(party, 0)[PARTY_HEADER + 10] === 6) {
    assert(e.read_surface_party_close(party))
    party = open_full(++parties)
  }
  if (step === STEPS / 4) memory = e.memory.buffer.byteLength
}
const mean = times.reduce((sum, ms) => sum + ms, 0) / STEPS
times.sort((a, b) => a - b)
const at = (part: number) => times[Math.floor(STEPS * part)]
console.log(`${STEPS} steps with 4 players, ${parties} parties, down to floor ${deepest}: mean ${(mean * 1000).toFixed(1)} us, median ${(at(0.5) * 1000).toFixed(1)}, 99.9% under ${(at(0.999) * 1000).toFixed(1)}, slowest ${(times[STEPS - 1] * 1000).toFixed(0)}`)
// the mean: a busy computer makes single steps slow
assert(mean < 1, 'a step takes 1 ms or more')
assert(deepest > 1, 'nobody ever went down')
assert.equal(e.memory.buffer.byteLength, memory, 'the memory grows')

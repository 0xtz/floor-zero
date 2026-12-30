// a helper follows a hero who walks around at random: 200 walks of 60 seconds on each of the 10 floors, in the real game.
// run: node game/web/helper.test.mjs [GAME.wasm]   (default: surface.wasm next to this file)
//      add --where to list where he had to appear beside the hero
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { fileURLToPath } from 'node:url'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'

const WALKS = 200
const WALK_MS = 60000
const FLOORS = 10
// at most 1 in this many walks may need the "appears beside me" rule
const MOST_APPEAR = 0.1
const FAR_PX = 500
const FAR_MS = 3000

// same numbers as in map.js and floor_zero_ui.blood
const KEY = { swing: 1, power: 2, jump: 4, potion: 8, big_potion: 16, v: 32768, z: 65536 }
const HEADER = 25, FOE = 7, STONE = 3, PROP = 5, HELPER = 8
const TILE = 48, FEET_HALF = 15, FEET_DEPTH = 14
const IN_TOWN = 3
const WALK_LOOKS = [1, 5, 8, 12] // moss_scout, rose_blade, spark_runner, wind_rapier: V is a dash
const LAST_FLOOR = 10
const OUT_WORDS = 1024

function make_random(seed) {
  let a = seed * 0x9e3779b1 >>> 0
  const next = () => {
    a = a + 0x6d2b79f5 >>> 0
    let t = Math.imul(a ^ a >>> 15, a | 1)
    t ^= t + Math.imul(t ^ t >>> 7, t | 61)
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
  return { below: n => Math.floor(next() * n), chance: part => next() < part }
}

function open_game(module, helpers) {
  const { exports: e } = new WebAssembly.Instance(module, {})
  e.__wasm_call_ctors?.()
  const handle = e.open_surface(1280, 720, 1)
  const ptr = e.blood_alloc(8192, 16) >>> 0
  const write = words => new Uint32Array(e.memory.buffer, ptr, words.length).set(words)
  for (const look of helpers) assert(e.read_surface_helper(handle, look), 'the helper was refused')
  return {
    load(words, look) {
      write(words)
      assert(e.read_surface_load(handle, ptr, words.length), 'the save was refused')
      write([look, 0, 1, 60, 40, 0])
      assert(e.read_surface_settings_load(handle, ptr, 6), 'the look was refused')
    },
    tick: (dx, dy, held, ms) => new Float32Array(e.memory.buffer, ptr, e.read_surface_tick(handle, dx, dy, held, ms, ptr, OUT_WORDS) >>> 0).slice(),
    save: () => new Uint32Array(e.memory.buffer, ptr, e.read_surface_save(handle, ptr, OUT_WORDS) >>> 0).slice(),
    room: () => new TextDecoder().decode(new Uint8Array(e.memory.buffer, ptr, e.read_surface_room(handle, ptr, 8192) >>> 0)).split('\n'),
  }
}

const helpers_at = view => HEADER + view[12] * FOE + view[19] * STONE + view[20] * PROP
const find_helpers = view => {
  const list = []
  for (let at = helpers_at(view); at < view.length; at += HELPER) list.push({ x: view[at], y: view[at + 1], look: view[at + 3], hp: view[at + 5], is_walking: view[at + 6] === 1 })
  return list
}
const is_wall = (room, x, y) => room[Math.floor(y / TILE)]?.[Math.floor(x / TILE)] !== '.'
const feet_fit = (room, x, y) => [x - FEET_HALF, x + FEET_HALF].every(side => !is_wall(room, side, y) && !is_wall(room, side, y - FEET_DEPTH))

function make_save(random, floor) {
  const words = new Array(50).fill(0)
  const level = floor + random.below(8)
  words[0] = 1
  words[1] = level
  words[2] = 100000
  words[6] = floor
  words[11] = random.chance(0.5) ? 3 : 0 // Quick Feet
  words[18] = words[19] = 99 // potions, so he walks and is not dead
  words[43] = LAST_FLOOR // all stairs are open
  return words
}

// walks at random keys, along walls, to random places and through doors
function pick_goal(random, view, room) {
  const what = random.below(100)
  if (what < 45) return { dx: random.below(3) - 1, dy: random.below(3) - 1 }
  if (what < 50) return { x: view[7], y: view[8] }
  if (what < 52) return { x: view[14], y: view[15] }
  for (;;) {
    const x = (2 + random.below(room[0].length - 4)) * TILE + 24, y = (4 + random.below(room.length - 5)) * TILE + 24
    if (feet_fit(room, x, y)) return { x, y }
  }
}
const way = far => Math.abs(far) < 6 ? 0 : Math.sign(far)

function walk(module, seed, floor, seen) {
  const random = make_random(seed * 100 + floor)
  const look = WALK_LOOKS[random.below(WALK_LOOKS.length)]
  const game = open_game(module, [1])
  const alone = seed % 10 === 0 ? open_game(module, []) : null
  const words = make_save(random, floor)
  const start = () => { game.load(words, look); alone?.load(words, look) }
  start()
  // the fastest a helper can walk: Quick Feet, and 20% more when he is far away
  const most_px = ms => (160 + (3 + words[1]) * 5) * 0.65 * 1.2 * 1.2 * ms / 1000 + 0.6
  let view = null, room = null, goal = {}, left = 0, keys = 0, ms = 16, far_ms = 0, appeared = 0, blocked = 0
  for (let time = 0; time < WALK_MS; time += ms) {
    if (view && left <= 0) {
      left = 150 + random.below(2500)
      goal = pick_goal(random, view, room)
      ms = random.chance(0.8) ? 16 : 7 + random.below(43)
      keys = random.chance(0.8) ? KEY.swing : 0
      if (random.chance(0.15)) keys |= KEY.jump
      if (random.chance(0.4)) keys |= KEY.v
    }
    left -= ms
    const dx = goal.dx ?? (view ? way(goal.x - view[0]) : 0), dy = goal.dy ?? (view ? way(goal.y - view[1]) : 0)
    const held = keys | (random.chance(0.01) ? KEY.potion | KEY.big_potion : 0)
    const next = game.tick(dx, dy, held, ms)
    const where = `floor ${next[10]} walk ${seed} at ${Math.round(time / 1000)} s`
    if (alone) {
      const other = alone.tick(dx, dy, held, ms)
      assert.deepEqual(next.slice(0, other.length), other, `${where}: the fight is not the one without a helper`)
      assert.deepEqual(game.save(), alone.save(), `${where}: the save is not the one without a helper`)
      seen.compared++
    }
    if (next[9] === IN_TOWN && next[10] === 0) {
      assert.equal(find_helpers(next).length, 0, `${where}: he is shown in town`)
      seen.homes++
      start()
      view = null
      goal = {}
      far_ms = 0
      continue
    }
    const [he, ...others] = find_helpers(next)
    assert(he && others.length === 0 && he.look === 1 && he.hp === 1, `${where}: not one whole helper`)
    const is_new_floor = !view || view[10] !== next[10]
    if (is_new_floor) {
      room = game.room()
      seen.floors += view !== null
      assert(Math.hypot(he.x - next[0], he.y - next[1]) < 60, `${where}: he did not come along`)
      left = 0
    }
    assert(feet_fit(room, he.x, he.y), `${where}: in a wall at ${he.x} ${he.y}`)
    const far = Math.hypot(he.x - next[0], he.y - next[1])
    far_ms = far > FAR_PX ? far_ms + ms : 0
    assert(far_ms <= FAR_MS, `${where}: ${Math.round(far)} px away for ${far_ms} ms`)
    seen.farthest = Math.max(seen.farthest, far)
    if (!is_new_floor) {
      const old = find_helpers(view)[0]
      const moved = Math.hypot(he.x - old.x, he.y - old.y)
      seen.dashes += next[24] > view[24]
      seen.jumps += next[3] > 0 && view[3] === 0
      seen.hits += next[6] > view[6]
      blocked += (dx || dy) && next[0] === view[0] && next[1] === view[1] ? 1 : 0
      seen.crossed += moved > 0 && far < 20 && Math.hypot(old.x - view[0], old.y - view[1]) >= 20
      if (moved > most_px(ms)) {
        appeared++
        seen.places.push(`${where}: from ${Math.round(old.x)},${Math.round(old.y)} hero ${Math.round(next[0])},${Math.round(next[1])}`)
      }
    }
    view = next
  }
  seen.corners += blocked > 0
  seen.appeared += appeared
  return appeared > 0
}

if (!isMainThread) {
  const module = new WebAssembly.Module(readFileSync(workerData.file))
  for (const { seed, floor } of workerData.jobs) {
    const seen = { compared: 0, homes: 0, floors: 0, farthest: 0, dashes: 0, jumps: 0, hits: 0, corners: 0, crossed: 0, appeared: 0, places: [] }
    const needed = walk(module, seed, floor, seen)
    parentPort.postMessage({ floor, needed, seen })
  }
} else {
  const started = performance.now()
  const file = process.argv.slice(2).find(arg => !arg.startsWith('--')) ?? fileURLToPath(new URL('./surface.wasm', import.meta.url))
  const jobs = []
  for (let seed = 1; seed <= WALKS; seed++) for (let floor = 1; floor <= FLOORS; floor++) jobs.push({ seed, floor })
  const worker_count = Math.max(1, Math.floor(availableParallelism() / 2))
  const table = {}, places = []
  let done = 0
  await Promise.all(Array.from({ length: worker_count }, (_, n) => new Promise((resolve, reject) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { file, jobs: jobs.filter((_, i) => i % worker_count === n) } })
    worker.on('message', ({ floor, needed, seen }) => {
      done++
      const row = table[floor] ??= { walks: 0, 'walks he appeared in': 0 }
      row.walks++
      row['walks he appeared in'] += needed
      places.push(...seen.places)
      delete seen.places
      for (const [name, count] of Object.entries(seen)) row[name] = name === 'farthest' ? Math.round(Math.max(row[name] ?? 0, count)) : (row[name] ?? 0) + count
    })
    worker.on('error', reject)
    worker.on('exit', resolve)
  }))).catch(error => {
    console.error(`FAILED: ${error.message}`)
    process.exit(1)
  })
  assert.equal(done, jobs.length)
  console.table(table)
  if (process.argv.includes('--where')) console.log(places.sort().join('\n'))
  for (const name of ['compared', 'homes', 'floors', 'dashes', 'jumps', 'hits', 'corners', 'crossed']) {
    assert(Object.values(table).some(row => row[name] > 0), `${name} never happened, so this run proves nothing about it`)
  }
  for (const [floor, row] of Object.entries(table)) {
    assert(row['walks he appeared in'] < row.walks * MOST_APPEAR, `floor ${floor}: he had to appear in ${row['walks he appeared in']} of ${row.walks} walks`)
  }
  console.log(`good: ${jobs.length} walks of ${WALK_MS / 1000} s in ${Math.round((performance.now() - started) / 1000)} s`)
}

// helpers follow a hero who walks around and fights at random: 200 walks of 60 seconds on each of the 10 floors, in the real game.
// run: bun game/web/src/helper.test.ts [GAME.wasm]   (default: game/web/surface.wasm)
//      add --where to list where one had to appear beside the hero
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { fileURLToPath } from 'node:url'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import type { GameExports } from './types.ts'

type Random = ReturnType<typeof make_random>
type Goal = { dx?: number; dy?: number; x?: number; y?: number }
interface Job { seed: number; floor: number }
interface Seen {
  compared: number
  homes: number
  floors: number
  farthest: number
  dashes: number
  jumps: number
  hits: number
  corners: number
  crossed: number
  'helper falls': number
  'helper dashes': number
  'helper guards': number
  'helper shots': number
  'helper heals': number
  'longest tick': number
  appeared: number
  places?: string[]
}

const WALKS = 200
const WALK_MS = 60000
const FLOORS = 10
// at most this part of the walks may need the "appears beside me" rule. floor 3 needs it most: 9 to 10% of 2000 walks,
// so with 200 walks a limit of 10% fails by luck alone
const MOST_APPEAR = 0.15
const FAR_PX = 500
const FAR_MS = 3000

// same numbers as in map/rules.ts and hero/tick.blood
const KEY = { swing: 1, power: 2, jump: 4, potion: 8, big_potion: 16, v: 32768, z: 65536 }
const HEADER = 25, FOE = 7, STONE = 3, PROP = 5, HELPER = 8
const TILE = 48, FEET_HALF = 15, FEET_DEPTH = 14
const IN_TOWN = 3
const DASH_PX = 640 // a second
const WALK_LOOKS = [1, 5, 8, 12] // moss_scout, rose_blade, spark_runner, wind_rapier: V is a dash
// who comes along, places in LOOKS. every 10th walk ember_blade, who has no role: then the same game also runs without him
const NO_ROLE = [2]
// mixes all four roles with the same 1/2/3-helper balance as 013: shield (3, 15), scout (1, 8, 12), mage (4, 11, 14), healer (6, 7)
const FIGHTERS = [[4], [6, 1], [3, 14, 8], [7], [15, 11], [3, 6, 12]]
const PROP_OWNER_STEP = 100
const PROP_SHOT = 5
const PROP_HEAL = 8
const DOES = { walk: 1, guard: 2, dash: 4, down: 8 }
const LAST_FLOOR = 10
const OUT_WORDS = 1024

function make_random(seed: number) {
  let a = seed * 0x9e3779b1 >>> 0
  const next = () => {
    a = a + 0x6d2b79f5 >>> 0
    let t = Math.imul(a ^ a >>> 15, a | 1)
    t ^= t + Math.imul(t ^ t >>> 7, t | 61)
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
  return { below: (n: number) => Math.floor(next() * n), chance: (part: number) => next() < part }
}

function open_game(module: WebAssembly.Module, helpers: number[], level = 0) {
  const { exports: e } = new WebAssembly.Instance(module, {}) as unknown as { exports: GameExports }
  e.__wasm_call_ctors?.()
  const handle = e.open_surface(1280, 720, 1)
  const ptr = e.blood_alloc(8192, 16) >>> 0
  const write = (words: number[]) => new Uint32Array(e.memory.buffer, ptr, words.length).set(words)
  for (const look of helpers) assert(e.read_surface_helper(handle, look, level), 'the helper was refused')
  return {
    load(words: number[], look: number) {
      write(words)
      assert(e.read_surface_load(handle, ptr, words.length), 'the save was refused')
      write([look, 0, 1, 60, 40, 0])
      assert(e.read_surface_settings_load(handle, ptr, 6), 'the look was refused')
    },
    tick: (dx: number, dy: number, held: number, ms: number) => new Float32Array(e.memory.buffer, ptr, e.read_surface_tick(handle, dx, dy, held, ms, ptr, OUT_WORDS) >>> 0).slice(),
    save: () => new Uint32Array(e.memory.buffer, ptr, e.read_surface_save(handle, ptr, OUT_WORDS) >>> 0).slice(),
    room: () => new TextDecoder().decode(new Uint8Array(e.memory.buffer, ptr, e.read_surface_room(handle, ptr, 8192) >>> 0)).split('\n'),
  }
}

const helpers_at = (view: Float32Array) => HEADER + view[12] * FOE + view[19] * STONE + view[20] * PROP
const find_helpers = (view: Float32Array) => {
  const list = []
  for (let at = helpers_at(view); at < view.length; at += HELPER) list.push({ x: view[at], y: view[at + 1], look: view[at + 3], hp: view[at + 5], does: view[at + 6] })
  return list
}
const is_wall = (room: string[], x: number, y: number) => room[Math.floor(y / TILE)]?.[Math.floor(x / TILE)] !== '.'
const feet_fit = (room: string[], x: number, y: number) => [x - FEET_HALF, x + FEET_HALF].every(side => !is_wall(room, side, y) && !is_wall(room, side, y - FEET_DEPTH))

function make_save(random: Random, floor: number) {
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
function pick_goal(random: Random, view: Float32Array, room: string[]): Goal {
  const what = random.below(100)
  if (what < 45) return { dx: random.below(3) - 1, dy: random.below(3) - 1 }
  if (what < 50) return { x: view[7], y: view[8] }
  if (what < 52) return { x: view[14], y: view[15] }
  for (;;) {
    const x = (2 + random.below(room[0].length - 4)) * TILE + 24, y = (4 + random.below(room.length - 5)) * TILE + 24
    if (feet_fit(room, x, y)) return { x, y }
  }
}
const way = (far: number) => Math.abs(far) < 6 ? 0 : Math.sign(far)

function walk(module: WebAssembly.Module, seed: number, floor: number, seen: Seen) {
  const random = make_random(seed * 100 + floor)
  const look = WALK_LOOKS[random.below(WALK_LOOKS.length)]
  const words = make_save(random, floor)
  const has_role = seed % 10 !== 0
  const looks = has_role ? FIGHTERS[seed % FIGHTERS.length] : NO_ROLE
  const game = open_game(module, looks, words[1])
  const alone = has_role ? null : open_game(module, [])
  const start = () => { game.load(words, look); alone?.load(words, look) }
  start()
  // the fastest a helper can walk: Quick Feet, 20% more when he is far away, and 20% more for a scout
  const most_px = (ms: number) => (160 + (3 + words[1]) * 5) * 0.65 * 1.2 * 1.2 * (has_role ? 1.2 : 1) * ms / 1000 + 0.6
  let view: Float32Array | null = null, room: string[] = [], goal: Goal = {}, left = 0, keys = 0, ms = 16, far_ms = [0, 0, 0], appeared = 0, blocked = 0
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
    const dx = goal.dx ?? (view ? way(goal.x! - view[0]) : 0), dy = goal.dy ?? (view ? way(goal.y! - view[1]) : 0)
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
      far_ms = [0, 0, 0]
      continue
    }
    const now = find_helpers(next)
    assert.deepEqual(now.map(he => he.look), looks, `${where}: not the helpers who came along`)
    const is_new_floor = !view || view[10] !== next[10]
    const olds = is_new_floor ? [] : find_helpers(view!)
    if (is_new_floor) {
      room = game.room()
      seen.floors += Number(view !== null)
      left = 0
    } else {
      seen.dashes += Number(next[24] > view![24])
      seen.jumps += Number(next[3] > 0 && view![3] === 0)
      seen.hits += Number(next[6] > view![6])
      blocked += (dx || dy) && next[0] === view![0] && next[1] === view![1] ? 1 : 0
    }
    seen['longest tick'] = Math.max(seen['longest tick'], next.length)
    const props_at = HEADER + next[12] * FOE + next[19] * STONE
    for (let p = 0; p < next[20]; p++) {
      const raw = next[props_at + p * PROP]
      if (raw >= PROP_OWNER_STEP) {
        const kind = raw % PROP_OWNER_STEP
        if (kind === PROP_SHOT) seen['helper shots']++
        if (kind === PROP_HEAL) seen['helper heals']++
      }
    }
    for (const [i, he] of now.entries()) {
      const far = Math.hypot(he.x - next[0], he.y - next[1])
      const old = olds[i]
      const is_down = (he.does & DOES.down) > 0
      assert(feet_fit(room, he.x, he.y), `${where}: helper ${i} in a wall at ${he.x} ${he.y}`)
      assert.equal(is_down, he.hp === 0, `${where}: helper ${i} has ${he.hp} hp`)
      if (is_new_floor) {
        assert(far < 60, `${where}: helper ${i} did not come along`)
        assert(!is_down, `${where}: helper ${i} did not get up`)
      }
      if (is_down) {
        // he lies where he fell
        far_ms[i] = 0
        seen['helper falls'] += Number(old && !(old.does & DOES.down))
        if (old?.does! & DOES.down) assert(he.x === old.x && he.y === old.y, `${where}: a fallen helper moved`)
        continue
      }
      far_ms[i] = far > FAR_PX ? far_ms[i] + ms : 0
      assert(far_ms[i] <= FAR_MS, `${where}: helper ${i} ${Math.round(far)} px away for ${far_ms[i]} ms`)
      seen.farthest = Math.max(seen.farthest, far)
      if (!old) continue
      assert(!(old.does & DOES.down), `${where}: helper ${i} got up on the same floor`)
      const moved = Math.hypot(he.x - old.x, he.y - old.y)
      seen.crossed += Number(moved > 0 && far < 20 && Math.hypot(old.x - view![0], old.y - view![1]) >= 20)
      seen['helper dashes'] += Number((he.does & DOES.dash) > (old.does & DOES.dash))
      seen['helper guards'] += Number((he.does & DOES.guard) > (old.does & DOES.guard))
      // a short dash can be over within one long moment
      if (moved > (has_role ? DASH_PX * ms / 1000 : 0) + most_px(ms)) {
        appeared++
        seen.places!.push(`${where}: helper ${i} from ${Math.round(old.x)},${Math.round(old.y)} hero ${Math.round(next[0])},${Math.round(next[1])}`)
      }
    }
    view = next
  }
  seen.corners += Number(blocked > 0)
  seen.appeared += appeared
  return appeared > 0
}

if (!isMainThread) {
  const module = new WebAssembly.Module(readFileSync(workerData.file))
  for (const { seed, floor } of workerData.jobs as Job[]) {
    const seen: Seen = { compared: 0, homes: 0, floors: 0, farthest: 0, dashes: 0, jumps: 0, hits: 0, corners: 0, crossed: 0, 'helper falls': 0, 'helper dashes': 0, 'helper guards': 0, 'helper shots': 0, 'helper heals': 0, 'longest tick': 0, appeared: 0, places: [] }
    const needed = walk(module, seed, floor, seen)
    parentPort!.postMessage({ floor, needed, seen })
  }
} else {
  const started = performance.now()
  const file = process.argv.slice(2).find(arg => !arg.startsWith('--')) ?? fileURLToPath(new URL('../surface.wasm', import.meta.url))
  const jobs: Job[] = []
  for (let seed = 1; seed <= WALKS; seed++) for (let floor = 1; floor <= FLOORS; floor++) jobs.push({ seed, floor })
  const worker_count = Math.max(1, Math.floor(availableParallelism() / 2))
  const table: Record<string, Record<string, number>> = {}, places: string[] = []
  let done = 0
  await Promise.all(Array.from({ length: worker_count }, (_, n) => new Promise((resolve, reject) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { file, jobs: jobs.filter((_, i) => i % worker_count === n) } })
    worker.on('message', ({ floor, needed, seen }: { floor: number; needed: boolean; seen: Seen }) => {
      done++
      const row = table[floor] ??= { walks: 0, 'walks one appeared in': 0 }
      row.walks++
      row['walks one appeared in'] += Number(needed)
      places.push(...seen.places!)
      delete seen.places
      for (const [name, count] of Object.entries(seen)) row[name] = name === 'farthest' || name === 'longest tick' ? Math.round(Math.max(row[name] ?? 0, count)) : (row[name] ?? 0) + count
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
  for (const name of ['compared', 'homes', 'floors', 'dashes', 'jumps', 'hits', 'corners', 'crossed', 'helper falls', 'helper dashes', 'helper guards', 'helper shots', 'helper heals']) {
    assert(Object.values(table).some(row => row[name] > 0), `${name} never happened, so this run proves nothing about it`)
  }
  for (const [floor, row] of Object.entries(table)) {
    assert(row['walks one appeared in'] < row.walks * MOST_APPEAR, `floor ${floor}: a helper had to appear in ${row['walks one appeared in']} of ${row.walks} walks`)
  }
  console.log(`good: ${jobs.length} walks of ${WALK_MS / 1000} s in ${Math.round((performance.now() - started) / 1000)} s`)
}

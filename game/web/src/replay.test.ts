// proves that two builds of the game play the same: both get the same random keys, every number is compared.
// run: bun game/web/src/replay.test.ts BEFORE.wasm [AFTER.wasm]   (AFTER is game/web/surface.wasm)
//      add --speed for the time per tick of both
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { fileURLToPath } from 'node:url'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import type { GameExports } from './types.ts'

type Random = ReturnType<typeof make_random>
type Goal = { dx?: number; dy?: number; x?: number; y?: number; foe?: number }
interface Job { seed: number; floor: number }
// a new hero, or the keys of one tick
interface ScriptStep { words?: number[]; look?: number; dx?: number; dy?: number; held?: number; ms?: number }
type Seen = Record<string, number>

const STEPS = 20000
const SEEDS = 10
const FLOORS = [1, 5, 9, 10]
// drawing the HUD is slow, and its texts only change now and then
const DRAW_EVERY = 100

// same numbers as in map/rules.ts and hero/tick.blood
const KEY: Record<string, number> = { swing: 1, power: 2, jump: 4, potion: 8, big_potion: 16, bomb: 64, bolt: 128, blue_potion: 256, scroll: 512, use: 2048, escape: 4096, v: 32768, z: 65536 }
const HEADER = 25
const REDRAWS = 16
const PROP = { bolt: 2, chest: 3, open_chest: 4 }
const LOOK_COUNT = 18
const OUT_WORDS = 1024
const OLD_SAVE_WORDS = 50
const WORD = { damage_taken: 9, wins: 10, trip_stones: 14, bombs: 30, trip_fangs: 46 }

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

function open_game(module: WebAssembly.Module) {
  const { exports: e } = new WebAssembly.Instance(module, {}) as unknown as { exports: GameExports }
  e.__wasm_call_ctors?.()
  const handle = e.open_surface(1280, 720, 1)
  const ptr = e.blood_alloc(OUT_WORDS * 4, 16) >>> 0
  const header = e.blood_alloc(128, 16) >>> 0
  const read = (count: number) => new Uint32Array(e.memory.buffer, ptr, count).slice()
  const write = (words: number[]) => new Uint32Array(e.memory.buffer, ptr, words.length).set(words)
  return {
    load(words: number[], look: number) {
      write(words)
      assert(e.read_surface_load(handle, ptr, words.length), 'the save was refused')
      write([look, 0, 1, 60, 40, 0])
      assert(e.read_surface_settings_load(handle, ptr, 6), 'the look was refused')
    },
    // as raw bits, so nothing is rounded away
    tick: (dx: number, dy: number, held: number, ms: number) => read(e.read_surface_tick(handle, dx, dy, held, ms, ptr, OUT_WORDS) >>> 0),
    save: () => read(e.read_surface_save(handle, ptr, OUT_WORDS) >>> 0),
    // the HUD: how much of everything there is, and all its texts
    draw(now: number) {
      assert(e.step_surface(handle, BigInt(now) * 1000000n, 0, 0, 0, 0, header, 32))
      const numbers = [...new Uint32Array(e.memory.buffer, header, 32)]
      const size = numbers[10]
      const text_ptr = e.blood_alloc(size + 1, 16) >>> 0
      const count = e.read_surface_text(handle, text_ptr, size) >>> 0
      const text = new TextDecoder().decode(new Uint8Array(e.memory.buffer, text_ptr, count))
      e.blood_free(text_ptr, size + 1)
      return [...numbers, text]
    },
    // only the time counts
    just_tick: (dx: number, dy: number, held: number, ms: number) => e.read_surface_tick(handle, dx, dy, held, ms, ptr, OUT_WORDS),
  }
}

// a hero who can stay alive on this floor for a while, but not forever
function make_save(random: Random, floor: number) {
  const words = new Array(50).fill(0)
  const level = floor + random.below(6)
  words[0] = 1
  words[1] = level
  words[2] = random.chance(0.3) ? 1 + random.below(30) : 100000
  words[6] = floor
  words[9] = random.below(40)
  words[10] = random.chance(0.8) ? 10 : 0
  words[11] = random.below(4)
  words[12] = random.below(2)
  for (let i = 0; i < 20; i++) words[18 + i] = random.below(6)
  words[33] = random.chance(0.8) ? 1 : 0
  // with a lantern monsters hardly see him, so not too often
  words[35] = random.chance(0.3) ? 1 : 0
  words[38] = level * 2
  words[43] = random.chance(0.5) ? floor : floor - 1
  return words
}

const see = (state: Uint32Array<ArrayBuffer>) => new Float32Array(state.buffer)
const is_town = (view: Float32Array) => view[9] === 3
const IN_GUILD = 4
const foe_at = (i: number) => HEADER + i * 7
function find_things(view: Float32Array) {
  const foes = [], stones = [], props = []
  let at = HEADER
  for (let i = 0; i < view[12]; i++, at += 7) foes.push({ x: view[at + 1], y: view[at + 2] })
  for (let i = 0; i < view[19]; i++, at += 3) stones.push({ x: view[at], y: view[at + 1] })
  for (let i = 0; i < view[20]; i++, at += 5) props.push({ kind: view[at], x: view[at + 1], y: view[at + 2] })
  return { foes, stones, props }
}
const count_props = (view: Float32Array, test: (kind: number) => boolean) => find_things(view).props.filter(p => test(p.kind)).length

// what he walks to for a while. random steps alone would never reach the stairs
function pick_goal(random: Random, view: Float32Array): Goal {
  const { foes, stones, props } = find_things(view)
  const what = random.below(100)
  const door = { x: view[7], y: view[8] }
  const far = (foe: { x: number; y: number }) => Math.hypot(foe.x - view[0], foe.y - view[1])
  if (what < 50 && foes.length) return { foe: foes.reduce((best, foe, i) => far(foe) < far(foes[best]) ? i : best, 0) }
  if (what < 60 && stones.length) return stones[random.below(stones.length)]
  if (what < 68) return door
  if (what < 74) return props.find(p => p.kind === PROP.chest) ?? door
  if (what < 75) return { x: view[14], y: view[15] }
  return { dx: random.below(3) - 1, dy: random.below(3) - 1 }
}
const way = (far: number) => Math.abs(far) < 8 ? 0 : Math.sign(far)

// plays one run in every game at once. returns what happened, and the keys to play it again
function play(modules: WebAssembly.Module[], seed: number, floor: number) {
  let games = modules.map(open_game)
  const random = make_random(seed * 100 + floor)
  const seen: Seen = { ticks: 0, fight_ticks: 0, foe_hits: 0, kills: 0, hero_hits: 0, deaths: 0, skill_v: 0, skill_z: 0, power: 0, bombs: 0, bolts: 0, jumps: 0, stairs: 0, homecomings: 0, pickups: 0, fangs: 0, chests: 0, new_heroes: 0 }
  const script: ScriptStep[] = [], guild_visits: string[] = []
  let old: Uint32Array<ArrayBuffer> | null = null, old_words: Uint32Array | null = null, keys = 0, goal: Goal = { dx: 0, dy: 0 }, left = 0, ms = 16, town_ticks = 0, now = 1
  for (let step = 0; step < STEPS; step++) {
    const same = <T extends ArrayLike<unknown>>(values: T[], what: string) => {
      for (let i = 1; i < values.length; i++) {
        assert.equal(values[i].length, values[0].length, `seed ${seed} floor ${floor} step ${step}: ${what} has another length`)
        for (let j = 0; j < values[0].length; j++) {
          if (values[i][j] !== values[0][j]) assert.fail(`seed ${seed} floor ${floor} step ${step}: ${what} number ${j} is ${values[i][j]}, was ${values[0][j]}`)
        }
      }
      return values[0]
    }
    if (!old || town_ticks > 200 || random.chance(1 / 2500)) {
      const words = make_save(random, floor)
      const look = random.below(LOOK_COUNT)
      for (const game of games) game.load(words, look)
      script.push({ words, look })
      seen.new_heroes++
      old = null
      town_ticks = 0
    }
    if (left-- <= 0) {
      left = 5 + random.below(60)
      goal = old ? pick_goal(random, see(old)) : { dx: 0, dy: -1 }
      ms = random.chance(0.7) ? 16 : random.below(70)
      keys = 0
      for (const [key, part] of [['swing', 0.6], ['power', 0.3], ['jump', 0.15], ['bolt', 0.3], ['v', 0.25], ['z', 0.25]] as const) if (random.chance(part)) keys |= KEY[key]
    }
    const view: Float32Array | null = old && see(old)
    let { dx, dy } = goal
    if (dx === undefined) {
      const at = goal.foe === undefined ? goal : view && !is_town(view) && goal.foe < view[12] ? { x: view[foe_at(goal.foe) + 1], y: view[foe_at(goal.foe) + 2] } : { x: 0, y: 0 }
      dx = view ? way(at.x! - view[0]) : 0
      dy = view ? way(at.y! - view[1]) : 0
    }
    let held = keys
    for (const [key, part] of [['bomb', 0.004], ['potion', 0.002], ['big_potion', 0.001], ['blue_potion', 0.004], ['scroll', 0.0002], ['use', 0.01], ['escape', 0.0005]] as const) if (random.chance(part)) held |= KEY[key]
    // paused: go on soon. a shop or the Victory panel: leave it after a while
    if (view && (view[21] === 1 && random.chance(0.2) || view[21] === 3 && random.chance(0.01))) held |= KEY.escape
    script.push({ dx, dy, held, ms })
    const states: Uint32Array<ArrayBuffer>[] = games.map(game => game.tick(dx!, dy!, held, ms))
    // since 015 a save has 3 words more, for the helpers for hire. every old word must be the same
    const words = same(games.map(game => game.save().slice(0, OLD_SAVE_WORDS)), 'the save')
    now += ms
    // since 026 the Guild is a room: X at the stall or walking up its steps goes in, older builds opened the list or did nothing.
    // where only one build has the room, the save was equal and new games go on with a new hero
    if (states.some(state => see(state)[9] === IN_GUILD) && !states.every(state => see(state)[9] === IN_GUILD)) {
      const [x, y] = see(old ?? states[0])
      guild_visits.push(`seed ${seed} floor ${floor} step ${step}: at ${Math.round(x)},${Math.round(y)} in town, ${held & KEY.use ? 'X' : 'walking up'}`)
      // new games, the count of drawings (number 16) went apart too
      games = modules.map(open_game)
      old = null
      town_ticks = 0
      left = 0
      continue
    }
    // and inside the Guild those helpers come behind the numbers of the hero
    // number 16 counts the drawings: the hero sheet is longer since 024, so walking in town with it open scrolls it further
    for (const state of states) state[REDRAWS] = 0
    const state: Uint32Array<ArrayBuffer> = same(states.map(state => see(state)[9] === IN_GUILD ? state.slice(0, HEADER) : state), 'the tick')
    if (step % DRAW_EVERY === 0) {
      const huds = games.map(game => game.draw(now))
      // since 024 the hero sheet also lists titles and best times. it must be open in both, what it says may differ
      const is_sheet = huds.map(hud => /Hero Sheet|Status Update/i.test(hud.at(-1) as string))
      same(is_sheet.map(open => [open]), 'the hero sheet open')
      if (!is_sheet[0]) same(huds, 'the HUD')
    }

    const is = see(state)
    seen.ticks++
    town_ticks = is_town(is) ? town_ticks + 1 : 0
    if (view) {
      const more = (word: number) => Math.max(0, words[word] - old_words![word])
      seen.kills += more(WORD.wins)
      seen.hero_hits += Number(more(WORD.damage_taken) > 0)
      seen.pickups += more(WORD.trip_stones)
      seen.fangs += more(WORD.trip_fangs)
      seen.homecomings += Number(is_town(is) && !is_town(view))
      if (!is_town(is) && !is_town(view)) {
        const is_new_floor = is[10] > view[10]
        seen.stairs += Number(is_new_floor)
        seen.deaths += Number(is[13] > 0 && view[13] === 0)
        seen.jumps += Number(is[3] > 0 && view[3] === 0)
        seen.power += Number(is[11] < view[11] && is[5] === 1)
        if (!is_new_floor) {
          seen.bombs += Math.max(0, old_words![WORD.bombs] - words[WORD.bombs])
          for (const [kind, name] of [[PROP.bolt, 'bolts'], [PROP.open_chest, 'chests']] as const) {
            seen[name] += Math.max(0, count_props(is, k => k === kind) - count_props(view, k => k === kind))
          }
          // each skill leaves a shot or flash, or starts a guard, a rage or a dash
          const is_cast = [22, 23, 24].some(i => is[i] > view[i]) || count_props(is, k => k >= 5) > count_props(view, k => k >= 5)
          const which = held & (KEY.v | KEY.z)
          if (is_cast && which === KEY.v) seen.skill_v++
          if (is_cast && which === KEY.z) seen.skill_z++
        }
        let is_fight = false
        for (let i = 0; i < is[12]; i++) {
          const state_of = is[foe_at(i) + 4] % 10
          is_fight ||= state_of === 1 || state_of === 2 || state_of === 3
          // the list is only the same one when nobody came or went
          if (is[12] === view[12] && is[foe_at(i) + 6] < view[foe_at(i) + 6]) seen.foe_hits++
        }
        seen.fight_ticks += Number(is_fight)
      }
    }
    old = state
    old_words = words
  }
  return { seen, script, guild_visits }
}

function time_script(module: WebAssembly.Module, script: ScriptStep[]) {
  const game = open_game(module)
  let spent = 0
  for (const { words, look, dx, dy, held, ms } of script) {
    if (words) {
      game.load(words, look!)
      continue
    }
    const started = performance.now()
    game.just_tick(dx!, dy!, held!, ms!)
    spent += performance.now() - started
  }
  return spent * 1000 / STEPS
}

if (!isMainThread) {
  const { files, jobs } = workerData as { files: string[]; jobs: Job[] }
  const modules = files.map(file => new WebAssembly.Module(readFileSync(file)))
  for (const { seed, floor } of jobs) {
    const { seen, guild_visits } = play(modules, seed, floor)
    parentPort!.postMessage({ seed, floor, seen, guild_visits })
  }
} else {
  const is_speed = process.argv.includes('--speed')
  const [before, after = fileURLToPath(new URL('../surface.wasm', import.meta.url))] = process.argv.slice(2).filter(arg => !arg.startsWith('--'))
  if (!before) {
    console.error('usage: bun game/web/src/replay.test.ts BEFORE.wasm [AFTER.wasm] [--speed]')
    process.exit(2)
  }
  const files = [before, after]
  if (is_speed) {
    const modules = files.map(file => new WebAssembly.Module(readFileSync(file)))
    for (const floor of FLOORS) {
      const { script } = play([modules[0]], 1, floor)
      const times: number[][] = [[], []]
      for (let round = 0; round < 7; round++) for (const i of round % 2 ? [1, 0] : [0, 1]) times[i].push(time_script(modules[i], script))
      const [old, now] = times.map(list => list.sort((a, b) => a - b)[3])
      console.log(`floor ${floor}: ${old.toFixed(2)} us per tick before, ${now.toFixed(2)} us after (median of 7)`)
    }
  } else {
    const started = performance.now()
    const jobs: Job[] = []
    for (let seed = 1; seed <= SEEDS; seed++) for (const floor of FLOORS) jobs.push({ seed, floor })
    const worker_count = Math.min(5, Math.max(1, Math.floor(availableParallelism() / 2)))
    const total: Record<string, Seen> = Object.fromEntries(FLOORS.map(floor => [`floor ${floor}`, {}]))
    let done = 0
    const visits: string[] = []
    await Promise.all(Array.from({ length: worker_count }, (_, n) => new Promise((resolve, reject) => {
      const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { files, jobs: jobs.filter((_, i) => i % worker_count === n) } })
      worker.on('message', ({ floor, seen, guild_visits }: Job & { seen: Seen; guild_visits: string[] }) => {
        done++
        visits.push(...guild_visits)
        const sum = total[`floor ${floor}`]
        for (const [name, count] of Object.entries(seen)) sum[name] = (sum[name] ?? 0) + count
      })
      worker.on('error', reject)
      worker.on('exit', resolve)
    }))).catch(error => {
      console.error(`NOT EQUAL: ${error.message}`)
      process.exit(1)
    })
    assert.equal(done, jobs.length)
    const names = Object.keys(total['floor 1'])
    total.all = Object.fromEntries(names.map(name => [name, FLOORS.reduce((sum, floor) => sum + total[`floor ${floor}`][name], 0)]))
    console.table(Object.fromEntries(names.map(name => [name, Object.fromEntries(Object.entries(total).map(([floor, seen]) => [floor, seen[name]]))])))
    for (const name of names) assert(total.all[name] > 0, `${name} never happened, so this run proves nothing about it`)
    if (visits.length) console.log(`the Guild opened a room in one build only, ${visits.length} times:\n${visits.sort().join('\n')}`)
    console.log(`equal: ${jobs.length} runs of ${STEPS} steps in ${Math.round((performance.now() - started) / 1000)} s`)
  }
}

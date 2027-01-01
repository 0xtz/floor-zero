// draws one moment of the map from the numbers of Blood
import { FIRST_PLATE, FOE_BLOCKED, FOE_HURT, HELPER_SIZE, IS_GUILD_ROOM, OFFER_SIZE, PROP_CHILL, PROP_HEAL, PROP_OWNER_STEP, PROP_RING, PROP_SHOT, TICK_HEADER } from '../../../../site/src/shared/blood_numbers.ts'
import { FOE_SIZE, PROP_SIZE, STONE_SIZE } from '../../../../site/src/shared/game_exports.ts'
import catalog from '../../art/catalog.js'
import { connect_mute_key, play, play_music } from '../audio.ts'
import { find_sounds } from '../sound.ts'
import { get_zoom } from '../zoom.ts'
import { find_sheet, paint, preload } from './art.ts'
import { add_shake, follow, shake_offset } from './camera.ts'
import { forget_early } from './early.ts'
import {
  box, guild_spot, heal_spot, helpers, make, me, mumble, offers, power, prompt, prompt_text, slash,
  stairs, stairs_wait, world,
} from './elements.ts'
import { HIT_STOP_MS, MY_HIT_PX, POWER_STOP_MS, held_swing, stop_foe, track_foes } from './hit_feel.ts'
import { BODIES, OTHER_BODY, draw_foe } from './monsters.ts'
import { MUMBLE, WAVE_MS, draw_mumble } from './mumble.ts'
import { HERO_PX, draw_helper, draw_offer, draw_person, draw_skills, dress, move_person } from './people.ts'
import { SWING_ANGLE, draw_prop } from './props.ts'
import { build_room } from './room.ts'
import { burst, clear_sparks, draw_sparks } from './sparks.ts'
import { GUILD_GROWTH, PLACES, SCENE_AT_DOOR } from './rules.ts'
import { feel, foes, last_drawn, props, reduced_motion, screen, stones, talk } from './state.ts'

const STEP_PX = 60 // ground covered between two step sounds
const SLAM_FELT_PX = 250 // a slam this close shakes my camera
const CRASH_FELT_PX = 700 // and a brute that runs into a wall this close
const SWING_SHOWN_MS = 170
// this close to the Guild's door its pictures are loaded
const GUILD_LOAD_PX = 130
// kinds of stones that are not a monster's own, 0 and 1 are the monster that dropped it
const STONES: Record<number, string | undefined> = { 2: 'is_crystal', 3: 'is_fang' }

// before the key listeners below, which stop every key while the game is paused
connect_mute_key()

export function build(name: string) {
  world.append(stairs, stairs_wait, heal_spot, guild_spot, prompt, mumble, me.shadow, me.trail, me.rage, me.el, slash, me.guard)
  dress(me, name)
}

// the pictures of the Guild, only when he may go in
function load_guild() {
  if (last_drawn.is_guild_loaded) return
  last_drawn.is_guild_loaded = true
  preload('maps/guild_hall.webp')
  preload(catalog.heroes_map.mumble!.file)
}

// centers the room when it fits on screen, otherwise follows the hero within room edges
const camera = (at: number, view: number, room: number) => room <= view
  ? Math.round((room - view) / 2)
  : Math.round(Math.min(Math.max(at - view / 2, 0), room - view))

// what the monsters that lost hp and my own hurt look like. last_drawn.heard is still the frame before
function feel_hits(now: number, list: number[], is_new_room: boolean, swing_ms: number, is_power: boolean, safe_ms: number, fall_ms: number) {
  const hits = track_foes(feel.foes, list)
  const old = last_drawn.heard
  if (is_new_room || !old) return
  const is_still = reduced_motion.matches
  const is_swung = swing_ms < old.swing_ms
  // away from whoever stands closest, that is who hit it
  const sparks = (i: number, count: number, is_cold: boolean) => {
    const [kind, x, y] = list.slice(i * FOE_SIZE, i * FOE_SIZE + 3)
    const from = [me, ...helpers].reduce((a, b) => Math.hypot(x - a.x, y - a.y) <= Math.hypot(x - b.x, y - b.y) ? a : b)
    const art = last_drawn.monsters[kind]
    const up = art ? art.tall * art.scale / 2 : 20
    burst(now, x, y - up, from.x, from.y - up, count, is_cold)
  }
  if (!is_still) for (const i of hits.slams) {
    const [, x, y] = list.slice(i * FOE_SIZE, i * FOE_SIZE + 3)
    if (Math.hypot(x - me.x, y - me.y) < SLAM_FELT_PX) add_shake(feel.shake, now, 4, 160)
  }
  if (!is_still) for (const i of hits.crashes) {
    const [, x, y] = list.slice(i * FOE_SIZE, i * FOE_SIZE + 3)
    burst(now, x, y - 50, x, y, 10)
    if (Math.hypot(x - me.x, y - me.y) < CRASH_FELT_PX) add_shake(feel.shake, now, 6, 260)
  }
  // off armour only cold sparks, nothing stops or shakes
  if (!is_still) for (const i of hits.blocked) sparks(i, 5, true)
  let is_mine = false
  for (const i of hits.hurt) {
    const [, x, y] = list.slice(i * FOE_SIZE, i * FOE_SIZE + 3)
    // in a party a friend or a helper may have hit it: my swing and camera stay as they are then
    const is_my_hit = is_swung && Math.hypot(x - me.x, y - me.y) < MY_HIT_PX
    is_mine ||= is_my_hit
    stop_foe(feel.foes[i], now, is_my_hit && is_power ? POWER_STOP_MS : HIT_STOP_MS)
    if (!is_still) sparks(i, is_my_hit && is_power ? 8 : 5, false)
  }
  if (is_mine) {
    Object.assign(feel.hero, { at: now, ms: is_power ? POWER_STOP_MS : HIT_STOP_MS, held_at: swing_ms })
    if (is_power) add_shake(feel.shake, now, 5, 180)
  }
  if (safe_ms > old.safe_ms || fall_ms > 0 && old.fall_ms === 0) {
    const is_boss_hit = hits.is_strike && screen.game.map().endsWith('_boss')
    add_shake(feel.shake, now, is_boss_hit ? 5 : 3, is_boss_hit ? 180 : 120)
  }
}

// `state` is what read_surface_tick writes, in the same order
export function draw(now: number, state: number[], wants_to_walk: boolean) {
  const [exact_x, exact_y, facing, height, swing_ms, is_power, safe_ms, stairs_x, stairs_y, stairs_state, next_floor, power_part, count, fall_ms, heal_x, heal_y, ui_rev, guild_x, guild_y, stone_count, prop_count, next_scene, guard_ms, rage_ms, dash] = state
  // in the dungeon out[18] (guild_y) carries rush_state: 0 none, 1 warning, 2 active
  const rush_state = next_floor > 0 ? Math.round(guild_y) : 0
  last_drawn.scene = next_scene
  const is_guild = stairs_state === IS_GUILD_ROOM
  const is_new_room = next_floor !== last_drawn.floor || is_guild !== last_drawn.is_in_guild
  // before me.x changes: a dash begins there
  draw_skills(me, now, Math.round(exact_x), Math.round(exact_y), height, guard_ms, rage_ms, dash)
  const old_walked_px = me.walked_px
  // in the Guild a tap walks too, without a key. a new room is no step
  move_person(me, exact_x, exact_y, (wants_to_walk || is_guild) && !is_new_room)
  if (me.is_walking && height === 0 && Math.ceil(me.walked_px / STEP_PX) > Math.ceil(old_walked_px / STEP_PX)) play('step')
  const x = Math.round(exact_x)
  const y = Math.round(exact_y)
  if (is_new_room) {
    last_drawn.floor = next_floor
    last_drawn.is_in_guild = is_guild
    last_drawn.growth = last_drawn.is_in_guild ? GUILD_GROWTH : 1
    talk.wave_ms = WAVE_MS
    talk.talk_ms = talk.old_place = 0
    me.painted = null
    feel.foes.length = 0
    feel.hero.at = feel.shake.at = -Infinity
    clear_sparks()
    forget_early()
    for (const person of [me, ...helpers]) {
      person.trail.hidden = true
      person.dash_seen = -Infinity
    }
    const room_name = last_drawn.is_in_guild ? 'guild_hall' : last_drawn.floor === 0 ? 'town' : screen.game.map()
    if (last_drawn.is_in_guild) {
      load_guild()
      paint(mumble, catalog.heroes_map.mumble!, MUMBLE.scale)
    }
    build_room(screen.game.room(), room_name)
    play_music(last_drawn.floor === 0 ? 'town' : room_name.endsWith('_boss') ? 'boss' : 'dungeon')
    if (last_drawn.floor > 0) last_drawn.monsters = screen.game.monsters().map(name => ({ name, ...find_sheet('monsters', name)!, ...(BODIES[name] ?? OTHER_BODY) }))
  }
  if (ui_rev !== last_drawn.last_ui_rev) {
    last_drawn.last_ui_rev = ui_rev
    screen.game.sync?.()
  }
  // consistent camera zoom across town and dungeon so entering a floor never feels jarring
  const view_w = screen.box_width || box.clientWidth
  const view_h = screen.box_height || box.clientHeight
  const zoom = Math.max(view_w / 1920, view_h / 1344, 0.96) * (get_zoom() / 100)
  const is_still = reduced_motion.matches
  follow(feel.camera, now, exact_x, exact_y, view_w / zoom, view_h / zoom, is_new_room || is_still)
  // the rush warning shakes the room by itself, see styles/danger.css
  const [shake_x, shake_y] = is_still || rush_state === 1 ? [0, 0] : shake_offset(feel.shake, now)
  const cam_x = camera(x + feel.camera.shown_x, view_w / zoom, screen.size.width) + shake_x
  const cam_y = camera(y + feel.camera.shown_y, view_h / zoom, screen.size.height) + shake_y
  world.style.transformOrigin = '0 0'
  world.style.transform = `scale(${zoom}) translate(${-cam_x}px, ${-cam_y}px)`
  stairs.hidden = stairs_state === 0 || last_drawn.is_in_guild
  stairs.classList.toggle('is_open', stairs_state === 2)
  stairs.classList.toggle('is_gate', stairs_state === 3)
  stairs.style.transform = `translate(${stairs_x}px, ${stairs_y}px)`
  heal_spot.hidden = heal_x === 0 && heal_y === 0
  heal_spot.classList.toggle('is_exit', last_drawn.floor > 0 || last_drawn.is_in_guild)
  heal_spot.classList.toggle('is_guild_door', last_drawn.is_in_guild)
  heal_spot.style.transform = `translate(${heal_x}px, ${heal_y}px)`
  guild_spot.hidden = guild_x === 0 || last_drawn.is_in_guild || next_floor > 0
  if (last_drawn.floor === 0 && !last_drawn.is_in_guild && Math.hypot(x - guild_x + 102, y - guild_y) < GUILD_LOAD_PX) load_guild()
  const offer_count = last_drawn.is_in_guild ? (state.length - TICK_HEADER) / OFFER_SIZE : 0
  for (let i = 0; i < offer_count; i++) draw_offer(i, state.slice(TICK_HEADER + i * OFFER_SIZE, TICK_HEADER + (i + 1) * OFFER_SIZE))
  for (const { root } of offers.splice(offer_count)) root.remove()
  guild_spot.style.transform = `translate(${guild_x}px, ${guild_y}px)`
  box.classList.toggle('is_rush_warn', rush_state === 1 && !reduced_motion.matches)
  box.classList.toggle('is_rush_active', rush_state === 1 || rush_state === 2)
  // over his head, so higher where he is drawn bigger. at a plate it is under his feet
  const is_at_plate = last_drawn.is_in_guild && stairs_x >= FIRST_PLATE
  // at the dungeon gate party/gate.ts holds him and shows the same hint over his head
  const is_at_gate = last_drawn.floor === 0 && !last_drawn.is_in_guild && screen.game.at_gate?.()
  prompt.style.transform = is_at_gate ? `translate(${x}px, ${y}px)` : `translate(${guild_x}px, ${guild_y - (is_at_plate ? 0 : HERO_PX * (last_drawn.growth - 1))}px)`
  prompt.hidden = last_drawn.scene !== SCENE_AT_DOOR && !is_at_gate
  const prompt_word = is_at_gate ? (screen.game.prompt_text?.() ?? 'With friends') : !last_drawn.is_in_guild ? 'Enter' : offers[stairs_x - FIRST_PLATE]?.title ?? PLACES[stairs_x]
  if (!prompt.hidden && prompt_text.textContent !== prompt_word) prompt_text.textContent = prompt_word
  prompt.classList.toggle('is_under', is_at_plate)
  draw_mumble(screen.clock - last_drawn.drawn_at, stairs_x, y)
  last_drawn.drawn_at = screen.clock
  // the prompt takes the place of the name
  guild_spot.classList.toggle('is_near', !prompt.hidden && !is_at_gate)
  power.parentElement!.hidden = power_part === 0
  power.style.width = `${power_part * 100}%`
  power.classList.toggle('is_ready', power_part === 1)

  feel_hits(now, state.slice(TICK_HEADER, TICK_HEADER + count * FOE_SIZE), is_new_room, swing_ms, is_power === 1, safe_ms, fall_ms)
  const shown_swing = held_swing(feel.hero, now, swing_ms)

  // the action sheet shows the sword itself, only the all around power ring is still needed
  slash.hidden = shown_swing >= SWING_SHOWN_MS || fall_ms > 0 || (!!me.action_sheet && !is_power)
  slash.classList.toggle('is_power', is_power === 1)
  slash.style.opacity = String(1 - shown_swing / SWING_SHOWN_MS / 2)
  slash.style.zIndex = String(Math.round(y) + 1)
  slash.style.transform = `translate(${x}px, ${y - 28 - height}px) rotate(${SWING_ANGLE[facing] + (shown_swing / SWING_SHOWN_MS - 0.5) * 80}deg)`

  for (let i = 0; i < count; i++) draw_foe(i, now, state.slice(TICK_HEADER + i * FOE_SIZE, TICK_HEADER + (i + 1) * FOE_SIZE))
  for (const { el, foe_shadow, bar, crack, ring, stars } of foes.splice(count)) { stars.remove(); el.remove(); foe_shadow.remove(); bar.remove(); crack.remove(); ring.remove() }

  const stones_at = TICK_HEADER + count * FOE_SIZE
  for (let i = 0; i < stone_count; i++) {
    const [stone_x, stone_y, stone_kind] = state.slice(stones_at + i * 3)
    stones[i] ??= make(world, 'map_stone')
    stones[i].style.transform = `translate(${stone_x}px, ${stone_y}px)`
    stones[i].style.zIndex = String(Math.round(stone_y))
    // styles/stones.css has a look for each monster's stone
    const next_class = `map_stone ${STONES[stone_kind] ?? last_drawn.monsters[stone_kind].name}`
    if (stones[i].className !== next_class) stones[i].className = next_class
  }
  for (const el of stones.splice(stone_count)) el.remove()

  const props_at = stones_at + stone_count * 3
  const helpers_at = props_at + prop_count * PROP_SIZE
  const helper_count = last_drawn.is_in_guild ? 0 : (state.length - helpers_at) / HELPER_SIZE
  const friend_names = screen.game.friend_names?.() ?? []
  const overlays = screen.game.party_overlays?.()
  stairs_wait.hidden = !overlays?.stairs_wait_text || last_drawn.is_in_guild || last_drawn.floor <= 0
  if (!stairs_wait.hidden) {
    if (stairs_wait.textContent !== overlays!.stairs_wait_text) stairs_wait.textContent = overlays!.stairs_wait_text
    stairs_wait.style.transform = `translate(${stairs_x}px, ${stairs_y - 160}px) translate(-50%, -100%)`
  }
  // before props so draw_prop has each helper's colors and position
  for (let i = 0; i < helper_count; i++) draw_helper(i, now, state.slice(helpers_at + i * HELPER_SIZE, helpers_at + (i + 1) * HELPER_SIZE), friend_names[i] ?? '', overlays?.helpers[i] ?? null)
  for (const { root, face } of helpers.splice(helper_count)) { root.remove(); face.remove() }

  for (let i = 0; i < prop_count; i++) draw_prop(i, state.slice(props_at + i * PROP_SIZE, props_at + (i + 1) * PROP_SIZE))
  for (const el of props.splice(prop_count)) el.remove()

  const count_props = (kind: number) => {
    let found = 0
    for (let i = 0; i < prop_count; i++) if (state[props_at + i * PROP_SIZE] % PROP_OWNER_STEP === kind) found++
    return found
  }
  const next_heard = {
    floor: last_drawn.floor, height, swing_ms, is_power, safe_ms, fall_ms, power_part, stones: stone_count,
    dash, stairs_state, rush_state,
    explosions: count_props(1), bolts: count_props(2), chests: count_props(4),
    shots: count_props(PROP_SHOT), rings: count_props(PROP_RING),
    chills: count_props(PROP_CHILL), heals: count_props(PROP_HEAL),
    is_guard: guard_ms > 0, is_rage: rage_ms > 0,
    foes: Array.from({ length: count }, (_, i) => {
      const at = TICK_HEADER + i * FOE_SIZE
      return { state: state[at + 4] % FOE_HURT, state_ms: state[at + 5], hp: state[at + 6], is_blocked: state[at + 4] >= FOE_BLOCKED, voice: last_drawn.monsters[state[at]]?.voice }
    }),
  }
  for (const [name, voice] of find_sounds(last_drawn.heard, next_heard)) play(name, voice)
  last_drawn.heard = next_heard

  draw_person(me, { facing, height, swing_ms: shown_swing, safe_ms, fall_ms, dash })
  draw_sparks(now)
}

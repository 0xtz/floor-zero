// draws the dungeon inside the slot blood reserves, and sends it the held keys.
// blood runs everything (map.blood, dungeon.blood), this file only shows it.
import catalog from './art/catalog.js'

const TILE = 48
const SCALE = 2
// how big each monster is next to the hero, who is 41 wide and 64 tall on screen.
// scale is the zoom of its art, wide and tall are its body in art pixels
const BODIES = {
  cave_slime: { scale: 1.09, wide: 34, tall: 27 },
  bone_rat: { scale: 1.09, wide: 43, tall: 27 },
  tunnel_goblin: { scale: 1.53, wide: 34, tall: 34 },
  stone_golem: { scale: 1.74, wide: 58, tall: 52 },
  deep_wraith: { scale: 1.96, wide: 48, tall: 57 },
}
const OTHER_BODY = { scale: 1.36, wide: 40, tall: 45 }
const SHADOW_WIDE = 44 // same as .map_shadow in style.css
const WALK_POSE_PX = 15 // ground covered by each of the 4 leg poses, so the feet do not slide
const SWING_SHOWN_MS = 170
const SWING_MS = 380
const FALL_MS = 900
const ROW = [0, 1, 2, 2] // hero sheet row for facing down, up, right, left (left is right, flipped)
const LEFT = 3
const SWING_ANGLE = [90, -90, 0, 180]
const MOVES = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
}
// same bits as HOLDS_ in floor_zero_ui.blood
const SWING = 1
const ACTIONS = { KeyJ: SWING, KeyK: 2, Space: 4 }
// used once for each press, however long the key is down
const TAPS = { KeyH: 8, KeyG: 16 }
// touch cannot walk, so blood then keeps the town buttons. any key press turns it off
const IS_TOUCH = 32
let is_touch = matchMedia('(hover: none) and (pointer: coarse)').matches
// FOE_ states in dungeon.blood
const WINDUP = 2
const REST = 3
const DYING = 4
const WINDUP_MS = 450
const DYING_MS = 600

for (const { file } of Object.values(catalog.monsters)) new Image().src = `./art/${file}`

const make = (parent, name) => {
  const el = document.createElement('div')
  el.className = name
  parent?.append(el)
  return el
}
const box = make(null, 'map')
const world = make(box, 'map_world')
const tiles_layer = make(world, 'map_tiles')
const stairs = make(world, 'map_stairs')
const heal_spot = make(world, 'map_heal')
const guild_spot = make(world, 'map_guild')
const shadow = make(world, 'map_shadow')
const hero = make(world, 'map_hero')
const slash = make(world, 'map_slash')
const power = make(make(box, 'map_power'), 'map_power_fill')
box.setAttribute('aria-hidden', 'true')
box.hidden = true

const held = new Set()
// a tap shorter than one frame still counts
let tapped = 0
let foes = []
const stones = []
let sheet = null
// attack, hurt and fall, the _1 sheet. a hero without one keeps the walk sheet
let action_sheet = null
let painted = null
let game = null
let size = null
let frame = 0
let last_ms = 0
let walked_px = 0
let last_x = 0
let last_y = 0
let hidden_at = -Infinity
let floor = -1
let last_ui_rev = -1
let monsters = []

const find_sheet = (kind, name) => {
  if (!catalog[kind][name]) console.error(`map: no art for ${kind}/${name}, add the image and run ./run.sh art`)
  return catalog[kind][name]
}
const paint = (el, { file, cell }, scale = SCALE) => Object.assign(el.style, {
  width: `${cell * scale}px`,
  height: `${cell * scale}px`,
  backgroundImage: `url('./art/${file}')`,
  backgroundSize: `${4 * cell * scale}px auto`,
})

function build_tiles(room) {
  const { cols, tiles } = room
  size = { width: cols * TILE, height: tiles.length / cols * TILE }
  Object.assign(world.style, { width: `${size.width}px`, height: `${size.height}px` })
  tiles_layer.textContent = ''
  for (let i = 0; i < tiles.length; i++) {
    const ch = tiles[i]
    const is_wall = ch === '#'
    const is_path = ch === '='
    // a wall with walkable floor below it shows its front side, which gives the 3d look
    const below = tiles[i + cols]
    const has_front = is_wall && (below === '.' || below === '=')
    const kind = is_wall ? 'is_wall' : is_path ? 'is_path' : 'is_floor'
    const tile = make(tiles_layer, `map_tile ${kind}${has_front ? ' has_front' : ''}`)
    Object.assign(tile.style, { left: `${i % cols * TILE}px`, top: `${Math.floor(i / cols) * TILE}px` })
  }
}

function build(room, hero_name) {
  build_tiles(room)
  world.append(stairs, heal_spot, guild_spot, shadow, hero, slash)
  sheet = find_sheet('heroes_map', hero_name)
  action_sheet = catalog.heroes_map[`${hero_name}_1`]
  if (action_sheet) new Image().src = `./art/${action_sheet.file}`
}

// centers the room when it fits on screen, otherwise follows the hero within room edges
const camera = (at, view, room) => room <= view
  ? Math.round((room - view) / 2)
  : Math.round(Math.min(Math.max(at - view / 2, 0), room - view))

function draw_foe(i, now, [kind, x, y, is_right, state, state_ms, hp]) {
  foes[i] ??= (() => {
    const el = make(world, 'map_foe')
    const foe_shadow = make(world, 'map_shadow')
    const bar = make(world, 'map_hp')
    return { el, foe_shadow, bar, fill: make(bar, 'map_hp_fill') }
  })()
  const { el, foe_shadow, bar, fill } = foes[i]
  const art = monsters[kind]
  if (!art) return
  if (foes[i].art !== art) { foes[i].art = art; paint(el, art, art.scale) }
  const is_hurt = state >= 10
  const step = state % 10
  // sheet rows: idle, attack, hurt, fall
  let row = 0
  let pose = Math.floor(now / 160 + i) % 4
  if (step === DYING) { row = 3; pose = Math.min(3, Math.floor(state_ms / DYING_MS * 4)) }
  else if (step === WINDUP) { row = 1; pose = Math.min(2, Math.floor(state_ms / WINDUP_MS * 3)) }
  else if (step === REST && state_ms < 200) { row = 1; pose = 3 }
  else if (is_hurt) { row = 2; pose = 1 }
  const cell = art.cell * art.scale
  el.style.backgroundPosition = `${-pose * cell}px ${-row * cell}px`
  el.style.transform = `translate(${x - cell / 2}px, ${y - art.feet * art.scale}px) scaleX(${is_right ? -1 : 1})`
  el.style.zIndex = Math.round(y)
  el.classList.toggle('is_hurt', is_hurt)
  el.classList.toggle('is_winding', step === WINDUP)
  foe_shadow.style.transform = `translate(${x}px, ${y}px) scale(${art.wide * art.scale * 0.75 / SHADOW_WIDE})`
  bar.style.transform = `translate(${x}px, ${y - art.tall * art.scale - 14}px)`
  bar.style.visibility = hp < 1 && step !== DYING ? '' : 'hidden'
  fill.style.width = `${hp * 100}%`
}

// `state` is what read_surface_tick writes, in the same order
function draw(now, state, is_walking) {
  const [x, y, facing, height, swing_ms, is_power, safe_ms, stairs_x, stairs_y, stairs_state, next_floor, power_part, count, fall_ms, heal_x, heal_y, ui_rev, guild_x, guild_y] = state
  walked_px = is_walking ? walked_px + Math.hypot(x - last_x, y - last_y) : 0
  last_x = x
  last_y = y
  if (next_floor !== floor) {
    floor = next_floor
    painted = null
    box.classList.toggle('is_town', floor === 0)
    build_tiles(game.room())
    if (floor > 0) monsters = game.monsters().map(name => ({ ...find_sheet('monsters', name), ...(BODIES[name] ?? OTHER_BODY) }))
  }
  if (ui_rev !== last_ui_rev) {
    last_ui_rev = ui_rev
    game.sync?.()
  }
  // consistent camera zoom across town and dungeon so entering a floor never feels jarring
  const zoom = Math.max(box.clientWidth / 1920, box.clientHeight / 1344, 0.96)
  const cam_x = camera(x, box.clientWidth / zoom, size.width)
  // the dungeon stays clear of the title above and the messages below, same widths as PHONE_WIDTH and NARROW_WIDTH in blood
  const is_phone = box.clientWidth < 660
  const top = floor === 0 ? 0 : is_phone ? 214 : box.clientWidth < 980 ? 166 : 58
  const bottom = floor === 0 ? 0 : is_phone ? 152 : 116
  const cam_y = camera(y, (box.clientHeight - top - bottom) / zoom, size.height) - top / zoom
  world.style.transformOrigin = '0 0'
  world.style.transform = `scale(${zoom}) translate(${-cam_x}px, ${-cam_y}px)`
  const hero_scale = 64 / 47 // 64 px tall on screen, his body is 47 art pixels
  shadow.style.transform = `translate(${x}px, ${y}px) scale(${(hero_scale / SCALE) * (1 - height / 120)})`
  stairs.hidden = stairs_state === 0
  stairs.classList.toggle('is_open', stairs_state === 2)
  stairs.classList.toggle('is_gate', stairs_state === 3)
  stairs.style.transform = `translate(${stairs_x}px, ${stairs_y}px)`
  heal_spot.hidden = heal_x === 0 && heal_y === 0
  heal_spot.classList.toggle('is_exit', floor > 0)
  heal_spot.style.transform = `translate(${heal_x}px, ${heal_y}px)`
  guild_spot.hidden = guild_x === 0
  guild_spot.style.transform = `translate(${guild_x}px, ${guild_y}px)`
  power.parentElement.hidden = power_part === 0
  power.style.width = `${power_part * 100}%`
  power.classList.toggle('is_ready', power_part === 1)

  // the action sheet shows the sword itself, only the all around power ring is still needed
  slash.hidden = swing_ms >= SWING_SHOWN_MS || fall_ms > 0 || (action_sheet && !is_power)
  slash.classList.toggle('is_power', is_power === 1)
  slash.style.opacity = 1 - swing_ms / SWING_SHOWN_MS / 2
  slash.style.zIndex = Math.round(y) + 1
  slash.style.transform = `translate(${x}px, ${y - 28 - height}px) rotate(${SWING_ANGLE[facing] + (swing_ms / SWING_SHOWN_MS - 0.5) * 80}deg)`

  for (let i = 0; i < count; i++) draw_foe(i, now, state.slice(19 + i * 7, 26 + i * 7))
  for (const { el, foe_shadow, bar } of foes.splice(count)) { el.remove(); foe_shadow.remove(); bar.remove() }

  const stones_at = 19 + count * 7
  const stone_count = (state.length - stones_at) / 2
  for (let i = 0; i < stone_count; i++) {
    const [stone_x, stone_y] = state.slice(stones_at + i * 2)
    stones[i] ??= make(world, 'map_stone')
    stones[i].style.transform = `translate(${stone_x}px, ${stone_y}px)`
    stones[i].style.zIndex = Math.round(stone_y)
  }
  for (const el of stones.splice(stone_count)) el.remove()

  if (!sheet) return
  const cell = sheet.cell * hero_scale
  // start on a step, so a short tap already moves the legs
  let pose = is_walking || height > 0 ? (Math.floor(walked_px / WALK_POSE_PX) + 1) % 4 : 0
  let row = ROW[facing]
  const is_hurt = safe_ms > 400 && fall_ms === 0
  const is_acting = action_sheet && (fall_ms > 0 || is_hurt || swing_ms < SWING_MS)
  if (is_acting) {
    if (fall_ms > 0) { row = 3; pose = 1 + Math.min(2, Math.floor(fall_ms / FALL_MS * 3)) }
    else if (is_hurt) { row = 3; pose = 0 }
    else pose = Math.floor(swing_ms / SWING_MS * 4)
  }
  const shown = is_acting ? action_sheet : sheet
  // both sheets fill the same box on screen, even if their pixels differ in size
  if (painted !== shown) { painted = shown; paint(hero, { file: shown.file, cell: sheet.cell }, hero_scale) }
  hero.style.backgroundPosition = `${-pose * cell}px ${-row * cell}px`
  hero.style.transform = `translate(${x - cell / 2}px, ${y - shown.feet / shown.cell * cell - height}px) scaleX(${facing === LEFT ? -1 : 1})`
  hero.style.zIndex = Math.round(y)
  hero.classList.toggle('is_hurt', is_hurt)
  hero.classList.toggle('is_safe', safe_ms > 0 && fall_ms === 0)
}

function tick(now) {
  frame = 0
  if (box.hidden) return
  // nobody should die while the player is in another window
  const is_paused = !document.hasFocus()
  box.classList.toggle('is_paused', is_paused)
  const ms = is_paused ? 0 : Math.max(0, Math.round(now - last_ms))
  last_ms = now
  let dx = 0
  let dy = 0
  let actions = tapped | (is_touch ? IS_TOUCH : 0)
  tapped = 0
  for (const code of held) {
    if (MOVES[code]) { dx += MOVES[code][0]; dy += MOVES[code][1] } else actions |= ACTIONS[code] ?? 0
  }
  dx = Math.sign(dx)
  dy = Math.sign(dy)
  const is_walking = dx !== 0 || dy !== 0
  draw(now, game.tick(dx, dy, actions, ms), is_walking)
  frame = requestAnimationFrame(tick)
}

// capture, so the keys neither scroll the page nor press ui buttons while the dungeon is open.
// just after it closes they are still swallowed: somebody mashing Space must not press a town button
addEventListener('keydown', e => {
  if (!MOVES[e.code] && !ACTIONS[e.code] && !TAPS[e.code] || e.ctrlKey || e.metaKey || e.altKey) return
  if (box.hidden && performance.now() - hidden_at > 600) return
  e.preventDefault()
  e.stopImmediatePropagation()
  if (box.hidden) return
  is_touch = false
  held.add(e.code)
  if (!e.repeat) tapped |= ACTIONS[e.code] ?? TAPS[e.code] ?? 0
}, { capture: true })
addEventListener('keyup', e => { held.delete(e.code) }, { capture: true })
addEventListener('blur', () => { held.clear(); tapped = 0 })
const hits_hud_button = e => {
  for (const btn of document.querySelectorAll('#access button, #access-overlay button')) {
    const r = btn.getBoundingClientRect()
    if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) return true
  }
  return false
}

box.addEventListener('pointerdown', e => {
  if (e.button === 0 && floor > 0 && !hits_hud_button(e)) tapped |= SWING
})

// next_game = { room(), hero(), monsters(), tick(dx, dy, actions, ms), sync() }, the calls into blood
export function update_map(slot, next_game) {
  if (!slot?.visible) {
    if (!box.hidden) hidden_at = performance.now()
    box.hidden = true
    held.clear()
    tapped = 0
    return
  }
  if (!box.isConnected) {
    game = next_game
    // prepend so the full-screen world sits behind blood's floating HUD canvases
    document.getElementById('surface').prepend(box)
    build(game.room(), game.hero())
  }
  const [x, y, w, h] = slot.rect
  Object.assign(box.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` })
  box.hidden = false
  if (frame) return
  last_ms = performance.now()
  frame = requestAnimationFrame(tick)
}

// draws the town or the dungeon inside the slot blood reserves, and sends it the held keys.
// blood runs everything (map.blood, dungeon.blood), this file only shows it.
import catalog from './art/catalog.js'

// tile sizes in map.blood
const TILE = 48
const TOWN_TILE = 24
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
// J and K for a right hand free of WASD, X and C for a left hand free of the arrows
const ACTIONS = { KeyJ: SWING, KeyX: SWING, KeyK: 2, KeyC: 2, Space: 4, KeyF: 128 }
// used once for each press, however long the key is down
const USE = 2048
const ESCAPE = 4096
const TAPS = { KeyH: 8, KeyG: 16, KeyB: 64, KeyE: 256, KeyR: 512, KeyX: USE, Enter: USE, Escape: ESCAPE }
// the player went to a button with Tab, so its focus ring is shown instead of the gold frame
const IS_TABBED = 1024
// what scene_state in floor_zero_ui.blood returns
const SCENE_PAUSED = 1
const SCENE_AT_DOOR = 2
const SCENE_SHOP = 3
// touch cannot walk, so blood then keeps the town buttons. any key press turns it off
const IS_TOUCH = 32
let is_touch = matchMedia('(hover: none) and (pointer: coarse)').matches
// FOE_ states in dungeon.blood
const WINDUP = 2
const REST = 3
const DYING = 4
const EMERGE = 5
const WINDUP_MS = 450
const DYING_MS = 600
// a wall cracks, then the monster leaps out of it. same numbers as in dungeon.blood
const CRACK_MS = 1000
const LEAP_MS = 300
const CRACK_AWAY = 85
const LEAP_HEIGHT = 34
const STONE_FALL_MS = 500
// from the landing spot to the crack, by the way the monster comes out: down, up (the boss, out of the floor), right, left
const CRACK_AT = [[0, -CRACK_AWAY], [0, 0], [-CRACK_AWAY, 0], [CRACK_AWAY, 0]]
const HEADER = 22 // numbers in read_surface_tick before the first monster
// kinds of props in read_surface_tick, by number
const PROPS = ['is_bomb', 'is_explosion', 'is_bolt', 'is_chest', 'is_chest is_open']
const CRYSTAL = 2 // the kind of a stone that is a purple crystal, 0 and 1 are the monster that dropped it
const EXPLOSION_MS = 300
const CHEST_OPEN_MS = 1500
const reduced_motion = matchMedia('(prefers-reduced-motion: reduce)')

// kept, or the browser drops them and the first swing or step shows nothing for a moment
const loaded = []
const preload = file => { loaded.push(Object.assign(new Image(), { src: `./art/${file}` })) }
for (const { file } of Object.values(catalog.monsters)) preload(file)
preload(catalog.items.shop_2.file)

const make = (parent, name) => {
  const el = document.createElement('div')
  el.className = name
  parent?.append(el)
  return el
}
const map_url = name => `url('./art/maps/${name}.webp')`
// painted things that hide whoever stands behind them: the y of their foot, and their outline
const ARCH = [1250, 'M936 1210V1200A72 72 0 0 1 1080 1200V1210H1056V1200A48 48 0 0 0 960 1200V1210Z']
const FRONTS = {
  town: [
    [345, 'M528 282L536 292L533 306H531V331L534 343H522L525 331V306H523L520 292Z'], // lamp west gate road
    [410, 'M668 371H685V384H668ZM851 367L868 384L836 384ZM1123 376H1140V392H1123ZM1220 372L1254 408L1184 408ZM1412 404L1408 420L1397 432L1382 436L1367 432L1356 420L1352 404L1356 388L1367 376L1382 372L1397 376L1408 388ZM1285 393H1301V410H1285Z'], // roof tips, chimneys and tree on the north road
    [533, 'M903 470L911 480L908 494H906V519L909 531H897L900 519V494H898L895 480ZM1016 470L1024 480L1021 494H1019V519L1022 531H1010L1013 519V494H1011L1008 480Z'], // lamps avenue 1
    [626, 'M903 565L911 575L908 589H906V612L909 624H897L900 612V589H898L895 575ZM1016 565L1024 575L1021 589H1019V612L1022 624H1010L1013 612V589H1011L1008 575ZM382 587L390 597L387 611H385V635L388 647H376L379 635V611H377L374 597ZM1540 586L1548 596L1545 610H1543V634L1546 646H1534L1537 634V610H1535L1532 596ZM723 570L719 586L708 598L692 602L676 598L665 586L661 570L665 554L676 542L692 538L708 542L719 554ZM684 596H699V626H684Z'], // lamps avenue 2, both corner lamps, campfire tree
    [708, 'M785 645L796 664L802 690L766 690L770 666Z'], // campfire flames
    [745, 'M1087 518L1132 564L1276 564L1276 577L1031 577ZM1235 535H1252V565H1235ZM431 692L458 720L404 720ZM260 709L271 720L249 720ZM1369 684H1384V696H1369Z'], // Guild gable and chimney, roof tips on the middle road
    [785, 'M902 723L910 733L907 747H905V771L908 783H896L899 771V747H897L894 733ZM1016 723L1024 733L1021 747H1019V771L1022 783H1010L1013 771V747H1011L1008 733Z'], // lamps avenue 3
    [842, 'M845 809L881 840L813 840ZM1074 813L1103 840L1047 840ZM1342 763L1366 836L1346 840L1346 856L1337 856L1337 840L1319 836Z'], // roof tips on the south Guild road, spruce
    [955, 'M432 898L428 916L416 930L400 935L384 930L372 916L368 898L372 880L384 866L400 861L416 866L428 880ZM1289 859L1285 876L1273 888L1257 892L1241 888L1229 876L1225 859L1229 842L1241 830L1257 826L1273 830L1285 842Z'], // yard trees
    [1010, 'M382 948L390 958L387 972H385V996L388 1008H376L379 996V972H377L374 958ZM1613 964L1621 974L1618 988H1616V1011L1619 1023H1607L1610 1011V988H1608L1605 974Z'], // side lamps
    [1067, 'M900 1006L908 1016L905 1030H903V1054L906 1066H894L897 1054V1030H895L892 1016ZM1019 1006L1027 1016L1024 1030H1022V1054L1025 1066H1013L1016 1054V1030H1014L1011 1016Z'], // lamps avenue 4
    [1160, 'M902 1098L910 1108L907 1122H905V1146L908 1158H896L899 1146V1122H897L894 1108ZM1017 1098L1025 1108L1022 1122H1020V1146L1023 1158H1011L1014 1146V1122H1012L1009 1108ZM556 1098L575 1130L538 1130ZM746 1091H760V1102H746ZM1231 1089H1247V1102H1231ZM1326 1109L1346 1130L1306 1130Z'], // lamps avenue 5, spruce, chimneys and roof tip on the south road
  ],
  deep_caves: [ARCH],
  deep_caves_boss: [ARCH, [384, 'M295 252H377V384H295ZM1639 252H1721V384H1639Z'], [1056, 'M295 924H377V1056H295ZM1639 924H1721V1056H1639Z']],
}
const box = make(null, 'map')
const world = make(box, 'map_world')
const stairs = make(world, 'map_stairs')
const heal_spot = make(world, 'map_heal')
const guild_spot = make(world, 'map_guild')
const prompt = make(world, 'map_prompt')
prompt.innerHTML = '<b>X</b>Open'
const shadow = make(world, 'map_shadow')
const hero = make(world, 'map_hero')
const slash = make(world, 'map_slash')
const power = make(make(box, 'map_power'), 'map_power_fill')
box.setAttribute('aria-hidden', 'true')
box.hidden = true

const held = new Set()
// a tap shorter than one frame still counts
let tapped = 0
const tapped_moves = new Set()
let is_tabbed = false
let scene = 0
// game time in ms, so nothing moves while paused
let clock = 0
let foes = []
const stones = []
const props = []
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
let fronts = []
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

function build_room({ cols, tiles }, name) {
  const tile = floor === 0 ? TOWN_TILE : TILE
  size = { width: cols * tile, height: tiles.length / cols * tile }
  Object.assign(world.style, { width: `${size.width}px`, height: `${size.height}px`, backgroundImage: map_url(name) })
  for (const el of fronts) el.remove()
  fronts = (FRONTS[name] ?? []).map(([foot, outline]) => {
    const el = make(world, 'map_front')
    Object.assign(el.style, { zIndex: foot, clipPath: `path('${outline}')`, backgroundImage: map_url(name) })
    return el
  })
}

function build(hero_name) {
  world.append(stairs, heal_spot, guild_spot, prompt, shadow, hero, slash)
  sheet = find_sheet('heroes_map', hero_name)
  action_sheet = catalog.heroes_map[`${hero_name}_1`]
  preload(sheet.file)
  if (action_sheet) preload(action_sheet.file)
}

// centers the room when it fits on screen, otherwise follows the hero within room edges
const camera = (at, view, room) => room <= view
  ? Math.round((room - view) / 2)
  : Math.round(Math.min(Math.max(at - view / 2, 0), room - view))

function draw_foe(i, now, [kind, x, y, way, state, state_ms, hp]) {
  foes[i] ??= (() => {
    const el = make(world, 'map_foe')
    const foe_shadow = make(world, 'map_shadow')
    const bar = make(world, 'map_hp')
    return { el, foe_shadow, bar, fill: make(bar, 'map_hp_fill'), crack: make(world, 'map_crack') }
  })()
  const { el, foe_shadow, bar, fill, crack } = foes[i]
  const art = monsters[kind]
  if (!art) return
  if (foes[i].art !== art) { foes[i].art = art; paint(el, art, art.scale) }
  const is_hurt = state >= 10
  const step = state % 10
  const is_emerging = step === EMERGE
  const is_cracking = is_emerging && state_ms < CRACK_MS
  // 0 in the wall, 1 landed
  const leap = is_emerging ? Math.min(1, Math.max(0, (state_ms - CRACK_MS) / LEAP_MS)) : 1
  el.hidden = foe_shadow.hidden = is_cracking
  crack.hidden = !is_emerging
  if (is_emerging) draw_crack(crack, x, y, way, state_ms, leap)
  // sheet rows: idle, attack, hurt, fall
  let row = 0
  let pose = Math.floor(now / 160 + i) % 4
  if (step === DYING) { row = 3; pose = Math.min(3, Math.floor(state_ms / DYING_MS * 4)) }
  else if (step === WINDUP) { row = 1; pose = Math.min(2, Math.floor(state_ms / WINDUP_MS * 3)) }
  else if (step === REST && state_ms < 200) { row = 1; pose = 3 }
  else if (is_hurt) { row = 2; pose = 1 }
  else if (is_emerging) { row = 1; pose = 2 }
  const cell = art.cell * art.scale
  el.style.backgroundPosition = `${-pose * cell}px ${-row * cell}px`
  const feet = art.feet * art.scale
  const is_still = reduced_motion.matches
  const [from_x, from_y] = is_still ? [0, 0] : CRACK_AT[way]
  const is_rising = way === 1 && !is_still
  // what is left of the boss under the floor
  const sunk = is_rising ? art.tall * art.scale * (1 - leap) : 0
  const up = is_rising || is_still ? 0 : LEAP_HEIGHT * Math.sin(Math.PI * leap)
  const grown = is_rising || is_still ? 1 : 0.5 + leap / 2
  el.style.transformOrigin = `50% ${feet}px`
  el.style.transform = `translate(${x + from_x * (1 - leap) - cell / 2}px, ${y + from_y * (1 - leap) - feet + sunk - up}px) scale(${way === 2 ? -grown : grown}, ${grown})`
  el.style.clipPath = sunk > 0 ? `inset(0 0 ${cell - feet + sunk}px)` : ''
  el.style.opacity = is_still ? leap : 1
  // a big monster standing on the hero would hide him, so up close he is drawn on top
  el.style.zIndex = Math.round(y > last_y - 1 && y < last_y + 30 ? last_y - 1 : y)
  el.classList.toggle('is_hurt', is_hurt)
  el.classList.toggle('is_winding', step === WINDUP)
  foe_shadow.style.transform = `translate(${x}px, ${y}px) scale(${art.wide * art.scale * 0.75 / SHADOW_WIDE * leap})`
  bar.style.transform = `translate(${x}px, ${y - art.tall * art.scale - 14}px)`
  bar.style.visibility = hp < 1 && step !== DYING ? '' : 'hidden'
  fill.style.width = `${hp * 100}%`
}

// it grows in jumps while small stones fall, and closes again behind the monster
function draw_crack(el, x, y, way, state_ms, leap) {
  const part = Math.min(1, state_ms / CRACK_MS)
  const is_still = reduced_motion.matches
  const shake = is_still || leap > 0 ? 0 : Math.sin(state_ms / 18) * part * 1.5
  el.className = `map_crack${way === 1 ? ' is_floor' : way > 1 ? ' is_side' : ''}`
  el.style.transform = `translate(${x + CRACK_AT[way][0] + shake}px, ${y + CRACK_AT[way][1]}px)`
  el.style.opacity = 1 - leap ** 3
  el.style.setProperty('--part', is_still ? 1 : 0.3 + 0.7 * Math.ceil(part * 4) / 4)
  el.style.setProperty('--fall', is_still ? 0.5 : state_ms % STONE_FALL_MS / STONE_FALL_MS)
}

// value is ms or a facing, see PROPS. style.css has the pictures
function draw_prop(i, [kind, x, y, value]) {
  const el = props[i] ??= make(world, '')
  el.className = `map_prop ${PROPS[kind]}`
  el.style.transform = `translate(${x}px, ${y}px)`
  el.style.zIndex = Math.round(y)
  const part = value / EXPLOSION_MS
  el.style.opacity = kind === 1 ? 1 - part ** 3 : kind === 4 ? Math.min(1, 2 - 2 * value / CHEST_OPEN_MS) : 1
  // each blink is shorter than the last: 240 ms at first, 60 ms at the end
  if (kind === 0) el.classList.toggle('is_lit', reduced_motion.matches ? value < 450 : Math.floor(5 * Math.log(1 + value / 300)) % 2 === 0)
  if (kind === 1) el.style.setProperty('--grow', reduced_motion.matches ? 1 : Math.min(1, 0.4 + part * 1.8))
  if (kind === 2) el.style.setProperty('--turn', `${SWING_ANGLE[value]}deg`)
}

// `state` is what read_surface_tick writes, in the same order
function draw(now, state, wants_to_walk) {
  const [exact_x, exact_y, facing, height, swing_ms, is_power, safe_ms, stairs_x, stairs_y, stairs_state, next_floor, power_part, count, fall_ms, heal_x, heal_y, ui_rev, guild_x, guild_y, stone_count, prop_count, next_scene] = state
  scene = next_scene
  const moved = Math.hypot(exact_x - last_x, exact_y - last_y)
  // against a wall he stands still
  const is_walking = wants_to_walk && moved > 0
  walked_px = is_walking ? walked_px + moved : 0
  last_x = exact_x
  last_y = exact_y
  // whole pixels like the camera, or he trembles while it follows him
  const x = Math.round(exact_x)
  const y = Math.round(exact_y)
  if (next_floor !== floor) {
    floor = next_floor
    painted = null
    build_room(game.room(), floor === 0 ? 'town' : game.map())
    if (floor > 0) monsters = game.monsters().map(name => ({ name, ...find_sheet('monsters', name), ...(BODIES[name] ?? OTHER_BODY) }))
  }
  if (ui_rev !== last_ui_rev) {
    last_ui_rev = ui_rev
    game.sync?.()
  }
  // consistent camera zoom across town and dungeon so entering a floor never feels jarring
  const zoom = Math.max(box.clientWidth / 1920, box.clientHeight / 1344, 0.96)
  const cam_x = camera(x, box.clientWidth / zoom, size.width)
  const cam_y = camera(y, box.clientHeight / zoom, size.height)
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
  prompt.style.transform = guild_spot.style.transform = `translate(${guild_x}px, ${guild_y}px)`
  prompt.hidden = scene !== SCENE_AT_DOOR
  // the prompt takes the place of the name
  guild_spot.classList.toggle('is_near', !prompt.hidden)
  power.parentElement.hidden = power_part === 0
  power.style.width = `${power_part * 100}%`
  power.classList.toggle('is_ready', power_part === 1)

  // the action sheet shows the sword itself, only the all around power ring is still needed
  slash.hidden = swing_ms >= SWING_SHOWN_MS || fall_ms > 0 || (action_sheet && !is_power)
  slash.classList.toggle('is_power', is_power === 1)
  slash.style.opacity = 1 - swing_ms / SWING_SHOWN_MS / 2
  slash.style.zIndex = Math.round(y) + 1
  slash.style.transform = `translate(${x}px, ${y - 28 - height}px) rotate(${SWING_ANGLE[facing] + (swing_ms / SWING_SHOWN_MS - 0.5) * 80}deg)`

  for (let i = 0; i < count; i++) draw_foe(i, now, state.slice(HEADER + i * 7, HEADER + 7 + i * 7))
  for (const { el, foe_shadow, bar, crack } of foes.splice(count)) { el.remove(); foe_shadow.remove(); bar.remove(); crack.remove() }

  const stones_at = HEADER + count * 7
  for (let i = 0; i < stone_count; i++) {
    const [stone_x, stone_y, stone_kind] = state.slice(stones_at + i * 3)
    stones[i] ??= make(world, 'map_stone')
    stones[i].style.transform = `translate(${stone_x}px, ${stone_y}px)`
    stones[i].style.zIndex = Math.round(stone_y)
    // style.css has a look for each monster's stone
    stones[i].className = `map_stone ${stone_kind === CRYSTAL ? 'is_crystal' : monsters[stone_kind].name}`
  }
  for (const el of stones.splice(stone_count)) el.remove()

  const props_at = stones_at + stone_count * 3
  for (let i = 0; i < prop_count; i++) draw_prop(i, state.slice(props_at + i * 4, props_at + 4 + i * 4))
  for (const el of props.splice(prop_count)) el.remove()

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

const error_dialog = document.getElementById('error')

function tick(now) {
  frame = 0
  if (box.hidden || error_dialog.open) return
  // asked for first: draw can call update_map, which would start a second loop, and that one stops the legs
  frame = requestAnimationFrame(tick)
  // nobody should die while the player is in another window
  const is_away = !document.hasFocus()
  const ms = is_away ? 0 : Math.max(0, Math.round(now - last_ms))
  last_ms = now
  let dx = 0
  let dy = 0
  let actions = tapped | (is_touch ? IS_TOUCH : 0) | (focused_button() ? IS_TABBED : 0)
  tapped = 0
  for (const code of new Set([...held, ...tapped_moves])) {
    if (MOVES[code]) { dx += MOVES[code][0]; dy += MOVES[code][1] } else actions |= ACTIONS[code] ?? 0
  }
  tapped_moves.clear()
  dx = Math.sign(dx)
  dy = Math.sign(dy)
  const state = game.tick(dx, dy, actions, ms)
  const is_paused = is_away || state[21] === SCENE_PAUSED
  box.classList.toggle('is_paused', is_paused)
  box.classList.toggle('is_away', is_away)
  if (!is_paused) clock += ms
  draw(clock, state, (dx !== 0 || dy !== 0) && !is_paused && state[21] !== SCENE_SHOP)
}

// the button reached with Tab, if any
const focused_button = () => is_tabbed ? document.activeElement.closest('#access button, #access-overlay button') : null

// capture, so the keys neither scroll the page nor press ui buttons while the dungeon is open.
// just after it closes they are still swallowed: somebody mashing Space must not press a town button
addEventListener('keydown', e => {
  if (error_dialog.open || e.ctrlKey || e.metaKey || e.altKey) return
  if (e.code === 'Tab' && scene !== SCENE_PAUSED) is_tabbed = true
  if (!MOVES[e.code] && !ACTIONS[e.code] && !TAPS[e.code] && scene !== SCENE_PAUSED) return
  if (box.hidden && performance.now() - hidden_at > 600) return
  const button = focused_button()
  // Enter presses the button that has the focus, and is only a game key at the Guild
  if (e.code === 'Enter' && scene !== SCENE_PAUSED && (button || scene !== SCENE_AT_DOOR && scene !== SCENE_SHOP)) return
  e.preventDefault()
  e.stopImmediatePropagation()
  if (box.hidden) return
  if (scene === SCENE_PAUSED) {
    if (e.code === 'Escape' && !e.repeat) tapped |= ESCAPE
    return
  }
  is_touch = false
  if (button && scene === SCENE_SHOP && e.code === 'KeyX') {
    if (!e.repeat) button.click()
    return
  }
  if (MOVES[e.code]) { button?.blur(); is_tabbed = false }
  held.add(e.code)
  if (e.repeat) return
  tapped |= (ACTIONS[e.code] ?? 0) | (TAPS[e.code] ?? 0)
  if (MOVES[e.code]) tapped_moves.add(e.code)
}, { capture: true })
addEventListener('pointerdown', e => {
  is_tabbed = false
  if (scene !== SCENE_PAUSED || box.hidden || error_dialog.open) return
  // a click anywhere goes on, and does nothing else
  e.preventDefault()
  e.stopImmediatePropagation()
  tapped |= ESCAPE
}, { capture: true })
addEventListener('keyup', e => { held.delete(e.code) }, { capture: true })
addEventListener('blur', () => { held.clear(); tapped_moves.clear(); tapped = 0 })
const hits_hud_button = e => {
  for (const btn of document.querySelectorAll('#access button, #access-overlay button')) {
    const r = btn.getBoundingClientRect()
    if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) return true
  }
  return false
}

box.addEventListener('pointerdown', e => {
  if (e.button !== 0 || hits_hud_button(e)) return
  if (floor > 0) tapped |= SWING
  else if (e.target === prompt || e.target.parentElement === prompt || e.target === guild_spot) tapped |= USE
})

// next_game = { room(), hero(), monsters(), map(), tick(dx, dy, actions, ms), sync() }, the calls into blood
export function update_map(slot, next_game) {
  if (!slot?.visible) {
    if (!box.hidden) hidden_at = performance.now()
    box.hidden = true
    held.clear()
    tapped_moves.clear()
    tapped = 0
    return
  }
  if (!box.isConnected) {
    game = next_game
    // prepend so the full-screen world sits behind blood's floating HUD canvases
    document.getElementById('surface').prepend(box)
    build(game.hero())
    // loaded early, so the first steps through the gate are not black
    for (const name of Object.keys(FRONTS)) preload(`maps/${name}.webp`)
  }
  const [x, y, w, h] = slot.rect
  Object.assign(box.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` })
  box.hidden = false
  if (frame) return
  last_ms = performance.now()
  frame = requestAnimationFrame(tick)
}

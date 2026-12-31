// draws the town, the Guild or the dungeon inside the slot blood reserves, and sends it the held keys.
// blood runs everything (game/map, game/dungeon), this file only shows it.
import catalog, { type Sheet } from '../art/catalog.js'
import { connect_mute_key, play, play_music } from './audio.ts'
import { find_sounds, type Heard } from './sound.ts'
import { get_zoom } from './zoom.ts'
import type { Point, SurfaceSlot } from './types.ts'

interface Body { scale: number; wide: number; tall: number }
type MonsterArt = { name: string } & Sheet & Body
interface FoeView { el: HTMLElement; foe_shadow: HTMLElement; bar: HTMLElement; fill: HTMLElement; crack: HTMLElement; art?: MonsterArt }
interface Person {
  root: HTMLElement
  shadow: HTMLElement
  el: HTMLElement
  name: string
  sheet: Sheet | null | undefined
  action_sheet: Sheet | null | undefined
  painted: Sheet | null
  x: number
  y: number
  walked_px: number
  is_walking: boolean
  guard: HTMLElement
  rage: HTMLElement
  trail: HTMLElement
  dash_from: Point | null
  dash_seen: number
}
interface Helper extends Person {
  bar: HTMLElement
  fill: HTMLElement
  name_el: HTMLElement
  down_badge: HTMLElement
  revive_ring: HTMLElement
  face: HTMLElement
  picture: HTMLElement
  face_fill: HTMLElement
}
interface Offer extends Person { sign: HTMLElement; title: string }
interface Pose { facing: number; height?: number; swing_ms?: number; safe_ms?: number; fall_ms?: number; dash?: number }
interface Room { cols: number; tiles: string }
// a friend in a party: what the numbers of read_surface_tick do not say
export interface HelperOverlay { is_down: boolean; is_lost: boolean; fall_left_ms: number; revive_part: number }
export interface PartyOverlays { helpers: HelperOverlay[]; stairs_wait_text: string }
// the calls into blood, made by window.ts
export interface MapGame {
  room: () => Room
  hero: () => string
  look: (i: number) => string
  look_name: (i: number) => string
  monsters: () => string[]
  map: () => string
  friend_names?: () => string[]
  is_party?: () => boolean
  party_overlays?: () => PartyOverlays | null
  at_gate?: () => boolean
  // the numbers of read_surface_tick
  tick: (dx: number, dy: number, actions: number, ms: number) => number[]
  walk_to: (x: number, y: number) => void
  sync?: () => unknown
}

// tile sizes in map/walk.blood
const TILE = 48
const TOWN_TILE = 24
const SCALE = 2
// how big each monster is next to the hero, who is 41 wide and 64 tall on screen.
// scale is the zoom of its art, wide and tall are its body in art pixels
const BODIES: Record<string, Body | undefined> = {
  cave_slime: { scale: 1.09, wide: 34, tall: 27 },
  bone_rat: { scale: 1.09, wide: 43, tall: 27 },
  tunnel_goblin: { scale: 1.53, wide: 34, tall: 34 },
  stone_golem: { scale: 1.74, wide: 58, tall: 52 },
  deep_wraith: { scale: 1.96, wide: 48, tall: 57 },
  low_level_slime: { scale: 0.71, wide: 59, tall: 48 },
  kobold: { scale: 1.23, wide: 50, tall: 44 },
  dungeon_lizard: { scale: 1.21, wide: 55, tall: 33 },
  cave_bat: { scale: 0.66, wide: 89, tall: 79 },
  crystal_beetle: { scale: 1.11, wide: 57, tall: 47 },
  horn_brute: { scale: 2.07, wide: 54, tall: 56 },
  killer_ant: { scale: 1.57, wide: 56, tall: 28 },
  frog_shooter: { scale: 1.3, wide: 46, tall: 37 },
  war_shadow: { scale: 1.64, wide: 45, tall: 45 },
  silver_ape: { scale: 1.92, wide: 52, tall: 50 },
}
const OTHER_BODY = { scale: 1.36, wide: 40, tall: 45 }
// body of each hero in art pixels, so all of them stand 64 px tall on screen
const HERO_PX = 64
// the furniture painted in the Guild is bigger than the town, so everyone in there is drawn bigger too. only the picture, not the feet
const GUILD_GROWTH = 1.6
const HERO_TALL: Record<string, number | undefined> = { explorer: 47, moss_scout: 47, iron_delver: 50, ember_blade: 53, lantern_sage: 56, rose_blade: 50, dawn_patron: 44, pack_scout: 55, spark_runner: 46, forge_smith: 47, dusk_blade: 46, gold_fox: 45, wind_rapier: 45, gold_captain: 50, green_archmage: 43, axe_bulwark: 53, twin_blades: 43, giant_sword: 44 }
// the two colors of each hero's skills, from the table in docs/art_style.md
const HERO_COLORS: Record<string, [string, string]> = {
  explorer: ['#f3c45d', '#fff0c0'], moss_scout: ['#3c8c5e', '#62d18c'], ember_blade: ['#d8572c', '#f39c5d'], iron_delver: ['#6d8394', '#d8e0e6'],
  lantern_sage: ['#7e63a3', '#c7a9f3'], rose_blade: ['#e89bb0', '#f6d5df'], dawn_patron: ['#f3c45d', '#f6f2e8'], pack_scout: ['#d49a6a', '#c8b68e'],
  spark_runner: ['#4caeb6', '#dce4ea'], forge_smith: ['#d86838', '#f5a65b'], dusk_blade: ['#7b5ca8', '#e8d8b8'], gold_fox: ['#c84858', '#f0b858'],
  wind_rapier: ['#7fd89a', '#c8ced8'], gold_captain: ['#4888c8', '#f2c665'], green_archmage: ['#48a878', '#b8e8d0'], axe_bulwark: ['#d47438', '#9898a8'],
  twin_blades: ['#3276b8', '#e8b848'], giant_sword: ['#d8a83c', '#f0b884'],
}
const SHADOW_WIDE = 44 // same as .map_shadow in style.css
const WALK_POSE_PX = 15 // ground covered by each of the 4 leg poses, so the feet do not slide
const STEP_PX = 60 // ground covered between two step sounds
const SWING_SHOWN_MS = 170
const SWING_MS = 380
const FALL_MS = 900
const SAFE_MS = 600
const ROW = [0, 1, 2, 2] // hero sheet row for facing down, up, right, left (left is right, flipped)
const LEFT = 3
const SWING_ANGLE = [90, -90, 0, 180]
const MOVES: Record<string, Point | undefined> = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
}
// same bits as HOLDS_ in hero/tick.blood
const SWING = 1
// J and K for a right hand free of WASD, X and C for a left hand free of the arrows
const ACTIONS: Record<string, number | undefined> = { KeyJ: SWING, KeyX: SWING, KeyK: 2, KeyC: 2, Space: 4, KeyF: 128, KeyV: 32768, KeyZ: 65536 }
// used once for each press, however long the key is down
const USE = 2048
const ESCAPE = 4096
const SHEET = 8192
const SETTINGS = 16384
const TAPS: Record<string, number | undefined> = { KeyH: 8, KeyG: 16, KeyB: 64, KeyE: 256, KeyR: 512, KeyX: USE, Enter: USE, Escape: ESCAPE, KeyI: SHEET, KeyO: SETTINGS }
// the player went to a button with Tab, so its focus ring is shown instead of the gold frame
const IS_TABBED = 1024
// what scene_state in screens/map_numbers.blood returns
const SCENE_PAUSED = 1
const SCENE_AT_DOOR = 2
const SCENE_SHOP = 3
// touch cannot walk, so blood then keeps the town buttons. any key press turns it off
const IS_TOUCH = 32
let is_touch = matchMedia('(hover: none) and (pointer: coarse)').matches
// FOE_ states in dungeon/types.blood
const WINDUP = 2
const REST = 3
const DYING = 4
const EMERGE = 5
const WINDUP_MS = 450
const DYING_MS = 600
// a wall cracks, then the monster leaps out of it. same numbers as in dungeon/spawn.blood
const CRACK_MS = 1000
const LEAP_MS = 300
const CRACK_AWAY = 85
const LEAP_HEIGHT = 34
const STONE_FALL_MS = 500
// from the landing spot to the crack, by the way the monster comes out: down, up (the boss, out of the floor), right, left
const CRACK_AT = [[0, -CRACK_AWAY], [0, 0], [-CRACK_AWAY, 0], [CRACK_AWAY, 0]]
// what number 9 of read_surface_tick says inside the Guild. number 7 is then what he stands at, see PLACES in map/guild.blood
const IN_GUILD = 4
const RECEPTION = 1
// what X does at each of them
const PLACES = [, 'Sell', 'Shop', 'Read']
// behind them the plates of the helpers for hire: there the prompt says who it is
const FIRST_PLATE = 4
// Mumble stands behind the reception: the front of its desk hides his feet
const MUMBLE = { x: 1008, y: 402, scale: 1.32 * GUILD_GROWTH }
const MUMBLE_WAITS = 0, MUMBLE_WAVES = 1, MUMBLE_TALKS = 2 // rows of his sheet
const MUMBLE_POSE_MS = [600, 190, 300]
// he waves from far away, and this long once the hero is close enough to see him
const WAVE_MS = 3000
const SEES_MUMBLE_Y = 850
const TALK_MS = 2600
// this close to the Guild's door its pictures are loaded
const GUILD_LOAD_PX = 130
const HEADER = 25 // numbers in read_surface_tick before the first monster
// kinds of props in read_surface_tick, by number, and how many numbers each has
const PROPS = ['is_bomb', 'is_explosion', 'is_bolt', 'is_chest', 'is_chest is_open', 'is_shot', 'is_ring', 'is_chill', 'is_heal']
const SHOT = 5
const HEAL = 8
const PROP_OWNER_STEP = 100
const PROP_SIZE = 5
const HELPER_SIZE = 8 // numbers of each helper, behind the props
const OFFER_SIZE = 5 // numbers of each helper for hire, only inside the Guild
const RANKS = 'FEDCBAS'
// what a helper does, a sum of these: see read_surface_tick
const WALKS = 1
const GUARDS = 2
const DASHES = 4
const IS_DOWN = 8
const IS_HIT = 16
const IS_ANGRY = 32
const FACE_PX = 36 // width of a face under my bars, same as .map_face in style.css
const FACE_ART_PX = 26 // how much of the hero picture it shows
const FLASH_MS = 450
const GUARD_ENDS_MS = 400
const TRAIL_MS = 220
// kinds of stones that are not a monster's own, 0 and 1 are the monster that dropped it
const STONES: Record<number, string | undefined> = { 2: 'is_crystal', 3: 'is_fang' }
const EXPLOSION_MS = 300
const CHEST_OPEN_MS = 1500
const reduced_motion = matchMedia('(prefers-reduced-motion: reduce)')

// before the key listeners below, which stop every key while the game is paused
connect_mute_key()

// kept, or the browser drops them and the first swing or step shows nothing for a moment
const loaded: HTMLImageElement[] = []
const preload = (file: string) => { loaded.push(Object.assign(new Image(), { src: `./art/${file}` })) }
// defer monster and shop sheets until the browser is idle so town boot isn't blocked by ~1 MB of images
const preload_later = () => {
  for (const { file } of Object.values(catalog.monsters)) preload(file)
  preload(catalog.items.shop_2.file)
}
if (typeof requestIdleCallback === 'function') requestIdleCallback(preload_later, { timeout: 1500 })
else setTimeout(preload_later, 200)

const make = (parent: HTMLElement | null, name: string) => {
  const el = document.createElement('div')
  el.className = name
  parent?.append(el)
  return el
}
const map_url = (name: string) => `url('./art/maps/${name}.webp')`
type Front = [foot: number, outline: string]
// painted things that hide whoever stands behind them: the y of their foot, and their outline
const ARCH: Front = [1250, 'M936 1210V1200A72 72 0 0 1 1080 1200V1210H1056V1200A48 48 0 0 0 960 1200V1210Z']
const FRONTS: Record<string, Front[] | undefined> = {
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
  guild_hall: [
    [446, 'M930 393H1086V446H930Z'], // the desk in front of Mumble
    [1008, 'M473 884C512 884 538 904 538 928C538 950 520 964 496 969V985L508 1002L498 1006L473 994L448 1006L438 1002L450 985V969C426 964 408 950 408 928C408 904 434 884 473 884Z'], // north table
    [1180, 'M592 1056C631 1056 658 1076 658 1100C658 1122 640 1136 616 1141V1157L627 1174L617 1178L592 1166L567 1178L557 1174L568 1157V1141C544 1136 526 1122 526 1100C526 1076 553 1056 592 1056Z'], // south table
    [1006, 'M1834 900L1844 922L1862 906L1860 926L1878 934L1868 946L1878 966L1862 970L1864 1004H1808L1812 978L1790 984L1800 962L1786 948L1808 944L1798 922L1820 928Z'], // plant in the corner
    [1085, 'M1755 974C1778 974 1791 984 1793 996V1050L1776 1080H1722L1716 1040V996C1718 984 1732 974 1755 974Z'], // barrel below it
    [1195, 'M1326 1064L1332 1086L1360 1066L1354 1090L1346 1104L1370 1106L1352 1122L1366 1144L1346 1142L1352 1194H1300L1306 1150L1286 1146L1300 1126L1284 1110L1306 1108L1294 1070L1318 1088Z'], // plant beside the door
    [1240, 'M735 1009H1285V1051H735Z'], // the beam over the door
  ],
  deep_caves: [ARCH],
  deep_caves_boss: [ARCH, [384, 'M295 252H377V384H295ZM1639 252H1721V384H1639Z'], [1056, 'M295 924H377V1056H295ZM1639 924H1721V1056H1639Z']],
}
// the light of each floor, by number: it only colours the painting and the stones. the town has none
const LIGHTS = [, '#3f7f86', '#5f8a3c', '#3f62a8', '#8a6a35', '#8f3f35', '#b5742e', '#6b4a9c', '#5c7078', '#2f8f78', '#9c2f55']
const STONE_RISE = 13 // how far a stone stands above its tile: .map_block in style.css is 61 tall
const box = make(null, 'map')
const world = make(box, 'map_world')
const stairs = make(world, 'map_stairs')
const stairs_wait = make(world, 'map_stairs_wait')
stairs_wait.hidden = true
const heal_spot = make(world, 'map_heal')
const guild_spot = make(world, 'map_guild')
const prompt = make(world, 'map_prompt')
prompt.innerHTML = '<b>X</b><span></span>'
const prompt_text = prompt.lastElementChild!
const mumble = make(world, 'map_hero')
mumble.hidden = true
// one who is drawn with the hero pictures. his two colors are set on `root`, for all that is inside
const make_person = (root: HTMLElement): Person => ({
  root, shadow: make(root, 'map_shadow'), el: make(root, 'map_hero'),
  // `sheet` is his walk. `action_sheet` is attack, hurt and fall, the _1 sheet: without one he keeps the walk sheet
  name: '', sheet: null, action_sheet: null, painted: null, x: 0, y: 0, walked_px: 0, is_walking: false,
  // what a skill does to him as long as it lasts, see draw_skills
  guard: make(root, 'map_guard'), rage: make(root, 'map_rage'), trail: make(root, 'map_trail'),
  // where the last dash began, and the clock when it was last seen going on
  dash_from: null, dash_seen: -Infinity,
})
// the whole map has my colors, so the skills and shots in it are mine. each helper has a root with his own
const me = make_person(world)
const helpers: Helper[] = []
// those for hire, on the rug in the Guild
const offers: Offer[] = []
const slash = make(world, 'map_slash')
// a face for each helper, under my own bars
const faces = make(box, 'map_faces')
const power = make(make(box, 'map_power'), 'map_power_fill')
box.setAttribute('aria-hidden', 'true')
box.hidden = true

const held = new Set<string>()
// a tap shorter than one frame still counts
let tapped = 0
const tapped_moves = new Set<string>()
let is_tabbed = false
let scene = 0
// game time in ms, so nothing moves while paused
let clock = 0
let foes: FoeView[] = []
const stones: HTMLElement[] = []
const props: HTMLElement[] = []
// both are there before the first draw, see update_map and build_room
let game: MapGame = null!
let size: { width: number; height: number } = null!
let box_width = 0
let box_height = 0
let frame = 0
let last_ms = 0
let hidden_at = -Infinity
let floor = -1
let is_in_guild = false
// how much bigger people are drawn in this room
let growth = 1
// how long Mumble still waves and talks, and what the hero stood at a frame ago
let wave_ms = 0
let talk_ms = 0
let old_place = 0
let drawn_at = 0
let is_guild_loaded = false
let fronts: HTMLElement[] = []
let last_ui_rev = -1
let monsters: MonsterArt[] = []
// the last frame, to hear what changed since
let heard: Heard | null = null

const find_sheet = (kind: 'heroes_map' | 'monsters', name: string) => {
  if (!catalog[kind][name]) console.error(`map: no art for ${kind}/${name}, add the image and run ./run.sh art`)
  return catalog[kind][name]
}
const paint = (el: HTMLElement, { file, cell }: Pick<Sheet, 'file' | 'cell'>, scale = SCALE) => Object.assign(el.style, {
  width: `${cell * scale}px`,
  height: `${cell * scale}px`,
  backgroundImage: `url('./art/${file}')`,
  backgroundSize: `${4 * cell * scale}px auto`,
})

function build_room({ cols, tiles }: Room, name: string) {
  const tile = floor === 0 ? TOWN_TILE : TILE
  const image = floor === 0 ? map_url(name) : `linear-gradient(var(--tint), var(--tint)), ${map_url(name)}`
  size = { width: cols * tile, height: tiles.length / cols * tile }
  Object.assign(world.style, { width: `${size.width}px`, height: `${size.height}px`, backgroundImage: image })
  world.style.setProperty('--light', LIGHTS[floor] ?? 'transparent')
  for (const el of fronts) el.remove()
  fronts = (FRONTS[name] ?? []).map(([foot, outline]) => {
    const el = make(world, 'map_front')
    Object.assign(el.style, { zIndex: foot, clipPath: `path('${outline}')`, backgroundImage: image })
    return el
  })
  // what the painting does not show: 'o' is a stone, 'f' the camp fire, one picture for all its tiles
  const add = (kind: string, i: number, rise: number): [HTMLElement, number] => {
    const el = make(world, kind)
    const x = i % cols * tile
    const y = Math.floor(i / cols) * tile
    Object.assign(el.style, { left: `${x}px`, top: `${y - rise}px` })
    fronts.push(el)
    return [el, y + tile]
  }
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] !== 'o') continue
    const [el, foot] = add(`map_block${i * 7 % 5 < 2 ? ' is_mossy' : ''}`, i, STONE_RISE)
    Object.assign(el.style, { zIndex: foot, backgroundImage: image })
  }
  const fire = tiles.indexOf('f')
  if (fire < 0) return
  // the glow has no z-index, so it lies on the floor under everyone
  add('map_fire_glow', fire, 0)
  const [el, foot] = add('map_fire', fire, 0)
  el.style.zIndex = String(foot + tile * Number(tiles.lastIndexOf('f') - fire >= cols))
}

function dress(person: Person, name: string) {
  person.name = name
  person.painted = null
  const [color, light] = HERO_COLORS[name] ?? HERO_COLORS.explorer
  person.root.style.setProperty('--hero', color)
  person.root.style.setProperty('--hero_light', light)
  person.sheet = find_sheet('heroes_map', name)
  person.action_sheet = catalog.heroes_map[`${name}_1`]
  preload(person.sheet!.file)
  if (person.action_sheet) preload(person.action_sheet.file)
}

function build(name: string) {
  world.append(stairs, stairs_wait, heal_spot, guild_spot, prompt, mumble, me.shadow, me.trail, me.rage, me.el, slash, me.guard)
  dress(me, name)
}

// against a wall he stands still. a helper who appears somewhere else did not walk there
function move_person(person: Person, x: number, y: number, wants_to_walk: boolean) {
  const moved = Math.hypot(x - person.x, y - person.y)
  person.is_walking = wants_to_walk && moved > 0
  person.walked_px = person.is_walking ? person.walked_px + moved : 0
  person.x = x
  person.y = y
}

function draw_person(person: Person, { facing, height = 0, swing_ms = SWING_MS, safe_ms = 0, fall_ms = 0, dash = 0 }: Pose) {
  const { shadow, el, sheet, action_sheet, is_walking, walked_px } = person
  if (!sheet) return
  // whole pixels like the camera, or he trembles while it follows him
  const x = Math.round(person.x)
  const y = Math.round(person.y)
  shadow.style.transform = `translate(${x}px, ${y}px) scale(${0.68 * growth * (1 - height / 120)})`
  const scale = HERO_PX * growth / (HERO_TALL[person.name] ?? 47)
  const cell = sheet.cell * scale
  // start on a step, so a short tap already moves the legs
  let pose = is_walking || height > 0 ? (Math.floor(walked_px / WALK_POSE_PX) + 1) % 4 : 0
  let row = ROW[facing]
  const is_hurt = safe_ms > 400 && fall_ms === 0
  const is_acting = action_sheet && (fall_ms > 0 || is_hurt || dash > 0 || swing_ms < SWING_MS)
  if (is_acting) {
    if (fall_ms > 0) { row = 3; pose = 1 + Math.min(2, Math.floor(fall_ms / FALL_MS * 3)) }
    else if (is_hurt) { row = 3; pose = 0 }
    // the sword stays stretched out while he rushes
    else if (dash > 0) pose = 2
    else pose = Math.floor(swing_ms / SWING_MS * 4)
  }
  const shown = is_acting ? action_sheet! : sheet
  // both sheets fill the same box on screen, even if their pixels differ in size
  if (person.painted !== shown) { person.painted = shown; paint(el, { file: shown.file, cell: sheet.cell }, scale) }
  el.style.backgroundPosition = `${-pose * cell}px ${-row * cell}px`
  el.style.transform = `translate(${x - cell / 2}px, ${y - shown.feet / shown.cell * cell - height}px) scaleX(${facing === LEFT ? -1 : 1})`
  el.style.zIndex = String(y)
  el.classList.toggle('is_hurt', is_hurt)
  el.classList.toggle('is_safe', safe_ms > 0 && fall_ms === 0)
}

// the pictures of the Guild, only when he may go in
function load_guild() {
  if (is_guild_loaded) return
  is_guild_loaded = true
  preload('maps/guild_hall.webp')
  preload(catalog.heroes_map.mumble!.file)
}

function draw_mumble(ms: number, place: number, y: number) {
  mumble.hidden = !is_in_guild
  if (!is_in_guild) return
  if (y < SEES_MUMBLE_Y) wave_ms = Math.max(0, wave_ms - ms)
  talk_ms = place === RECEPTION && old_place !== RECEPTION ? TALK_MS : Math.max(0, talk_ms - ms)
  old_place = place
  const row = talk_ms > 0 ? MUMBLE_TALKS : wave_ms > 0 ? MUMBLE_WAVES : MUMBLE_WAITS
  const pose = reduced_motion.matches ? 0 : Math.floor(clock / MUMBLE_POSE_MS[row]) % 4
  const { cell, feet } = catalog.heroes_map.mumble!
  const size = cell * MUMBLE.scale
  mumble.style.backgroundPosition = `${-pose * size}px ${-row * size}px`
  mumble.style.transform = `translate(${MUMBLE.x - size / 2}px, ${MUMBLE.y - feet * MUMBLE.scale}px)`
  mumble.style.zIndex = String(MUMBLE.y)
}

// his face, cut out of the first cell of the walking sheet
function paint_face(el: HTMLElement, name: string, { file, cell, feet }: Sheet) {
  const zoom = FACE_PX / FACE_ART_PX
  Object.assign(el.style, {
    backgroundImage: `url('./art/${file}')`,
    backgroundSize: `${4 * cell * zoom}px auto`,
    backgroundPosition: `${-(cell - FACE_ART_PX) / 2 * zoom}px ${-(feet - (HERO_TALL[name] ?? 47)) * zoom}px`,
  })
}

function draw_helper(i: number, now: number, [x, y, facing, look, swing_ms, hp, does, time]: number[], friend_name = '', overlay: HelperOverlay | null = null) {
  helpers[i] ??= (() => {
    const root = make(null, 'map_helper')
    // before me: where we stand on one line, I am on top
    me.shadow.before(root)
    const bar = make(root, 'map_hp is_friend')
    const name_el = make(root, 'map_name')
    name_el.hidden = true
    const down_badge = make(root, 'map_down_badge')
    down_badge.hidden = true
    const revive_ring = make(root, 'map_revive_ring')
    revive_ring.hidden = true
    const face = make(faces, 'map_face')
    return { ...make_person(root), x, y, bar, fill: make(bar, 'map_hp_fill'), name_el, down_badge, revive_ring, face, picture: make(face, 'map_face_picture'), face_fill: make(make(face, 'map_face_hp'), 'map_hp_fill') }
  })()
  const helper = helpers[i]
  const name = game.look(look)
  if (helper.name !== name) {
    dress(helper, name)
    if (helper.sheet) paint_face(helper.picture, name, helper.sheet)
  }
  const is_down = (does & IS_DOWN) > 0
  const dash = does & DASHES ? time : 0
  // before he moves: a dash begins where he stood
  draw_skills(helper, now, Math.round(x), Math.round(y), 0, does & GUARDS ? time : 0, does & IS_ANGRY, dash)
  move_person(helper, x, y, (does & WALKS) > 0)
  draw_person(helper, { facing, swing_ms, safe_ms: does & IS_HIT ? SAFE_MS : 0, fall_ms: is_down ? time : 0, dash })
  helper.bar.hidden = is_down
  helper.bar.style.transform = `translate(${Math.round(x)}px, ${Math.round(y) - HERO_PX - 12}px)`
  const is_lost = overlay?.is_lost === true
  if (helper.name_el) {
    helper.name_el.hidden = !friend_name
    if (friend_name) {
      const label = is_lost ? `${friend_name} · lost` : friend_name
      if (helper.name_el.textContent !== label) helper.name_el.textContent = label
      helper.name_el.classList.toggle('is_lost', is_lost)
      helper.name_el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y) - HERO_PX - (is_down && overlay?.fall_left_ms! > 0 ? 36 : 18)}px) translate(-50%, -100%)`
      helper.name_el.style.zIndex = String(Math.round(y) + 2)
    }
  }
  const show_down = is_down && overlay?.fall_left_ms! > 0
  helper.down_badge.hidden = !show_down
  if (show_down) {
    const secs = Math.ceil(overlay!.fall_left_ms / 1000)
    const text = overlay!.revive_part > 0 ? `Helping · ${secs}s` : `Help · ${secs}s`
    if (helper.down_badge.textContent !== text) helper.down_badge.textContent = text
    helper.down_badge.classList.toggle('is_helping', overlay!.revive_part > 0)
    helper.down_badge.classList.toggle('is_urgent', overlay!.fall_left_ms <= 5000)
    helper.down_badge.style.transform = `translate(${Math.round(x)}px, ${Math.round(y) - HERO_PX - 10}px) translate(-50%, -100%)`
    helper.down_badge.style.zIndex = String(Math.round(y) + 3)
  }
  const show_ring = show_down && overlay!.revive_part > 0
  helper.revive_ring.hidden = !show_ring
  if (show_ring) {
    helper.revive_ring.style.setProperty('--part', `${Math.min(1, overlay!.revive_part)}`)
    helper.revive_ring.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -50%)`
    helper.revive_ring.style.zIndex = String(Math.max(0, Math.round(y) - 2))
  }
  helper.fill.style.width = helper.face_fill.style.width = `${hp * 100}%`
  helper.face.classList.toggle('is_down', is_down)
  helper.face.classList.toggle('is_lost', is_lost)
}

// one for hire stands on his plate and looks at the player. a sign over him says how good he is, or that he comes along
function draw_offer(i: number, [x, y, look, rank, is_hired]: number[]) {
  offers[i] ??= (() => {
    const root = make(null, 'map_helper')
    me.shadow.before(root)
    const person = { ...make_person(root), x, y, sign: make(root, 'map_sign'), title: '' }
    person.guard.hidden = person.rage.hidden = person.trail.hidden = true
    return person
  })()
  const offer = offers[i]
  const name = game.look(look)
  if (offer.name !== name) {
    dress(offer, name)
    offer.title = game.look_name(look)
  }
  draw_person(offer, { facing: 0 })
  offer.sign.style.transform = `translate(${x}px, ${y - HERO_PX * growth - 12}px)`
  offer.sign.classList.toggle('is_hired', is_hired === 1)
  const text = is_hired ? 'Hired' : `Rank ${RANKS[rank]}`
  if (offer.sign.textContent !== text) offer.sign.textContent = text
}

// centers the room when it fits on screen, otherwise follows the hero within room edges
const camera = (at: number, view: number, room: number) => room <= view
  ? Math.round((room - view) / 2)
  : Math.round(Math.min(Math.max(at - view / 2, 0), room - view))

function draw_foe(i: number, now: number, [kind, x, y, way, state, state_ms, hp]: number[]) {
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
  const is_hurt = state % 20 >= 10
  const is_chilled = state >= 20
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
  el.style.opacity = String(is_still ? leap : 1)
  // a big monster standing on the hero would hide him, so up close he is drawn on top
  el.style.zIndex = String(Math.round(y > me.y - 1 && y < me.y + 30 ? me.y - 1 : y))
  el.classList.toggle('is_hurt', is_hurt)
  el.classList.toggle('is_winding', step === WINDUP)
  el.classList.toggle('is_chilled', is_chilled)
  foe_shadow.classList.toggle('is_chilled', is_chilled)
  foe_shadow.style.transform = `translate(${x}px, ${y}px) scale(${art.wide * art.scale * 0.75 / SHADOW_WIDE * leap})`
  bar.style.transform = `translate(${x}px, ${y - art.tall * art.scale - 14}px)`
  bar.style.visibility = hp < 1 && step !== DYING ? '' : 'hidden'
  fill.style.width = `${hp * 100}%`
}

// it grows in jumps while small stones fall, and closes again behind the monster
function draw_crack(el: HTMLElement, x: number, y: number, way: number, state_ms: number, leap: number) {
  const part = Math.min(1, state_ms / CRACK_MS)
  const is_still = reduced_motion.matches
  const shake = is_still || leap > 0 ? 0 : Math.sin(state_ms / 18) * part * 1.5
  const next_class = `map_crack${way === 1 ? ' is_floor' : way > 1 ? ' is_side' : ''}`
  if (el.className !== next_class) el.className = next_class
  el.style.transform = `translate(${x + CRACK_AT[way][0] + shake}px, ${y + CRACK_AT[way][1]}px)`
  el.style.opacity = String(1 - leap ** 3)
  el.style.setProperty('--part', String(is_still ? 1 : 0.3 + 0.7 * Math.ceil(part * 4) / 4))
  el.style.setProperty('--fall', String(is_still ? 0.5 : state_ms % STONE_FALL_MS / STONE_FALL_MS))
}

// time left of a guard and a rage, and the pixels a dash still goes. style.css has the pictures
function draw_skills(person: Person, now: number, x: number, y: number, height: number, guard_ms: number, rage_ms: number, dash: number) {
  const { guard, rage, trail } = person
  const is_still = reduced_motion.matches
  guard.hidden = guard_ms === 0
  guard.style.transform = `translate(${x}px, ${y - height}px)`
  guard.style.zIndex = String(y + 1)
  // it blinks before it ends
  guard.style.opacity = String(!is_still && guard_ms < GUARD_ENDS_MS && Math.floor(guard_ms / 70) % 2 === 0 ? 0.35 : 1)
  rage.hidden = rage_ms === 0
  rage.style.transform = `translate(${x}px, ${y - height}px) scaleX(${!is_still && Math.floor(now / 110) % 2 ? -1 : 1})`
  rage.style.zIndex = String(y - 1)
  if (dash > 0) {
    // seen first after one step, so it starts where he stood a frame ago
    person.dash_from ??= [person.x, person.y]
    person.dash_seen = now
    const [from_x, from_y] = person.dash_from
    trail.style.width = `${Math.hypot(x - from_x, y - from_y)}px`
    trail.style.transform = `translate(${from_x}px, ${from_y - 28}px) rotate(${Math.atan2(y - from_y, x - from_x)}rad)`
    trail.style.zIndex = String(Math.round(Math.max(y, from_y)) - 1)
  } else person.dash_from = null
  const gone = (now - person.dash_seen) / TRAIL_MS
  trail.hidden = gone >= 1
  trail.style.opacity = String(1 - gone)
}

// raw_kind is kind + owner * PROP_OWNER_STEP (owner 0 = me, 1..3 = helper).
// value is ms, a facing or the way of a shot; more is its other half, how far it goes, or who was healed. style.css has the pictures
function draw_prop(i: number, [raw_kind, x, y, value, more]: number[]) {
  const owner = Math.floor(raw_kind / PROP_OWNER_STEP)
  const kind = raw_kind % PROP_OWNER_STEP
  const is_helper = owner > 0
  const el = props[i] ??= make(world, '')
  const next_class = `map_prop ${PROPS[kind]}${is_helper ? ' is_helper' : ''}`
  if (el.className !== next_class) el.className = next_class
  if (is_helper) {
    const [color, light] = HERO_COLORS[helpers[owner - 1]?.name] ?? HERO_COLORS.explorer
    el.style.setProperty('--hero', color)
    el.style.setProperty('--hero_light', light)
  } else {
    el.style.removeProperty('--hero')
    el.style.removeProperty('--hero_light')
  }
  el.style.transform = `translate(${x}px, ${y}px)`
  el.style.zIndex = String(Math.round(y))
  const part = value / EXPLOSION_MS
  // a heal light has to be seen on who got it, the rest of a helper is half as bright as mine
  const dim = !is_helper ? 1 : kind === HEAL ? 0.85 : 0.5
  el.style.opacity = String((kind === 1 ? 1 - part ** 3 : kind === 4 ? Math.min(1, 2 - 2 * value / CHEST_OPEN_MS) : 1) * dim)
  // each blink is shorter than the last: 240 ms at first, 60 ms at the end
  if (kind === 0) el.classList.toggle('is_lit', reduced_motion.matches ? value < 450 : Math.floor(5 * Math.log(1 + value / 300)) % 2 === 0)
  if (kind === 1) el.style.setProperty('--grow', String(reduced_motion.matches ? 1 : Math.min(1, 0.4 + part * 1.8)))
  if (kind === 2) el.style.setProperty('--turn', `${SWING_ANGLE[value]}deg`)
  if (kind === SHOT) el.style.setProperty('--turn', `${Math.atan2(more, value)}rad`)
  if (kind <= SHOT) return
  const flash = value / FLASH_MS
  const is_still = reduced_motion.matches
  el.style.opacity = String((1 - flash ** 3) * dim)
  if (kind === HEAL) {
    // it stays with whoever was healed (0 = me, 1..3 = helper)
    const healed = more > 0 ? helpers[more - 1] ?? me : me
    el.style.transform = `translate(${Math.round(healed.x)}px, ${Math.round(healed.y) - (is_still ? 10 : flash * 30)}px)${is_helper ? ' scale(0.7)' : ''}`
    el.style.zIndex = String(Math.round(healed.y) + 1)
    return
  }
  // these two lie on the floor, under everyone
  el.style.zIndex = ''
  el.style.setProperty('--reach', `${more}px`)
  el.style.setProperty('--grow', String(is_still ? 1 : 1 - (1 - Math.min(1, flash * 1.6)) ** 2))
}

// `state` is what read_surface_tick writes, in the same order
function draw(now: number, state: number[], wants_to_walk: boolean) {
  const [exact_x, exact_y, facing, height, swing_ms, is_power, safe_ms, stairs_x, stairs_y, stairs_state, next_floor, power_part, count, fall_ms, heal_x, heal_y, ui_rev, guild_x, guild_y, stone_count, prop_count, next_scene, guard_ms, rage_ms, dash] = state
  // in the dungeon out[18] (guild_y) carries rush_state: 0 none, 1 warning, 2 active
  const rush_state = next_floor > 0 ? Math.round(guild_y) : 0
  scene = next_scene
  const is_guild = stairs_state === IN_GUILD
  const is_new_room = next_floor !== floor || is_guild !== is_in_guild
  // before me.x changes: a dash begins there
  draw_skills(me, now, Math.round(exact_x), Math.round(exact_y), height, guard_ms, rage_ms, dash)
  const old_walked_px = me.walked_px
  // in the Guild a tap walks too, without a key. a new room is no step
  move_person(me, exact_x, exact_y, (wants_to_walk || is_guild) && !is_new_room)
  if (me.is_walking && height === 0 && Math.ceil(me.walked_px / STEP_PX) > Math.ceil(old_walked_px / STEP_PX)) play('step')
  const x = Math.round(exact_x)
  const y = Math.round(exact_y)
  if (is_new_room) {
    floor = next_floor
    is_in_guild = is_guild
    growth = is_in_guild ? GUILD_GROWTH : 1
    wave_ms = WAVE_MS
    talk_ms = old_place = 0
    me.painted = null
    for (const person of [me, ...helpers]) {
      person.trail.hidden = true
      person.dash_seen = -Infinity
    }
    const room_name = is_in_guild ? 'guild_hall' : floor === 0 ? 'town' : game.map()
    if (is_in_guild) {
      load_guild()
      paint(mumble, catalog.heroes_map.mumble!, MUMBLE.scale)
    }
    build_room(game.room(), room_name)
    play_music(floor === 0 ? 'town' : room_name.endsWith('_boss') ? 'boss' : 'dungeon')
    if (floor > 0) monsters = game.monsters().map(name => ({ name, ...find_sheet('monsters', name)!, ...(BODIES[name] ?? OTHER_BODY) }))
  }
  if (ui_rev !== last_ui_rev) {
    last_ui_rev = ui_rev
    game.sync?.()
  }
  // consistent camera zoom across town and dungeon so entering a floor never feels jarring
  const view_w = box_width || box.clientWidth
  const view_h = box_height || box.clientHeight
  const zoom = Math.max(view_w / 1920, view_h / 1344, 0.96) * (get_zoom() / 100)
  const cam_x = camera(x, view_w / zoom, size.width)
  const cam_y = camera(y, view_h / zoom, size.height)
  world.style.transformOrigin = '0 0'
  world.style.transform = `scale(${zoom}) translate(${-cam_x}px, ${-cam_y}px)`
  stairs.hidden = stairs_state === 0 || is_in_guild
  stairs.classList.toggle('is_open', stairs_state === 2)
  stairs.classList.toggle('is_gate', stairs_state === 3)
  stairs.style.transform = `translate(${stairs_x}px, ${stairs_y}px)`
  heal_spot.hidden = heal_x === 0 && heal_y === 0
  heal_spot.classList.toggle('is_exit', floor > 0 || is_in_guild)
  heal_spot.classList.toggle('is_guild_door', is_in_guild)
  heal_spot.style.transform = `translate(${heal_x}px, ${heal_y}px)`
  guild_spot.hidden = guild_x === 0 || is_in_guild || next_floor > 0
  if (floor === 0 && !is_in_guild && Math.hypot(x - guild_x + 102, y - guild_y) < GUILD_LOAD_PX) load_guild()
  const offer_count = is_in_guild ? (state.length - HEADER) / OFFER_SIZE : 0
  for (let i = 0; i < offer_count; i++) draw_offer(i, state.slice(HEADER + i * OFFER_SIZE, HEADER + (i + 1) * OFFER_SIZE))
  for (const { root } of offers.splice(offer_count)) root.remove()
  guild_spot.style.transform = `translate(${guild_x}px, ${guild_y}px)`
  box.classList.toggle('is_rush_warn', rush_state === 1 && !reduced_motion.matches)
  box.classList.toggle('is_rush_active', rush_state === 1 || rush_state === 2)
  // over his head, so higher where he is drawn bigger. at a plate it is under his feet
  const is_at_plate = is_in_guild && stairs_x >= FIRST_PLATE
  // at the dungeon gate party.ts holds him and shows the same hint over his head
  const is_at_gate = floor === 0 && !is_in_guild && game.at_gate?.()
  prompt.style.transform = is_at_gate ? `translate(${x}px, ${y}px)` : `translate(${guild_x}px, ${guild_y - (is_at_plate ? 0 : HERO_PX * (growth - 1))}px)`
  prompt.hidden = scene !== SCENE_AT_DOOR && !is_at_gate
  const prompt_word = is_at_gate ? 'With friends' : !is_in_guild ? 'Enter' : offers[stairs_x - FIRST_PLATE]?.title ?? PLACES[stairs_x]
  if (!prompt.hidden && prompt_text.textContent !== prompt_word) prompt_text.textContent = prompt_word
  prompt.classList.toggle('is_under', is_at_plate)
  draw_mumble(clock - drawn_at, stairs_x, y)
  drawn_at = clock
  // the prompt takes the place of the name
  guild_spot.classList.toggle('is_near', !prompt.hidden && !is_at_gate)
  power.parentElement!.hidden = power_part === 0
  power.style.width = `${power_part * 100}%`
  power.classList.toggle('is_ready', power_part === 1)

  // the action sheet shows the sword itself, only the all around power ring is still needed
  slash.hidden = swing_ms >= SWING_SHOWN_MS || fall_ms > 0 || (!!me.action_sheet && !is_power)
  slash.classList.toggle('is_power', is_power === 1)
  slash.style.opacity = String(1 - swing_ms / SWING_SHOWN_MS / 2)
  slash.style.zIndex = String(Math.round(y) + 1)
  slash.style.transform = `translate(${x}px, ${y - 28 - height}px) rotate(${SWING_ANGLE[facing] + (swing_ms / SWING_SHOWN_MS - 0.5) * 80}deg)`

  for (let i = 0; i < count; i++) draw_foe(i, now, state.slice(HEADER + i * 7, HEADER + 7 + i * 7))
  for (const { el, foe_shadow, bar, crack } of foes.splice(count)) { el.remove(); foe_shadow.remove(); bar.remove(); crack.remove() }

  const stones_at = HEADER + count * 7
  for (let i = 0; i < stone_count; i++) {
    const [stone_x, stone_y, stone_kind] = state.slice(stones_at + i * 3)
    stones[i] ??= make(world, 'map_stone')
    stones[i].style.transform = `translate(${stone_x}px, ${stone_y}px)`
    stones[i].style.zIndex = String(Math.round(stone_y))
    // style.css has a look for each monster's stone
    const next_class = `map_stone ${STONES[stone_kind] ?? monsters[stone_kind].name}`
    if (stones[i].className !== next_class) stones[i].className = next_class
  }
  for (const el of stones.splice(stone_count)) el.remove()

  const props_at = stones_at + stone_count * 3
  const helpers_at = props_at + prop_count * PROP_SIZE
  const helper_count = is_in_guild ? 0 : (state.length - helpers_at) / HELPER_SIZE
  const friend_names = game.friend_names?.() ?? []
  const overlays = game.party_overlays?.()
  stairs_wait.hidden = !overlays?.stairs_wait_text || is_in_guild || floor <= 0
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
    floor, height, swing_ms, is_power, safe_ms, fall_ms, power_part, stones: stone_count,
    dash, stairs_state, rush_state,
    explosions: count_props(1), bolts: count_props(2), chests: count_props(4),
    shots: count_props(SHOT), rings: count_props(6),
    chills: count_props(7), heals: count_props(HEAL),
    is_guard: guard_ms > 0, is_rage: rage_ms > 0,
    foes: Array.from({ length: count }, (_, i) => {
      const at = HEADER + i * 7
      return { state: state[at + 4] % 10, state_ms: state[at + 5], hp: state[at + 6] }
    }),
  }
  for (const name of find_sounds(heard, next_heard)) play(name)
  heard = next_heard

  draw_person(me, { facing, height, swing_ms, safe_ms, fall_ms, dash })
}

const error_dialog = document.getElementById('error') as HTMLDialogElement

function tick(now: number) {
  frame = 0
  if (box.hidden || error_dialog.open) return
  // asked for first: draw can call update_map, which would start a second loop, and that one stops the legs
  frame = requestAnimationFrame(tick)
  // nobody should die while the player is in another window (parties never pause)
  const is_party = game.is_party?.() === true
  const is_away = !is_party && (!document.hasFocus() || is_menu_open())
  // the account may answer after the first frames
  if (game.hero() !== me.name) build(game.hero())
  const ms = is_away ? 0 : Math.max(0, Math.round(now - last_ms))
  last_ms = now
  let dx = 0
  let dy = 0
  let actions = tapped | (is_touch ? IS_TOUCH : 0) | (focused_button() ? IS_TABBED : 0)
  tapped = 0
  for (const code of held) {
    if (MOVES[code]) { dx += MOVES[code][0]; dy += MOVES[code][1] } else actions |= ACTIONS[code] ?? 0
  }
  for (const code of tapped_moves) {
    if (!held.has(code) && MOVES[code]) { dx += MOVES[code][0]; dy += MOVES[code][1] }
  }
  tapped_moves.clear()
  dx = Math.sign(dx)
  dy = Math.sign(dy)
  const state = game.tick(dx, dy, actions, ms)
  const is_paused = is_away || (!is_party && state[21] === SCENE_PAUSED)
  box.classList.toggle('is_paused', is_paused)
  box.classList.toggle('is_away', is_away)
  if (!is_paused) clock += ms
  draw(clock, state, (dx !== 0 || dy !== 0) && !is_paused && state[21] !== SCENE_SHOP)
}

// the profile menu, see account.ts
const is_menu_open = () => document.querySelector(':popover-open') !== null
export const toggle_sheet = () => { tapped |= SHEET }
export const toggle_settings = () => { tapped |= SETTINGS }

// the button reached with Tab, if any
const focused_button = () => is_tabbed ? document.activeElement!.closest<HTMLElement>('#access button, #access-overlay button, #profile_button') : null

// capture, so the keys neither scroll the page nor press ui buttons while the dungeon is open.
// just after it closes they are still swallowed: somebody mashing Space must not press a town button
addEventListener('keydown', e => {
  if (error_dialog.open || is_menu_open() || e.ctrlKey || e.metaKey || e.altKey) return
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
  if (scene !== SCENE_PAUSED || box.hidden || error_dialog.open || (e.target as Element).closest('.profile_button, .profile_menu')) return
  // a click anywhere goes on, and does nothing else
  e.preventDefault()
  e.stopImmediatePropagation()
  tapped |= ESCAPE
}, { capture: true })
addEventListener('keyup', e => { held.delete(e.code) }, { capture: true })
addEventListener('blur', () => { held.clear(); tapped_moves.clear(); tapped = 0 })
const hits_hud_button = (e: PointerEvent) => {
  for (const btn of document.querySelectorAll('#access button, #access-overlay button')) {
    const r = btn.getBoundingClientRect()
    if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) return true
  }
  return false
}

box.addEventListener('pointerdown', e => {
  if (e.button !== 0 || is_menu_open() || hits_hud_button(e)) return
  if (floor > 0) tapped |= SWING
  else if (e.target === prompt || (e.target as Element).parentElement === prompt || e.target === guild_spot) tapped |= USE
  else if (is_in_guild) {
    const { left, top, width } = world.getBoundingClientRect()
    const zoom = width / size.width
    game.walk_to((e.clientX - left) / zoom, (e.clientY - top) / zoom)
  }
})

// next_game = { room(), hero(), look(i), look_name(i), monsters(), map(), walk_to(x, y), tick(dx, dy, actions, ms), sync() }, the calls into blood
export function update_map(slot: SurfaceSlot | undefined, next_game: MapGame) {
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
    document.getElementById('surface')!.prepend(box)
    build(game.hero())
    // loaded early, so the first steps through the gate are not black
    for (const name of Object.keys(FRONTS)) if (name !== 'guild_hall') preload(`maps/${name}.webp`)
  }
  const [x, y, w, h] = slot.rect
  box_width = w
  box_height = h
  Object.assign(box.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` })
  box.hidden = false
  if (frame) return
  last_ms = performance.now()
  frame = requestAnimationFrame(tick)
}

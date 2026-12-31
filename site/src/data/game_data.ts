export type MonsterArtName =
  | 'cave_slime'
  | 'bone_rat'
  | 'low_level_slime'
  | 'tunnel_goblin'
  | 'kobold'
  | 'dungeon_lizard'
  | 'cave_bat'
  | 'crystal_beetle'
  | 'horn_brute'
  | 'killer_ant'
  | 'frog_shooter'
  | 'war_shadow'
  | 'stone_golem'
  | 'silver_ape'
  | 'deep_wraith'

export type ItemSheetFile = 'shop.webp' | 'shop_1.webp' | 'shop_2.webp'

export interface SpriteSheetMeta {
  readonly src: string
  readonly width: number
  readonly height: number
  readonly cols: number
  readonly rows: number
  readonly feet_ratio: number
}

export interface ItemSpriteRef {
  readonly file: ItemSheetFile
  readonly sheet_width: number
  readonly sheet_height: number
  readonly cols: number
  readonly rows: number
  readonly col: number
  readonly row: number
}

export interface LoopStep {
  readonly id: string
  readonly title: string
  readonly description: string
  readonly sprite:
    | { readonly kind: 'hero' }
    | { readonly kind: 'item'; readonly item_name: string; readonly icon: ItemSpriteRef }
}

export interface TownLandmark {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly x_percent: number
  readonly y_percent: number
}

export interface MonsterEntry {
  readonly name: string
  readonly hp: number
  readonly attack: number
  readonly speed: number
  readonly xp: number
  // gold for the magic stone it drops
  readonly stone_gold: number
  readonly sheet: SpriteSheetMeta
}

export interface FloorEntry {
  readonly floor: number
  readonly monster: MonsterArtName
  // the floor's second monster, null on boss floors
  readonly other: MonsterArtName | null
  // kills that open the stairs when you play alone
  readonly kills_to_open: number
  readonly level_hint: number
  readonly is_boss: boolean
}

export interface GearItem {
  readonly name: string
  readonly price: number
  // +N of the kind, or the percent for potions and the Power Ring
  readonly amount: number
  // how many you can have
  readonly most: number
  readonly effect: string
  readonly is_tool: boolean
  readonly icon: ItemSpriteRef
}

export interface SkillEntry {
  readonly id: string
  readonly name: string
  readonly at: number
  readonly unlock_rule: string
  readonly effect: string
}

export const HERO_SHEET: SpriteSheetMeta = {
  src: '/game/art/heroes_map/explorer.webp',
  width: 256,
  height: 192,
  cols: 4,
  rows: 3,
  feet_ratio: 58 / 64,
}

// numbers the page prints. each key is a constant of the same name in the Blood code (or site/src/rooms), web/src/same_numbers.test.ts checks every one
export const RULES = {
  // game/content
  MOST_HELPERS: 2,
  HELPER_SHARE: 10,
  HELPER_AHEAD: 2,
  HELPER_KILLS_PCT: 15,
  PARTY_HELPER_HP_PCT: 30,
  PARTY_HP_PCT: [100, 135, 160, 185],
  PARTY_KILLS_PCT: [100, 135, 165, 195],
  PARTY_BOSS_HP_PCT: [100, 180, 260, 340],
  PARTY_EXTRA_MOST: 2,
  PARTY_EXTRA_PACK: 1,
  SECOND_SKILL_LEVEL: 4,
  SLIME_SWEEPER_AT: 100,
  FAST_FEET_MS: 360000,
  FANG_COLLECTOR_AT: 3,
  MIN_RECORD_TENTHS: 50,
  RUSH_ODDS: 8,
  RUSH_FIRST_FLOOR: 2,
  RUSH_WARN_MS: 2000,
  RUSH_ACTIVE_MS: 20000,
  RUSH_SPAWN_MS: 500,
  RUSH_MOST: 8,
  RUSH_HP_PCT: 70,
  // game/dungeon
  POTION_WAIT_MS: 8000,
  POWER_MS: 4000,
  JUMP_MS: 450,
  JUMP_WAIT_MS: 1350,
  SAFE_MS: 600,
  WINDUP_MS: 450,
  REST_MS: 700,
  BOSS_REST_MS: 400,
  BOSS_CLEAVE_REACH: 82,
  BOMB_DAMAGE: 10,
  BOLT_WAIT_MS: 1500,
  SHIELD_REACH: 200,
  LEAD_MS: 6000,
  LEAD_REACH: 350,
  HEAL_BELOW: 70,
  HEAL_PART: 10,
  HEALER_WAIT_MS: 8000,
  CRYSTAL_ODDS: 40,
  FANG_ODDS: 60,
  FANG_WORTH: 20,
  CHEST_ODDS: 4,
  CHEST_GEAR_ODDS: 4,
  CHEST_GEAR_PRICE: 70,
  CHEST_GOLD: 20,
  CHEST_FLOOR_GOLD: 10,
  // game/hero and game/town
  TOUGH_SKIN_AT: 30,
  POWER_STRIKE_AT: 10,
  QUICK_FEET_AT: 3,
  POINTS_PER_LEVEL: 2,
  NEW_OFFERS_AFTER: 4,
  MOST_GOLD: 1000000,
  // game/party/types.blood
  MAX_PARTY_FIGHTERS: 3,
  REVIVE_FALL_MS: [20000, 15000, 10000],
  REVIVE_REACH: 50,
  REVIVE_HOLD_MS: 3000,
  REVIVE_HP_PCT: 30,
  REVIVE_GUARD_MS: 2000,
  STAIRS_GROUP_REACH: 150,
  STAIRS_WAIT_MS: 10000,
  // site/src/rooms
  MIN_PLAYERS: 2,
  CODE_LENGTH: 5,
  LOST_AFTER_MS: 5000,
  LOST_HOME_MS: 60000,
} as const

// explorer() in content/heroes.blood: every hero starts with these, +5 max HP and +1 of the rest for each level
export const HERO_START = { hp: 20, attack: 5, defense: 2, speed: 3 } as const

// xp_needed in hero/stats.blood: what the hero needs to get from this level to the next
export function xp_needed(level: number): number {
  return 50 * (level + 1) ** 2 + 100 * level ** 3
}

const SHOP_0 = {
  file: 'shop.webp',
  sheet_width: 256,
  sheet_height: 64,
  cols: 4,
  rows: 1,
} as const

const SHOP_1 = {
  file: 'shop_1.webp',
  sheet_width: 240,
  sheet_height: 120,
  cols: 4,
  rows: 2,
} as const

const SHOP_2 = {
  file: 'shop_2.webp',
  sheet_width: 240,
  sheet_height: 120,
  cols: 4,
  rows: 2,
} as const

function make_icon(
  sheet: typeof SHOP_0 | typeof SHOP_1 | typeof SHOP_2,
  col: number,
  row: number,
): ItemSpriteRef {
  return { ...sheet, col, row }
}

// SHOP in content/items.blood: the place in that list is the picture, shop.webp then shop_1.webp then shop_2.webp (game/web/src/icons.ts)
const SHOP_SHEETS = [SHOP_0, SHOP_1, SHOP_2] as const

function shop_icon(place: number): ItemSpriteRef {
  const sheet = SHOP_SHEETS[place < 4 ? 0 : place < 12 ? 1 : 2]
  const cell = place < 4 ? place : place < 12 ? place - 4 : place - 12
  return make_icon(sheet, cell % 4, Math.floor(cell / 4))
}

// the Fang Blade has no picture of its own, it borrows the one of the Magic Sword (place 3)
function gear(place: number, name: string, price: number, amount: number, most: number, effect: string, is_tool = false): GearItem {
  return {
    name,
    price,
    amount,
    most,
    effect: most > 1 ? `${effect} Carry up to ${most}.` : effect,
    is_tool,
    icon: shop_icon(place),
  }
}

// a Purple Crystal found in the caves sells for this, its amount in SHOP
export const CRYSTAL_GOLD = 25

// sold things only, same numbers as SHOP in /game/content/items.blood (web/src/same_numbers.test.ts checks them)
export const GEAR_ITEMS: readonly GearItem[] = [
  gear(0, 'Potion', 5, 50, 5, 'H: heals 50% of max HP.'),
  gear(4, 'Big Potion', 15, 100, 3, 'G: heals all HP.'),
  gear(1, 'Iron Sword', 35, 3, 1, '+3 Attack'),
  gear(2, 'Steel Sword', 280, 7, 1, '+7 Attack'),
  gear(3, 'Magic Sword', 1100, 12, 1, '+12 Attack'),
  gear(3, 'Fang Blade', 850, 14, 1, '+14 Attack. Costs 1 rare fang on top.'),
  gear(5, 'Leather Armor', 30, 2, 1, '+2 Defense'),
  gear(6, 'Iron Armor', 240, 5, 1, '+5 Defense'),
  gear(7, 'Dragon Armor', 1000, 9, 1, '+9 Defense'),
  gear(8, 'Light Boots', 50, 3, 1, '+3 Speed'),
  gear(9, 'Wind Boots', 600, 7, 1, '+7 Speed'),
  gear(10, 'Life Ring', 550, 20, 1, '+20 max HP'),
  gear(11, 'Power Ring', 800, 50, 1, 'Power Strike waits 50% less.'),
  gear(12, 'Bomb', 10, 0, 5, `B: blows up after a moment and hurts all monsters near it, for your Attack + ${RULES.BOMB_DAMAGE}.`, true),
  gear(13, 'Golden Key', 20, 0, 3, 'Opens one chest.', true),
  gear(15, 'Spell Book', 300, 0, 1, 'F: shoots a fire bolt, for your Attack.', true),
  gear(16, 'Blue Potion', 10, 0, 3, 'E: Power Strike is ready at once.', true),
  gear(17, 'Lantern', 60, 0, 1, 'Monsters see you from less far away.', true),
  gear(18, 'Scroll', 15, 0, 2, 'R: takes you home at once. You keep the trip.', true),
] as const

export const LOOP_STEPS: readonly LoopStep[] = [
  {
    id: 'go_down',
    title: 'Go down',
    description: 'Walk through the north gate in town to enter floor 1.',
    sprite: { kind: 'hero' },
  },
  {
    id: 'fight',
    title: 'Fight',
    description: 'Hit monsters in real time until the stairs open.',
    sprite: { kind: 'item', item_name: 'Iron Sword', icon: make_icon(SHOP_0, 1, 0) },
  },
  {
    id: 'grab_stones',
    title: 'Grab magic stones',
    description: 'Pick up stones dropped in the cave before leaving.',
    sprite: { kind: 'item', item_name: 'Purple Crystal', icon: make_icon(SHOP_2, 3, 1) },
  },
  {
    id: 'sell_guild',
    title: 'Sell at the Guild',
    description: 'Bring stones back to town and trade them for gold.',
    sprite: { kind: 'item', item_name: 'Chest', icon: make_icon(SHOP_2, 2, 0) },
  },
  {
    id: 'buy_gear',
    title: 'Buy gear',
    description: 'Spend gold on swords, armor, boots, rings, and potions.',
    sprite: { kind: 'item', item_name: 'Steel Sword', icon: make_icon(SHOP_0, 2, 0) },
  },
  {
    id: 'go_deeper',
    title: 'Go deeper',
    description: 'Push to the next floor for stronger foes and better stones.',
    sprite: { kind: 'item', item_name: 'Lantern', icon: make_icon(SHOP_2, 1, 1) },
  },
] as const

// positions are the place in /game/map/first_town.blood (TOWN_HEAL, TOWN_GATE, TOWN_GUILD) over the 1920 x 1344 map (TOWN_COLS=80, TOWN_ROWS=56, TOWN_TILE=24)
export const TOWN_LANDMARKS: readonly TownLandmark[] = [
  {
    id: 'campfire',
    name: 'Campfire',
    description: 'Walk close to heal back to full HP.',
    x_percent: 44.1,
    y_percent: 51.3,
  },
  {
    id: 'guild',
    name: 'Guild',
    description: 'Sell magic stones, buy gear and hire helpers.',
    x_percent: 62.5,
    y_percent: 58.5,
  },
  {
    id: 'gate',
    name: 'Dungeon gate',
    description: 'Step through the north arch to enter the Deep Caves.',
    x_percent: 50.0,
    y_percent: 22.0,
  },
] as const

function monster(name: string, hp: number, attack: number, speed: number, xp: number, stone_gold: number, cell: number, feet: number, art: MonsterArtName): MonsterEntry {
  return {
    name,
    hp,
    attack,
    speed,
    xp,
    stone_gold,
    sheet: { src: `/game/art/monsters/${art}.webp`, width: cell * 4, height: cell * 4, cols: 4, rows: 4, feet_ratio: feet / cell },
  }
}

// numbers from content/monsters.blood (web/src/same_numbers.test.ts checks them), sheet cell and feet from /game/web/art/catalog.js
export const MONSTERS: Readonly<Record<MonsterArtName, MonsterEntry>> = {
  cave_slime: monster('Cave Slime', 13, 5, 3, 5, 1, 50, 44, 'cave_slime'),
  bone_rat: monster('Bone Rat', 20, 8, 5, 8, 2, 50, 44, 'bone_rat'),
  low_level_slime: monster('Cinder Slime', 28, 9, 3, 8, 2, 100, 83, 'low_level_slime'),
  tunnel_goblin: monster('Tunnel Goblin', 34, 11, 7, 10, 3, 50, 44, 'tunnel_goblin'),
  kobold: monster('Kobold', 44, 13, 7, 12, 4, 64, 59, 'kobold'),
  dungeon_lizard: monster('Cave Lizard', 50, 14, 9, 14, 4, 64, 56, 'dungeon_lizard'),
  cave_bat: monster('Echo Bat', 56, 16, 12, 15, 5, 100, 93, 'cave_bat'),
  crystal_beetle: monster('Crystal Beetle', 76, 17, 4, 16, 6, 64, 61, 'crystal_beetle'),
  horn_brute: monster('Horn Brute', 700, 32, 9, 100, 60, 64, 62, 'horn_brute'),
  killer_ant: monster('Crimson Ant', 92, 22, 10, 34, 7, 64, 53, 'killer_ant'),
  frog_shooter: monster('Bog Frog', 100, 23, 6, 32, 8, 64, 59, 'frog_shooter'),
  war_shadow: monster('Claw Shade', 115, 27, 14, 38, 10, 64, 59, 'war_shadow'),
  stone_golem: monster('Stone Golem', 160, 28, 5, 45, 12, 64, 61, 'stone_golem'),
  silver_ape: monster('Silver Ape', 185, 32, 9, 54, 14, 64, 62, 'silver_ape'),
  deep_wraith: monster('Deep Wraith', 2800, 57, 12, 250, 200, 64, 60, 'deep_wraith'),
}

// deep_caves, deep_caves_other, deep_caves_kills and deep_caves_level in content/deep_caves.blood.
// floor 6 is the safe floor: no monsters, see SAFE_FLOOR
export const CAVE_FLOORS: readonly FloorEntry[] = [
  { floor: 1, monster: 'cave_slime', other: 'bone_rat', kills_to_open: 5, level_hint: 0, is_boss: false },
  { floor: 2, monster: 'tunnel_goblin', other: 'low_level_slime', kills_to_open: 6, level_hint: 1, is_boss: false },
  { floor: 3, monster: 'kobold', other: 'dungeon_lizard', kills_to_open: 7, level_hint: 2, is_boss: false },
  { floor: 4, monster: 'crystal_beetle', other: 'cave_bat', kills_to_open: 8, level_hint: 3, is_boss: false },
  { floor: 5, monster: 'horn_brute', other: null, kills_to_open: 1, level_hint: 4, is_boss: true },
  { floor: 7, monster: 'war_shadow', other: 'frog_shooter', kills_to_open: 10, level_hint: 5, is_boss: false },
  { floor: 8, monster: 'stone_golem', other: 'killer_ant', kills_to_open: 11, level_hint: 6, is_boss: false },
  { floor: 9, monster: 'silver_ape', other: 'stone_golem', kills_to_open: 12, level_hint: 7, is_boss: false },
  { floor: 10, monster: 'deep_wraith', other: null, kills_to_open: 1, level_hint: 8, is_boss: true },
] as const

export const SAFE_FLOOR = { floor: 6, level_hint: 4 } as const

// thresholds are TOUGH_SKIN_AT, POWER_STRIKE_AT and QUICK_FEET_AT in hero/stats.blood, the effects are in game/hero
export const SKILLS: readonly SkillEntry[] = [
  {
    id: 'tough_skin',
    name: 'Tough Skin',
    at: RULES.TOUGH_SKIN_AT,
    unlock_rule: `Take ${RULES.TOUGH_SKIN_AT} damage in all`,
    effect: 'Every hit does 2 less damage to you.',
  },
  {
    id: 'power_strike',
    name: 'Power Strike',
    at: RULES.POWER_STRIKE_AT,
    unlock_rule: `Defeat ${RULES.POWER_STRIKE_AT} monsters yourself`,
    effect: `Press C to hit all around for 2x damage. Then it waits ${RULES.POWER_MS / 1000} seconds.`,
  },
  {
    id: 'quick_feet',
    name: 'Quick Feet',
    at: RULES.QUICK_FEET_AT,
    unlock_rule: `Go home ${RULES.QUICK_FEET_AT} times while a monster chases you`,
    effect: 'Walk 20% faster.',
  },
] as const

// the helpers the Guild sells. RANKS in content/helpers.blood
export const HELPER_RANKS = [
  { name: 'F', chance: 35, level: 0, price: 10, has_second: false },
  { name: 'E', chance: 25, level: 1, price: 20, has_second: false },
  { name: 'D', chance: 18, level: 2, price: 40, has_second: false },
  { name: 'C', chance: 12, level: 4, price: 80, has_second: true },
  { name: 'B', chance: 6, level: 6, price: 150, has_second: true },
  { name: 'A', chance: 3, level: 8, price: 300, has_second: true },
  { name: 'S', chance: 1, level: 10, price: 600, has_second: true },
] as const

// ROLES and ROLE_WORDS in content/helpers.blood. hp and attack are percent of a hero of his level without gear
export const HELPER_ROLES = [
  { name: 'Shield', words: 'Keeps the monsters busy', hp: 200, attack: 50, defense: 4 },
  { name: 'Scout', words: 'Fast, fetches stones', hp: 90, attack: 70, defense: 0 },
  { name: 'Mage', words: 'Shoots from far away', hp: 70, attack: 90, defense: 0 },
  { name: 'Healer', words: 'Heals who is weakest', hp: 80, attack: 40, defense: 0 },
] as const

// the role of each hero when he is hired, from LOOKS in content/heroes.blood. heroes not here are never for hire
export const HELPER_ROLE_OF: Readonly<Record<string, string>> = {
  explorer: 'Healer',
  moss_scout: 'Scout',
  iron_delver: 'Shield',
  lantern_sage: 'Mage',
  rose_blade: 'Scout',
  dawn_patron: 'Healer',
  pack_scout: 'Healer',
  spark_runner: 'Scout',
  gold_fox: 'Mage',
  wind_rapier: 'Scout',
  green_archmage: 'Mage',
  axe_bulwark: 'Shield',
}

// same order and names as TITLES in content/titles.blood
export const TITLE_RULES = [
  { name: 'Slime Sweeper', rule: `Defeat ${RULES.SLIME_SWEEPER_AT} monsters yourself.` },
  { name: 'Untouched', rule: 'Beat the mini boss on floor 5 or the boss on floor 10 without one hit on that floor.' },
  {
    name: 'Fast Feet',
    rule: `Clear floors 1 to 5 in one trip in under ${RULES.FAST_FEET_MS / 60000} minutes. The clock starts with your first move.`,
  },
  { name: 'Empty Pockets', rule: 'Clear floor 10 in a trip where you drank no potion.' },
  { name: 'Fang Collector', rule: `Have ${RULES.FANG_COLLECTOR_AT} rare fangs at home.` },
  { name: 'Deep Walker', rule: 'Clear floor 10.' },
] as const

export const CONTROL_HINTS = [
  { keys: ['Arrows', 'WASD'], connector: 'or', action: 'to walk' },
  { keys: ['X'], connector: '', action: 'to hit' },
  { keys: ['C'], connector: '', action: 'Power Strike' },
  { keys: ['Space'], connector: '', action: 'to jump' },
] as const

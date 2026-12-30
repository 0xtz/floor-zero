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

export type ItemSheetFile = 'shop.png' | 'shop_1.png' | 'shop_2.png'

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

export interface FloorEntry {
  readonly floor: number
  readonly monster: MonsterArtName
  readonly name: string
  readonly hp: number
  readonly attack: number
  readonly speed: number
  readonly xp: number
  readonly kills_to_open: number
  readonly stone_gold: number
  readonly level_hint: number
  readonly other_name: string | null
  readonly is_boss: boolean
  readonly sheet: SpriteSheetMeta
}

export interface GearItem {
  readonly name: string
  readonly price: number
  readonly effect: string
  readonly icon: ItemSpriteRef
}

export interface SkillEntry {
  readonly id: string
  readonly name: string
  readonly unlock_rule: string
  readonly effect: string
}

export const HERO_SHEET: SpriteSheetMeta = {
  src: '/game/art/heroes_map/explorer.png',
  width: 256,
  height: 192,
  cols: 4,
  rows: 3,
  feet_ratio: 58 / 64,
}

const SHOP_0 = {
  file: 'shop.png',
  sheet_width: 256,
  sheet_height: 64,
  cols: 4,
  rows: 1,
} as const

const SHOP_1 = {
  file: 'shop_1.png',
  sheet_width: 240,
  sheet_height: 120,
  cols: 4,
  rows: 2,
} as const

const SHOP_2 = {
  file: 'shop_2.png',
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

// numbers sourced from /game/content.blood and positions from /game/web/icons.js
export const GEAR_ITEMS: readonly GearItem[] = [
  {
    name: 'Potion',
    price: 5,
    effect: 'Restores 50% of max HP',
    icon: make_icon(SHOP_0, 0, 0),
  },
  {
    name: 'Leather Armor',
    price: 25,
    effect: '+2 Defense',
    icon: make_icon(SHOP_1, 1, 0),
  },
  {
    name: 'Iron Sword',
    price: 30,
    effect: '+3 Attack',
    icon: make_icon(SHOP_0, 1, 0),
  },
  {
    name: 'Light Boots',
    price: 40,
    effect: '+3 Speed',
    icon: make_icon(SHOP_1, 0, 1),
  },
  {
    name: 'Steel Sword',
    price: 80,
    effect: '+7 Attack',
    icon: make_icon(SHOP_0, 2, 0),
  },
  {
    name: 'Life Ring',
    price: 100,
    effect: '+20 max HP',
    icon: make_icon(SHOP_1, 2, 1),
  },
  {
    name: 'Power Ring',
    price: 150,
    effect: '50% shorter Power Strike wait',
    icon: make_icon(SHOP_1, 3, 1),
  },
  {
    name: 'Dragon Armor',
    price: 180,
    effect: '+9 Defense',
    icon: make_icon(SHOP_1, 3, 0),
  },
  {
    name: 'Magic Sword',
    price: 200,
    effect: '+12 Attack',
    icon: make_icon(SHOP_0, 3, 0),
  },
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

// positions derived from TOWN_COLS=80, TOWN_ROWS=56, TOWN_TILE=24 in /game/map.blood
export const TOWN_LANDMARKS: readonly TownLandmark[] = [
  {
    id: 'campfire',
    name: 'Campfire',
    description: 'Walk close to heal back to full HP.',
    x_percent: 40.8,
    y_percent: 51.2,
  },
  {
    id: 'guild',
    name: 'Guild',
    description: 'Sell magic stones and buy new gear.',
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

// stats from tasks/003-ten-floors.md, sheet sizes from /game/web/art/catalog.js (cell * 4, feet / cell)
export const CAVE_FLOORS: readonly FloorEntry[] = [
  {
    floor: 1,
    monster: 'cave_slime',
    name: 'Cave Slime',
    hp: 12,
    attack: 5,
    speed: 3,
    xp: 5,
    kills_to_open: 4,
    stone_gold: 1,
    level_hint: 0,
    other_name: 'Bone Rat',
    is_boss: false,
    sheet: {
      src: '/game/art/monsters/cave_slime.png',
      width: 50 * 4,
      height: 50 * 4,
      cols: 4,
      rows: 4,
      feet_ratio: 44 / 50,
    },
  },
  {
    floor: 2,
    monster: 'tunnel_goblin',
    name: 'Tunnel Goblin',
    hp: 32,
    attack: 11,
    speed: 7,
    xp: 15,
    kills_to_open: 5,
    stone_gold: 3,
    level_hint: 1,
    other_name: 'Cinder Slime',
    is_boss: false,
    sheet: {
      src: '/game/art/monsters/tunnel_goblin.png',
      width: 50 * 4,
      height: 50 * 4,
      cols: 4,
      rows: 4,
      feet_ratio: 44 / 50,
    },
  },
  {
    floor: 3,
    monster: 'kobold',
    name: 'Kobold',
    hp: 42,
    attack: 13,
    speed: 7,
    xp: 20,
    kills_to_open: 6,
    stone_gold: 4,
    level_hint: 1,
    other_name: 'Cave Lizard',
    is_boss: false,
    sheet: {
      src: '/game/art/monsters/kobold.png',
      width: 64 * 4,
      height: 64 * 4,
      cols: 4,
      rows: 4,
      feet_ratio: 59 / 64,
    },
  },
  {
    floor: 4,
    monster: 'crystal_beetle',
    name: 'Crystal Beetle',
    hp: 70,
    attack: 17,
    speed: 4,
    xp: 31,
    kills_to_open: 6,
    stone_gold: 6,
    level_hint: 2,
    other_name: 'Echo Bat',
    is_boss: false,
    sheet: {
      src: '/game/art/monsters/crystal_beetle.png',
      width: 64 * 4,
      height: 64 * 4,
      cols: 4,
      rows: 4,
      feet_ratio: 61 / 64,
    },
  },
  {
    floor: 5,
    monster: 'horn_brute',
    name: 'Horn Brute',
    hp: 260,
    attack: 22,
    speed: 9,
    xp: 120,
    kills_to_open: 1,
    stone_gold: 60,
    level_hint: 3,
    other_name: null,
    is_boss: true,
    sheet: {
      src: '/game/art/monsters/horn_brute.png',
      width: 64 * 4,
      height: 64 * 4,
      cols: 4,
      rows: 4,
      feet_ratio: 62 / 64,
    },
  },
  {
    floor: 6,
    monster: 'frog_shooter',
    name: 'Bog Frog',
    hp: 88,
    attack: 22,
    speed: 6,
    xp: 41,
    kills_to_open: 7,
    stone_gold: 8,
    level_hint: 3,
    other_name: 'Crimson Ant',
    is_boss: false,
    sheet: {
      src: '/game/art/monsters/frog_shooter.png',
      width: 64 * 4,
      height: 64 * 4,
      cols: 4,
      rows: 4,
      feet_ratio: 59 / 64,
    },
  },
  {
    floor: 7,
    monster: 'war_shadow',
    name: 'Claw Shade',
    hp: 100,
    attack: 26,
    speed: 14,
    xp: 50,
    kills_to_open: 8,
    stone_gold: 10,
    level_hint: 4,
    other_name: 'Crimson Ant',
    is_boss: false,
    sheet: {
      src: '/game/art/monsters/war_shadow.png',
      width: 64 * 4,
      height: 64 * 4,
      cols: 4,
      rows: 4,
      feet_ratio: 59 / 64,
    },
  },
  {
    floor: 8,
    monster: 'stone_golem',
    name: 'Stone Golem',
    hp: 140,
    attack: 27,
    speed: 5,
    xp: 60,
    kills_to_open: 8,
    stone_gold: 12,
    level_hint: 4,
    other_name: 'Claw Shade',
    is_boss: false,
    sheet: {
      src: '/game/art/monsters/stone_golem.png',
      width: 64 * 4,
      height: 64 * 4,
      cols: 4,
      rows: 4,
      feet_ratio: 61 / 64,
    },
  },
  {
    floor: 9,
    monster: 'silver_ape',
    name: 'Silver Ape',
    hp: 160,
    attack: 30,
    speed: 9,
    xp: 72,
    kills_to_open: 8,
    stone_gold: 14,
    level_hint: 5,
    other_name: 'Stone Golem',
    is_boss: false,
    sheet: {
      src: '/game/art/monsters/silver_ape.png',
      width: 64 * 4,
      height: 64 * 4,
      cols: 4,
      rows: 4,
      feet_ratio: 62 / 64,
    },
  },
  {
    floor: 10,
    monster: 'deep_wraith',
    name: 'Deep Wraith',
    hp: 700,
    attack: 36,
    speed: 12,
    xp: 300,
    kills_to_open: 1,
    stone_gold: 200,
    level_hint: 6,
    other_name: null,
    is_boss: true,
    sheet: {
      src: '/game/art/monsters/deep_wraith.png',
      width: 64 * 4,
      height: 64 * 4,
      cols: 4,
      rows: 4,
      feet_ratio: 60 / 64,
    },
  },
] as const

// unlock thresholds and effects sourced from /game/web/view.txt
export const SKILLS: readonly SkillEntry[] = [
  {
    id: 'tough_skin',
    name: 'Tough Skin',
    unlock_rule: 'Take 30 damage',
    effect: 'Hits do 2 less damage.',
  },
  {
    id: 'power_strike',
    name: 'Power Strike',
    unlock_rule: 'Win 10 fights',
    effect: 'Press C to hit all around for 2x damage.',
  },
  {
    id: 'quick_feet',
    name: 'Quick Feet',
    unlock_rule: 'Leave 3 times while a monster chases you',
    effect: 'Walk 20% faster.',
  },
] as const

export const CONTROL_HINTS = [
  { keys: ['Arrows', 'WASD'], connector: 'or', action: 'to walk' },
  { keys: ['X'], connector: '', action: 'to hit' },
  { keys: ['C'], connector: '', action: 'Power Strike' },
  { keys: ['Space'], connector: '', action: 'to jump' },
] as const

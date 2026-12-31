// the heroes a player can choose: names, colors, pictures and their two skills
export type AvatarGender = 'any' | 'female' | 'male'

export interface AvatarOption {
  id: string
  label: string
  description: string
  gender: AvatarGender
  bg: string
  border: string
  accent: string
  glyph: string
  sprite_src: string
}

export const AVATAR_OPTIONS: readonly AvatarOption[] = [
  {
    id: 'explorer',
    label: 'Explorer',
    description: 'Copper helm, worn boots, one lantern. The first to walk down the stairs, and still not tired of them.',
    gender: 'any',
    bg: '#1f2e2e',
    border: '#c99658',
    accent: '#f3c45d',
    glyph: 'E',
    sprite_src: '/game/art/heroes_map/explorer.webp',
  },
  {
    id: 'moss_scout',
    label: 'Moss Scout',
    description: 'A dark braid under a moss-green hood. Travels light and carries a slim short sword.',
    gender: 'female',
    bg: '#1a2d26',
    border: '#3c8c5e',
    accent: '#62d18c',
    glyph: 'M',
    sprite_src: '/game/art/heroes_map/moss_scout.webp',
  },
  {
    id: 'ember_blade',
    label: 'Ember Blade',
    description: 'Iron on the shoulders, a copper-trimmed scarf and a curved saber. Never far from a fire.',
    gender: 'female',
    bg: '#2c1d1c',
    border: '#b85c3a',
    accent: '#f39c5d',
    glyph: 'F',
    sprite_src: '/game/art/heroes_map/ember_blade.webp',
  },
  {
    id: 'iron_delver',
    label: 'Iron Delver',
    description: 'Steel helm, slate tunic, heavy broadsword. Says little and keeps digging deeper.',
    gender: 'male',
    bg: '#1e252c',
    border: '#6d8394',
    accent: '#d8e0e6',
    glyph: 'I',
    sprite_src: '/game/art/heroes_map/iron_delver.webp',
  },
  {
    id: 'lantern_sage',
    label: 'Lantern Sage',
    description: 'Round copper goggles and a violet travel coat. Reads the dark by the light of a small belt lantern.',
    gender: 'male',
    bg: '#211c2c',
    border: '#7e63a3',
    accent: '#c7a9f3',
    glyph: 'L',
    sprite_src: '/game/art/heroes_map/lantern_sage.webp',
  },
  {
    id: 'rose_blade',
    label: 'Rose Blade',
    description: 'A pink ribbon, a white capelet and a gold heart clasp. The slim sword is not for show.',
    gender: 'female',
    bg: '#3b2230',
    border: '#e89bb0',
    accent: '#f6d5df',
    glyph: 'R',
    sprite_src: '/game/art/heroes_map/rose_blade.webp',
  },
  {
    id: 'dawn_patron',
    label: 'Linnet Vale',
    description: 'Silver star clips, a blue ribbon and a small golden lantern-staff. The dark steps back a little when she walks in.',
    gender: 'female',
    bg: '#1a2433',
    border: '#4f8fd8',
    accent: '#f3c45d',
    glyph: 'L',
    sprite_src: '/game/art/heroes_map/dawn_patron.webp',
  },
  {
    id: 'pack_scout',
    label: 'Tuck Pebblewick',
    description: 'An oversized dark hood, a heavy adventurer backpack and a compact hand crossbow. Small enough to slip past trouble.',
    gender: 'female',
    bg: '#23251e',
    border: '#8c6239',
    accent: '#d49a6a',
    glyph: 'T',
    sprite_src: '/game/art/heroes_map/pack_scout.webp',
  },
  {
    id: 'spark_runner',
    label: 'Kit Larkin',
    description: 'Pale silver hair, light leather armor and a curved black dagger lit with teal runes. Always half a step ahead of the strike.',
    gender: 'male',
    bg: '#1a232b',
    border: '#4caeb6',
    accent: '#dce4ea',
    glyph: 'K',
    sprite_src: '/game/art/heroes_map/spark_runner.webp',
  },
  {
    id: 'forge_smith',
    label: 'Brann Emberforge',
    description: 'Spiky copper-orange hair, a steel shoulder guard and a massive crimson greatsword across his back. Swings like a hammer on an anvil.',
    gender: 'male',
    bg: '#26181a',
    border: '#d86838',
    accent: '#f5a65b',
    glyph: 'B',
    sprite_src: '/game/art/heroes_map/forge_smith.webp',
  },
  {
    id: 'dusk_blade',
    label: 'Hana Kurogane',
    description: 'Long straight black hair, dark teal and cream light armor, and a long curved katana. Moves quiet as dusk.',
    gender: 'female',
    bg: '#16262a',
    border: '#7b5ca8',
    accent: '#e8d8b8',
    glyph: 'H',
    sprite_src: '/game/art/heroes_map/dusk_blade.webp',
  },
  {
    id: 'gold_fox',
    label: 'Suzu Hanabi',
    description: 'Golden hair, fluffy fox ears and a bushy tail, a crimson and cream robe, and a golden folding fan.',
    gender: 'female',
    bg: '#2e181e',
    border: '#f0b858',
    accent: '#f8e8c8',
    glyph: 'S',
    sprite_src: '/game/art/heroes_map/gold_fox.webp',
  },
  {
    id: 'wind_rapier',
    label: 'Selene Aurelle',
    description: 'Long pale-gold hair, silver and blue breastplate over a white tunic, and a sleek silver rapier carried on a breath of wind.',
    gender: 'female',
    bg: '#1b2533',
    border: '#8fa8c8',
    accent: '#f0d490',
    glyph: 'S',
    sprite_src: '/game/art/heroes_map/wind_rapier.webp',
  },
  {
    id: 'gold_captain',
    label: 'Cael Brightspear',
    description: 'Neat blond hair, white and blue noble armor with a short cape, and a long silver spear. Small in stature, first into the fray.',
    gender: 'male',
    bg: '#192438',
    border: '#4888c8',
    accent: '#f2c665',
    glyph: 'C',
    sprite_src: '/game/art/heroes_map/gold_captain.webp',
  },
  {
    id: 'green_archmage',
    label: 'Elowen Thistle',
    description: 'Long emerald-green hair, pointed ears, green and gold mage robes, and a tall wooden staff topped with a glowing crystal orb.',
    gender: 'female',
    bg: '#14261e',
    border: '#48a878',
    accent: '#e8c45a',
    glyph: 'E',
    sprite_src: '/game/art/heroes_map/green_archmage.webp',
  },
  {
    id: 'axe_bulwark',
    label: 'Dorn Stonebeard',
    description: 'A braided orange-brown beard, heavy silver and brown plate armor, and two massive battleaxes. Built like a dungeon wall.',
    gender: 'male',
    bg: '#242126',
    border: '#9898a8',
    accent: '#d47438',
    glyph: 'D',
    sprite_src: '/game/art/heroes_map/axe_bulwark.webp',
  },
  {
    id: 'twin_blades',
    label: 'Vesh Ravenhart',
    description: 'Long dark brown ponytail, blue and gold warrior gear, and twin curved blades at her hips. Strikes twice before you blink.',
    gender: 'female',
    bg: '#1e2434',
    border: '#3276b8',
    accent: '#e8b848',
    glyph: 'V',
    sprite_src: '/game/art/heroes_map/twin_blades.webp',
  },
  {
    id: 'giant_sword',
    label: 'Vey Ravenhart',
    description: 'Short dark brown hair, yellow and brown warrior gear, and a massive steel broadsword slung across her back.',
    gender: 'female',
    bg: '#2b2118',
    border: '#d8a83c',
    accent: '#f0b884',
    glyph: 'V',
    sprite_src: '/game/art/heroes_map/giant_sword.webp',
  },
] as const

const SKILL_TEXT = {
  DASH: 'rushes through monsters and hits them',
  RING: 'hits every monster around',
  SHOT: 'flies straight through monsters',
  GUARD: 'no damage for a moment',
  HEAL: 'gives back some HP',
  RAGE: 'hits harder and walks faster for a moment',
  CHILL: 'slows the monsters around',
} as const

// name and kind of the V and the Z skill, the same as SKILLS in game/content/skills.blood
const HERO_SKILLS: Record<string, readonly (readonly [string, keyof typeof SKILL_TEXT])[]> = {
  explorer: [['Lantern Flash', 'CHILL'], ['Second Wind', 'HEAL']],
  moss_scout: [['Shadow Step', 'DASH'], ['Thorn Shot', 'SHOT']],
  ember_blade: [['Ember Sweep', 'RING'], ['Blood Fire', 'RAGE']],
  iron_delver: [['Iron Wall', 'GUARD'], ['Ground Slam', 'RING']],
  lantern_sage: [['Violet Spark', 'SHOT'], ['Time Haze', 'CHILL']],
  rose_blade: [['Rose Lunge', 'DASH'], ['Petal Storm', 'RING']],
  dawn_patron: [['Dawn Light', 'HEAL'], ['Sun Halo', 'GUARD']],
  pack_scout: [['Quick Bolt', 'SHOT'], ['Trail Snack', 'HEAL']],
  spark_runner: [['Spark Dash', 'DASH'], ['Storm Rush', 'RAGE']],
  forge_smith: [['Forge Smash', 'RING'], ['Molten Wave', 'SHOT']],
  dusk_blade: [['Heavy Night', 'CHILL'], ['Moon Cut', 'DASH']],
  gold_fox: [['Fox Fire', 'SHOT'], ['Golden Veil', 'GUARD']],
  wind_rapier: [['Gale Thrust', 'DASH'], ['Cyclone', 'RING']],
  gold_captain: [['Rally', 'RAGE'], ['Spear of Dawn', 'SHOT']],
  green_archmage: [['Frost Ring', 'CHILL'], ['Star Fall', 'RING']],
  axe_bulwark: [['Stone Skin', 'GUARD'], ['Axe Whirl', 'RING']],
  twin_blades: [['Twin Fury', 'RAGE'], ['Cross Cut', 'DASH']],
  giant_sword: [['Wide Cleave', 'RING'], ['Comet Leap', 'DASH']],
}

export function get_hero_skills(id: string) {
  return (HERO_SKILLS[id] ?? []).map(([name, kind], i) => ({ name, key: i === 0 ? 'V' : 'Z, from level 4', text: SKILL_TEXT[kind] }))
}

export const VALID_AVATAR_IDS = new Set(AVATAR_OPTIONS.map((item) => item.id))

export function get_avatar_option(id: string | null | undefined): AvatarOption {
  return AVATAR_OPTIONS.find((item) => item.id === id) ?? AVATAR_OPTIONS[0]
}

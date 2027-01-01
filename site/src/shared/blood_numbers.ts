// the numbers of the Blood code that browser, server or site need too. each has the name of its Blood constant,
// and web/src/same_numbers.test.ts compares every one. a new one goes here, never into the file that uses it

// game/content
export const MOST_HELPERS = 2
export const HELPER_SHARE = 10
export const HELPER_AHEAD = 2
export const HELPER_KILLS_PCT = 15
export const PARTY_HELPER_HP_PCT = 30
export const PARTY_HP_PCT = [100, 135, 160, 185] as const
export const PARTY_KILLS_PCT = [100, 135, 165, 195] as const
export const PARTY_BOSS_HP_PCT = [100, 180, 260, 340] as const
export const PARTY_EXTRA_MOST = 2
export const PARTY_EXTRA_PACK = 1
export const SECOND_SKILL_LEVEL = 4
export const SLIME_SWEEPER_AT = 100
export const FAST_FEET_MS = 480000
export const FANG_COLLECTOR_AT = 3
export const MIN_RECORD_TENTHS = 50
export const RUSH_ODDS = 8
export const RUSH_FIRST_FLOOR = 2
export const RUSH_WARN_MS = 2000
export const RUSH_ACTIVE_MS = 20000
export const RUSH_SPAWN_MS = 500
export const RUSH_MOST = 8
export const RUSH_HP_PCT = 70

// game/dungeon
export const POTION_WAIT_MS = 8000
export const POWER_MS = 4000
export const JUMP_WAIT_MS = 1350
export const SAFE_MS = 600
export const WINDUP_MS = 450
export const REST_MS = 700
export const BOSS_REST_MS = 400
export const BOMB_DAMAGE = 10
export const SHIELD_REACH = 200
export const LEAD_MS = 6000
export const LEAD_REACH = 350
export const HEAL_BELOW = 70
export const HEAL_PART = 10
export const HEALER_WAIT_MS = 8000
export const CRYSTAL_ODDS = 40
export const FANG_ODDS = 60
export const FANG_WORTH = 20
export const CHEST_ODDS = 4
export const CHEST_GEAR_ODDS = 4
export const CHEST_GOLD = 20
export const CHEST_FLOOR_GOLD = 10

// game/hero and game/town
export const TOUGH_SKIN_AT = 30
export const POWER_STRIKE_AT = 10
export const QUICK_FEET_AT = 3
export const POINTS_PER_LEVEL = 2
export const NEW_OFFERS_AFTER = 4
export const MOST_GOLD = 1000000

// game/party/types.blood
export const MAX_PARTY_FIGHTERS = 3
export const REVIVE_FALL_MS = [20000, 15000, 10000] as const
export const REVIVE_REACH = 50
export const REVIVE_HOLD_MS = 3000
export const REVIVE_HP_PCT = 30
export const REVIVE_GUARD_MS = 2000
export const STAIRS_GROUP_REACH = 150
export const STAIRS_WAIT_MS = 10000

// what read_surface_tick writes: numbers of the hero, then so many for each prop, helper and helper for hire (screens/map_numbers.blood)
export const TICK_HEADER = 25
export const PROP_OWNER_STEP = 100
export const HELPER_SIZE = 8
export const OFFER_SIZE = 5
// what the stairs are inside the Guild
export const IS_GUILD_ROOM = 4
export const MOST_FIGHTERS = 4

// what a player holds or taps, one bit each (hero/tick.blood)
export const HOLDS_SWING = 1
export const HOLDS_POWER = 2
export const HOLDS_JUMP = 4
export const TAPS_POTION = 8
export const TAPS_BIG_POTION = 16
// not a key: a touch screen cannot walk, so blood then keeps the town buttons. any key press turns it off
export const IS_TOUCH = 32
export const TAPS_BOMB = 64
export const HOLDS_BOLT = 128
export const TAPS_BLUE_POTION = 256
export const TAPS_SCROLL = 512
// not a key: the player went to a button with Tab, so its focus ring is shown instead of the gold frame
export const IS_TABBED = 1024
export const TAPS_USE = 2048
export const TAPS_ESCAPE = 4096
export const TAPS_SHEET = 8192
export const TAPS_SETTINGS = 16384
export const HOLDS_SKILL = 32768
export const HOLDS_SECOND_SKILL = 65536

// what a monster does (dungeon/types.blood)
export const FOE_WINDUP = 2
export const FOE_REST = 3
export const FOE_DYING = 4
export const FOE_EMERGE = 5
export const FOE_SWOOP = 6
export const FOE_FLEE = 7
export const FOE_SLAM = 8
export const FOE_SLAMMED = 9
export const FOE_AIM = 10
export const FOE_CHARGE = 11
export const FOE_STUNNED = 12
// added to one of these
export const FOE_HURT = 20
export const FOE_CHILLED = 40
export const FOE_BLOCKED = 80

// kinds of props (dungeon/types.blood)
export const PROP_BOLT = 2
export const PROP_CHEST = 3
export const PROP_OPEN_CHEST = 4
export const PROP_SHOT = 5
export const PROP_RING = 6
export const PROP_CHILL = 7
export const PROP_HEAL = 8
export const PROP_SPIT = 9
export const PROP_LANE = 10

// how long things take, and how far doors and cracks reach
export const SWING_MS = 380
export const FALL_MS = 900
export const DYING_MS = 600
export const DRAW_CRACK_MS = 1000
export const LEAP_MS = 300
// a golem's slam: how long it lifts and how far it hurts (dungeon/slam.blood)
export const SLAM_MS = 900
export const SLAM_REACH = 95
// a brute's charge: how long it aims and how far to each side of its way it hurts (dungeon/charge.blood)
export const CHARGE_AIM_MS = 800
export const CHARGE_REACH = 44
export const CRACK_AWAY = 85
export const DOOR_REACH = 44
export const DOOR_AWAY = 60

// tiles, the safe floor, and the helpers for hire in the Guild
export const TILE = 48
export const TOWN_TILE = 24
// the tiles of one painting. a big floor is several of them side by side
export const ROOM_COLS = 42
export const ROOM_ROWS = 28
export const TOWN_COLS = 80
export const TOWN_ROWS = 56
export const DEEP_CAVES_SAFE = 6
export const FIRST_PLATE = 4
export const LOOK_COUNT = 18

// how far the save of a hero is on its way to the account (hero/settings.blood)
export const LOOK_IDLE = 0
export const LOOK_SAVING = 1
export const LOOK_SAVED = 2
export const LOOK_FAILED = 3

// where things are in what read_surface_party_state writes. behind the header follows the tick (party/state.blood)
export const PARTY_PLACES_AT = 39
export const PARTY_FALL_AT = 50
export const PARTY_STAIRS_WAIT_AT = 58
export const PARTY_STAIRS_MISS_AT = 59
export const PARTY_WATCH_AT = 60
export const PARTY_LOST_AT = 61
export const PARTY_HEADER = 62

// game/sound
export const SOUND_STEP = 0
export const SOUND_JUMP = 1
export const SOUND_LAND = 2
export const SOUND_SWING = 3
export const SOUND_HIT = 4
export const SOUND_POWER_READY = 5
export const SOUND_POWER_STRIKE = 6
export const SOUND_HURT = 7
export const SOUND_FALL = 8
export const SOUND_MONSTER_WINDUP = 9
export const SOUND_MONSTER_ATTACK = 10
export const SOUND_MONSTER_FALL = 11
export const SOUND_WALL_CRACK = 12
export const SOUND_CLANK = 13
export const SOUND_EXPLOSION = 14
export const SOUND_STONE_PICKUP = 15
export const SOUND_CHEST_OPEN = 16
export const SOUND_STAIRS_OPEN = 17
export const SOUND_RUSH_HORN = 18
export const SOUND_DASH = 19
export const SOUND_BOLT = 20
export const SOUND_HEAL = 21
export const SOUND_GUARD = 22
export const SOUND_RAGE = 23
export const SOUND_CHILL = 24
export const SOUND_SHOT = 25
export const SOUND_RING = 26
export const SOUND_SLAM = 27
export const SOUND_COUNT = 28

// whose voice a monster has (sound/cries.blood)
export const VOICE_BRUTE = 0
export const VOICE_SLIME = 1
export const VOICE_GOBLIN = 2
export const VOICE_CRITTER = 3
export const VOICE_FROG = 4
export const VOICE_SHELL = 5
export const VOICE_STONE = 6
export const VOICE_GHOST = 7
export const VOICE_COUNT = 8
export const VOICE_KINDS = 3
export const SOUND_MOST_MS = 2400
export const MUSIC_TOWN = 0
export const MUSIC_DUNGEON = 1
export const MUSIC_BOSS = 2
export const MUSIC_COUNT = 3
export const MUSIC_MOST_MS = 96000

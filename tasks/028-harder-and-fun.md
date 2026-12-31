# 028 - Harder and more fun fights

## Goal
Fights keep moving with no searching, feel sharper alone (1.2 to 1.3x today, growing with depth), scale fairly for 2 and 3 players (1.8x and 2.6x), and take several days to beat the floor 10 boss instead of one afternoon. Keep all 10 floors, keep existing heroes (level, gold, gear), and add no waiting timers, daily limits, or grind walls.

## Ideas from other games and anime (ideas only)
- **Hades encounters:** clear waves of enemies spawn in a tight rhythm around you with a short warning before landing, so a room never feels dead. We take the readable crack telegraph and grouped wave rhythm.
- **Vampire Survivors pressure:** monsters keep coming toward the player from every side so you are always moving and picking targets. We take nearby floor-crack spawns and active pack chasing.
- **Diablo packs:** enemies arrive in mixed groups (tough + fast) rather than single stragglers. We take grouped spawns with a brief breath between packs.
- **Monster Hunter:** bosses are one big fight with readable attacks and extra HP in a party, never extra clones. We keep bosses single and scale only their HP for real players.
- **DanMachi living dungeon:** going deeper feels like a real step up in danger, XP, and reward; each trip earns gold and progress you bring home. We take the steeper level curve and higher deeper-floor rewards.
- **Solo Leveling gates:** the floor 5 gate feels like a solid first-evening milestone, while the floor 10 gate pushes you to prepare gear, skills, and levels across many trips.

Chosen focus (smallest change with biggest impact):
1. Nearby wall + visible floor-crack pack spawning, and spawned monsters chase immediately.
2. Stronger solo monsters and larger packs growing with floor depth (floor 1 stays friendly for level 0).
3. Dynamic party and helper scaling by living fighters (helpers add monsters only, no boss HP).
4. Steeper XP curve and deeper-floor prices so floor 5 is a first evening and floor 10 takes many trips.

## Rules, first numbers
- **No searching:**
  - `spawn` chooses a living hero (rotating across party members) and picks a free `CAVE_SPAWNS` wall crack within `NEAR_SPAWN_MAX` (460 px) and outside `SPAWN_DISTANCE` (200 px).
  - If no wall crack is near that hero (open middle or corridors), it opens a visible **floor crack** (`FACE_UP`, already drawn by `map.js`) within 220 to 360 px on connected floor with line of sight.
  - Fallback to any free `CAVE_SPAWNS` spot if cramped.
  - Spawned monsters with `is_pack = true` (when no nearby hero hides with a Lantern) chase after emerging instead of wandering behind walls.
  - Hard target: on regular floors, never more than **3.0 seconds** without a monster within 280 px before the floor is cleared.
- **Right count and rhythm:**
  - `Pace` gains `pack` (monsters per burst). When `alive == 0` the next pack starts cracking in `LONELY_SPAWN_MS` (400 ms). Members of a pack stagger by `PACK_GAP_MS` (240 ms).
  - Floor 1: `pack: 2`, `most: 3`, `kills: 6`, `spawn_ms: 2600`.
  - Floors 2–4: `pack: 2–3`, `most: 4–5`, `kills: 8–10`.
  - Floors 7–9: `pack: 3–4`, `most: 6–7`, `kills: 12–14`.
  - Boss floors (5 and 10): `pack: 1`, `most: 1`, `kills: 1`, `wave_ms: 0`.
- **Alone a little harder:**
  - Floor 1 stays friendly for level 0 (no gear, no skills): slime 14 HP / 5 ATK, rat 22 HP / 8 ATK.
  - Deeper floors ramp ~1.25x to ~1.55x HP and modest +1 to +4 ATK; Horn Brute 360 HP / 24 ATK, Deep Wraith 1250 HP / 40 ATK.
- **Party scaling (how "hard" is measured):**
  - Regular floor hard factor = `(total monster HP spawned × monster damage)` normalized to 1 player.
  - Real players (`live_heroes`, min 1):
    - 1 player: 100% HP, 100% kills -> **1.00x** (boss 100% HP).
    - 2 players: 135% HP, 135% kills, +2 most, +1 pack -> **1.82x** (boss 180% HP).
    - 3 players: 160% HP, 165% kills, +4 most, +2 pack -> **2.64x** (boss 260% HP).
  - Active helpers (`is_helper && !is_gone`): **+18% kills** and **+1 most** each (about half a player's extra monsters), **+0% monster HP**, **+0% boss HP**.
  - Dynamic: when a friend leaves or dies, the next monsters spawned and remaining kill goal count for who is left.
- **Slower progress (no timers, no energy, no grind walls):**
  - Raise `xp_needed(level)` (always `>=` old curve, so every existing save still loads untouched):
    - Keep level 0 -> 1 fast (`50 XP`) so the first trip feels rewarding.
    - Steep climb after level 1: `50 * (L + 1)^2 + 180 * L^3` (0->1: 50, 1->2: 380, 2->3: 1890, 3->4: 5660, 4->5: 12770, 5->6: 24300, 6->7: 41330, 7->8: 64960).
    - *(Will tune this coefficient after running the campaign bot so Floor 5 ≈ first evening and Floor 10 ≈ 6–10 hours of real play.)*
  - Slightly bump mid/endgame shop prices (Steel Sword, Magic Sword, Iron/Dragon Armor, Wind Boots, Life/Power Rings) while keeping Potion (5 g), Iron Sword (35 g), and Leather Armor (30 g) early-friendly.
- **Fairness:**
  - Monster attack windup (`450 ms`), hit dodge (`jump` / step back), `SAFE_MS` (600 ms), and crack telegraph stay unchanged.
  - Floor cracks always require line of sight and `>= 200 px` distance from every hero.
  - `TICK_CAP` (1024 numbers) still fits the fullest 3-player floor with room to spare.

## Files
- `game/content.blood` (Pace, monsters, kills, party scaling constants, shop prices)
- `game/dungeon.blood` (floor-crack + nearby wall spawn, pack rhythm, `is_pack` aggro, dynamic party/helper scaling)
- `game/floor_zero_ui.blood` (`xp_needed`, `scaled_kills_needed` in toast/HUD/reward, updated tests)
- `game/party.blood` (2 test lines only; no production change to avoid conflicting with branch 020)
- `docs/blood-ui.md` (spawning description)
- `game/web/surface.wasm` and `game/web/view.txt` (rebuilt)

Not touched: `site/`, `game/web/party.js`, `window.js`, `account.js`, `sync_choice.js`, `game/web/replay.test.mjs` (expected to differ), save format, art assets.

## Risks
- Cramped floor cracks could spawn too close in small corridors: enforce `SPAWN_DISTANCE` (200 px), `SPAWN_APART` (110 px), `feet_fit`, and `sees`.
- More monsters per pack could overwhelm level 0 on floor 1 or let helpers win alone: floor 1 stays small (pack 2, most 3), and helper tests verify 0/20 wins when standing/running.
- Steeper XP curve must stay `>=` old curve everywhere so `read_save` keeps all existing heroes valid.
- Raising `most_foes` must stay well inside `TICK_CAP` (1024).

## Before / After measurements
*(To be filled in after building and verifying.)*

## Done when
- Hard numbers met and verified with bots (max empty gap <= 3.0s target, 2P ≈ 1.8x, 3P ≈ 2.6x, Floor 5 first evening, Floor 10 ≈ 6–10 hrs human play).
- Headless Chrome screenshots checked on floors 1, 3, and 7 (crowded but readable).
- All Blood tests green (under ~1 min) and `node game/web/helper.test.mjs` green.
- `tasks/028-harder-and-fun.md` updated with the before/after table and changed tests.

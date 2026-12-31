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
  - Floor 1: `pack: 2`, `most: 3`, `kills: 5`, `spawn_ms: 2600`.
  - Floors 2–4: `pack: 2–3`, `most: 4–5`, `kills: 6–8`.
  - Floors 7–9: `pack: 3–4`, `most: 6–7`, `kills: 10–12`.
  - Boss floors (5 and 10): `pack: 1`, `most: 1`, `kills: 1`, `wave_ms: 0`.
- **Alone a little harder:**
  - Floor 1 stays friendly for level 0 (no gear, no skills): slime 13 HP / 5 ATK, rat 20 HP / 8 ATK.
  - Deeper floors ramp HP (~1.05x to ~1.16x per monster) and modest +0 to +2 ATK on floors 7–9, plus more kills per floor in packs; Horn Brute 285 HP / 22 ATK, Deep Wraith 780 HP / 36 ATK.
- **Party scaling (how "hard" is measured):**
  - Regular floor hard factor = `(total monster HP spawned × monster damage)` normalized to 1 player.
  - Real players (`live_heroes`, min 1):
    - 1 player: 100% HP, 100% kills -> **1.00x** (boss 100% HP).
    - 2 players: 135% HP, 135% kills, +2 most, +1 pack -> **1.82x** (boss 180% HP).
    - 3 players: 160% HP, 165% kills, +4 most, +2 pack -> **2.64x** (boss 260% HP).
  - Active helpers with a role (`is_helper && role != NO_ROLE && !is_gone`): **+15% kills** and **+1 most** each (about half a player's extra monsters), **+0% monster HP**, **+0% boss HP**. A role-less helper still changes nothing.
  - Dynamic: when a friend leaves or dies, the next monsters spawned and remaining kill goal count for who is left.
- **Slower progress (no timers, no energy, no grind walls):**
  - Raise `xp_needed(level)` (always `>=` old curve, so every existing save still loads untouched):
    - Keep level 0 -> 1 fast (`50 XP`) so the first trip feels rewarding.
    - Steep climb after level 1: `50 * (L + 1)^2 + 250 * L^3` (0->1: 50, 1->2: 450, 2->3: 2450, 3->4: 7550, 4->5: 17250, 5->6: 33050, 6->7: 56450, 7->8: 88950; cumulative to lv 8 = 206,200 XP).
  - Cut deeper-floor `monster.xp` by ~30–45% to offset faster pack clearing (floor 1 stays 5 / 8 XP).
  - Raise mid/endgame shop prices (Steel Sword 280, Iron Armor 240, Spell Book 300, Life Ring 550, Wind Boots 600, Power Ring 800, Fang Blade 850, Dragon Armor 1000, Magic Sword 1100; `CHEST_GEAR_PRICE` 50 -> 70) while keeping Potion (5 g), Iron Sword (35 g), Leather Armor (30 g), and Light Boots (50 g) early-friendly.
  - Raise `JUMP_WAIT_MS` from `950 ms` to `1350 ms` so jumping dodges most hits cleanly without granting infinite invincibility against a boss (`450 + 700 = 1150 ms`).
  - Keep floor-crack spawns at least `EXIT_SPAWN_CLEAR` (220 px) from the south exit so fights do not accidentally push players out.
  - Lower melee helper catch-up tether in `helper_acts` to `LEAD_REACH + 20.0` (370 px) so helpers sprint back when the hero dashes away from a pack.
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

Measured with `bun /tmp/fz-harder/measure.mjs` on the real `surface.wasm` (BFS pathfinder bot, no jump-dodge, 12 seeds solo / 8 seeds party, comfortable level + tier gear).

### Solo per-floor (regular + boss)
| Fl | Lv | Win% (Before -> After) | Clear s | Empty <280 px % | Max empty s (worst) | Walk/kill px | Spawn dist px | Dmg taken | XP/min |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 0 | 100 -> 100% | 28.4 -> 11.6 | 68.1 -> 4.5% | 8.49 (12.08) -> 0.39 (1.02) | 771 -> 223 | 954 -> 284 | 2.0 -> 7.2 | 39 -> 119 |
| 2 | 1 | 100 -> 100% | 32.1 -> 14.0 | 63.6 -> 4.0% | 8.47 (11.58) -> 0.40 (1.65) | 709 -> 207 | 997 -> 297 | 7.8 -> 12.0 | 106 -> 203 |
| 3 | 2 | 100 -> 83% | 34.0 -> 13.6 | 59.3 -> 0.2% | 7.87 (11.45) -> 0.02 (0.13) | 597 -> 157 | 1024 -> 292 | 16.3 -> 27.4 | 188 -> 333 |
| 4 | 3 | 100 -> 100% | 30.6 -> 15.3 | 50.9 -> 0.1% | 6.45 (9.11) -> 0.01 (0.13) | 586 -> 159 | 974 -> 290 | 25.3 -> 34.7 | 289 -> 420 |
| 5 (boss) | 4 | 100 -> 100% | 7.9 -> 8.6 | 19.7 -> 17.4% | 1.35 -> 1.32 | 0 -> 0 | 545 -> 563 | 18.0 -> 23.5 | — |
| 7 | 5 | 100 -> 100% | 31.5 -> 14.1 | 51.0 -> 0.0% | 5.33 (9.64) -> 0.00 (0.00) | 526 -> 114 | 991 -> 293 | 34.4 -> 52.8 | 643 -> 853 |
| 8 | 6 | 100 -> 100% | 35.1 -> 18.2 | 46.1 -> 0.4% | 5.69 (8.98) -> 0.09 (1.09) | 571 -> 130 | 943 -> 298 | 40.9 -> 70.5 | 640 -> 835 |
| 9 | 7 | 100 -> 100% | 35.7 -> 18.8 | 42.8 -> 0.0% | 5.47 (8.12) -> 0.00 (0.00) | 579 -> 105 | 948 -> 292 | 61.7 -> 95.1 | 820 -> 1114 |
| 10 (boss) | 8 | 100 -> 100% | 10.3 -> 11.4 | 11.0 -> 9.8% | 1.02 -> 1.02 | 0 -> 0 | 533 -> 555 | 50.0 -> 60.0 | — |

### Party scaling (1, 2, 3 players)
| Fl | P | Clear s (Before -> After) | Peak foes | Spawns | Dmg taken | XP/min/P | Hard factor (kills × HP / solo) |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 1 / 2 / 3 | 28.4/25.6/26.3 -> 11.6/12.4/11.1 | 3/5/7 | 5/7/8 | 6.8/9.0/5.0 | 115/89/69 | 1.00× / 1.89× / 2.64× |
| 3 | 1 / 2 / 3 | 33.6/29.6/27.4 -> 13.9/13.6/14.3 | 4/6/8 | 7/9/12 | 26.6/27.3/27.3 | 322/225/201 | 1.00× / 1.74× / 2.74× |
| 5 (boss) | 1 / 2 / 3 | 7.9/5.3/4.4 -> 8.6/7.9/7.6 | 1/1/1 | 1/1/1 | 23.3/18.0/10.5 | — | 1.00× / 1.80× / 2.60× |
| 7 | 1 / 2 / 3 | 31.8/24.9/23.6 -> 14.1/16.2/16.9 | 6/8/10 | 10/14/17 | 54.0/63.4/65.3 | 852/550/439 | 1.00× / 1.89× / 2.72× |
| 9 | 1 / 2 / 3 | 35.9/27.9/25.4 -> 18.8/21.7/22.6 | 7/9/11 | 12/16/20 | 94.8/139.5/115.4 | 1115/674/543 | 1.00× / 1.80× / 2.67× |
| 10 (boss) | 1 / 2 / 3 | 10.3/6.7/5.1 -> 11.4/10.2/10.0 | 1/1/1 | 1/1/1 | 60.0/50.0/38.8 | — | 1.00× / 1.80× / 2.60× |

Helpers (1 / 2 with a role): floor 9 kills `12 -> 14 / 16` (+15% each), `most` `+1` each, monster HP `100%`, boss HP `100%`.

### Campaign time (solo from level 0, 25 s town per trip)
- **Before (jump-dodge):** Floor 5 in `17.1 min` (lv 4, trip 4, 0 deaths); Floor 10 in `30.5 min` (lv 6, trip 6, 0 deaths).
- **Before (no-jump, naive rush):** Floor 5 in `97.1 min` (lv 3, 89 deaths); Floor 10 in `111.2 min` (lv 5, 92 deaths).
- **After (jump-dodge, smart farm):** Floor 5 in `18.8 min` (lv 3, trip 6, 4 deaths); Floor 10 in `53.4 min` (lv 4, trip 15, 11 deaths).
- **After (no-jump, smart farm):** Floor 5 in `22.6 min` (lv 3, trip 16, 15 deaths); Floor 10 in `95.6 min` (lv 5, trip 49, 47 deaths).
- **Time to reach level 8 (206,200 XP):** at `~700–850 XP/min` real-trip rate on floor 9, **~4–5 hours of non-stop bot play** (~7–9 hours human). Note that full `BEST_GEAR` + 5 Potions + 3 Big Potions still lets a bot clear Floor 10 around level 4–5 much sooner than level 8 (we did not nerf potions or `stone_value`).

## Changed tests
- `dungeon.blood` `deeper floors spawn faster, and an empty floor never waits long`: check `spawn_ms` strictly decreases and `time_to_spawn(floor, 3) <= time_to_spawn(prev, 3)` (floors 3 and 4 share `pack = 3`, so both spawn 3 in 780 ms).
- `dungeon.blood` `regular floors respawn after a cooldown once cleared, bosses do not`: idle ticks `150 -> 110` (floor 1 `wave_ms` lowered `8000 -> 6000`).
- `floor_zero_ui.blood` `levels follow the DanMachi curve`: renamed & `trip_xp 260 -> 510` (new `xp_needed` is 50 then 450).
- `floor_zero_ui.blood` `the kill count opens the stairs`: floor 1 kills `4 -> 5`, floor 2 kills `5 -> 6`.
- `floor_zero_ui.blood` `buying needs gold`: updated expected gold balances for new `SHOP` prices.
- `floor_zero_ui.blood` `death and a reload`: starting gold `300 -> 500`, remaining `115 -> 165` for new `SHOP` prices.
- `floor_zero_ui.blood` `the new items are saved`: Spell Book `150 -> 220 -> 300`, remaining gold updated.
- `floor_zero_ui.blood` `a chest needs a key`: floor 4 expects Steel Sword (`items[2]`) & Iron Armor (`items[6]`) instead of Magic Sword & Dragon Armor, `gear >= 4` (was `>= 5`).
- `floor_zero_ui.blood` `the fang blade needs a fang and gold`: `149/151 -> 849/851` for new Fang Blade price `850`.
- `floor_zero_ui.blood` `the numbers for the map fit TICK_CAP`: `545 -> 573` (still well under `1024`).
- `floor_zero_ui.blood` `helper kills give XP...` & `mage kills count...`: use `scaled_kills_needed` instead of fixed `4` (helpers add extra monsters).
- `floor_zero_ui.blood` `a helper hits every 900 ms` & `the healer takes the weakest`: silence uninvited floor-crack spawns (`wave_spawned = 999`, `respawn_ms = 999999`) so idle test assertions stay isolated.
- `floor_zero_ui.blood` `the fang blade helps with the boss`: `lv 8 -> 9` (Deep Wraith raised `700 -> 780 HP`).
- `floor_zero_ui.blood` `bombs and the fire bolt help with the boss`: `lv 4 -> 5` (Horn Brute raised `260 -> 285 HP`).
- `party.blood` `one dies or goes home` & `two kills in one moment`: use `scaled_kills_needed(p.dungeon, 1u32)` (2 lines, no production change).

Added tests:
- `dungeon.blood`: `monsters spawn within reach and pack monsters chase immediately`.
- `dungeon.blood`: `party scaling gives 1.8x for 2 players, 2.6x for 3 players, helpers add monsters only, and leaving scales down`.

## Known limits / not reached
- **Full campaign to Floor 10 boss in 6–10 hours:** reaching level 8 takes ~4–5 h bot (~7–9 h human), but a bot carrying `BEST_GEAR` + 5 Potions + 3 Big Potions still clears Floor 10 at level 4–5 in ~53–96 min bot (~2–3 h human). Closing that gap would require nerfing potions or capping `stone_value` / `best_floor` skipping (left for a follow-up decision).
- **`game/web/helper.test.mjs`:** after our higher pack density, helpers teleported in ~20–36 of 200 random walks on floors 2, 3, 4, 7, 9 (limit 20/200) because the random bot dashes away continuously while `lead_ms` stays active almost nonstop. Melee catch-up tether (`LEAD_REACH + 20.0`) lowered floor 2 `30 -> 21`, floor 8 `28 -> 19`, floor 9 `33 -> 21`, floor 10 `1 -> 0`. Not weakened in `helper.test.mjs`.
- **`game/web/replay.test.mjs`:** expected to differ from the previous game build (not modified).

## Screenshots
Checked in headless Chrome (1280×720) on floors 1, 3, and 7:
- Floor 1: 2 Cave Slimes in front of hero + 1 floor crack opening visibly to the left. Clear, welcoming, zero dead room.
- Floor 3: 3 Kobolds closing in (orange windup glow clearly readable) + 1 Cave Lizard flanking from below right.
- Floor 7: 5 Claw Shades + 1 Bog Frog converging cleanly through pillar lanes. Crowded, tense, readable.

## Done when
- Hard numbers verified with bots (`Empty < 280 px` max gap well under `3.0 s` on every regular floor; 2P ≈ 1.8×, 3P ≈ 2.6×; boss HP 1.8× / 2.6×; helpers add monsters only).
- Headless Chrome screenshots checked on floors 1, 3, and 7.
- All 162 Blood tests green (`~20 s`). `account.test.mjs` green.
- `docs/blood-ui.md` updated.

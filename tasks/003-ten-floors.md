# `003-ten-floors`: Ten floors, own pace for each monster, skip cleared floors, reload resumes

## Metadata

- Status: `completed`
- Owner: `Antigravity / Gemini Neon`
- Preferred worker class: `implementer`
- Depends on: none
- Blocks: `005-floors-and-app-integration`

## Objective

The Deep Caves have 10 floors, and everything in Blood that the user decided is built and tested.

## Context

Shared contract for tasks 001 to 005:

- The save grows from 43 to **44 words**. Word 43 (the last) is `best_floor`: the deepest floor ever cleared, 0 to 10. Words 0 to 42 do not move.
- Word 5 is 1 in town and 0 in the dungeon, word 6 is the floor (now 1 to 10), word 12 is `boss_beaten`.
- Blood accepts these save lengths: 13, 15, 18 to 35, 43, 44. Every word is at most 1000000.
- `POST /api/stats` takes `{ "save_words": [...] }` and answers `{ "stats": row }`. The row has `user_id`, `save_words` and `updated_at`.
- In the numbers of `read_surface_tick` a stone's kind is 0 or 1 (monster), 2 (purple crystal) or **3 (rare fang)**.
- Floor 5 is the mini boss and floor 10 the boss. Both use the room and map `deep_caves_boss`.

User decisions: 10 floors in the one town for now. Pace and needed level depend on the floor. A floor cleared once can be walked through without killing. Rare drops must be really rare. The time a wall cracks depends on the monster. Skills stay exactly as they are. Levels still come only in town.

| Floor | Monster (2 of 3) | Other (1 of 3) | Kills | spawn_ms / most / wave_ms | Level hint |
|---|---|---|---|---|---|
| 1 | cave_slime | bone_rat | 4 | 1500 / 3 / 8000 | 0 |
| 2 | tunnel_goblin | low_level_slime | 5 | 1350 / 3 / 7500 | 1 |
| 3 | kobold | dungeon_lizard | 6 | 1200 / 4 / 7000 | 2 |
| 4 | crystal_beetle | cave_bat | 6 | 1050 / 4 / 6500 | 3 |
| 5 | horn_brute (mini boss) | none | 1 | 1500 / 1 / 0 | 4 |
| 6 | frog_shooter | killer_ant | 7 | 950 / 5 / 6000 | 5 |
| 7 | war_shadow | killer_ant | 8 | 850 / 5 / 5500 | 5 |
| 8 | stone_golem | war_shadow | 8 | 750 / 5 / 5000 | 6 |
| 9 | silver_ape | stone_golem | 8 | 650 / 5 / 4500 | 7 |
| 10 | deep_wraith (boss) | none | 1 | 1500 / 1 / 0 | 8 |

| Art name | Shown name | HP | Attack | Speed | XP | Stone | crack_ms |
|---|---|---|---|---|---|---|---|
| cave_slime | Cave Slime | 12 | 5 | 3 | 5 | 1 | 1200 |
| bone_rat | Bone Rat | 20 | 8 | 5 | 9 | 2 | 900 |
| low_level_slime | Cinder Slime | 26 | 9 | 3 | 12 | 2 | 1200 |
| tunnel_goblin | Tunnel Goblin | 32 | 11 | 7 | 15 | 3 | 1000 |
| kobold | Kobold | 42 | 13 | 7 | 20 | 4 | 900 |
| dungeon_lizard | Cave Lizard | 48 | 14 | 9 | 23 | 4 | 700 |
| cave_bat | Echo Bat | 52 | 16 | 12 | 27 | 5 | 600 |
| crystal_beetle | Crystal Beetle | 70 | 17 | 4 | 31 | 6 | 1200 |
| horn_brute | Horn Brute | 260 | 22 | 9 | 120 | 60 | 1500 |
| killer_ant | Crimson Ant | 80 | 21 | 10 | 38 | 7 | 700 |
| frog_shooter | Bog Frog | 88 | 22 | 6 | 41 | 8 | 900 |
| war_shadow | Claw Shade | 100 | 26 | 14 | 50 | 10 | 600 |
| stone_golem | Stone Golem | 140 | 27 | 5 | 60 | 12 | 1300 |
| silver_ape | Silver Ape | 160 | 30 | 9 | 72 | 14 | 1000 |
| deep_wraith | Deep Wraith | 700 | 36 | 12 | 300 | 200 | 1800 |

## Files to inspect

- `docs/blood-ui.md`
- `game/content.blood`
- `game/dungeon.blood`
- `game/map.blood`
- `game/floor_zero_ui.blood`
- `game/web/map.js`
- `run.sh`

## Files expected to change

- `game/content.blood`
- `game/dungeon.blood`
- `game/floor_zero_ui.blood`
- `game/web/surface.wasm`
- `game/web/view.txt`
- `docs/blood-ui.md`

## Instructions

1. Floors: build the two tables. `Foe.kind` 1 is now the floor's other monster instead of the one from the floor above. `art_names` sends both (the main one twice when there is no other). Floors 5 and 10 are boss floors: boss room, one spawn on the stone circle, no respawn. Replace checks on the last floor where a mini boss needs the same.
2. `best_floor` in `Model`, save word 43. Clearing a floor raises it at once, death keeps it. On floors up to `best_floor` the north stairs are open from the start, monsters still come. Save lengths 43 and older still load: `best_floor` = floor - 1, or 5 when the old `boss_beaten` was 1, and `boss_beaten` starts false because the boss moved to floor 10.
3. Floor toast shows the level hint, like `Floor 6 · defeat 7 · level 5+`. It is only a hint, nothing is locked. On open floors say the stairs are open.
4. Move `crack_ms` into `Monster`. `web/map.js` still draws with 1000 ms, so scale the time sent for `FOE_EMERGE`: the crack part always runs 0 to 1000, then the leap as today.
5. Rare fang: 1 kill in 60, worth 20 times that monster's stone, message like `Rare drop: Kobold Fang, worth 80 gold`. Counted like a crystal: in the trip's stones and value, lost on death, no new save word. Sent as stone kind 3. Purple crystals become 1 in 40. Bosses never drop a fang.
6. `damage_dealt`: a hit does at least a quarter of the attack, rounded up, so high Defense never makes a hero safe.
7. Reload in the dungeon: `read_save` with word 5 = 0 puts the hero at the south door of the saved floor with the saved hp, trip xp and stones. He can walk out or go on. Kills on that floor start again. A dying hero is still saved as dead and awake in town: set word 5 to 1 then.
8. Open hero sheet in the dungeon pauses the fight, like Esc does, and closing it goes on. Its buttons must still work.
9. Death in the dungeon after unlocking a skill also shows the Status Update in town.
10. Victory: when the floor 10 boss falls for the first time, show a panel in the style of the hero sheet: title `Victory`, the boss name, hero level, trip xp, a `Keep playing` button. X, Enter, Esc or the button closes it. The game waits meanwhile, and he can still pick up the stone.
11. Fix the simulated player in the boss tests: it spends stat points (attack, defense, hp in turn), and tests cover floor 5 around level 4 and floor 10 around level 8 with fitting gear, and that a level 3 hero without gear does not beat floor 10. Keep these tests quick by starting on the boss floor. Tune boss hp or attack by up to 25 percent if needed and report it.
12. Update the parts of `docs/blood-ui.md` that change. Finish with `./run.sh build`.
13. Preserve existing names, comment style (short, plain English) and architecture.
14. Do not expand scope without reporting it. Do not commit. Never touch the live database or read `site/.env`.

## Non-goals

- New skills or thresholds
- Ranged attacks
- New rooms or towns
- `map.js`, `account.js`, `style.css`

## Acceptance criteria

- [x] 10 floors with the table numbers
- [x] Cleared floors can be crossed without a kill, also after a reload
- [x] Old 43 word saves load with gear and level
- [x] Reload in the dungeon keeps floor, hp and trip
- [x] Victory panel shows once
- [x] `surface.wasm` is rebuilt
- [x] No unrelated changes are introduced.

## Verification

```bash
./run.sh build
# copies the sources into the preview package, then:
cd /home/tz/.local/blood/src/.blood/ui-preview && /home/tz/.local/blood/blood --db db check preview && /home/tz/.local/blood/blood --db db test preview
```

Expected result:

- Every command passes.

## Risks and notes

- Plain `blood check` in `game/` cannot see `pkg/ui`, use the commands above.
- Read `blood guide` before writing code, do not guess syntax.
- `TICK_CAP` in `window.js` is 512 numbers: stop dropping new stones once 60 lie on the floor.

## Progress log

- `2026-12-30 12:35` Task created from the audit and the user's decisions.

## Completion summary

All 14 points built by Gemini Neon. 64 of 64 Blood tests pass. The parent lowered the level hints to 0 1 1 2 3 3 4 4 5 6 (floors 1 to 10), because bots beat the boss around level 5. The table above shows the first plan.

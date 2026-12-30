# 011 - Several fighters in one dungeon

## Goal
The dungeon can hold up to 4 fighters. Nothing in the game looks or plays different yet.

## Rules
- New `Fighter` in `dungeon.blood`. It gets what belongs to one hero and is in `Dungeon` today: `hero`, `swing_ms`,
  `power_ms`, `jump_ms`, `bolt_ms`, `safe_ms`, `is_power_swing`, `skill_ms`, guard, rage, all `dash_` fields, `fall_ms`,
  `is_off_stairs`, `is_off_exit`, `is_at_chest`
- `Dungeon.fighters: Vec<Fighter>`. Number 0 is me. `MOST_FIGHTERS` is 4
- Who gets attacked: a monster keeps its target while it sees them, else it takes the nearest fighter it can see.
  With one fighter this is exactly today's behaviour
- `move_foes` returns who was hit and how hard, not only one number
- Every bomb, bolt and shot knows its owner, so its attack and kills count for the right one
- `hit_by` has 8 bits for one hero (4 for V, 4 for Z). 4 fighters use all 32 bits. More than 4 needs another way
- Spawning stays away from every fighter. A lantern counts for the one who carries it
- `read_surface_tick` still writes the same numbers in the same order

## Files
`game/dungeon.blood`, `game/floor_zero_ui.blood` (every `s.dungeon.hero` and so on), `docs/blood-ui.md`, new `game/web/replay.test.mjs`

## How to prove that nothing changed
The luck in the dungeon comes only from the time that passed, so the same keys give the same fight. `replay.test.mjs` loads
two `surface.wasm` files, sends both the same 20,000 random key steps for 10 seeds, and compares every number.
Keep today's file outside the repo for this.

## Risks
- Big change with nothing to see. Move the fields only, improve nothing on the way
- The order of `roll` calls must stay, or the replay differs without a bug

## Done when
- The replay is equal for all 10 seeds, on floors 1, 5, 9 and 10
- All Blood tests pass. Only names in them changed, no expected number
- A new test: with 2 fighters the nearer one is attacked, and a hit on one does not hurt or protect the other

## Progress log

### 2026-12-30, built, waits for a check by hand
Done:
- `Fighter` and `Dungeon.fighters` as in the rules, `sight` moved there too (the lantern). `Foe.target`, `Prop.owner`
- `who` is a new argument of `swing`, `cast`, `rush`, `hurt`, `hurt_once` and `pick_up_stones`
- `move_foes` returns 4 numbers, one for each fighter. `move_props` takes 4 attacks and returns 4 `Kills`
- `floor_zero_ui.blood` uses `fighters[ME]`, `ME` is 0. In 019 it becomes `s.me`
- `read_surface_tick` and the save are unchanged

Measured:
- A fresh build of the unchanged code is the committed `surface.wasm`, byte for byte. That file is the "before"
- Replay: equal. 10 seeds on floors 1, 5, 9 and 10, 20,000 steps each, 800,000 in all, 3 seconds. Every step compares the
  numbers of the tick and the save, every 100 steps also the texts and counts of the HUD
- In it: 821 kills, 4131 hits on monsters, 1360 hits on the hero, 41 deaths, 991 V and 574 Z, 3289 Power Strikes, 832 bombs,
  3641 bolts, 3832 jumps, 234 stairs, 206 times home, 745 stones, 6 fangs, 8 chests
- It can fail: not equal with a safe time of 601 ms, one `roll` more for each spawn, other chest odds, or a lantern that does nothing
- Blood tests: 96 of 96. The 91 old ones have the same numbers as before. 5 new: who is attacked and hit, keeping and changing
  the target, the owner of bombs, bolts and shots, the bits of 4 fighters, spawning far from all
- The new tests fail when the wrong fighter gets the safe time, the farther one is attacked, or bolt kills all go to number 0
- Time per tick, median of 7: floor 1 2.12 -> 2.15 us, floor 5 2.24 -> 2.25, floor 9 2.34 -> 2.37, floor 10 1.85 -> 1.87

Different from the rules, or not said there:
- The keys are not only random. Most of the time the hero walks to a monster, a stone, a chest or a door, or he would never fight.
  Now and then a random hero is loaded, so that all 18 looks and all items come up
- A strike that began stays on its target. A hit that wakes a monster makes the one who hit its target
- `move_props` gets my attack 4 times, because I am the only fighter. 013 and 019 must give each one's own

For later:
- 012: a second fighter is seen and attacked at once. "Monsters ignore him" needs a check in `nearest_seen`, and `spawn` stays away from him too
- 012: `enter_floor` puts all fighters on the same spot at the south door
- 013, 021: monsters still go after a fallen fighter (`fall_ms`), as they do today
- 019: `reward` knows a floor was just cleared from `killed` minus the kills of one player. With kills of two in one moment that can miss it
- 019: `is_chased` asks if anyone is chased, not who. Going home while a friend fights would count as running away
- 022: a fighter who leaves must keep his place in the list, or `target`, `owner` and `hit_by` point at somebody else

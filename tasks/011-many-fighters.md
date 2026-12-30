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

# 012 - A helper follows me

## Goal
One helper walks with me through all 10 floors and never gets stuck. He does not fight yet.

## Rules
- To test: `?helper=moss_scout` in the address gives me one. Step 015 removes it
- He has a place behind me: 60 px back and 40 px to the left. The second one goes right, the third 100 px straight back
- He starts walking when his place is more than 90 px away and stops at 30 px, so he does not shake
- He walks as fast as I do, 20% faster when more than 200 px away
- Walls: make `chase` work for any walker and target, not only a monster and the hero. No path finding
- More than 500 px away, or 3 seconds without getting closer: he appears at the nearest free spot beside me
- Nobody blocks anybody: fighters walk through each other. In a dash or jump he does not copy me
- New floor: he comes in with me. In town: he is not shown
- Monsters ignore him in this step
- Drawing: hero pictures and the walk sheet that exist. `map.js` builds one hero today, make it a list
- The numbers for each helper come behind the props: place, facing, look, swing time, HP part, state, 8 numbers.
  `TICK_CAP`: 512 -> 1024. The fullest floor with 4 fighters needs about 600

## Files
`game/dungeon.blood`, `game/floor_zero_ui.blood`, `game/web/map.js`, `game/web/window.js`, `game/web/style.css`

## Risks
- `chase` follows single walls. Floors 7 to 9 have more of them: the "appears beside me" rule is the safety net
- `HERO_COLORS` are set on the whole map today: set them on each fighter, or all skills get my color

## Done when
- Test: on all 10 floors, 200 random walks of 60 seconds. He is never in a wall, and never more than 500 px away for longer than 3 seconds
- Test: fewer than 1 in 10 walks need the "appears beside me" rule. If more, the walking is not good enough
- I see: he walks behind me, his legs move, he comes along to the next floor

## Progress log

### 2026-12-30, built, waits for a check by hand
Done:
- `/game/?helper=moss_scout` (any hero name) gives me one, through `read_surface_helper`. No change to the save
- `chase` works for any walker: what it remembers is now `Path`, in `Foe` and in `Fighter`
- `move_helpers`, `follow` and `helper_place` in `dungeon.blood`. The rules for 2 and 3 helpers are in too, tested in Blood only
- `map.js`: `make_person` for me and each helper, each with a root that has his own colors. `style.css` needed no change
- 8 numbers for each helper behind the props. Their count is not written, it is what is left. None in town. `TICK_CAP` is 1024
- New `game/web/helper.test.mjs`: the 2000 walks in the real game, 12 seconds

Measured:
- 200 walks of 60 seconds on each floor. Walks in which he had to appear beside me:
  floor 1: 5, 2: 4, 3: 5, 4: 3, 5: 0, 6: 1, 7: 4, 8: 0, 9: 4, 10: 0. The most is 2.5%, 10% is allowed
- Never in a wall. The farthest was 503 px, for one moment
- Every 10th walk also runs without him: all other numbers and the save are the same, 711,605 steps
- `replay.test.mjs` is unchanged and equal for all 40 runs. Blood tests: 100 of 100, 4 are new
- The fullest floor with 4 fighters needs 545 numbers (8 monsters, not 16 as the old comment said)
- Time per tick without a helper: floor 1 2.14 -> 2.17 us, 5 2.25 -> 2.28, 9 2.37 -> 2.41, 10 1.88 -> 1.89. Each helper adds about 3 us
- The tests fail when monsters see him, when a safe time is 601 ms, and when he only walks to his place

Different from the rules, or not said there:
- `chase` alone was not enough: 16% of the walks on floor 3 and 17% on floor 7. When his feet cannot go to his place in a straight
  line, he walks to where he could last walk to me. Still no path finding
- "3 seconds without getting closer" counts only his own steps, and not while he is within 200 px with a free way to me.
  Else walking on in front of him would count as being stuck
- When his place is in a wall he takes one closer to me, or on my other side
- `spawn` does not stay away from him. Monsters ignore him, and so the fight is the same with and without him
- We come in side by side, 30 px apart. When I die he walks up to me

For later:
- 013: monsters see him as soon as `is_helper` goes out of `nearest_seen`. Then look at `spawn` again too, and
  `helper.test.mjs` may no longer compare with a game without him
- 013: `move_props` gets my attack for all 4, and `tick` passes only my waits (`swing_ms`, `safe_ms`...)
- 013: a prop does not say whose it is, so his shots would have my colors. His dash, guard and rage are not drawn
- 013: `draw_helper` ignores the HP part and the time, `read_surface_tick` writes fixed values for swing, HP and time
- 019: the helper numbers have no count. Friends need another place, or a count
- `TICK_CAP` in `site/src/rooms/room.ts` is its own. 512 is enough there until a room has more than one fighter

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

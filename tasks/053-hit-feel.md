# 053: hit feel

Make every hit feel heavier. The freeze, shake, sparks and camera are only drawn: the rules never pause, in a party too. No new art.

## Steps
1. [ ] A short freeze of the picture on a hit (a few frames)
2. [ ] Small camera shake on Power Strike, boss hits and when the hero gets hurt
3. [ ] Sparks on a hit
4. [ ] Power Strike pushes the monster further back
5. [ ] The camera eases to the hero and looks a little ahead of his walk
6. [ ] A tap 120 ms early still counts
7. [ ] A standing hero breathes (a slight up and down)

## Checks
- Browser code in `game/web/src/map` (hit_feel, camera, sparks, early). Only step 4 is a rule, in `game/dungeon/combat.blood`. The save does not change
- Power Strike pushes 30 instead of 12. Bosses still 12: with 30 two balance tests failed
- With reduced motion: no shake, sparks, breathing or easing camera
- Built, not ticked: the user has not played it yet
- Step 6 is a buffer in the browser: a key pressed up to 120 ms before the hero can act is sent then
- Check: every hit has a short freeze and sparks, Power Strike knocks back further, boss hits shake the camera, and a standing hero breathes

# 006 - Hero skills

User's idea, 2026-12-30: every hero starts with one small skill of its own, gets a new one by
leveling up, and cannot use them again and again: each needs time to be ready again.

## Rules
- Key `V`: the hero's first skill, from level 0
- Key `Z`: the hero's second skill, from level 4. Reaching level 4 shows it as new in the Status Update
- After use a skill waits (see Wait). The hotbar shows both, dim and filling up while waiting
- Tough Skin, Power Strike and Quick Feet stay as they are, for every hero
- Changing hero changes the skills but not the time left, so switching cannot skip a wait
- No save change: the skills follow from hero and level. A save loaded in the dungeon starts
  with both skills waiting in full, so a reload cannot skip a wait either
- Only in the dungeon, not in town, not while dead, paused or in a window
- No new pictures: existing attack poses, effects drawn in code in the hero's own colors

## The seven kinds
One table in `game/content.blood`, one function for each kind. No code for a single hero.

| Kind | What it does |
|---|---|
| DASH | rushes forward, stops at walls, hits each monster on the way once, no damage taken while rushing |
| RING | hits everybody around within the reach, and pushes them back |
| SHOT | flies straight on through monsters, hits each once. Several shots spread out |
| GUARD | takes no damage for the time |
| HEAL | gives back part of max HP, does nothing and does not start the wait at full HP |
| RAGE | more attack and 20% faster walking for the time |
| CHILL | monsters in reach move and attack at half speed for the time |

## The heroes
Damage is a percent of the hero's attack. First numbers, tune with the bots.

| Hero | V, level 0 | Wait | Z, level 4 | Wait |
|---|---|---|---|---|
| explorer | Lantern Flash: CHILL 160 px, 2 s | 9 s | Second Wind: HEAL 25% | 20 s |
| moss_scout | Shadow Step: DASH 150 px, 100% | 6 s | Thorn Shot: SHOT 150% | 7 s |
| ember_blade | Ember Sweep: RING 90 px, 130% | 7 s | Blood Fire: RAGE +40%, 4 s | 14 s |
| iron_delver | Iron Wall: GUARD 1.5 s | 10 s | Ground Slam: RING 120 px, 180% | 12 s |
| lantern_sage | Violet Spark: SHOT 140% | 5 s | Time Haze: CHILL 220 px, 4 s | 14 s |
| rose_blade | Rose Lunge: DASH 120 px, 140% | 7 s | Petal Storm: RING 130 px, 150% | 11 s |
| dawn_patron | Dawn Light: HEAL 15% | 14 s | Sun Halo: GUARD 2 s | 14 s |
| pack_scout | Quick Bolt: SHOT 160% | 6 s | Trail Snack: HEAL 25% | 20 s |
| spark_runner | Spark Dash: DASH 190 px, 120% | 6 s | Storm Rush: RAGE +30%, 5 s | 14 s |
| forge_smith | Forge Smash: RING 80 px, 170% | 9 s | Molten Wave: SHOT 250% | 12 s |
| dusk_blade | Heavy Night: CHILL 140 px, 2.5 s | 9 s | Moon Cut: DASH 170 px, 200% | 11 s |
| gold_fox | Fox Fire: 3 SHOTs, 70% each | 7 s | Golden Veil: GUARD 2 s | 14 s |
| wind_rapier | Gale Thrust: DASH 160 px, 130% | 6.5 s | Cyclone: RING 140 px, 140% | 11 s |
| gold_captain | Rally: RAGE +30%, 3 s | 11 s | Spear of Dawn: SHOT 260% | 12 s |
| green_archmage | Frost Ring: CHILL 180 px, 3 s | 10 s | Star Fall: RING 170 px, 170% | 13 s |
| axe_bulwark | Stone Skin: GUARD 2 s | 12 s | Axe Whirl: RING 110 px, 190% | 12 s |
| twin_blades | Twin Fury: RAGE +40%, 3 s | 12 s | Cross Cut: DASH 140 px, 200% | 11 s |
| giant_sword | Wide Cleave: RING 110 px, 140% | 8 s | Comet Leap: DASH 200 px, 220% | 13 s |

## Done when
- Tests: every hero has both skills; each kind works; waits hold; level 4 unlocks Z and shows it in
  town; no use in town; a hero switch or a reload does not skip a wait; bosses can be hit
- Bots: every hero still beats floor 10, none does it more than about 2 levels earlier than the others
- Works with keyboard and touch, and the effects are easy to tell apart

## Later
- Show the skills in the hero picker (game settings and site), after step 33h is committed

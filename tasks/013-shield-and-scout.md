# 013 - Shield and scout

## Goal
The first two roles fight beside me, can fall, and get up again.

## Strength, first numbers
A helper has a level. His stats are those of a level 0 hero plus his level: 5 HP, 1 attack, 1 defense, 1 speed each.
No gear and no stat points, so he is about half as strong as I am at the same level. Then the role:

| Role | HP | Attack | More | Skill he uses | Heroes |
|---|---|---|---|---|---|
| Shield | 120% (was 200%, tuned in 016) | 35% (was 50%, tuned in 016) | +4 defense | GUARD | iron_delver, axe_bulwark |
| Scout | 90% | 70% | +20% walking | DASH | moss_scout, spark_runner, wind_rapier, rose_blade |

One hit every 900 ms (mine takes 380).

## Rules
- **They follow my lead:** they attack only within 6 seconds after one of my own hits landed on a monster. Else they stay at
  their place. Bolts, bombs and skills of mine count as hits
- They fight monsters within 350 px of me, the nearest first
- Shield: a monster that sees him within 200 px takes him as target, and changes to him when he comes closer than that.
  A monster in its attack pose finishes it first. On boss floors (5 and 10, added in 016), a shield holds the boss for every
  second attack only: after finishing an attack at a shield, the boss targets the nearest standing non-shield fighter it sees
  (staying on the shield if nobody else is seen), then the shield can draw it again
- Shield uses GUARD when a monster winds up at him. Scout uses DASH when a monster is 70 to 150 px away
- Scout: when nobody is chased he fetches stones within 200 px of me. They count as mine. On a new floor he says so when
  there is a chest
- Kills by helpers give XP and stones and count for the stairs, but not for Power Strike: that is for my own attacks
- Fall: at 0 HP he lies there. Nobody attacks him. On the next floor he stands up with half HP. The camp fire on floor 6 heals him fully
- When I die or go home, the hunt is over for them too
- To see: a small HP bar over each helper and small faces with HP under my own bars

## Files
`game/content.blood` (`ROLES` table), `game/dungeon.blood`, `game/floor_zero_ui.blood`, `game/web/map.js`, `game/web/style.css`

## Risks
- A shield that keeps all monsters busy also stops Tough Skin from unlocking. Fine, it follows how I play
- Bosses: the shield must not make floor 10 a still picture. Step 016 measures it

## Done when
- Test: 20 fights, 1 hero who only stands there, 2 helpers: they do no damage at all after 6 seconds
- Test: with a shield, more than 70% of the monsters' attacks go at him while he stands
- Test: a fallen helper gets no hits, is up on the next floor with half HP, and stays down when I reach no new floor
- Test: helper kills open the stairs and do not change `fights_won`

## Progress log

### 2026-12-30, built, waits for a check by hand
Done:
- `/game/?helper=iron_delver,moss_scout&helper_level=3`: up to 3 helpers, level 0 without the second part
- `role` in `LOOKS`, `ROLES`, and in `dungeon.blood` `helper_acts`, `find_prey`, `find_shield`, `lead`, `end_hunt`
- Each fighter has his own waits (`pass_time`) and his own attack for what he leaves on the floor (`attacks_now`)
- HP bars, faces, guard, dash, fall and hurt pose of helpers in `map.js`. No change to the save, still 8 numbers a helper

Measured:
- `replay.test.mjs`: without a helper equal for all 40 runs. Blood tests: 114 of 114, 14 are new, no old expected number changed
- Attacks that go at the shield while he stands: 919 of 935, 98%. Floor 1: 37 of 41, 4: 276 of 286, 5: 140 of 140,
  9: 278 of 280, 10: 188 of 188. 20 fights on each floor, helper and hero of the same level without gear
- Hero who only stands, 20 fights of 30 seconds, shield and scout: 0 hits by them when I never hit. After one hit of mine
  110 hits in 10 fights within 6 seconds, 0 after that
- 2000 walks with 1 to 3 helpers, most of them fighting: never in a wall, never too far for 3 seconds. Walks in which one had to appear
  beside me: floor 1: 5, 2: 7, 3: 18, 4: 3, 5: 1, 6: 3, 7: 17, 8: 12, 9: 16, 10: 0 of 200. The most is 9%, 10% is allowed
- Fullest floor with 4 fighters: 545 numbers, as before. The most seen in the walks was 106
- Time per tick without a helper: 1.3 to 1.9 us, before 2.0 to 2.5. With 1 fighting helper 2.7 to 4.6, 2: 4.2 to 7.5, 3: 6.0 to 10.4
- 12 rules broken on purpose, one at a time: a test fails for each

Decided here, or different from the rules:
- Monsters see helpers with a role. One without a role stays invisible until 014, and his fight is the one without him
- `spawn` still stays away from heroes only: a helper near the stone circle would keep the boss away
- "The nearest first" is nearest to the helper. He only goes for a monster he can walk to in a straight line, else he follows me
- A CHILL that reaches a monster counts as a hit of mine. GUARD, RAGE and HEAL do not
- A rush stops when the 6 seconds are over. Shields use GUARD also when I do not fight
- Scout: +20% walking when he fights, fetches or catches up. Beside me he walks at my speed, or he would stop and go all the time
- The camp fire heals helpers also when my own HP is full
- Home or dead: `?helper=` stands for hiring the same ones again, so they come back whole on the next hunt. 015 takes them out instead

For later:
- 014: a prop does not say whose it is, so a mage's bolt and a healer's light would have my colors, and HEAL is drawn on me
- 014: `cast` leaves HEAL only as a picture. `NO_ROLE` is what makes `lantern_sage` and others invisible for monsters
- 015: `end_hunt` is the place to send them away. RAGE of a helper has no number in the tick yet
- 016: the shield takes nearly everything, so Tough Skin comes late and floor 10 gets much easier. Look there first
- 019: `is_down` is only for helpers, monsters still go after a fallen hero

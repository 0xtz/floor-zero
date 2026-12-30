# 013 - Shield and scout

## Goal
The first two roles fight beside me, can fall, and get up again.

## Strength, first numbers
A helper has a level. His stats are those of a level 0 hero plus his level: 5 HP, 1 attack, 1 defense, 1 speed each.
No gear and no stat points, so he is about half as strong as I am at the same level. Then the role:

| Role | HP | Attack | More | Skill he uses | Heroes |
|---|---|---|---|---|---|
| Shield | 200% | 50% | +4 defense | GUARD | iron_delver, axe_bulwark |
| Scout | 90% | 70% | +20% walking | DASH | moss_scout, spark_runner, wind_rapier, rose_blade |

One hit every 900 ms (mine takes 380).

## Rules
- **They follow my lead:** they attack only within 6 seconds after one of my own hits landed on a monster. Else they stay at
  their place. Bolts, bombs and skills of mine count as hits
- They fight monsters within 350 px of me, the nearest first
- Shield: a monster that sees him within 200 px takes him as target, and changes to him when he comes closer than that.
  A monster in its attack pose finishes it first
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

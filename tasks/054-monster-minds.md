# 054: monster minds

Monsters stop acting the same. Each gets its own move. Rules in Blood, with the numbers in `game/content/monsters.blood`.

## Steps
1. [ ] Bog Frog spits from range: a slow shot at a hero it can see from afar (built, waiting for the user's test)
2. [ ] Crystal Beetle is armoured in front: it takes less damage from the front, so hit it from behind (built, waiting for the user's test)
3. [ ] Echo Bat swoops in and flies away after its hit (built, waiting for the user's test)
4. [ ] Stone Golem slams the ground slowly: a wind-up the hero can jump over (built, waiting for the user's test)
5. [ ] Crimson Ant swarms and surrounds the hero (built, waiting for the user's test)

Steps 1 and 2 first, then 3 to 5 in order.

## Built: steps 1 and 2
Which monster has which mind is `mind` on `Monster`. Rules in `game/dungeon/spit.blood` and `armour.blood`, tests in `minds_tests.blood`.
- Frog (floor 7): spits from 90 to 220 px, windup 600 ms, one spit each 1600 ms, 260 px a second for at most 1.5 s, reach 26 px, damage = its attack. Closer than 90 px it bites. At most 4 spits in the air
- Beetle (floor 4): a hit from the side it looks at, no steeper than 45 degrees, does a third (at least 1) and pushes 3 px. Above, below and behind do full damage, and so do Power Strike and bombs. It turns after 400 ms, never during windup or rest
- Beetle HP 76 -> 64, or 10 trips with helpers lost money. The bots were not changed
- Helpers walk behind a beetle while it cannot turn to them
- A blocked hit: clank, blue sparks, no stop, no flash (`+40` in the monster's state code)

## Built: steps 3 to 5
Rules in `game/dungeon/swoop.blood`, `slam.blood` and `swarm.blood`, tests in `moves_tests.blood`. Four new foe states (swoop, flee, slam, slammed), no new prop and no save words.
- Bat (floor 4): winds up 450 ms from at most 150 px with a clear way, flies 420 px a second through where the target stood and 30 px past, reach 28 px, catches its breath 700 ms, flies off 800 ms at 140 px a second. It has no bite
- Bat HP 56 -> 40, attack 16 -> 14, or trips to floor 4 with helpers ended poor (the balance test). XP and stone unchanged
- Golem (floors 8 and 9): lifts when its target is within 60 px, 900 ms, hits everybody within 95 px that it sees, rests 1100 ms. The ring on the floor is drawn from its state, so it moves and dies with it. Numbers unchanged
- Ant (floor 8): six sides, walks round at 70 px to its own one, calls ants within 200 px. An ant in a pack makes the rest of it ants. HP 92 -> 76, XP 34 -> 28, stone 7 -> 6
- Helpers walk out of the golem's ring and do not chase a bat that flies off. A shield guards against a slam

## Checks
- Bots check the balance, alone and with helpers or in a party (up to 3 fighters)
- Helpers and party must cope: no one stuck behind the beetle, no one caught by the slam for free
- New save words: none expected
- Check: each move is easy to see in a fight, and the bots still clear their floors

## Measured
20 bot runs each, alone, with potions and tools, before and after the two new minds:
- Floor 4, level 3 and 5, mid gear: 20 won before, 20 won after
- Floor 7, level 5, mid gear: 19 won before, 18 after. Best gear, level 5, 7 and 9: 20 and 20

### Steps 3 to 5
20 bot runs, alone, at the hinted level: wins before -> after.

| Floor, level | Mid gear with tools | Best gear with tools | Mid gear, no tools | Best gear, no tools |
|---|---|---|---|---|
| 4, 3 | 20 -> 20 | 20 -> 20 | 0 -> 2 | 20 -> 20 |
| 8, 6 | 20 -> 20 | 20 -> 20 | 0 -> 4 | 20 -> 20 |
| 9, 7 | 19 -> 20 | 20 -> 20 | 0 -> 0 | 17 -> 16 |

No timeouts. Below the hinted level floor 8 got easier for a bot that never dodges (the slam is slow).

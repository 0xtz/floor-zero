# 054: monster minds

Monsters stop acting the same. Each gets its own move. Rules in Blood, with the numbers in `game/content/monsters.blood`.

## Steps
1. [ ] Bog Frog spits from range: a slow shot at a hero it can see from afar (built, waiting for the user's test)
2. [ ] Crystal Beetle is armoured in front: it takes less damage from the front, so hit it from behind (built, waiting for the user's test)
3. [ ] Echo Bat swoops in and flies away after its hit
4. [ ] Stone Golem slams the ground slowly: a wind-up the hero can jump over
5. [ ] Crimson Ant swarms and surrounds the hero

Steps 1 and 2 first, then 3 to 5 in order.

## Built: steps 1 and 2
Which monster has which mind is `mind` on `Monster`. Rules in `game/dungeon/spit.blood` and `armour.blood`, tests in `minds_tests.blood`.
- Frog (floor 7): spits from 90 to 220 px, windup 600 ms, one spit each 1600 ms, 260 px a second for at most 1.5 s, reach 26 px, damage = its attack. Closer than 90 px it bites. At most 4 spits in the air
- Beetle (floor 4): a hit from the side it looks at, no steeper than 45 degrees, does a third (at least 1) and pushes 3 px. Above, below and behind do full damage, and so do Power Strike and bombs. It turns after 400 ms, never during windup or rest
- Beetle HP 76 -> 64, or 10 trips with helpers lost money. The bots were not changed
- Helpers walk behind a beetle while it cannot turn to them
- A blocked hit: clank, blue sparks, no stop, no flash (`+40` in the monster's state code)

## Checks
- Bots check the balance, alone and with helpers or in a party (up to 3 fighters)
- Helpers and party must cope: no one stuck behind the beetle, no one caught by the slam for free
- New save words: none expected
- Check: each move is easy to see in a fight, and the bots still clear their floors

## Measured
20 bot runs each, alone, with potions and tools, before and after the two new minds:
- Floor 4, level 3 and 5, mid gear: 20 won before, 20 won after
- Floor 7, level 5, mid gear: 19 won before, 18 after. Best gear, level 5, 7 and 9: 20 and 20

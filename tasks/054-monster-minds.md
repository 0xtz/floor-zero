# 054: monster minds

Monsters stop acting the same. Each gets its own move. Rules in Blood, with the numbers in `game/content/monsters.blood`.

## Steps
1. [ ] Bog Frog spits from range: a slow shot at a hero it can see from afar
2. [ ] Crystal Beetle is armoured in front: it takes less damage from the front, so hit it from behind
3. [ ] Echo Bat swoops in and flies away after its hit
4. [ ] Stone Golem slams the ground slowly: a wind-up the hero can jump over
5. [ ] Crimson Ant swarms and surrounds the hero

Steps 1 and 2 first, then 3 to 5 in order.

## Checks
- Bots check the balance, alone and with helpers or in a party (up to 3 fighters)
- Helpers and party must cope: no one stuck behind the beetle, no one caught by the slam for free
- New save words: none expected
- Check: each move is easy to see in a fight, and the bots still clear their floors

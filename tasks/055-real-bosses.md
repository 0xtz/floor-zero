# 055: real bosses

Two bosses get new moves. Rules in Blood from the start.

## Steps
1. [ ] Horn Brute (floor 5) charges at a hero in a straight line. When he hits a wall he is stunned for a short time and can be hit (built, waiting for the user's test)
2. [ ] Deep Wraith phase 1, teleport: it jumps next to a hero now and then
3. [ ] Deep Wraith phase 2, summon: it calls a few monsters of its floor. Count and wait time are set when built
4. [ ] Deep Wraith phase 3, rage: faster swings and more attack. It starts at a share of its HP, set when built

## Built: step 1
Rules in `game/dungeon/charge.blood`, tests in `charge_tests.blood`. Three new foe states (aim, charge, stunned), no save words, no new pictures or sounds.
- He aims at a hero within 380 px with a clear way, 800 ms. The way is fixed as he begins to aim
- He runs 480 px a second, through that place and up to 1000 px past it. Who is within 44 px of his way is hit once, damage = his attack. Jump, guard, dash and safe time protect, and nobody behind him is hit
- A wall ends the run: stunned 2000 ms, he stands still and does nothing. Without a wall he rests 400 ms as after a swing
- From the start of one run to the next aim 6000 ms. Between them he walks and swings as before
- He stops 320 px before the door to town. Without that the bots, and so a player, followed him out of the door in the middle of the fight
- HP 700 -> 800. Attack 32, XP and stone unchanged. At attack 33 a level 4 hero in mid gear falls in two hits, not three
- Helpers step out of the lane. They attack him while he is stunned. After a charge at a shield he goes for somebody else, like after a swing
- On screen: aiming he holds the axe up, trembles and glows red, and the lane fills on the floor up to where he will stop. Running he leans forward with a fiery trail. Stunned he is pale and bent over, with stars around his head. The crash shakes the camera and sounds like the golem's slam
- The codes for hurt, cold and blocked in the monster's state are now +20, +40, +80 (`types.blood`), there was no room for more than ten states

## Checks
- Phases change by HP share, in the order above
- Bots check the balance, alone and with helpers or in a party
- Check: the charge and the stun can be seen, each phase of the Deep Wraith looks different, and a normal party can still win

## Measured: step 1
Floor 5, hinted level 4. 40 bot runs each, every one from another place and at another frame rate. Wins of 40. All bots jump over swings. "Dodges" walks out of the lane 300 ms after he begins to aim.

| Level | Who | Before | Now, never dodges a charge | Now, dodges |
|---|---|---|---|---|
| 2 | alone, mid gear, tools | 0 | 0 | 1 |
| 3 | alone, mid gear, tools | 40 | 13 | 40 |
| 4 | alone, mid gear, tools | 40 | 40 | 40 |
| 2 | alone, best gear, tools | 40 | 40 | 40 |
| 3 | alone, best gear, tools | 40 | 40 | 40 |
| 4 | alone, best gear, tools | 40 | 40 | 40 |
| 2 | alone, mid gear, no tools | 0 | 0 | 0 |
| 3 | alone, mid gear, no tools | 0 | 0 | 0 |
| 4 | alone, mid gear, no tools | 0 | 0 | 12 |
| 2 | alone, best gear, no tools | 0 | 0 | 12 |
| 3 | alone, best gear, no tools | 40 | 1 | 36 |
| 4 | alone, best gear, no tools | 40 | 40 | 40 |
| 4 | with a shield, mid gear, tools | 40 | 40 | 40 |
| 4 | with a scout, mid gear, tools | 40 | 40 | 40 |
| 4 | with a mage, mid gear, tools | 40 | 40 | 40 |
| 4 | with a healer, mid gear, tools | 40 | 40 | 40 |
| 4 | with shield and healer, mid gear, tools | 40 | 40 | 40 |

- Party of 2 and 3 with mid gear and tools, 20 runs, before -> now: level 3 17 -> 18 and 16 -> 20, level 4 19 -> 20 and 20 -> 20
- Level 4 with mid gear and tools: a fight takes 22 to 26 s (12 before), with about 3 charges. He is stunned about once a fight, more often when he is lured to a wall. Hits taken: 3 before, 6 now without dodging, 3 with dodging
- No run without an end

The bots in `bots_tests.blood` now jump over a charge, start floor 5 from different places (all 20 runs were the same fight before), and do not walk out of the door in a boss fight. A level 1 bot with mid gear and tools that jumps over everything may win up to 3 of 20, it was 0.

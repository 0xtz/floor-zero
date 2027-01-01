# Ideas, in build order

Build one at a time, in this order. The user tests each one.

Inspiration: the loop of dungeon anime. Go down, kill, grab magic stones, sell them at the Guild,
buy gear, go deeper. Take the ideas, but use our own names, heroes and art.

## Next, in this order
Every step has its own file. Shared decisions and what can be built at the same time: `plan-007-025.md`.

**Next up, new (053 to 057)**

- `053-hit-feel`: freeze, shake and sparks on hits, the camera looks ahead. Built, waits for the user's test
- `054-monster-minds`: Bog Frog spits, Crystal Beetle armour, then Echo Bat, Stone Golem slam, Crimson Ant swarm. Built, waits for the user's test
- `055-real-bosses`: Horn Brute charges and is stunned at a wall, Deep Wraith teleports, summons, rages. Horn Brute built, waits for the user's test
- `056-quest-board`: idea 5 below, 3 quests at the Guild. New save words
- `057-skill-choices`: each skill splits in two, the player picks one. Power Strike first. Tough Skin and Quick Feet still open

The steps below are older. Each one is already built where `tasks/progress.md` marks it `[x]` or `[~]` (built, waits for the user's test). `010` is `[!]`, it waits. Do not build them again.

**Online**
1. `007-safe-updates`: no update can cost anybody their hero
2. `008-one-server`: one container for site, game and saves
3. `009-go-online`: Railway, Neon, real login. **Waits**: the user wants Railway and the domain later, skip it
4. `010-backup-and-undo`: nightly backup, and going back tried once. **Waits** for 009

**Helpers for one hunt**

5. `011-many-fighters`: the dungeon can hold 4 fighters, nothing to see yet
6. `012-helper-follows`: a helper walks with me
7. `013-shield-and-scout`: two roles fight
   `026-guild-hall`: walk into the Guild like a house, Mumble greets me. In 015 the helpers for hire stand in it
8. `014-mage-and-healer`: the other two
9. `015-guild-hire`: random helpers, ranks F to S, gold
10. `016-helper-balance`: bots check that they never win alone

**Party with friends**

11. `017-two-browsers-walk`: the smallest test
12. `018-party-room`: code, heroes, Ready
13. `019-party-in-blood`: 2 to 4 heroes in one dungeon, with bots
14. `020-party-goes-down`: over the network
15. `021-party-rules`: rewards, helping up, stairs, strength
16. `022-lost-connection`: come back, updates, crashes
17. `023-helpers-in-party`: fill empty places

**Small ideas, the best two**

18. `024-titles-and-records`
19. `025-monster-rush`

024 and 025 are small and depend on little. They are good breaks between the big parts.

## Ten small ideas, by fun against work
Fun and work from 1 to 5, my guess. Sorted by fun divided by work.

| # | Idea | Fun | Work | Score | In short |
|---|---|---|---|---|---|
| 1 | Titles for special deeds | 3 | 1 | 3.0 | in 024 |
| 2 | Floor records | 3 | 1 | 3.0 | in 024 |
| 3 | Monster rush | 5 | 2 | 2.5 | 025 |
| 4 | Biting chest | 4 | 2 | 2.0 | 1 chest in 6 is a monster. It pays double when beaten. Look closely: it breathes |
| 5 | Quest board | 5 | 3 | 1.7 | 3 quests at the Guild: "bring 5 bat stones", "clear floor 3 without a potion". New ones after each trip, never by reload |
| 6 | Guild rank F to S | 5 | 3 | 1.7 | a test for each rank: one room, a time limit, my normal gear. A higher rank opens better helpers and quests |
| 7 | Traveling trader | 3 | 2 | 1.5 | sometimes sits at the camp fire on floor 6 with 2 cheap or odd things |
| 8 | Secret rooms | 4 | 3 | 1.3 | a wall with a thin crack and a bomb: a small room with a chest |
| 9 | Gear from monster parts | 4 | 3 | 1.3 | like the Fang Blade: shell armor, ape boots, wraith ring. 3 parts and gold each |
| 10 | A pet that grows | 5 | 5 | 1.0 | an egg from a boss. It eats stones, grows at 20 and 100, picks up stones, later warns of monsters. After the helpers it is much less work: it uses the same walking |

Quest board before Guild rank: the tests can then be quests.
Quests, rank and pet need new words in the save, see step 007 for how.

## Also wanted
- Password reset by email. Needs an account at an email sender. Before the address is shown to strangers
- Status update when a party comes home: show new levels there too, not only new skills
- More towns, each with one theme and its own dungeon, monsters and boss:
  Fire, Water, Ice, Poison forest, Clockwork, Dark magic, Mirror.
  What each town changes in play, and the picture prompts, are in `docs/art_style.md`.
  Decided on 2026-12-30: one town for now.
- Later, less TypeScript, in this order:
  1. Unused GPU drawing deleted, sounds and music made in Blood (`058`). Built
  2. The Blood party server, which waits on its own branch for the user's play test
  3. The map: what is drawn where, in which order, camera and effects. The browser only moves the pictures
  4. Guessing ahead in a party (`early.ts`) with the same Blood rules
  5. Last or never: drawing the windows, and the save rules, which are small and work
  - New monster and boss rules go in Blood from the start

## Built
- Monsters come out of the walls
- Status update in town
- Rare drops: a fang, 1 kill in 60, and the Fang Blade made from it
- Mini boss on floor 5, safe floor 6 with a camp fire
- A different room for each floor
- Two skills for each hero

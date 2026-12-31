# 019 - A party dungeon in Blood

## Goal
The game rules can run one dungeon with 2 to 4 real heroes. Bots play it. No network yet.

## Rules
- New `game/party.blood`: `Party { dungeon, floor, players: Vec<Model> }`. Each player keeps a whole `Model`: own level, gear, potions, skills
- `tick` is cut in two: `tick_hero` (keys, walking, hits, items, picking up) and `tick_world` (spawning, monsters, bombs and bolts).
  Alone it runs both in today's order
- In a party the one dungeon is moved into player 1's `Model`, `tick_hero` runs, it is moved out, then player 2 and so on.
  Then `tick_world` once. So items, skills and rewards need no second version
- `s.dungeon.fighters[0]` is "me" today: make it `s.me`, a number
- New exports, all named `read_surface_party_...` because only that start is allowed: `open`, `join` (save words), `keys`, `step`, `state`, `save`, `close`
- `state` for one player: the shared numbers, and that player's own HUD: HP, max HP, items, waits, trip, the message
- Windows and Esc do not stop the world. The hero of that player only stands still
- For now: XP and stones go to the one who earned them. 021 changes that

## Files
new `game/party.blood`, `game/floor_zero_ui.blood`, `game/dungeon.blood`, `run.sh` (copy the new file too), `docs/blood-ui.md`

## Risks
- The hardest step in Blood. When cutting `tick` is too much for one go, stop after it with a green replay, and do the exports next
- `tick` leaves early in many places (death, stairs, victory). Each one needs a look: may the world still go on?
- Moving a `Dungeon` in and out must not copy the lists. Measure the time of a step

## Done when
- The replay from 011 is still equal when playing alone
- Test: 4 bots clear floors 1 to 5 in one dungeon, each with own HP, gold and items
- Test: one opens the shop window or the hero sheet, the others go on fighting
- Test: a party of one plays like the game alone
- One step with 4 players takes less than 1 ms in Bun

## Where `tick` stops early, and what a party does there (decided 2026-12-31)
`tick` is now `use_windows`, `pass_moment`, then `tick_town`, or `fall`, or `tick_hero` and `tick_world`. Alone the order is the old one.

| `tick` stops when | Alone | In a party |
|---|---|---|
| Esc pressed, or paused | everything stops | the world goes on, only this hero stands still: he gets no keys, but his waits, his toast and a dash go on |
| Victory window open (X closes it) | everything stops | the same: the world goes on |
| settings open | everything stops | the same |
| hero sheet open in the dungeon | everything stops | the same |
| in town: list open, in the Guild, the door, the gate | no dungeon there | he is home, so he is not moved any more. The world goes on for the others |
| he lies there (0 HP) | monsters and bombs go on, nothing spawns, kills bring nothing | the world goes on in full. Only the time of his fall counts, hits on him do nothing, his kills bring him nothing. After 900 ms he is home |
| scroll used | the world waits this one tick | the others go on. Nobody sees or attacks him any more, his bombs and shots fly on |
| Victory after a skill or dash, after a hit, or after a bomb | the rest of this tick is left out | only the rest of his own turn is left out |
| south door | home | the same as the scroll |
| open stairs | next floor | all go down together, but not while somebody lies there. Whoever is there first decides for all, until 021 |

## What was built (2026-12-31)
- `tick` cut as in the table above, `s.me` instead of `ME`. `ME` is only left for tests
- `game/party.blood`: `Party`, `party_step` and the 7 exports. How a server calls them: `docs/blood-ui.md`, "One moment, and a party"
- The world part is not one function for both: in a party the kills, finds and hits between its parts go to several heroes.
  Both call the same small functions in the same order
- `state` also gives friends, like helpers: place, look, hp, what they do

Decided here, not in the rules above:
- `join` also takes the look, the save does not know it. `open` takes a seed, or every party would meet the same monsters
- A cleared floor counts for all who stand on it (`best_floor`, and the boss). Two kills in one moment would have cleared it for nobody
- Going home counts as running away only when a monster is after me, not after a friend
- No helpers in a party yet: who is hired in town is paid back on `join`. A hero saved in a dungeon walks home first and keeps his trip
- Nobody can join after the first step

## Measured (2026-12-31)
- Replay: equal, 40 runs of 20,000 steps, 800,000 in all
- Blood tests: 159 of 159, the 151 old ones unchanged, 8 new ones in `party.blood`
- 4 bots of level 4 to 7 with middle gear clear floors 1 to 5 for 5 seeds. All stay alive, every kill belongs to exactly one of them
- A party of one: 12 seeds, up to 4000 steps, every number of the tick, the save and the texts are equal to playing alone until he dies or comes home.
  Not compared: windows and pause (they stop the world only alone) and the monsters while he lies there (alone nothing new spawns)
- One step with 4 players in Bun, floors 1 to 5, 36,000 steps: 4.6 us on average, 99.9% under 21 us, slowest 58 us. On a busy computer
  single steps took up to 22 ms, that was waiting for the processor. The memory does not grow
- Alone a tick takes as long as before: floor 1 8.5 -> 7.0 us, floor 5 3.9 -> 3.8, floor 9 9.4 -> 9.4, floor 10 7.2 -> 7.4 (busy computer)

For later:
- 020: `save` of who is still in the dungeon has word 5 = 0. "As if they went home" needs more than that
- 020: all heroes come in on the same spot at the south door
- 021: a veteran can open the stairs for all with his own `best_floor`. Monsters still go after somebody who lies there
- 023: `end_hunt` sends away the helpers of all, not only of the one who goes home
- Two old balance tests take 19 of their 30 seconds. With other heavy work beside them they run out of time

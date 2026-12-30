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

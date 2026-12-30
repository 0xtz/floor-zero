# 024 - Titles and floor records

## Goal
Special deeds give a title, and the board shows who is fastest.

## Titles, first list
| Title | For |
|---|---|
| Slime Sweeper | 100 fights won |
| Untouched | a boss beaten without being hit |
| Fast Feet | floors 1 to 5 in one trip in under 6 minutes |
| Empty Pockets | the Deep Wraith beaten without drinking a potion on that trip |
| Fang Collector | 3 fangs carried home |
| Deep Walker | floor 10 cleared |

## Rules
- A title is only a name, it gives no strength. I choose one on the hero sheet, and the board shows it behind my name
- A new one shows in the Status Update, once
- Records: my best time for each floor, from the first step to the open stairs. Paused time does not count. The board shows the best time for floor 10
- Only when playing alone and without helpers
- A reload in the dungeon ends the record try and the "in one trip" titles, since what happened before is not saved

## Save, + 12 words
Titles as bits, the chosen title, and 10 best times in tenths of a second, 0 = none. If 015 comes first the length is 65, else 62.
`SAVE_CAP` must be 128 (step 007).

## Files
`game/content.blood`, `game/floor_zero_ui.blood`, `site/src/routes/api/stats.ts`, `site/db/schema.sql` (2 new columns), the board on the home page

## Risks
- Times and titles come from the save, so somebody can fake them, like the level today. The server refuses only the impossible:
  a time for a floor that was never cleared, or under 5 seconds

## Done when
- Test: each title comes for its deed, once, and not for almost
- Test: pause, sheet and settings do not count, and a party or helpers give no record
- Test: older saves load without titles and times
- I see: beat a floor faster, and the hero sheet shows the new best time

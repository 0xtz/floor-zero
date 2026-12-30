# 025 - Monster rush

## Goal
Sometimes the whole room wakes up: walls crack everywhere, and I choose to fight or run.

## Rules, first numbers
- Regular floors from 2 on, 1 floor in 8, at most one on a trip
- Starts after half of the kills. First 2 seconds of warning: the room shakes, a horn sounds, "Monster rush!"
- Then for 20 seconds a monster every 500 ms, at most 8 at the same time (5 is the most today)
- They have 70% of the HP and give the full XP
- Survived: every stone that falls in the rush is worth double, and one crystal for sure at the end
- The south door stays open. Leaving counts as running away, as always
- Reduced motion: no shaking, only the text and the sound
- Sound: made in code (`sound.js`), no file. No new picture: the cracks exist

## Files
`game/dungeon.blood`, `game/content.blood`, `game/floor_zero_ui.blood`, `game/web/map.js`, `game/web/sound.js`, `game/web/style.css`

## Risks
- 8 monsters around a hero in a corner: `SAFE_MS` (600 ms) allows one hit at a time. Bots must check that it is not a sure death
- `MAX_FLOOR_STONES` and `TICK_CAP` are checked for the fullest floor: add the rush to that test
- Kills in the rush count for the stairs, but `wave_spawned` must not start a fresh wave right after it

## Done when
- Test: 1 in 8, never on floors 1, 5, 6 and 10, never two on a trip, and it ends
- Bots at the hinted level of the floor survive 40% to 80% of the rushes when they fight, and more than 90% when they run at the warning
- I see it, I am scared, and I understand what happened

# 026 - Walk into the Guild

The user's idea (2026-12-30): enter the Guild like a house, not press X and read a list.
**Order: now, before 014 and 015** (the user wants it first, the pictures are there). Then 015 puts the helpers for hire into this room.

## Goal
I walk through the door of the Guild Hall and stand in a real room, with a mascot who greets me.

## Rules
- Town: walking into the Guild door opens the room. No window, no key. The south door leads back to the same spot in town
- Nobody fights in here, nothing is lost, no time runs. It counts as town: healing, trip and save work as at home
- Mumble the mole stands behind the reception. He waves when I come in and says one short line that fits: a new hero, a fallen hero, stones to sell
- Reception, X: sell stones and fangs. Shop corner, X: the shop list as it is today. The lists stay, only the way there changes
- The rug with three plates: empty until 015. There the three helpers for hire stand on it in person. I walk to one, X shows the card
  (rank, role, price), and whoever I hire walks behind me at once
- Notice board: for the quest board later, now X says "No quests yet"
- Touch screens keep their button for the Guild, it opens the room, and a tap on a place walks up to it or opens it
- A reload in the room puts me in town. No change to the save

## Files
`game/map.blood` (the room, measured on the finished picture), `game/dungeon.blood` or `floor_zero_ui.blood`, `game/web/map.js`, `game/web/style.css`,
`assets/build_art.py`, pictures `guild_hall.jpg` and `mumble.jpg` (prompts in `docs/art_style.md`)

## Risks
- Selling gets slower with the walk: from the door to the reception at most 3 seconds
- The scene of the town and the Guild window are used in many tests. The window stays, only what opens it changes

## Done when
- Test: in and out 100 times, always the same spot in town, gold, stones and trip unchanged
- Test: every place can be reached, no spot where I get stuck
- I see: I walk in, Mumble waves, I sell, I buy, I walk out

## Progress log

### 2026-12-31, built, waits for a check by hand
Done:
- `guild_room` in `map.blood`, traced over the picture and checked by drawing it over it. Walk up the steps in town to go in, walk out by the south door
- Mumble waits, waves and talks behind the desk. Lines for: a fall, something to sell, a new hero, everybody else
- Reception: sell. Shop corner: the list as before. Board: "No quests yet". Rug: "Helpers for hire will stand here soon"
- A tap or click walks there, around the furniture, and opens what was tapped. Touch buttons inside: Stats, Heal, Town
- Pictures: guild_hall.webp 410 KB, mumble.png 40 KB. They load when I come near the door, not at the start. All other art is byte for byte the same

Measured:
- Blood tests: 127 of 127, 13 are new. `replay.test.mjs` against the build before: 40 of 40 runs equal, town and HUD too
- From the door to the reception: at most 3 seconds at level 0 in the test, 2.8 seconds in Chrome
- 100 times in and out: same two spots, same save. 400 taps from anywhere to anywhere arrive
- Chrome at 1280x800 and 390x844, keys and touch only: no console errors

Old tests that had to change, because X at the stall now goes into the room:
- `at_guild` (used by 6 tests) walks to the shop corner first
- "deeper stones sell for more...": sells at the reception
- "walking past the guild opens nothing...": X goes in, then X at the shop opens the list
- "a fang brought home...": opens the list at the shop corner

Decided here, or different from the rules:
- He walks 1.6 times as fast inside. At the pace of the town it would be 4.6 seconds to the reception
- X, Enter and a click at the stall still work, they go in
- The reception window is the old one without the goods. The shop corner still has the sell button, as before
- The fire in the room heals like the one in town

Bugs found by the tests on the way:
- The door had no north end, so walking up on the north road went in
- "Out of the door" only looked at how far south he was, so both southern corners of the room led to town

For 015:
- The plates are at x 1355, 1525 and 1695, y 733 (feet). `RUG` in `PLACES` is the whole rug: give each plate its own place there, and a word in `PLACES` in `map.js`
- Helpers are not in the tick while in town (`end` in `read_surface_tick`). They must be written behind the 25 numbers, `map.js` already draws whatever is there
- Plates are free floor now. When somebody stands there, he has to block or I walk through him. `find_way` only knows the walls
- `leave_guild` and `enter_guild` are where those who are hired come along

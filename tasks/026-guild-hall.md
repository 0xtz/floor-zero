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

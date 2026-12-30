# 020 - The party goes down

## Goal
Friends fight together in the real game, over the network.

## Rules
- After the countdown the server opens a `Party` from 019 with everybody's save from the database
- The browser sends only keys. It never sends a place, damage or a reward
- Drawing: `map.js` gets its numbers from `party.js` instead of the local tick. The local game shows the HUD from the
  player's own part, through one new export that puts these numbers into the `Model`
- **My own hero walks at once:** the local game walks with the same code and walls. The server's place comes later. Less than 4 px
  apart: nothing. More: slide there in 100 ms. More than 60 px: jump there. Hits, damage and dashes wait for the server
- Others and monsters are drawn 100 ms late, as in 017
- While in a party the browser does not save. `POST /api/stats` answers 409 for that account, so a second tab cannot write over it
- The server writes the hero to the database on each new floor, as if they went home then, and at the end of the trip. After it the browser loads
  the hero from the account
- Sounds come from what changes in the numbers, as today
- Names over the heads, in the hero's color. Mine is not shown

## Files
`site/src/rooms/room.ts`, `site/src/routes/api/stats.ts`, `game/web/party.js`, `game/web/map.js`, `game/web/window.js`, `game/party.blood`, `game/floor_zero_ui.blood`

## Risks
- Jumping away from a hit is harder with lag: the attack pose takes 450 ms. When it feels unfair, give the jump 100 ms of grace on the server
- The two saves, browser and account: use the way that exists (`boot` in `sync_choice.js`) and add no second one
- An open tab with the old game after an update: the server sends its version first, another one means "please reload"

## Done when
- Two browsers fight on floor 1, both see the same monsters, hits and stones
- With 100 ms of extra lag my own walking feels like playing alone
- Test: a browser that sends rubbish, too many or too long messages is closed, and the others play on
- Test: after the trip the hero in the database is the one the server had, and a second tab could not change it
- One party for 30 minutes: the server's memory does not grow

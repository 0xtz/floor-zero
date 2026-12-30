# 017 - Two browsers walk in one room

## Goal
The smallest test of playing together: two browsers see each other walk. It also tells us how lag feels.

## Rules
- A test page of its own, `/game/room_test.html`. No code, no login, no fight. The real game does not change
- **No change in Blood.** The server starts one `surface.wasm` for each player and loads a save on floor 6, the safe floor
  without monsters. It sends the keys to `read_surface_tick` and reads the place from the numbers it already gives
- 20 steps a second, 50 ms each. When the server is late it makes the missing steps, at most 5
- Browser to server: the held keys and a counter, when they change and once a second
- Server to browser, 20 times a second: for each player number, x, y and facing, and the last counter seen. Raw numbers, no JSON
- Others are drawn 100 ms late, between two known places. My own hero is drawn as the server says, on purpose: we want to
  see the lag before we hide it
- The page shows the ping and the biggest gap between two messages
- At most 4 players. A message longer than 16 bytes closes the connection
- Only for tests: the server has it only when `ROOM_TEST=1`

## Files
`site/server.ts`, new `site/src/rooms/room.ts`, new `game/web/room_test.html` and `room_test.js`

## Risks
- Loading the wasm must not hold up the site: compile it once at the start
- A player who walks into a door leaves the safe floor: put them back in the middle
- A hidden tab stops drawing: the server must go on for the others

## Done when
- Two browsers on my computer, then my phone and my computer on the real server: both see both walk, smoothly
- One closes: the other sees them go within 5 seconds
- With 150 ms of extra lag in the browser's tools the other one still walks smoothly
- Written down here: ping, biggest gap, memory and CPU of the server, traffic for each player

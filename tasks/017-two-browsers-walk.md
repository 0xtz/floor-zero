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

## Measurements (2026-12-30, local machine, 30 s each)

Idle server RSS with `surface.wasm` compiled once: **63.5 MB**.

| Load (30 s) | Ping (median / p95 / max) | Biggest gap | Server RSS (end / peak) | Server CPU | Traffic per player (down + up) |
|---|---|---|---|---|---|
| 2 players | 22.2 / 48.4 / 50.5 ms | 53.7 ms | 61.0 / 61.1 MB | 1.73% | 714 + 8 = 722 B/s |
| 4 players | 23.6 / 49.2 / 50.1 ms | 55.0 ms | 63.4 / 65.6 MB | 1.60% | 1353 + 8 = 1361 B/s |

With 150 ms of added lag in headless Chrome (`?lag=150`): ping 203.8 ms, biggest gap 57.1 ms, biggest step between two drawn frames for the other hero **1.94 px** (smooth, no jumps).

## Progress log
- 2026-12-30: Implemented `site/src/rooms/room.ts`, `site/src/rooms/room.test.ts`, `/ws/room-test` in `site/server.ts` (gated by `ROOM_TEST=1` with same-origin check), and `/game/room_test.html` + `/game/room_test.js`. Verified with unit/integration tests (19/19 pass), `tsc --noEmit`, two headless Chrome tabs walking together, 150 ms added lag check, and 30 s measurements for 2 and 4 players.
- Still open: manual test on phone + computer, and test on the real online server (waiting for step 009).

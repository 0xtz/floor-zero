# 018 - The party room

## Goal
2 to 4 friends meet with a short code, choose heroes and press Ready.

## Rules
- In town, at the dungeon gate: "Alone" or "With friends". Then "New room" or a field for the code
- The code has 5 signs, without 0, O, 1, I and L. A link `/game/?room=AB3CD` works too
- Everybody needs an account: the hero comes from the database and the rewards go back there
- The room shows 4 places with hero, name, level and deepest floor. I choose my hero there, for this room.
  Two may take the same one
- Ready can be taken back. When all are ready and there are at least 2, it counts 3, 2, 1
- Nobody is the boss of the room. Nobody can throw others out: whoever has the code is a friend
- In this step the countdown ends in the walk from 017 with the chosen heroes
- Limits: 20 rooms, 1 room for each account, 10 wrong codes in a minute and that account waits a minute. An empty room is gone after
  5 minutes, one where nobody does anything after 30
- The server checks the login and that the page comes from our own address before it opens the connection
- Before joining, the browser sends its last save and waits for the answer
- Names are shown as text only, at most 48 signs

## Files
`site/src/rooms/room.ts`, new `site/src/rooms/lobby.ts` and its test, `site/server.ts`, new `game/web/party.js`, `game/web/index.html`, `style.css`.
The room is plain HTML like the profile menu, so Blood does not change.

## Risks
- The room keys and the game keys: while the code field has the focus, no key goes to the game
- An update of the server ends all rooms. In this step a clear message is enough, 022 does it better

## Done when
- Test: code, full room, double join, leaving, Ready and countdown, all limits, without a browser
- A guest gets a friendly "log in first" and comes back to the same room after that
- A page from another address cannot connect
- Two friends in two houses met in a room and walked together

## Progress log
- 2026-12-30: Built on `t3/018-party-room`, with 012 merged in. No change in Blood, no new table, no new package.
- **The gate:** `party.at_gate()` in the tick of `window.js` knows from `read_surface_tick` where the hero and the gate are. Just before Blood
  would let him in, it stops him and asks. "Alone" lets him walk the last steps. On a touch screen it catches the tap on Blood's "Dungeon" button (found by that word)
- **The way in:** `/ws/party` checks our own address, then the login, then opens. Name, level and floor come from the site's own `/api/stats` on the server
- **Decided here:** a second tab of the same account takes over the place, so a lost connection never locks anybody out. Who comes (back) during the walk goes straight in.
  Any change of who is there starts the countdown from 3 again. At most 4 open tabs for each account
- **Added:** on a touch screen you walk by holding a finger where you want to go. Without it a friend on a phone could only stand there
- **Pings:** the server pings every 5 s and closes a connection after 20 s without an answer. `idleTimeout` of Bun is not enough: every message we send starts it again,
  so a lost friend stood in the walk for ever
- **Docker image fixed:** since 017 `server.ts` needs `src/`, which was not copied, so the image did not start
- **Checked:** 47 tests of the server (`bun run test`), types, all `game/web/*.test.mjs`, and Chrome with the real server and a throwaway Postgres: two profiles (1280 x 800 and 390 x 844),
  room, link, log in first and back, heroes, Ready, walking, reload, second tab, leaving, playing alone, last save before joining, a hidden tab silent for 30 s.
  Stopping the server with two players walking took 10 ms. Four players start in about 5 ms
- `./run.sh serve` has no rooms, the page says so. To try it: `bun run build` in `site/`, then `PORT=8082 BETTER_AUTH_URL=http://localhost:8082 bun server.ts`

### Must be true on the real server
- The proxy passes on `Host` as the browser sent it, and sets `x-forwarded-proto: https`. Otherwise every room answers 403
- The proxy sets `x-forwarded-proto` itself and does not take it from the visitor
- `BETTER_AUTH_URL` is the address people type
- It lets WebSockets through, and there is only one server: rooms live in its memory

### Still open
- Two friends in two houses met in a room and walked together
- A real phone, Safari and Firefox. Only Chrome was used, the phone was Chrome in phone size

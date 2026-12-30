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

# 022 - Lost connection

## Goal
A bad connection, a closed tab or an update of the server never ruins the evening.

## Rules, first numbers
- No message for 5 seconds, or the connection closes: "Kit lost the connection", and the computer plays the hero with the helper code from 013:
  stays close, hits back, uses no potions
- Coming back within 60 seconds, also after a reload: the browser remembers the room and you have your hero again
- After 60 seconds he goes home with what he has, as through the south door
- He can fall and die in this time like anybody. So pulling the plug is no way out
- Nobody connected any more: after 60 seconds all go home and the room is gone
- The browser tries again after 1, 2, 4 and then every 5 seconds, and shows it
- There is no host, so nothing happens when the one who made the room leaves
- **Update of the server:** on SIGTERM no new rooms. All parties go home at once with their trip, heroes are saved, everybody reads "The game was updated".
  All within 10 seconds, and Railway must be set to wait that long
- **Crash of the server:** the heroes are as they were at the last new floor (saved in 020)

## Files
`site/src/rooms/room.ts`, `site/server.ts`, `game/party.blood`, `game/web/party.js`, `docs/online.md`

## Risks
- The same account in two tabs: the newest one plays, the older one gets a message and does not try again
- For a short time the old and the new server both run during an update: the old one must have written its heroes before the new one reads them.
  Write a "in a party since" time into the row, and wait up to 15 seconds for it to be cleared

## Done when
- Test: gone for 10 seconds, gone for 70, all gone, gone and dead, two tabs
- I switch off the wifi for 10 seconds in a fight and play on after it
- An update while two of us play: both are in town with the XP of this trip
- The server killed by force on floor 3: both heroes have what they had when they came to floor 3

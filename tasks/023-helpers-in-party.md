# 023 - Hired helpers in a party

## Goal
Empty places in the room can be filled with helpers.

## Rules
- In the room every player may put their own Guild offers into an empty place, and pays for it. The card shows who paid
- Never more than 4 fighters. When a friend joins and it is full, the helper hired last makes room, and the gold goes back
- Gold is taken when the countdown ends
- Helpers follow the one who paid. When that one goes home or dies, the helper leaves too
- "They follow my lead": the 6 seconds count from the last hit of any real player
- Each takes 10% of the trip's XP, from everybody
- Monsters get 30% more HP for each helper. Playing alone it stays 0
- The healer heals everybody. A helper cannot lift a fallen friend: that is for friends
- 1 player and helpers is not a party: that is the normal game

## Files
`site/src/rooms/lobby.ts`, `site/src/rooms/room.ts`, `game/web/party.js`, `game/party.blood`, `game/dungeon.blood`

## Risks
- The offers are made in Blood from the save: the server must ask the wasm for them, not work them out again in TypeScript
- Leaving the room between paying and starting must not cost gold

## Done when
- Test: the gold is right for: start, leave before the start, a friend takes the place, lost connection in the room
- Bots: 2 heroes with 2 helpers win at the same level as 4 heroes, within 1 level
- Bots: standing heroes with helpers never win

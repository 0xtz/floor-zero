# 034 No duplicates, no big files

Same game, same saves, same messages between browser and server. Only where things are written changes.

## One home for what two sides need: `site/src/shared/`
- `blood_numbers.ts`: numbers and key bits of the Blood code. Same names as in Blood, `same_numbers.test.ts` compares every one, also those Blood adds up.
- `party_protocol.ts`: messages, close codes and times of browser and party server.
- `game_exports.ts`: what `surface.wasm` exports, and the buffer sizes.
- `avatars.ts`: the heroes. `sound_settings.ts`: the volumes in the browser.
- What only one file needs stays in that file. One giant file for all constants would be a new big file.

## Removed
- The walking test page of 017 (`room_test.html`, its code, its server part and its tests). Step 020 replaced it.
- Drawing code nothing called (`drawQuads2d`, `partitionQuads`, `hasOverlayQuads`) and unused constants.

## Split
- `window.ts` -> `window/`, `save/sync_runner.ts` -> `save_queue.ts`, `rooms/party_game.ts` and `rooms/lobby.ts` -> one file for each job, `about.tsx` -> `components/about/`, long tests by topic.

## Left on purpose
- `host/semantics.ts` and `host/start.ts` are a bit over 500 lines: they come from Blood's own web host, and close to it they are easier to update.
- Room drawings in `map/deep_caves.blood` look alike because the rooms do.
- Two button looks in `screens/theme.blood` share lines. Changing them would change `surface.wasm`.

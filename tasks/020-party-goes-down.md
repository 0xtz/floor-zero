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

## What was built (2026-12-31)
- `game/party.blood`: `write_home_save` (called by `read_surface_party_save` so it returns a 53-word home save without changing the running party), `apply_party` / `read_surface_party_apply`, `read_surface_party_walk` (local wall/speed prediction), and `read_surface_party_leave`
- `site/src/lib/save-hero.ts` & `site/src/routes/api/stats.ts`: shared `write_hero` + `hero_save_history` transaction and in-party account lock (`POST /api/stats` answers `409` while in a party)
- `site/src/rooms/party_game.ts`: runs the Blood `Party` at 20 Hz, validates and rate-limits `MSG_PARTY_KEYS` (12 B, taps accumulated once per step), broadcasts per-player `MSG_PARTY_STATE` (no other player's save), saves to Postgres on every new floor, going home, death, leave/disconnect, and SIGTERM (`stop_and_save`), and retries failed writes with backoff without unlocking/losing the hero
- `site/src/rooms/lobby.ts` & `site/server.ts`: sends `version: PARTY_VERSION` in `hello`, starts `PartyGame` after the countdown with each player's DB save & avatar look, and calls `lobby.stop_and_save()` on shutdown
- `game/web/party.js`, `map.js`, `window.js`, `sync_choice.js`, `account.js`, `party.css`: version check ("Please reload"), live dungeon rendering in `map.js` from server state, local hero prediction (`< 4 px` nothing, `4..60 px` slide in 100 ms, `> 60 px` snap), others & monsters drawn 100 ms late, friend name tags in their hero color (mine never shown), sounds from `find_sounds`, browser saves paused while playing (`pauseSaves`), and `reloadFromAccount` via `boot` on exit

## Measured (2026-12-31)
- Replay vs pre-020 `surface.wasm`: equal (40 runs of 20,000 steps = 800,000 ticks in 3 s)
- Blood tests (`blood --db db test preview`): 161/161 passed
- Web tests: `account.test.mjs`, `helper.test.mjs` (2,000 walks of 60 s), `party.test.mjs` (4.1 µs mean step), `sound.test.mjs` all passed
- Site tests (`bun run test`): 54/54 passed across 5 files; `bun run build` and `bun run typecheck` passed
- 30-minute fake-clock party (36,000 steps of 50 ms, 2 players): JS heap delta `-3.48 MB` to `3.81 MB` (GC-bounded, ~7–10 MB steady state) in ~155–186 ms
- Real two-browser E2E (two headless Chrome profiles, throwaway Postgres in Docker, normal & 100 ms extra lag): both entered floor 1, saw each other's name in hero color (not their own) and the same monsters, second-tab `POST /api/stats` returned `409` during the trip and `200` after leaving; `hero_stats` and `hero_save_history` updated in Postgres. Screenshots: `/tmp/fz-020-alice.png`, `/tmp/fz-020-bob.png`, `/tmp/fz-020-lag100-alice.png`, `/tmp/fz-020-lag100-bob.png`
- Bug caught & fixed during real Chrome test: `dialog.close()` fires `'close'` asynchronously, so checking `is_playing` instead of a synchronous flag keeps the WebSocket open when transitioning from the room lobby into the live dungeon

## Changed when the parent checked it (2026-12-31)
- Saving: the hero is loaded at the start and not when joining, who is home already is not saved again, a failed start or a crash unlocks everybody, stopping waits for writes on their way, a second tab with an older hero is refused (`based_on`), the browser waits until the server has saved
- The hero picked in a room no longer changes the account's hero
- Playing: short key presses count, walking with lag is not pulled back, names stay with the right friend, windows closed with the mouse stay closed, the Room bar no longer covers the Stats button, the number of kills is the real one (it was guessed)
- Checked: 161 Blood tests, 63 server tests, 4 web tests, playing alone equal in 800,000 steps. Two Chromes with a throwaway database, without lag and with 100 ms: kills, a stone, floor 2, home with a scroll, a closed tab, a second tab
- Not checked: how it feels for two real people, and a long trip in real time (30 minutes only with a fake clock)

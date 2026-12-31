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

## Plan (2026-12-31)
1. **Blood (`game/party.blood`):**
   - Solo stays identical (checked with `replay.test.mjs` against `/tmp/fz022-before.wasm`).
   - Add `is_lost: [bool; 4]` on `Party` (no new per-trip field in `Model`), and export `read_surface_party_lost(handle, who, is_lost)`.
   - Add `PARTY_LOST_AT = 61` bitmask and bump `PARTY_HEADER` `61 -> 62` in `party.blood`, `game/web/party.js`, `game/web/party.test.mjs`, `site/src/rooms/party_game.ts`, and `docs/blood-ui.md`.
   - `lost_turn`: reuse `follow`, `helper_place`, `find_prey`, `go_to`, `is_in_swing`, `swing`, `can_walk_to`, `pass_time`, and `stop_following` so a lost hero stays near the nearest standing connected friend, hits back with `HELPER_HIT_MS`, and never uses potions, scrolls, skills, golden keys, or the south exit. Can fall, be revived, or die normally.
   - Blood tests: lost hero follows & hits back, uses no potions/scrolls/exit, falls & dies normally while lost, reconnect clears `is_lost`.
2. **Database & saving (`site/db/schema.sql`, `site/src/lib/save-hero.ts`, `site/src/routes/api/stats.ts`):**
   - Add `ALTER TABLE hero_stats ADD COLUMN IF NOT EXISTS in_party_since TIMESTAMPTZ;` to `site/db/schema.sql` (idempotent, nullable).
   - Detect missing column (`42703` `undefined_column`) and fall back cleanly to the in-memory lock without breaking reads/writes; re-check after 60 s so adding the column live works without restart.
   - On party start: wait up to 15 s if another server holds a fresh (`< 15 s`) `in_party_since` lock, then set `in_party_since = NOW()`. Heartbeat `in_party_since = NOW()` every 5 s while playing so long trips stay locked during rolling deploys; if a server dies with `kill -9`, heartbeats stop and the lock expires automatically 15 s after the last heartbeat.
   - On final save (`write_hero(..., clear_party_lock = true)`): atomically clear `in_party_since = NULL` in the same transaction as `save_words`. On failed start/unlock: clear `in_party_since = NULL`.
   - `GET /api/stats` reports `in_party` from memory OR fresh DB lock; `POST /api/stats` returns `409` while memory-locked or DB lock is fresh (`< 15 s`).
3. **Server (`site/src/rooms/party_game.ts`, `site/src/rooms/lobby.ts`, `site/server.ts`):**
   - Track `is_lost`, `lost_since_ms`, `last_msg_ms` per player. Silence for `5 s` (`LOST_AFTER_MS`) or socket close marks the player lost (closes stale socket) and calls `read_surface_party_lost(handle, who, true)`.
   - After `60 s` lost (`LOST_HOME_MS`), `send_home(player)` runs, saves once (`is_final = true`), unlocks, and finishes the room when `in_dungeon_count` (`!is_done`, including lost players) hits 0.
   - Pressing "Leave" sends JSON `{ t: 'leave' }`, which calls `leave_player` -> `send_home` immediately (not a lost connection).
   - Mid-trip rejoin via `{ t: 'join', code }` checks `room.game.has_account(account.id)` strictly from the verified session. Anyone else gets `{ t: 'no', why: 'full' }`. Same account attaches newest socket, closes older socket with `CLOSE_OTHER_TAB` (4000) without ping-pong, keeps original seat/names via saved `all_seats`, clears `is_lost`, and sends live `MSG_PARTY_STATE`.
   - On SIGTERM: refuse new `/ws/party` upgrades and room joins immediately, `stop_and_save()` saves all active heroes (with a deadline well under 10 s so slow DB retries cannot overrun), sends `{ t: 'done', why: 'updated' }`, and closes with `CLOSE_STOPPING` (1001, `'The game was updated'`).
   - Tests for every "Done when" line: gone 10 s, gone 70 s, all gone, gone and dead, two tabs, reload/rejoin security, Leave vs lost, SIGTERM update (including slow DB), crash expiry + missing column.
4. **Browser (`game/web/party.js`, `game/web/map.js`, `game/web/window.js`, `game/web/sync_choice.js`, `game/web/account.js`, `game/web/party.css`, `game/web/style.css`):**
   - Keepalive `MSG_PARTY_KEYS` every 1 s while playing so standing still never triggers the 5 s lost timeout.
   - Click "Leave" sends `{ t: 'leave' }` before closing.
   - Lost connection retry banner: backoff 1, 2, 4, then every 5 s, showing next retry countdown and seconds left of the 60 s window; toast `"<name> lost the connection"` / `"<name> is back"`.
   - Stop auto-retry permanently on `4000` (other tab), `1001` (updated), `1002` (bad message), `4001` (idle). Keep `inParty = true` on `4000` with a clear message so the old tab never plays or saves.
   - Remember active room in `?room=CODE` + `sessionStorage`. On reload during a trip: freeze local hero & block saves from frame 1 (`on_rejoin_start`), skip `save()/sendLastSave()` while rejoining/in_party, auto-rejoin via `/ws/party`; once 60 s are over or room is gone, clear room and load the finished hero from `/api/stats`.
   - Show lost friends cleanly over their head (`.map_name.is_lost`) and in `.map_faces` (`.map_face.is_lost`). Minimal edit in `map.js` (`draw_helper` only).
5. **Verify & document:**
   - Update `docs/blood-ui.md`, `docs/online.md` (manual owner steps: `in_party_since` column and Railway shutdown wait >= 10 s), and `tasks/022-lost-connection.md`.
   - Run Blood tests, web tests, solo replay, `site/` build/typecheck/tests, and real two-Chrome E2E against a throwaway Postgres in Docker (10 s cut, reload in fight, >60 s gone, SIGTERM, `kill -9` on floor 2+ + restart, second tab, missing column).

## What was built (2026-12-31)
- `game/party.blood`:
  - Added `is_lost: [bool; 4]` on `Party` (no new per-trip field in `Model`), `PARTY_LOST_AT = 61`, bumped `PARTY_HEADER` `61 -> 62`, and exported `read_surface_party_lost(handle, who, is_lost)`.
  - `lost_turn` reuses existing helper code (`follow`, `helper_place`, `find_prey`, `go_to`, `is_in_swing`, `swing`, `can_walk_to`, `pass_time`, `stop_following`) so a lost hero stays near the nearest standing connected friend, hits back with `HELPER_HIT_MS`, and never uses potions, scrolls, skills, golden keys, or the south exit. Can fall, be revived, and die normally.
  - Added 2 Blood tests covering lost movement/fighting/no-potions/no-exit/reconnect and dying normally while lost.
- `site/db/schema.sql`, `site/src/lib/save-hero.ts`, `site/src/routes/api/stats.ts`:
  - Added nullable idempotent `ALTER TABLE hero_stats ADD COLUMN IF NOT EXISTS in_party_since TIMESTAMPTZ;` to `schema.sql`.
  - Server detects missing column (`42703` `undefined_column`), logs once, falls back cleanly to the in-memory lock, and re-checks after 60 s so adding the column live needs no restart.
  - Heartbeat refreshes `in_party_since = NOW()` every 5 s while a party runs. `start_party` waits up to 15 s for any fresh (`< 15 s`) lock from an old server to clear. Final saves (`write_hero(..., { clear_party_lock: true })`) clear `in_party_since = NULL` atomically with `save_words`; mid-trip floor saves refresh `in_party_since = NOW()`.
  - **How a crashed server's lock ends:** after `kill -9`, heartbeats stop immediately; `15 s` after the last heartbeat, `in_party_since <= NOW() - INTERVAL '15 seconds'` expires so `GET /api/stats` reports `in_party: false`, `POST /api/stats` accepts saves (clearing the stale column), and new parties proceed without locking anyone out.
- `site/src/rooms/party_game.ts`, `site/src/rooms/lobby.ts`, `site/server.ts`:
  - Tracks `is_lost`, `lost_since_ms`, `last_msg_ms` per player. 5 s without a valid message (closes stale socket with `4002`) or socket close marks the hero lost for 60 s; after 60 s sends them home with their trip, saves once (`is_final = true`), unlocks, and deletes the room once nobody remains in the dungeon (`active_count` includes lost heroes).
  - Explicit Leave sends `{ t: 'leave' }` and goes home immediately (not a lost connection).
  - Mid-trip rejoin via `{ t: 'join', code }` checks `room.game.has_account(account.id)` strictly from the server-verified session. Strangers get `{ t: 'no', why: 'full' }`. A second tab of the same account takes over the hero, closes the older tab with `CLOSE_OTHER_TAB` (4000) without leaving/saving, keeps original seats via `get_seats()`, clears `is_lost`, and sends live state immediately.
  - On SIGTERM: refuses new `/ws/party` upgrades (`503`) and room messages immediately; `stop_and_save()` sends all active heroes home, saves all with a `STOP_MAX_MS = 7_500` deadline (well under `SHUTDOWN_TIMEOUT_MS = 9_000`) even when DB writes are slow/retrying, sends `{ t: 'done', why: 'updated' }`, and closes with `CLOSE_STOPPING` (1001).
- `game/web/party.js`, `map.js`, `window.js`, `sync_choice.js`, `account.js`, `party.css`, `style.css`:
  - Bumped `PARTY_HEADER = 62`, added `PARTY_LOST_AT = 61`, 1 s steady-state keepalive, `{ t: 'leave' }` on Leave click.
  - Reconnect backoff `1, 2, 4, then 5 s` up to 60 s with `.party_lost_banner` showing retry countdown and time left; `.party_toast` announces `"<name> lost the connection"`, `"<name> is back"`, and `"<name> went home"`.
  - Lost friends show dashed `Alice · lost` over their head (`.map_name.is_lost`) and dashed `LOST` badge on their face (`.map_face.is_lost`). `map.js` edit limited to `draw_helper`.
  - Stops retrying permanently on `4000` (other tab), `1001` (updated), `1002` (bad message), `4001` (idle); older tab shows `Opened in another tab` and stays locked (`inParty = true`) with no ping-pong.
  - Reloading during a trip freezes local play and saves from frame 1 (`on_rejoin_start`, `sessionStorage` + `?room=CODE`), skips `save()/sendLastSave()`, and rejoins automatically; after 60 s loads the finished hero from `/api/stats`.
  - `sync_choice.js` marks `signed_in = true`, `state = 'in_party'`, and restores `avatar_id` when `/api/stats` returns `in_party: true` (bugs caught during two-Chrome E2E).
- `docs/blood-ui.md` & `docs/online.md`: updated `PARTY_HEADER = 62`, `read_surface_party_lost`, wire format, and manual owner steps (adding `in_party_since` and setting Railway shutdown wait >= 10 s).

## Measured (2026-12-31)
- Solo replay vs `/tmp/fz022-before.wasm`: **equal**, 40 runs of 20,000 steps (800,000 ticks) in 6 s.
- Blood tests (`blood --db db test preview` in `/tmp/fz022/blood-src/.blood/ui-preview`): **178/178 passed**.
- Web tests: `account.test.mjs`, `helper.test.mjs` (2,000 walks of 60 s), `party.test.mjs` (36,000 steps, mean 12.7 us while `site/` ran beside it), `sound.test.mjs` all passed.
- `site/`: `bun install --frozen-lockfile`, `bun run build`, `bun run typecheck`, `bun run test` (**73/73 passed** across 5 files; 30 m fake-clock party heap delta `-0.31 MB` to `+2.80 MB`).
- Unit tests cover every "Done when" line: gone 10 s (silent 5 s + reconnect), gone 70 s (home at 60 s), all gone (room deleted at 60 s), gone and dead (normal death, `trip_xp = 0`), two tabs (4000, stranger refused), Leave vs lost, SIGTERM update with slow/failing DB (542 ms), and rolling-deploy/server stop checks.
- Real two-Chrome E2E (`/tmp/fz022-measure/e2e.mjs`, 1280×800, throwaway Postgres `fz022-pg`):
  1. Connection cut for 10 s in a fight and back: Bob saw `Alice · lost` + `LOST` face badge + toast, Alice saw `Connection lost / Trying again in 1s · 60s left`, `POST /api/stats` stayed `409` while lost, reconnected cleanly at 10 s with XP kept.
  2. Reload in a fight and back: `statsPosts = 0`, rejoined live dungeon automatically.
  3. Second tab of same account: newer tab played, older tab locked on `Opened in another tab` with zero retries over 6 s.
  4. SIGTERM while both play: exited `0` in `28–37 ms`, both saw `The game was updated...`, both rows in DB had `in_party_since = NULL` and `save_words[5] = 1`, both finished loading after server restart.
  5. `kill -9` on floor 2 and restart: DB kept floor 2 `save_words` + `in_party_since`; fresh server reported `in_party: true` and `409` initially; lock expired within 15 s and both saved (`200`, `in_party_since = NULL`).
  6. Gone >60 s: Alice sent home with trip XP (`91`) and 5 stones, DB unlocked (`in_party_since = NULL`, `save_words[5] = 1`), Bob no longer saw Alice.
  7. Column missing (`ALTER TABLE hero_stats DROP COLUMN in_party_since`): server logged warning once, started party, saved both on Leave, `GET /api/stats` returned `in_party: false`, `POST /api/stats` returned `200` (`gold = 123`).
- Screenshots inspected in `/tmp/fz022-measure/`: `01-bob-sees-lost.png` .. `10-alice-after-60s.png`.

## Not reached / open
- On the E2E run, two bugs were spotted in the screenshots and fixed right after (`09-bob-after-alice-60s.png` showed `"Alice is back"` when Alice went home at 60 s instead of `"Alice went home"`, and `04-alice-reloaded-back.png` / `06-alice-new-tab.png` briefly showed Explorer's look/skills before `in_party` profile update). Fixed in `party.js` and `sync_choice.js` and re-verified with unit tests & build, though the 2-minute E2E was not re-run a final time for those two lines.
- Real human wifi-off test on two physical laptops and a live Railway rolling deploy have not been run yet (needs the owner steps in `docs/online.md`).
- Notice in `04-alice-reloaded-back.png`: if Alice switched her hero look *just* for the room (different from her account avatar), reloading restores her account avatar briefly for the HUD icon/skills until the server sends room state.
- Pre-existing UI quirks visible in screenshots (unchanged): `STATS +10` / `+20` clips on the right inside Blood's button, and `04-alice-reloaded-back.png` caught the loader fade-out mid-transition.

## Changed when the parent checked it
- "Still there" is now the answer to the server's ping (every 2 s), not a key message from the drawing loop: a hidden tab draws nothing and would have been lost every 5 s.
- The browser also notices by itself when nothing came for 5 s (wifi that is off closes nothing).
- The windows "Saving your hero", "Rejoining your room" and the new "Your hero is still in the dungeon with friends" have no button: closing them left a hero who cannot move and no word why.
- An old socket that closes late does not take away the place of the new one.
- `PARTY_VERSION` 3.
- Checked: 178 Blood, 74 server, 4 web, solo replay equal, the whole two-Chrome run again, and one for a hidden tab, a server that hangs and a second tab without the room.
- Still to do by hand: the column on the real database (docs/online.md), wifi off on two laptops.

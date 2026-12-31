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

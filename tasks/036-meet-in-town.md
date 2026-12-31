# 036 - Meet in town

## Goal
Friends who make or join a room stand together in the town first, see each other walk around smoothly, can still heal and use the Guild, and go into the dungeon together when everybody presses X at the gate.

## Rules
- Making a room or joining with a code closes the window and leaves the hero standing in town.
- Friends in the same room appear in town with their hero picture, name in hero color, and smooth walking animation (120 ms late between two snapshots).
- A small bar shows the room code (with Copy link), who is in the room, their status (Ready, in the Guild, in dungeon), a countdown when all are ready, Watch when friends are still down there, and Leave. It does not cover the map or the hotbar.
- Everybody can still do everything in town: heal at the fire, enter the Guild, shop, hire, sell.
- A friend in the Guild is not drawn in town, and their row says "in the Guild". Inside the Guild, friends are not drawn.
- Ready = standing at the dungeon gate and pressing X (or tapping the prompt). Pressing X again, or walking away from the gate, takes it back. Walking into the gate in a room does not enter the dungeon alone.
- Before sending `ready: true`, the browser flushes its latest save to the account and waits for confirmation.
- The hero lock (`in_party_since`) begins only when the trip starts, never when joining or standing in town.
- When all players (at least 2) are ready, the existing 3-second countdown runs, then the server loads fresh heroes from the database and starts the trip as today.
- After a trip ends, everyone stays in the same room in town with `is_ready = false` and can go down again.
- A player who dies or goes home early stands in town and can toggle watching the remaining friends from the same bar.
- Playing alone (no room) is unchanged: walking into the gate enters alone.
- Town positions are pictures only: nothing in the rules, saves, or rewards ever depends on them.
- No second copy of rules, no new database column, no new save words, no new dependency, no new pictures, no chat.
- `PARTY_VERSION` moves from 4 to 5 so old tabs show "Please reload".

## Files
- `site/src/shared/blood_numbers.ts` — `TOWN_WIDTH_PX`, `TOWN_HEIGHT_PX` (80 × 24, 56 × 24)
- `site/src/shared/party_protocol.ts` — bump `PARTY_VERSION` to 5, add `MSG_TOWN_POS`, `TOWN_POS_BYTES`, `TOWN_POS_*` flags, `encode_town_pos`, and optional `is_in_guild` / `is_in_trip` on `Seat`
- `site/src/rooms/party_wire.ts` — `decode_town_pos` validation (length, bounds, flags, reserved bytes)
- `site/src/rooms/party_room.ts` — per-member `town_pos`, `is_in_guild`, rate window, and `show_room` optional fields
- `site/src/rooms/party_game.ts` — `is_player_active(account_id)` helper, keep socket in room on early return/death
- `site/src/rooms/start_party.ts` — keep members in the same room on `on_empty`, reset `is_ready`, clear `room.helpers`, broadcast room
- `site/src/rooms/lobby.ts` — validate/rate-limit/relay `MSG_TOWN_POS` within the same room only, send existing positions to newcomers, update `show_room` when `is_in_guild` changes
- `game/web/src/party/state.ts` — town room state (`town_friends`, `can_watch`, `is_reloading`)
- `game/web/src/party/town.ts` — new file: throttled sender (<=10 Hz, only on change), snapshot history, 120 ms late smooth interpolation, friend list/names for town
- `game/web/src/party/banners.ts` — compact town/party bar (code, copy link, members + status, countdown, Watch/Town toggle, Leave)
- `game/web/src/party/room.ts` — close dialog into town when `is_playing === false`, handle return to town and second trip
- `game/web/src/party/connection.ts` — handle `done` returning to town in same room, flush save before `ready: true`, Leave button for both town and dungeon
- `game/web/src/party/create_party.ts` — gate prompt (`X Ready` / `X Not ready`), block solo entry when in room, auto un-ready when walking away
- `game/web/src/party/gate.ts` — handle X/tap at gate to toggle ready while in room
- `game/web/src/window/map_game.ts` — append town friends to `tick` state when in a town room and not in the Guild
- `game/web/src/map/people.ts` / `game/web/src/map/types.ts` — hide tiny HP bar over friends in town (`hide_hp`)
- `game/web/src/window.ts` — clear `in_party` cleanly when returning to town room or entering town on rejoin
- `game/web/styles/party_bars.css` — styling for the compact room bar with members
- Tests: `site/src/rooms/lobby_town.test.ts` (new), `game/web/src/party/town.test.ts` (new)
- Docs: `docs/outline.md`, `docs/online.md` (if needed), `site/src/components/about/friends.tsx`

## Risks
- **Shopping before trip starts:** if a player buys gear in the Guild and presses X at the gate right away, the debounced save may not have reached the database yet. Fix: always flush `net.save()` and await `net.account.sendLastSave()` before sending `{ t: 'ready', on: true }`, and keep `in_party_since` unset until `start_party` runs.
- **Solo gate entry while in a room:** walking straight north into the gate could trigger Blood's `enter_dungeon`. Fix: block `dy < 0` in `at_gate` just before `DOOR_REACH` when in a room and not playing.
- **Two trips in a row:** lingering `is_ready`, `room.helpers`, `in_party`, or `rejoin_code` flags could block or double-charge trip 2. Fix: reset `is_ready = false`, clear `room.helpers = []`, clear `can_watch` / `is_watching` when `room.game` ends, and reload hero from account after each trip before unlocking movement.
- **Conflict with step 035:** keep changes in `site/src/rooms/` minimal and focused on town meeting only.

## Plan
1. Update `site/src/shared/blood_numbers.ts` and `site/src/shared/party_protocol.ts` (`PARTY_VERSION = 5`, `MSG_TOWN_POS`).
2. Add `decode_town_pos` in `site/src/rooms/party_wire.ts`, town state on `party_room.ts`, `is_player_active` on `party_game.ts`, room-reuse on `start_party.ts`, and relay/rate-limit in `lobby.ts`.
3. Add `game/web/src/party/town.ts` and wire town meeting into `state.ts`, `room.ts`, `connection.ts`, `create_party.ts`, `gate.ts`, `banners.ts`, `map_game.ts`, `people.ts`, `types.ts`, `window.ts`, and `party_bars.css`.
4. Add focused server and game tests: bounds/validation/room isolation, ready/un-ready, join/leave/rejoin in town, shopping before trip counts once with lock starting at trip start, and two trips in a row in the same room.
5. Run `bun install --cwd site --frozen-lockfile`, `build`, `typecheck`, `test`, `test:game`, and `docker build -f Dockerfile.rooms .`.
6. Run headless Chrome E2E with 3 browsers (make room, 2 join, walk in town, 1 buys gear, all ready, trip, home, second trip) + solo check, save screenshots to `/tmp/fz036/`.
7. Update `docs/outline.md`, `docs/online.md` (if needed), and `site/src/components/about/friends.tsx`, then commit on branch.

## Done when
- `bun install --cwd site --frozen-lockfile`, `bun run --cwd site build`, `typecheck`, `test`, and `test:game` pass with the new tests.
- `docker build -f Dockerfile.rooms .` succeeds.
- Headless Chrome 3-browser test and solo test succeed with screenshots in `/tmp/fz036/`.
- Docs and About page reflect how meeting in town works now.
- Changes committed cleanly on branch (not pushed, not merged).

## What was built
- Shared protocol (`site/src/shared/blood_numbers.ts`, `site/src/shared/party_protocol.ts`): bumped `PARTY_VERSION` to `5`, added `TOWN_COLS`/`TOWN_ROWS`, `MSG_TOWN_POS`, `TOWN_POS_BYTES`, `TOWN_POS_*` flags, `encode_town_pos`, and optional `is_in_guild` / `is_in_trip` on `Seat`.
- Party server (`site/src/rooms/party_wire.ts`, `party_room.ts`, `party_game.ts`, `start_party.ts`, `lobby.ts`): added `decode_town_pos` validation (size, bounds, flags, reserved bytes, rate limit 15/s), room-scoped relay of `MSG_TOWN_POS`, initial town positions sent to newcomers, `is_in_guild` room updates only on change, `is_player_active`, `on_player_done` room bar refresh on early exit/death, and keeping members in the same room with `is_ready = false` / `helpers = []` after a trip ends.
- Browser (`game/web/src/party/town.ts`, `state.ts`, `banners.ts`, `room.ts`, `connection.ts`, `create_party.ts`, `gate.ts`, `window/map_game.ts`, `map/draw.ts`, `map/people.ts`, `map/types.ts`, `window.ts`, `styles/party_bars.css`): closing the room window leaves heroes standing in town; friends are drawn 120 ms late with smooth walking and hero-colored names (no HP bar in town); friends in the Guild are hidden in town and marked `"in the Guild"` on the bar; standing at the gate shows `[X] READY` and blocks walking into solo entry while in a room; pressing X toggles ready (flushing `sendLastSave()` before sending `ready: true`); walking away or entering the Guild takes ready back; compact top-right room bar shows code (click to copy), member statuses, countdown, Watch/Town toggle, and Leave.
- Docs & About page: updated `docs/outline.md` and `site/src/components/about/friends.tsx`.
- Tests: added `site/src/rooms/lobby_town.test.ts` and `game/web/src/party/town.test.ts` and registered both in `site/package.json`.

## Measured
- `bun install --cwd site --frozen-lockfile`, `bun run --cwd site build`, `bun run --cwd site typecheck`: passed.
- `bun run --cwd site test`: 83 pass, 0 fail (including 5 new tests in `lobby_town.test.ts`).
- `bun run --cwd site test:game`: passed (including `town.test.ts` and `same_numbers.test.ts`).
- `docker build -f Dockerfile.rooms .`: succeeded (1.4 s).
- Headless Chrome E2E (throwaway Postgres `fz036-pg` on `127.0.0.1:55436`, removed afterwards; server on `127.0.0.1:8126`): solo guest enters floor 1 alone; 3 browsers create/join room in town, walk smoothly and see each other's names; Alice enters Guild Hall and Bob sees `"in the Guild"` with Alice hidden from town; DB lock `in_party_since` stays 0 in town and becomes 3/2 only when a trip starts; early exit returns Alice to town while Bob stays in dungeon; all returning brings everyone back into the same room (`PBRGP`, locks = 0) and trip 2 starts cleanly. Screenshots saved in `/tmp/fz036/`.
- Open points: the room bar in the top-right corner slightly overlaps the leftmost Guild helper's `RANK E` label inside the Guild Hall (`04-alice-in-guild.png`); pre-existing `localStorage` vs direct `/api/stats` conflict was noted during the first E2E script run (normal in-game Guild shopping updates both together).

# 023 - Hired helpers in a party

## Goal
Empty places in the room can be filled with helpers.

## Rules
- In the room every player may put their own Guild offers into an empty place, and pays for it. The card shows who paid
- Never more than 3 fighters. When a friend joins and it is full, the helper hired last makes room, and the gold goes back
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

## Plan (2026-12-31)
1. **Blood (`game/content.blood`, `game/dungeon.blood`, `game/floor_zero_ui.blood`, `game/party.blood`):**
   - Solo stays identical (checked with `replay.test.mjs` against `/tmp/fz023-before.wasm`).
   - Add `PARTY_HELPER_HP_PCT: u32 = 30u32` in `content.blood` and `is_party: bool = false` on `Dungeon` so `scaled_max_hp` adds `+30%` per active helper in a party only (`0%` in solo).
   - Add `owner: u64 = 0u64` on `Fighter` (never read solo).
   - In `dungeon.blood`: add `move_party_helpers(mut d, room, floor, steps, ms, is_led) -> Kills` reusing `helper_acts` (with optional `use_lead: bool = false, led: bool = false`) and `follow`, so each helper follows its own payer, "follow my lead" uses `Party.real_lead_ms` (from connected real players only, never lost computer-played heroes), and healers heal any standing fighter below 70% HP.
   - In `floor_zero_ui.blood`: in `reset_town_spawn`, skip `end_hunt` when `s.is_in_party` so a leaving player never deletes other players' helpers; in `helper_share`, skip `is_gone` helpers so gone helpers stop taking XP while solo stays identical.
   - In `party.blood`:
     - Enforce `MAX_PARTY_FIGHTERS = 3u64` in `party_hire` (keeping `MOST_FIGHTERS = 4u64` for existing 4-bot tests).
     - Add stateless `@export("read_surface_party_offers")` reading the save, preparing town state (`go_town`, refunding unworked town helpers, keeping offers if town-hired, running `make_offers` otherwise), and returning `[gold, offer_num, text_len, hero_level, (look, role, rank, work_level, price) * 3]` plus `look_name\trole_name\trank_name\n` lines so TypeScript never recomputes offers or prices.
     - Add `@export("read_surface_party_hire")` checking `!is_started`, valid `who`/`plate`, room `< 3`, no duplicate plate, matching `want_offer`, and sufficient gold; deducting gold and pushing the helper with `owner = who`.
     - Track `real_lead_ms` (updated only by connected players' hits in `take_turn` and `move_props`) and `had_town_hired: [bool; 4]`.
     - Call `move_party_helpers`, apply `hits` to helpers, include helpers in `move_props` `attacks`, share helper/prop kill XP with all standing real players (no Power Strike credit, no helper XP), sync healer heals back to `p.players[j].hero_hp`, let scouts fetch stones for all standing players, and take `10%` XP per active helper in both `go_town` and `write_home_save`.
     - Dismiss a payer's helpers (`is_gone = true`) in `give_back` whenever the payer becomes `in_town` (scroll, exit door, death, 60 s lost timeout, explicit Leave); keep them while the payer is only lost or fallen.
     - Keep `PARTY_HEADER = 62` unchanged (helpers sit after real players in `fighters`, so `friend_names` and `overlays` stay aligned).
     - Add Blood tests covering every rule (offers export, hire/gold/cap/duplicate, payer leaving/dying/60 s lost vs only lost/fallen, `real_lead_ms` ignoring lost hero, helper does not revive/hold stairs/stop all-down, +30% party HP vs 0% solo, 10% XP share from everybody, healer heals all).
2. **Server (`site/src/rooms/party_game.ts`, `site/src/rooms/lobby.ts`):**
   - Bump `PARTY_VERSION` from `3` to `4` (JSON room messages changed).
   - Add `read_party_offers(module, save_words, avatar_id)` calling `read_surface_party_offers` directly.
   - Add strict client messages `{ t: 'helper_add', plate: 0 | 1 | 2 }` and `{ t: 'helper_remove', plate: 0 | 1 | 2 }` (extra keys or bad values close with `1002`).
   - In `lobby.ts`: compute `my_offers` per member from DB save (private to that socket only), allow placing/removing helpers before start with zero gold taken in the room, bump the last-hired helper when a real friend joins a full room, remove a member's helpers on leave/disconnect before start, update offers when changing hero look, keep `MIN_PLAYERS = 2`.
   - When countdown ends (`start_party`): load fresh saves, lock accounts, pass `helpers` to `PartyGame`, which calls `read_surface_party_hire` before the first step; if Blood refuses (e.g. not enough gold, changed offers, full), skip that helper and send `{ t: 'helper_skip', name, owner_name, why }`. If any helper was hired, queue an initial mid-trip save for the payers so the gold deduction survives a floor 1 crash.
   - Add tests for gold on start, leave before start, friend taking place, lost connection in room, insufficient gold at countdown end, failed start, and browser lying about offer/price.
3. **Browser (`game/web/party.js`, `game/web/party.css`):**
   - Bump `PARTY_VERSION = 4`.
   - In the room dialog, empty places show `"Hire a helper"` opening an inline, keyboard-usable picker with the player's own offers (picture, name, role, rank, work level, price, gold). Placed helper cards show who paid and a `"Remove"` button for the payer. Handle `helper_skip` and `notice` messages cleanly (no closing buttons on frozen-hero dialogs).
   - Keep `game/web/map.js` untouched (`draw_helper` already handles `friend_name = ''` and `overlay = null`).
4. **Verify & document:**
   - Update `docs/blood-ui.md` and `tasks/023-helpers-in-party.md`.
   - Run Blood tests, solo replay vs `/tmp/fz023-before.wasm`, web tests, `site/` build/typecheck/tests, bot balance checks (2 heroes + 1 helper vs 3 heroes; standing heroes + helpers never win), and real multi-Chrome E2E against throwaway Postgres `fz023-pg` with screenshots in `/tmp/fz023-measure/`.

## Done when
- Test: the gold is right for: start, leave before the start, a friend takes the place, lost connection in the room
- Bots: 2 heroes with 1 helper win at the same level as 3 heroes, within 1 level
- Bots: standing heroes with helpers never win

## What was built (2026-12-31)
- `game/content.blood`: added `PARTY_HELPER_HP_PCT: u32 = 30u32` (0% when playing alone).
- `game/dungeon.blood`: added `Fighter.owner: u64 = 0u64` and `Dungeon.is_party: bool = false`. `scaled_max_hp` adds `+30%` per active helper only when `d.is_party`. Added `move_party_helpers` reusing `helper_place`, `pass_time`, `helper_acts` (with optional `use_lead`/`led`), and `follow` so each helper follows the player who paid, fights only within 6 s of a hit by a connected real player, and heals any standing fighter below 70% HP. `enter_floor` skips healing `is_gone` helpers; `find_heal_target` skips `is_gone || is_fallen`.
- `game/floor_zero_ui.blood`: `reset_town_spawn` skips `end_hunt` when `s.is_in_party` so a leaving player never deletes other players' helpers. `helper_share` skips `is_gone` helpers so gone helpers stop taking XP (solo untouched).
- `game/party.blood`:
  - Added `MAX_PARTY_FIGHTERS = 3u64` (keeps `MOST_FIGHTERS = 4u64` for older 4-bot tests), `real_lead_ms`, and `had_town_hired`.
  - Added stateless `@export("read_surface_party_offers")` returning `[gold, offer_num, text_len, hero_level, (look, role, rank, work_level, price) * 3]` + `look_name\trole_name\trank_name\n` lines straight from the player's save (refunding unworked town-hired helpers, keeping offers if town-hired, rotating otherwise like entering the Guild).
  - Added `@export("read_surface_party_hire")` enforcing `!is_started`, max 3 fighters, no duplicate `(who, plate)`, matching `want_offer`, and sufficient gold deducted from the freshly loaded save.
  - `give_back` calls `dismiss_helpers_of(mut p, i)` whenever a payer becomes `in_town` (scroll, south door, death, 60 s lost timeout, explicit Leave); helpers stay while their payer is only lost or fallen.
  - `party_step` sets `p.dungeon.is_party = count >= 2`, tracks `real_lead_ms` from connected real players only (clearing `lead_ms` after `lost_turn` and skipping lost players in `move_props`), includes helpers in `move_props` `attacks`, shares helper/prop kill XP with all standing real players (no Power Strike, no helper XP), syncs healer heals back to `p.players[j].hero_hp`, lets scout helpers fetch stones for all standing players, and applies monster `hits` to active helpers. `write_home_save` takes `10%` trip XP per active helper from every standing player.
  - `PARTY_HEADER` stayed `62` (helpers follow all real players in `fighters`, so existing `friend_names` and `overlays` stay aligned).
  - Added 7 Blood tests covering offers export, hire rules/gold/cap, payer departure vs lost/fallen, `real_lead_ms` ignoring lost hero, non-interference (no revive, no stairs hold, no all-down stop, never watchable), `+30%` party HP vs `0%` solo + `10%` XP share from everybody, and healer healing any standing player.
- `site/src/rooms/party_game.ts`: bumped `PARTY_VERSION = 4`, added `read_party_offers` (cached Wasm instance per module, never recomputing offers/prices in TS), passed `helpers` into `PartyGame` calling `read_surface_party_hire` before step 0, recorded `skipped_helpers` (`gold` / `changed` / `full`), and queued an initial mid-trip save for payers so deducted gold survives a floor 1 crash.
- `site/src/rooms/lobby.ts`: bumped `PARTY_VERSION = 4`, added strict `helper_add` / `helper_remove` messages (plate integer `0..2`, no extra fields), kept `my_offers` private to each player's socket, enforced `MIN_PLAYERS = 2`, bumped the last-hired helper when a real friend joins a full room, removed a player's helpers on leave/disconnect before start, refreshed offers/placed helpers on hero look change, sent `notice` and `helper_skip` messages, and left gold untouched until countdown ends. Added tests in `lobby.test.ts` covering all required gold scenarios and lying browsers.
- `game/web/party.js` & `game/web/party.css`: bumped `PARTY_VERSION = 4`, added `"Hire a helper"` on empty room slots opening an inline keyboard-usable offer picker (`Esc` closes just the picker, `Gold` and `Cancel` aligned right, tightened spacing to fit cleanly inside 1280×800), displayed payer (`Paid by you` / `Paid by <name>`) and `"Remove"` for the payer, and showed `notice` / `helper_skip` toasts. Left `game/web/map.js` untouched.
- `docs/blood-ui.md`: documented `read_surface_party_offers`, `read_surface_party_hire`, `PARTY_VERSION = 4`, and the updated JSON room wire format.

## Measured (2026-12-31)
- Solo replay vs `/tmp/fz023-before.wasm` (`node game/web/replay.test.mjs /tmp/fz023-before.wasm`): **equal**, 40 runs of 20,000 steps (800,000 ticks) in 7 s.
- Blood tests (`blood --db db test preview` in `/tmp/fz023/blood-src/.blood/ui-preview`): **185/185 passed** (0 failed, 0 skipped, 0 refused).
- Web tests (`node --test game/web/{helper,account,sound,party}.test.mjs`): **4/4 passed** (2,000 walks of 60 s; 36,000 party steps mean `15.3 us`).
- `site/`: `bun install --frozen-lockfile`, `bun run build`, `bun run typecheck`, `bun run test`: **75/75 passed** across 5 files (30 m fake-clock party heap delta `+0.04 MB`).
- Bot balance (`node /tmp/fz023-measure/balance.mjs game/web/surface.wasm`):
  - **Floor 5 (Horn Brute, MID_GEAR + tools + jump, 20 seeds):** `3P` Lv2 `0/20`, **Lv3 `20/20` (15.0s)**; `2P+1Shield(S)` Lv3 `20/20` (16.7s); `2P+1Scout(S)` Lv3 `20/20` (16.0s); `2P+1Mage(S)` Lv3 `20/20` (15.3s); `2P+1Healer(S)` Lv3 `20/20` (15.7s). Rank D also `0/20` at Lv2, `20/20` at Lv3.
  - **Floor 10 (Deep Wraith, BEST_GEAR + tools + jump, 20 seeds):** `3P` Lv6 `0/20`, Lv7 `4/20`, **Lv8 `20/20` (26.2s)**; `2P+1Shield(S)` Lv7 `1/20`, Lv8 `20/20` (28.4s); `2P+1Scout(S)` Lv7 `0/20`, Lv8 `20/20` (32.4s); `2P+1Mage(S)` Lv7 `0/20`, Lv8 `20/20` (28.6s); `2P+1Healer(S)` Lv7 `0/20`, Lv8 `20/20` (37.4s). Rank D: Shield `17/20`, Scout/Mage/Healer `20/20` at Lv8 (`0/20` at Lv7).
  - **Standing heroes + 1 rank S helper (all 4 roles, floors 1/5/10, lv 0 & 8, 20 seeds each):** **0/20 wins in all 24 cases**.
- Multi-Chrome E2E (`/tmp/fz023-measure/e2e.mjs`, 1280×800, throwaway Postgres `fz023-pg` on `127.0.0.1:55423`, removed afterwards): Alice opened room & picker, hired `Iron Delver` (Shield, Rank D, Lv 2, 40 g), Bob saw `Paid by Alice`, Alice DB gold stayed `500` before start, Carol bumped helper automatically (gold still `500`), Carol left, Alice re-hired, both started, DB gold dropped to `460`, both rendered `map_helper` count = `2` (friend + helper, helper with no friend tag and no revive badge), Alice left while Bob stayed visible, Alice DB finished unlocked (`gold = 460`, `in_party_since = null`). Screenshots saved and inspected in `/tmp/fz023-measure/` (`01-room-offer-picker.png` .. `05-fight-bob.png`).

## Open / not re-run after last edit
- The last edit changed only `game/web/party.css` (right-aligning `Gold`/`Cancel` and tightening modal padding to fit 1280×800); `site/` build and the full multi-Chrome E2E were re-run after it, while Blood/web/site unit tests were not re-run since they do not load `party.css`.
- Pre-existing UI quirk visible in screenshots: `STATS +10` clips slightly on the right inside Blood's button when 10+ unspent points exist; 1–2 pre-existing 404 console errors appear on `/game/index.html`.
- Real human playtest with 2 friends and a helper in a room has not been run yet.
- Note: `PARTY_HEADER` stayed `62` (binary state layout unchanged); `PARTY_VERSION` moved `3 -> 4` for the new JSON room messages.

## Changed when the parent checked it
- The messages in the room ("Carol took Iron Delver's place") were drawn behind the open window. Now on top of it.
- Checked: 185 Blood tests (alone: next to other heavy work three old bot tests hit their 30 s limit), 75 server, 4 web, solo replay equal, bots, three Chromes with a throwaway database.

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

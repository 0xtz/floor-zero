# 021 - Party rules

## Goal
Playing together is fair, and nobody has to fight over anything.

## Rules, first numbers
- **XP:** every hero who is standing gets the full XP of every kill, wherever on the floor. The fight counts for Power Strike only for the one who
  made the last hit
- **Stones, crystals, fangs:** whoever touches one picks it up for all who are standing, each gets their own copy.
  Chest gold the same way. Gear from a chest goes to the one who used the key
- **Fallen friend:** at 0 HP you lie there for 20 seconds. A friend stands within 50 px for 3 seconds: you get up with 30% HP and 2 seconds of guard.
  Who hits does not help: it stops there and goes on after the swing. Being hit does not stop it, walking away starts it again. The second fall on a trip gives 15 seconds, all after that 10
- Time over: the normal death. You wake in town and lose this trip's XP and stones. You can watch from the room until the others are back
- All down at once: everybody dies at once
- **Pause:** none. Esc says so once. Rest on floor 6
- **Going down:** the stairs open for all when the floor is cleared, or when even the weakest of the party has cleared it before. Everybody standing
  must be within 150 px, or 10 seconds pass after the first one walked into the doorway. Then all go. Nobody goes down while a friend lies on the floor
- **Going home:** the south door and the scroll are for me alone, and I keep my trip. The others go on
- **Monsters:** done in 028, as the user asked: 1.8 times as hard for 2 heroes, 2.6 times for 3, bosses stay one. Do not change these numbers here
- The victory window does not stop the others

## Files
`game/party.blood`, `game/dungeon.blood`, `game/content.blood`, `game/floor_zero_ui.blood`, `game/web/map.js`, `game/web/style.css`

## Risks
- The XP for everybody makes a party level faster. That is wanted, but measure it: at most 1.5 times as fast as alone
- A strong friend can pull a new hero through. The stairs rule for the weakest slows that, and level 0 dies in one hit on floor 7
- Two fighters at a time can lift each other forever on a boss: the shorter times stop it

## Done when
- Test: every rule above, one test each
- Bots: 2 and 3 equal heroes win floors 5 and 10 at the same level as one hero alone, within 1 level
- Bots: XP per minute for each is between 1.0 and 1.5 times playing alone
- Two of us played from floor 1 to 5, and one was helped up

## Plan (2026-12-31)
1. **Blood rules (`game/party.blood`, `game/dungeon.blood`, `game/floor_zero_ui.blood`):**
   - Solo stays identical (verified with `replay.test.mjs` against `/tmp/fz021-before.wasm`).
   - Add `is_fallen: bool = false` on `Fighter` (never set solo) so `is_down(a)` ignores fallen party friends in monster targeting/cleave/spawns while keeping them visible (`is_gone` stays `false`) for reviving.
   - Add default `keep_trip: bool = false` on `take_hit` and `allow_pause: bool = true` on `use_windows`. Add `lose_trip` helper.
   - In `Party`: track `falls: [u32; 4]`, `revive_ms: [u32; 4]`, `stair_wait_ms: u32`, `said_no_pause: [bool; 4]`.
   - **Shared XP:** after `take_turn` and `move_props`, give full kill XP to every standing player; `fights_won` (Power Strike) only to the killer.
   - **Shared loot:** in `party_step`, touching a stone/crystal/fang gives a copy to every standing player. Opening a chest gives `gold` to every standing player; gear stays with the key user.
   - **Fallen friend:** 20 s / 15 s / 10 s on trip (`falls[i]` persists across floors). Standing friend within 50 px for 3 s revives at 30% HP + 2 s guard (multiple helpers don't double speed; hits don't reset; walking away resets; revive checked before timeout). Keep `trip_*` while fallen; wipe on timeout, all-down, disconnect, or `write_home_save`. If all remaining heroes are down (or last standing leaves while others lie there), all fallen die at once.
   - **No pause:** Esc closes open windows; with none open, does not pause and shows "No pause in a party · rest on floor 6" once per player.
   - **Stairs:** open for all when floor is cleared or `floor <= min(best_floor)` across non-home members. Never go down while any hero lies fallen (timer resets). Start 10 s timer when first standing hero is within 150 px; go down when all standing are within 150 px or 10 s pass. Going home (south door/scroll) stays individual and keeps trip.
   - **Header (`PARTY_HEADER = 61`):** add `PARTY_FALL_AT = 50` (4 × `[fall_left_ms, revive_part]`), `PARTY_STAIRS_WAIT_AT = 58`, `PARTY_STAIRS_MISS_AT = 59`, `PARTY_WATCH_AT = 60`. When a dead hero watches, `write_party` writes the dungeon view of the first non-home hero (`watch_who`) and keeps the watcher's own header. Override `out[PARTY_HEADER + 9]` with party stairs state.
   - Add one Blood test per rule plus edge cases (all three down, last standing leaves by scroll, leave while revived, two helping same friend, fall while helping, disconnect while fallen).
2. **Server (`site/src/rooms/party_game.ts`):**
   - Bump `PARTY_HEADER = 61`.
   - When a hero dies (`place === PLACE_HOME && was_down`) while others are still active: mark `is_done = true`, save once, unlock once saved, set `is_watching = true`, send `{ t: 'done', why: 'dead', watching: true }`, keep streaming dungeon state (ignoring keys) until they leave or the last active hero finishes, then send `{ t: 'done', why: 'dead' }`.
3. **Browser (`game/web/party.js`, `game/web/map.js`, `game/web/window.js`, `game/web/party.css`, `game/web/style.css`, `game/web/party.test.mjs`):**
   - Bump `PARTY_HEADER = 61` and parse fall/revive/stairs/watch header words.
   - Fallen friend on map: countdown pill + filling revive ring. Self fallen: centered banner with time left, "A friend can help you up", and filling revive bar while helped.
   - Stairs wait pill in world: who is missing + seconds left, or who must be helped up first.
   - Watching state: banner + "Watching · Room CODE" bar, no local prediction, uses `watch_who` for camera and friend names.
   - Disable browser focus pause (`is_away`/`is_paused`) while in a party. Keep `map.js` changes small and away from `draw_person` scale, `draw_mumble`, `draw_offer`, and `prompt`.
4. **Verify & document:**
   - Update `PARTY_HEADER` in `docs/blood-ui.md` and document the new rules.
   - Run Blood tests, web tests, replay vs `/tmp/fz021-before.wasm`, `site/` build/typecheck/tests, bot measurements (floors 5 & 10, XP/min for 1/2/3 equal heroes), and two-Chrome E2E with screenshots.

## What was built (2026-12-31)
- `game/dungeon.blood`: added `Fighter.is_fallen` (never set solo) so `is_down` ignores fallen party friends for monster targeting/cleave/spawns while keeping them visible for revives; reset in `enter_floor`; skipped in `spawn_anchor`.
- `game/floor_zero_ui.blood`: extracted `lose_trip`, added default `keep_trip: bool = false` on `take_hit` and `allow_pause: bool = true` on `use_windows`. Solo `tick` untouched.
- `game/party.blood`:
  - Full XP of every kill (`take_turn` and `move_props`) copied to every standing player; `fights_won` (Power Strike) only for the killer.
  - Stones, crystals, fangs and chest gold copied to every standing player; chest gear and key consumption stay with the key user.
  - Fallen friend timer `20 s / 15 s / 10 s` across a trip (`Party.falls`), revive in `3 s` within `50 px` at `30% HP` and `2 s` guard (multiple helpers don't double speed, hits don't reset, walking away resets, revive checked before timeout). `trip_*` kept while fallen and wiped on timeout, all-down, `write_home_save`, or `read_surface_party_leave`. All-down kills everyone immediately (including when the last standing hero leaves by scroll, exit, or disconnect while others lie fallen). Calls `tell_cleared` after `tick_fallen` so a timeout lowering `scaled_kills_needed` clears the floor once for remaining standing players.
  - Esc closes open windows; with none open, never pauses and shows `"No pause in a party · rest on floor 6"` once per player.
  - Party stairs open only when the floor is cleared or `floor <= min(best_floor)` across non-home heroes. Timer resets and stairs stay blocked while anyone lies fallen. Moves all down when all standing are within `150 px` or `10 s` after the first arrives. South door and scroll remain individual and keep trip.
  - `PARTY_HEADER` bumped `50 -> 61`: added `PARTY_FALL_AT = 50` (4 × `[fall_left_ms, revive_part]`), `PARTY_STAIRS_WAIT_AT = 58`, `PARTY_STAIRS_MISS_AT = 59`, `PARTY_WATCH_AT = 60`. `write_party` overrides `state[9]` with the party stairs rule and streams the first non-home hero's camera view to dead watchers.
- `site/src/rooms/party_game.ts` & `party_game.test.ts`: bumped `PARTY_HEADER = 61`. Dead players whose friends are still active are saved once, unlocked after saving, receive `{ t: 'done', why: 'dead', watching: true }`, keep receiving live dungeon state (valid key presses ignored without disconnecting), and receive final `{ t: 'done', why: 'dead' }` when the last friend finishes or leaves.
- `game/web/party.js`, `map.js`, `window.js`, `party.css`, `style.css`, `party.test.mjs`: bumped `PARTY_HEADER = 61` (and fixed `party.test.mjs` handle check `party > 0n` -> `party !== 0n` for signed Wasm `i64` BigInt). Added fallen countdown badge and green conic-gradient revive ring on map, self fallen banner at `top: 56px` with time left & filling revive bar, stairs wait pill naming missing friend(s) and seconds left (or fallen friend to help up), watching banner + `Watching · Room CODE` bar + `watch_hero` camera sprite fix, and disabled browser focus pause (`is_away`/`is_paused`) in parties. `map.js` changes kept away from `draw_person` scale, `draw_mumble`, `draw_offer`, and `prompt`.
- `docs/blood-ui.md`: updated `PARTY_HEADER = 61`, exports table, rules, and `done` message format.

## Measured (2026-12-31)
- Solo replay vs `/tmp/fz021-before.wasm` (`node game/web/replay.test.mjs /tmp/fz021-before.wasm`): **equal**, 40 runs of 20,000 steps (800,000 ticks) in 4 s.
- Blood tests (`blood --db db test preview` in `/tmp/fz021/blood-src/.blood/ui-preview`): **176/176 passed** in 23 s (including tests for every 021 rule and edge case).
- Web tests: `account.test.mjs`, `helper.test.mjs` (2,000 walks of 60 s), `sound.test.mjs`, `party.test.mjs` (**4.4 us mean**, 3.7 us median, 99.9% under 20.4 us, 36,000 steps) all passed.
- `site/`: `bun install --frozen-lockfile`, `bun run build`, `bun run typecheck`, `bun run test` (**64/64 passed** across 5 files; 30 m fake-clock party heap delta `+5.66 MB`).
- Bot balance (`node /tmp/fz021-measure/party_balance.mjs` and `/tmp/fz021-measure/f7_check.mjs`, 028 monster numbers unchanged):
  - **Floor 5 (Horn Brute, MID_GEAR + tools + jump, 20 seeds):**
    - 1P: Lv2 `0/20`, **Lv3 `20/20` (`14.8 s`)**, Lv4 `20/20` (`12.7 s`)
    - 2P: Lv2 `0/20`, **Lv3 `20/20` (`13.7 s`)**, Lv4 `20/20` (`11.4 s`) — same level as 1P
    - 3P: Lv1 `0/20`, **Lv2 `18/20` (`20.8 s`)**, Lv3 `20/20` (`15.0 s`) — within 1 level of 1P
  - **Floor 10 (Deep Wraith, BEST_GEAR + tools + jump, 20 seeds):**
    - 1P: Lv7 `0/20`, **Lv8 `9/20` (`27.1 s`)**, Lv9 `20/20` (`25.9 s`)
    - 2P: Lv6 `0/20`, **Lv7 `20/20` (`33.2 s`)**, Lv8 `20/20` (`27.3 s`) — within 1 level of 1P
    - 3P: **Lv6 `20/20` (`29.7 s`)**, Lv7 `3/20` (`27.1 s`), Lv8 `20/20` (`26.2 s`), Lv9 `20/20` (`25.2 s`) — see "Not reached" below
  - **XP/min per player (equal heroes, 12 seeds):**
    - F1 (Lv0, no jump/bombs): 1P `158`, 2P `200` (**1.26×**), 3P `237` (**1.50×**)
    - F3 (Lv2, no jump/bombs): 1P `384`, 2P `523` (**1.36×**), 3P `570` (**1.49×**)
    - F4 (Lv3, no jump/bombs): 1P `507`, 2P `620` (**1.22×**), 3P `715` (**1.41×**)
    - F7 (Lv5, MID_GEAR + tools + jump): 1P `1432`, 2P `1754` (**1.22×**), 3P `2207` (**1.54×**)
    - F7 (Lv6, BEST_GEAR + tools + jump): 1P `1482`, 2P `1931` (**1.30×**), 3P `2361` (**1.59×**)
    - F9 (Lv7, no jump/bombs): 1P `1825`, 2P `2243` (**1.23×**), 3P `2689` (**1.47×**)
- Real two-Chrome E2E (`/tmp/fz021-measure/e2e.mjs`, 1280×800, throwaway Postgres `fz021-pg`): all 5 scenarios passed (Esc no-pause, Alice falls -> Bob sees `20s` -> Bob revives with green ring & filling bar -> Alice revived, unhelped fall -> timeout -> `You died · Watching Bob` with Bob's sprite & DB `word5=1, trip_xp=0` & key press doesn't disconnect -> Bob scrolls home ending Alice's watching, stairs wait `Waiting for Alice · 10s`). Screenshots kept in `/tmp/fz021-measure/` (`01-alice-down.png` .. `06-bob-stairs-wait.png`).

## Not reached / open
- Floor 10 with 3 heroes was won at level 6, because the bots helped each other up while hitting. Fixed by the parent, see below
- **3P Floor 7 XP/min ratio:** `1.54×` (Lv5) and `1.59×` (Lv6), slightly above the `1.50×` target (F1/F3/F4/F9 are all within `1.22×–1.50×`).
- **Pre-existing UI quirks observed in screenshots:**
  - Blood's dark toast box peeks slightly behind the left/right edges of `.party_down_banner` (`01-alice-down.png`).
  - `STATS +10` clips slightly on the right in Blood's button when 10+ unspent points exist (`02-bob-sees-down.png`).
- **Console 404s during E2E:** 3–5 404 console logs appeared on `/game/index.html` (pre-existing asset/favicon requests); none broke gameplay.
- **Human playtest:** two real people have not yet played floors 1 to 5 together.

## Changed when the parent checked it (2026-12-31)
- Who hits does not help: helping up is a choice now. Measured again, 20 fights each, best gear:
  - Floor 5: 1, 2 and 3 heroes all 0 of 20 at level 2 and 20 of 20 at level 3
  - Floor 10: 1 hero 0 at level 7 and 15 at level 8. 2 heroes 0 at level 7 and 20 at level 8. 3 heroes 0 at level 6, 4 at level 7, 20 at level 8
- The stairs start only when somebody walks into the doorway. Before, a fight near them took everybody down
- Who was helped up and goes home later is home, not dead (the server never forgot that he once lay there)
- "Go Deeper" is hidden in a party, and no old message behind the red box
- XP for each of 3 heroes is up to 1.55 times playing alone, a little over the 1.5 of the plan

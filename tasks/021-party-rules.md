# 021 - Party rules

## Goal
Playing together is fair, and nobody has to fight over anything.

## Rules, first numbers
- **XP:** every hero who is standing gets the full XP of every kill, wherever on the floor. The fight counts for Power Strike only for the one who
  made the last hit
- **Stones, crystals, fangs:** whoever touches one picks it up for all who are standing, each gets their own copy.
  Chest gold the same way. Gear from a chest goes to the one who used the key
- **Fallen friend:** at 0 HP you lie there for 20 seconds. A friend stands within 50 px for 3 seconds: you get up with 30% HP and 2 seconds of guard.
  Being hit does not stop it, walking away starts it again. The second fall on a trip gives 15 seconds, all after that 10
- Time over: the normal death. You wake in town and lose this trip's XP and stones. You can watch from the room until the others are back
- All down at once: everybody dies at once
- **Pause:** none. Esc says so once. Rest on floor 6
- **Going down:** the stairs open for all when the floor is cleared, or when even the weakest of the party has cleared it before. Everybody standing
  must be within 150 px, or 10 seconds pass after the first one is there. Then all go. Nobody goes down while a friend lies on the floor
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


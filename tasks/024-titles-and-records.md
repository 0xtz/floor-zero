# 024 - Titles and floor records

## Goal
Special deeds give a title, and the board shows who is fastest.

## Titles, first list
| Title | For |
|---|---|
| Slime Sweeper | 100 fights won |
| Untouched | a boss beaten without being hit |
| Fast Feet | floors 1 to 5 in one trip in under 6 minutes |
| Empty Pockets | the Deep Wraith beaten without drinking a potion on that trip |
| Fang Collector | 3 fangs carried home |
| Deep Walker | floor 10 cleared |

## Rules
- A title is only a name, it gives no strength. I choose one on the hero sheet, and the board shows it behind my name
- A new one shows in the Status Update, once
- Records: my best time for each floor, from the first step to the open stairs. Paused time does not count. The board shows the best time for floor 10
- Only when playing alone and without helpers
- A reload in the dungeon ends the record try and the "in one trip" titles, since what happened before is not saved

## Save, + 12 words
Titles as bits, the chosen title, and 10 best times in tenths of a second, 0 = none. If 015 comes first the length is 65, else 62.
`SAVE_CAP` must be 128 (step 007).

## Files
`game/content.blood`, `game/floor_zero_ui.blood`, `site/src/routes/api/stats.ts`, `site/db/schema.sql` (2 new columns), the board on the home page

## Risks
- Times and titles come from the save, so somebody can fake them, like the level today. The server refuses only the impossible:
  a time for a floor that was never cleared, or under 5 seconds

## Done when
- [x] Test: each title comes for its deed, once, and not for almost
- [x] Test: pause, sheet and settings do not count, and a party or helpers give no record
- [x] Test: older saves load without titles and times
- [ ] I see: beat a floor faster, and the hero sheet shows the new best time

## Status (2026-12-31)
Implemented (save 53 -> 65 words, fixed 6-title list, solo game-step timers, Hero Sheet Titles + Best times, Status Update `"New!"`, server validation, missing-column fallback, Guild board title + `Best F10`). Ready for user confirmation.

## Plan (2026-12-31)
1. **Content & save format (`game/content.blood`, `game/floor_zero_ui.blood`, `game/party.blood`):**
   - Add fixed title list in `game/content.blood`: `TITLE_COUNT = 6`, `TITLES` (`Slime Sweeper`, `Untouched`, `Fast Feet`, `Empty Pockets`, `Fang Collector`, `Deep Walker`), `TITLE_HINTS`, `ALL_TITLE_BITS = 63`, `SLIME_SWEEPER_AT = 100`, `FAST_FEET_MS = 360000`, `FANG_COLLECTOR_AT = 3`, `MIN_RECORD_TENTHS = 50`.
   - Extend save `53 -> 65` words (`OLD_53_SAVE_WORDS = 53`, `SAVE_WORDS = 65`): word `53` = `title_bits`, word `54` = `chosen_title` (`0` = none, `1..=6` = title index + 1), words `55..64` = `best_times[0..9]` (tenths of a second, `0` = none, floor 6 always `0`). Keep `SAVE_VERSION = 1` and `SAVE_CAP = 128`.
   - Clean invalid values in `read_save` (unknown title bits masked, unowned `chosen_title` -> `0`, floor 6 / uncleared floor / `< 50` tenths -> `0`). All older lengths (`13`, `15`, `18..35`, `43`, `44`, `50`, `53`) still load with no titles and no times.
   - Copy `title_bits`, `chosen_title`, `best_times` in `write_home_save` (`game/party.blood`) so party trips preserve them unchanged. Keep `PARTY_VERSION = 4` and `PARTY_HEADER = 62`.
2. **Solo tracking & rules (`game/floor_zero_ui.blood`):**
   - `is_solo_run(s)`: `!s.is_in_party && s.dungeon.fighters.len() <= 1u64 && s.hired == 0u32`.
   - Floor timer (`floor_ms`, `floor_started`): starts on the first movement (`dx != 0 || dy != 0`) or combat action (swing, power, skill, bomb, bolt, jump) on a floor, ticks with the game step `ms` only when unpaused/unfocused/no sheet/no settings (never wall clock), stops when the floor is cleared (`clear_floor`) and saves `best_times[floor - 1]` if strictly faster and `>= 50` tenths (5.0 s). Safe floor 6 records nothing.
   - Trip timer (`trip_ms`, `trip_started`, `is_fast_run`): starts on floor 1 in `enter_dungeon` (only solo without helpers), ticks with unpaused dungeon `ms` across floors 1–5 (including post-clear walking) until floor 5 is cleared; strictly `< 360000` ms grants `Fast Feet`.
   - `Untouched`: `was_hit_on_floor` resets on floor entry; any hit reaching `take_hit` always deals `>= 1` damage and sets it `true` (hits dodged by jump, Guard, Dash, or `safe_ms` never reach `take_hit`, so they keep `Untouched`). Clearing floor 5 or 10 with `is_record_run && !was_hit_on_floor` grants `Untouched`.
   - `Empty Pockets`: `is_no_potion_run` starts `true` on `enter_dungeon` (solo without helpers); drinking `POTION`, `BIG_POTION`, or `BLUE_POTION` sets it `false`. Clearing floor 10 grants `Empty Pockets`.
   - `Slime Sweeper`: solo kill in `reward` reaching `fights_won >= 100`.
   - `Fang Collector`: returning home alive solo in `go_town` with `fangs >= 3`.
   - `Deep Walker`: solo clear of floor 10 in `clear_floor`.
   - Reload in the dungeon (`data[5] == 0`) ends `is_record_run`, `is_fast_run`, `is_no_potion_run`, resets timers, and sets `before.titles = s.title_bits`.
   - Status Update compares `title_bits` with `before.titles`, showing newly earned titles once with `"New!"` (in `go_town` and `fall`). Hero Sheet adds **Titles** (with keyboard-usable `Use` / `Using` / `No title` buttons via `Msg.PickTitle`) and **Best times** (floors 1–10 formatted as `M:SS.t` / `SS.ts` / `—` / `safe`).
   - Solo fighting stays identical (verified with `replay.test.mjs` against `/tmp/fz024-before.wasm`).
3. **Server, DB & Guild board (`site/db/schema.sql`, `site/src/lib/save-hero.ts`, `site/src/routes/api/stats.ts`, `site/src/rooms/party_game.ts`, `site/src/components/account_section.tsx`, `site/src/styles/home.css`):**
   - `schema.sql`: add nullable `chosen_title INTEGER` and `best_floor10_tenths INTEGER` via `ADD COLUMN IF NOT EXISTS`.
   - `save-hero.ts`: add `TITLE_NAMES`, `is_valid_save_length` accepts `65`, `parse_save_words` refuses unknown title bits, unowned chosen title, time on floor 6 or uncleared floor, or time `< 50` tenths (5.0 s). Add `ensure_title_cols()` missing-column fallback matching `in_party_since` (warn once, retry after 60 s, login/save/load/board work before the columns exist).
   - `api/stats.ts`: query `chosen_title` / `best_floor10_tenths` when columns exist (else `NULL`), map `chosen_title` to fixed `TITLE_NAMES` (`title: string | null`), never free text from a save.
   - `party_game.ts`: `PARTY_SAVE_WORDS = 65`.
   - `account_section.tsx`: show title behind hero name (React-escaped) and add `Best F10` column.
   - Note: there is no in-game Guild board panel in `game/web` (only `NOTICE_BOARD` in the Guild Hall which says `"No quests yet"`), so only the home page Guild board changes.
4. **Tests & docs:**
   - Update `game/web/account.test.mjs` (65-word save length + `TITLE_NAMES` sync check) and `game/web/replay.test.mjs` (if needed, already slices `OLD_SAVE_WORDS = 50`).
   - Add Blood tests for every title (earned, once, not for almost, blocked/dodged vs hit for Untouched), pause/sheet/settings/reload, party & helper exclusion, older saves loading without titles/times, and `write_home_save` preserving titles/times.
   - Add site unit tests for 65-word validation, refusing impossible saves, and missing-column handling.
   - Run Blood tests (alone), replay test, web tests, `site/` build/typecheck/tests, and real headless Chrome E2E against throwaway Postgres `fz024-pg` (with and without the 2 new columns) with screenshots in `/tmp/fz024-measure/`.
   - Update `docs/blood-ui.md`, `docs/online.md`, and `tasks/024-titles-and-records.md`.

## Changed when the parent checked it (2026-12-31)
- A reload ends the times and the "in one trip" titles only. Deep Walker and Untouched can still be earned after one
- A title won before a reload is still new in town: bits 6..11 of word 53 say which ones are new on this trip
- The Status Update says "New title: ..." at the top, and the key he walked home with does not scroll it away
- A floor time stops at 10 hours, or the server would refuse the whole save after a day on one floor
- Loading a dungeon save while in the Guild leaves the Guild (an older bug)
- `replay.test.mjs` leaves out the text of the hero sheet and the count of drawings. 800,000 steps are equal to the old
  build with only the Guild line above added
- The board has room between its columns again

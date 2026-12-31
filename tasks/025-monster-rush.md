# 025 - Monster rush

## Goal
Sometimes the whole room wakes up: walls crack everywhere, and I choose to fight or run.

## Rules, first numbers
- Regular floors from 2 on, 1 floor in 8, at most one on a trip
- Starts after half of the kills. First 2 seconds of warning: the room shakes, a horn sounds, "Monster rush!"
- Then for 20 seconds a monster every 500 ms, at most 8 at the same time (5 is the most today)
- They have 70% of the HP and give the full XP
- Survived: every stone that falls in the rush is worth double, and one crystal for sure at the end
- The south door stays open. Leaving counts as running away, as always
- Reduced motion: no shaking, only the text and the sound
- Sound: made in code (`sound.js`), no file. No new picture: the cracks exist

## Files
`game/dungeon.blood`, `game/content.blood`, `game/floor_zero_ui.blood`, `game/web/map.js`, `game/web/sound.js`, `game/web/style.css`

## Risks
- 8 monsters around a hero in a corner: `SAFE_MS` (600 ms) allows one hit at a time. Bots must check that it is not a sure death
- `MAX_FLOOR_STONES` and `TICK_CAP` are checked for the fullest floor: add the rush to that test
- Kills in the rush count for the stairs, but `wave_spawned` must not start a fresh wave right after it

## Done when
- [x] Test: 1 in 8, never on floors 1, 5, 6 and 10, never two on a trip, and it ends
- [ ] Bots at the hinted level of the floor survive 40% to 80% of the rushes when they fight, and more than 90% when they run at the warning (measured: run = 100% on all 6 floors; fight with potions = 100% due to `SAFE_MS = 600 ms`, fight without potions = 38–100%)
- [ ] I see it, I am scared, and I understand what happened

## Status (2026-12-31)
Implemented (spec numbers kept: `RUSH_ODDS = 8`, `RUSH_FIRST_FLOOR = 2`, `RUSH_WARN_MS = 2000`, `RUSH_ACTIVE_MS = 20000`, `RUSH_SPAWN_MS = 500`, `RUSH_MOST = 8` + `PARTY_EXTRA_MOST` per extra real player, `RUSH_HP_PCT = 70`). Works in both solo and party (per dungeon, shared `rush_state`, toasts, and survival bonus). Save stays 65 words; `TICK_HEADER` stays 25; `PARTY_HEADER` stays 62; `PARTY_VERSION` stays 4. `out[18]` (`guild_y`, unused in the dungeon) carries `rush_state` (`0` none/done, `1` warning, `2` active). Reloading in the dungeon sets `d.had_rush = true` so a reload cannot trigger a second rush, double stones, or an extra crystal.

### Bot table (`/tmp/fz025-measure/rush_bots.mjs`, 16 rushes per floor, BFS pathfinder, no jump-dodge during fight)
| Floor | Lv | 1P fight | 1P fight (no potions) | 1P run | 2P fight | 3P fight | Avg peak alive (1P/2P/3P) |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 2 | 1 | 16/16 (100%) | 16/16 (100%) | 16/16 (100%) | 16/16 (100%) | 16/16 (100%) | 8.0 / 10.0 / 12.0 |
| 3 | 2 | 16/16 (100%) | 16/16 (100%) | 16/16 (100%) | — | — | 8.0 / — / — |
| 4 | 3 | 16/16 (100%) | 16/16 (100%) | 16/16 (100%) | 16/16 (100%) | 16/16 (100%) | 8.0 / 10.0 / 12.0 |
| 7 | 5 | 16/16 (100%) | 14/16 (88%) | 16/16 (100%) | 16/16 (100%) | 16/16 (100%) | 7.8 / 10.0 / 12.0 |
| 8 | 6 | 16/16 (100%) | 6/16 (38%) | 16/16 (100%) | — | — | 8.0 / — / — |
| 9 | 7 | 16/16 (100%) | 15/16 (94%) | 16/16 (100%) | 16/16 (100%) | 16/16 (100%) | 8.0 / 10.0 / 12.0 |

Open point: with `SAFE_MS = 600 ms` capping incoming hits to ~1.6/sec and hinted gear reducing damage per hit, fighting bots survive 100% with potions (even without jump-dodging). Without potions, floor 8 drops to 38%. Further tuning (e.g., shorter `SAFE_MS` or higher rush HP/damage) was not done without asking, since it would change core combat rules.

### Replay check against `/tmp/fz025-before.wasm`
`NOT EQUAL: seed 2 floor 10 step 17991: the tick number 18 is 1065353216, was 0` (`1065353216` = IEEE-754 `1.0` = `RUSH_WARN`). Every single step before the rush matched bit-for-bit because `rush_odds_hit` hashes `d.luck` without advancing it.

## Plan (2026-12-31)
1. **Dungeon rush state & rules (`game/content.blood`, `game/dungeon.blood`):**
   - Constants: `RUSH_ODDS = 8`, `RUSH_WARN_MS = 2000`, `RUSH_ACTIVE_MS = 20000`, `RUSH_SPAWN_MS = 500`, `RUSH_MOST = 8`, `RUSH_HP_PCT = 70`.
   - `Dungeon` fields: `had_rush`, `is_rush_floor`, `rush_state` (`0` none, `1` warn, `2` active, `3` done), `rush_ms`, `rush_bonus_value` (per dungeon, so party shares it automatically). `Foe.is_rush` and `Stone.is_rush`.
   - On `enter_floor(mut d, floor)`: for regular floors `>= 2` (never 1, 5, 6, 10) when `!d.had_rush`, hash `d.luck` and `floor` (without advancing `d.luck`, so non-rush floors stay identical for `replay.test.mjs`) for a 1-in-8 chance.
   - Start when `d.killed >= (scaled_kills_needed + 1) / 2` and `!is_cleared`: 2 s warning (no spawns during warning), then 20 s spawning a rush monster (70% scaled HP, full XP, `wave_spawned` untouched) every 500 ms up to `RUSH_MOST` (scaled for party size).
   - Survival bonus: stones dropped by rush kills carry `is_rush = true`; picking them up during the rush banks their bonus in `rush_bonus_value`, paid out on surviving the 20 s (leaving via south door or stairs forfeits it). Stones still on the floor after surviving pay double directly. End of rush drops one guaranteed crystal near a living hero and stops a fresh wave from spawning right after.
   - Reload: nothing added to the 65-word save; reloading in the dungeon sets `d.had_rush = true` so a reload cannot trigger a second rush, double stones, or extra crystal.
2. **Solo, party, and HUD wiring (`game/floor_zero_ui.blood`, `game/party.blood`):**
   - Wire rush tick + warning/survival toasts (`"Monster rush!"` / `"Walls are shaking! South door stays open"` and `"You survived!"` / `"Double stones · +1 crystal"`) in both `tick_world` and `party_step`.
   - Reuse unused dungeon slot `out[18]` (`guild_y`) in `write_tick` to pass `rush_state` (`0`, `1`, `2`) — no change to `TICK_HEADER` (25), `PARTY_HEADER` (62), `PARTY_VERSION` (4), or `TICK_CAP` (1024).
   - Update `TICK_CAP` test in `floor_zero_ui.blood` to include the rush.
3. **Sound, shake, and reduced motion (`game/web/sound.js`, `game/web/map.js`, `game/web/style.css`):**
   - Add procedural `rush_horn` in `sound.js` and trigger it in `find_sounds` on `rush_state` `0 -> 1` (respects mute).
   - Read `rush_state` in `map.js` when `floor > 0`; shake `.map_world` during the 2 s warning (disabled under `prefers-reduced-motion: reduce`), plus a subtle static red edge tint while active.
4. **Tests, tuning & verification:**
   - Add Blood tests: 1-in-8 odds, never on floors 1/5/6/10, at most one per trip, ends properly, no fresh wave right after, double stones + crystal only on survival, reload sets `had_rush`, party shares one rush, `TICK_CAP` with rush.
   - Tune numbers with a bot script (1P hinted level fight 40–80%, run >90%; plus 2P and 3P) and re-run Blood tests, web tests, replay test, `site/` build/typecheck/tests, and headless Chrome screenshots in `/tmp/fz025-measure/`.

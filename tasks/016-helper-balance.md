# 016 - Helpers: fair or too strong

## Goal
Bots prove that helpers make the game easier and never win it alone.

## Rules
The test player in `floor_zero_ui.blood` (`beats_boss`) gets helpers. Three players: a normal one, one who only
stands, and one who runs from everything. 20 fights each.

| Check | Must be |
|---|---|
| Standing or running player, 3 helpers of rank S, floors 1, 5 and 10, levels 0 and 8 | 0 of 20 wins |
| Normal player, 1 helper of his own level | first win on floors 5 and 10 at most 1 level earlier |
| Normal player, 3 helpers of rank S | at most 2 levels earlier |
| Damage by all 3 helpers together | at most 40% of everything |
| Level 3 without gear, 3 helpers of rank S, floor 10 | 0 of 20 wins |
| Any helper compared with none | never worse |
| Gold: 10 trips to floor 4 with helpers of rank F or E | still more gold at the end than at the start |

If one is off, change in this order: attack of the role, HP of the role, the level cap, the price.
Do not touch monsters or my own hero.

## Files
`game/content.blood` (numbers only), `game/floor_zero_ui.blood` (tests), this file (what was measured)

## Risks
- The bot plays simply and does not dodge well. Good for comparing, not for saying how hard it is
- Many fights make the tests slow. Keep them under 1 minute in total, use fewer levels, not fewer fights

## Done when
- Every row of the table is a test and passes
- All older bot tests still pass with the same numbers
- The measured numbers are written down here
- I played floors 1 to 5 with and without helpers and it felt easier, not boring

## Measured (2026-12-31, current numbers unchanged)

Every bot fight uses a 132 s time limit (`4000 × 33 ms`), with timeouts (`T`, not finished) counted separately from wins (`W`) and losses (`L`). Helpers are brought in the way the Guild brings them (`work_level` capped at `hero_level + HELPER_AHEAD`, second skill enabled from rank C / level 4).

Teams tested:
- **mixed**: Iron Delver (Shield) + Lantern Sage (Mage) + Linnet Vale (Healer)
- **shield+2heal** (suspect): Iron Delver (Shield) + Linnet Vale (Healer) + Tuck Pebblewick (Healer)
- **shield+scout+mage**: Iron Delver (Shield) + Moss Scout (Scout) + Lantern Sage (Mage)
- **scout+2mage**: Moss Scout (Scout) + Lantern Sage (Mage) + Elowen Thistle (Mage)

| Check | Must be | Measured (before / unchanged) | Status |
|---|---|---|---|
| Standing or running, 3 rank S helpers, fl 1/5/10, lv 0/8 | 0 of 20 wins | **0/20 wins** in all 24 cases (mixed & shield+2heal, stand & run). Standing timeouts: fl1 lv0/8 `20T`, fl5 lv0 `12T`, fl5 lv8 mixed `19T` / shield+2heal `20T`, fl10 lv0 `11T`, fl10 lv8 `12T`. Running: fl1 `14T`/`16T`, fl5 & fl10 `20L 0T` | PASS |
| Normal, 1 helper own level (baseline: fl5=lv3 `MID_GEAR`, fl10=lv7 `BEST_GEAR`) | <= 1 level earlier | Scout: fl5=3 (`0`), fl10=6 (`-1`) PASS. Healer: fl5=3 (`0`), fl10=6 (`-1`) PASS. Mage (`lantern_sage`): fl5=3 (`0`), fl10=5 (`-2`) **FAIL**. Shield (`iron_delver`): fl5=1 (`-2`), fl10=4 (`-3`) **FAIL** | **FAIL** |
| Normal, 3 rank S helpers (baseline: fl5=lv3, fl10=lv7) | <= 2 levels earlier | mixed: fl5=0 (`-3`), fl10=2 (`-5`). shield+2heal: fl5=0 (`-3`), fl10=2 (`-5`). shield+scout+mage: fl5=0 (`-3`), fl10=2 (`-5`). scout+2mage: fl5=1 (`-2`), fl10=4 (`-3`) | **FAIL** |
| Damage by all 3 rank S helpers together | <= 40% | fl5 (lv4 `MID_GEAR`): mixed 24%, shield+2heal 13%, shield+scout+mage 34%, scout+2mage 34%. fl10 (lv8 `BEST_GEAR`): mixed 21%, shield+2heal 11%, shield+scout+mage 27%, scout+2mage 25% (all 20/20 wins, `0T`) | PASS |
| Level 3 without gear, 3 rank S helpers, fl 10 | 0 of 20 wins | **0/20 wins** (`20L 0T`) for all 4 teams | PASS |
| Any helper compared with none | never worse | fl5 lv2: none `0`, sh `20`, sc/mg/hl `0`; fl5 lv3: all `20`; fl10 lv6: none `0`, all roles `20`; fl10 lv7: all `20` | PASS |
| Gold: 10 trips to fl 4 with rank F or E (start 200 g, lv3 `MID_GEAR`) | > 200 g | Rank F: 1h `800`, 2h `891`, 3h `734`. Rank E: 1h `618`, 2h `719`, 3h `462` | PASS |

### Why rows 2 and 3 could not be reached with the allowed numbers
We tested lowering role attack, role HP, raising `HEALER_WAIT_MS`, and lowering `HELPER_AHEAD` all the way to the extreme lower bound where helpers are still alive (`Shield hp: 10%, attack: 10%`; `Scout hp: 70%, attack: 40%`; `Mage hp: 50%, attack: 10%`; `Healer hp: 60%, attack: 20%`; `HEALER_WAIT_MS: 16000`; `HELPER_AHEAD: 0`):
- `1x shield` was **still** `fl5 = 1 (-2)` and `fl10 = 5 (-2)` (rule wants `<= 1`).
- `3xS` teams with a Shield were **still** `mixed fl10 = 4 (-3)`, `shield+2heal fl10 = 4 (-3)`, `shield+scout+mage fl5 = 0 (-3), fl10 = 2 (-5)` (rule wants `<= 2`).

Root cause is mechanical, not the stat numbers:
1. A Shield draws 98% of boss attacks (`find_shield` within `SHIELD_REACH`) and casts `GUARD` (`Iron Wall`, invincible 1.5 s) on the first boss windup. Even with 1 HP and 1 ATK, he absorbs at least 2 full boss attacks (1 guarded + 1 lethal hit), giving the hero ~5 s of free melee hits — worth 2 levels by itself on both bosses.
2. In a 3-helper team with a Shield, after the Shield falls the boss also switches to other helpers or gets slowed 50% by `Time Haze` (`CHILL` 4 s / 14 s on `lantern_sage`), which is why `1x mage` (`lantern_sage`) also needed `attack` cut down to 10% (1 ATK) to reach `-1` on floor 10.
3. Because the allowed knobs cannot satisfy rows 2 and 3 without breaking the roles, no `content.blood` or `dungeon.blood` balance numbers were changed and the two failing tests were left unbent.

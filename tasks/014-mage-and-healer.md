# 014 - Mage and healer

## Goal
The other two roles, both keep their distance.

## Rules, first numbers

| Role | HP | Attack | Attack from | Skill he uses | Heroes |
|---|---|---|---|---|---|
| Mage | 70% | 90% | 250 px | SHOT, green_archmage uses CHILL | lantern_sage, green_archmage, gold_fox |
| Healer | 80% | 40% | close | HEAL | dawn_patron, explorer, pack_scout |

- Mage: a small bolt every 1600 ms. It hits the first monster and stops at walls. He steps back when a monster is closer
  than 110 px. He only shoots when he sees the monster
- Healer: when somebody standing is below 70% HP he heals the one with the smallest part, 10% of that one's max HP,
  every 8 seconds. Me first when both are the same. Not a fallen one
- Healer hits only what comes close to him. He heals also when I do not fight, so walking around after a fight is useful
- The rule "they follow my lead" from 013 also counts for the mage
- His small bolt uses the free 4th bit of V in `hit_by`. One bolt lives 900 ms, so there is only one at a time

## Files
`game/content.blood`, `game/dungeon.blood`, `game/web/map.js`, `game/web/style.css`

## Risks
- Healing can make a fight endless. If 016 shows it, make the time longer, not the heal smaller
- Heal light and bolt must look different from mine: smaller and half as bright

## Done when
- Test: the mage never shoots through walls, and keeps at least 110 px when there is room
- Test: the healer takes the weakest, never goes over full HP, and waits his 8 seconds
- Test: with 4 fighters and all bombs, shots and stones the numbers still fit `TICK_CAP`
- I see: I can tell all four roles apart in a fight

## Progress log

### 2026-12-31, built, waits for a check by hand
Done:
- `MAGE` and `HEALER` in `ROLES` and `LOOKS` (`content.blood`): `lantern_sage`, `green_archmage`, `gold_fox` as mages; `dawn_patron`, `explorer`, `pack_scout` as healers. The 6 looks left with `NO_ROLE` are `ember_blade`, `forge_smith`, `dusk_blade`, `gold_captain`, `twin_blades`, `giant_sword` (they stay invisible to monsters and only follow, keeping `helper.test.mjs`'s `NO_ROLE` comparison intact)
- `dungeon.blood`: mage small bolt every 1600 ms on the free 4th bit of V (`skill_bit(i, 0, 3)`), stops at walls and first monster, only shoots at what he sees, backs away under 110 px (`back_away`), follows the 6 s lead; `green_archmage` uses `CHILL`, other mages use `SHOT`; healer heals the weakest standing fighter below 70% HP by 10% of max HP every 8 s (`find_heal_target`), me first on a tie, never fallen, never over full HP, also out of combat, and hits only monsters within close reach
- `floor_zero_ui.blood`, `map.js`, `style.css`, `docs/blood-ui.md`: `read_surface_tick` packs prop owner into `kind + owner * 100` (`PROP_OWNER_STEP`) and heal target into the 5th prop number (`more`), keeping all old numbers unchanged for `owner == 0` and `TICK_CAP` worst-case at 545 (<= 1024). Helper shots and heals draw in the helper's own colors, smaller and half as bright (`.is_helper`), and heal light follows the healed fighter

Measured:
- `replay.test.mjs`: equal for all 40 runs (800,000 ticks) without a helper
- Blood tests: 133 of 133 passed (6 new tests covering every mage and healer rule; no old expected number changed)
- 7 rules broken on purpose, one at a time: a test failed for each, then restored to 133/133
- `helper.test.mjs` with all four roles mixed in: 2000 walks of 60 s passed in 18 s; max appearance rate 8.5% on floor 3 (0% on floors 5 and 10), longest tick 112
- `account.test.mjs` and `sound.test.mjs`: all checks passed
- Time per tick (median of 7, `replay.test.mjs --speed`): floor 1 1.63 -> 2.39 us, floor 5 1.78 -> 2.45 us, floor 9 1.94 -> 2.57 us, floor 10 1.36 -> 2.08 us
- Fullest floor with 4 fighters: 545 numbers (fits `TICK_CAP` 1024)
- Headless Chrome at 1280x800 with 4 fighters (`iron_delver`, `lantern_sage`, `dawn_patron`): verified heal light on me, mage violet bolt (smaller, half bright), mage keeping distance, heal light on `iron_delver`, and all four roles distinct

Decided here, or different from the rules:
- While kiting, a mage catches up to the hero past `FOLLOW_FAR` (200 px) and slides sideways toward the hero if backing straight up would drift further, so he does not teleport-appear (`FOLLOW_LOST`) during walks
- `rest_at_fire` checks `a.is_helper` for helper HP because `move_my_helpers` syncs `s.hero_hp` into `fighters[ME]` during dungeon ticks

For later:
- 015: the 6 `NO_ROLE` looks (`ember_blade`, `forge_smith`, `dusk_blade`, `gold_captain`, `twin_blades`, `giant_sword`) still have no combat role; decide whether 015 excludes them from Guild offers or assigns them roles
- 015/016: `HEALER_WAIT_MS` (8000 ms) is fixed per role rather than taken from `SKILLS[look][slot].wait_ms`; if 016 shows endless fights, raise `HEALER_WAIT_MS` rather than shrinking `HEAL_PART`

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

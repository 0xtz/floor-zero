# 029 - About the game page

## Goal
One public page, `/about`, explains the whole game in very simple English, for players. A new player understands the game in two minutes, and a player can look up numbers.

## On the page
Table of contents, then: what the game is, the loop, keys, hero (stats, XP table, 18 heroes and their skills), the 3 earned skills, the 10 floors (every monster with its numbers, kills, level hints, mini boss, safe floor, boss, loot, chests), death and going home, the Guild, gear and items with prices, helpers (ranks, roles), playing with friends (room, fallen friend, lost connection, monster scaling), titles and best times, saving. Play button at the end. Linked from the home page top bar and the footer.

## Numbers
`site/src/data/game_data.ts` is the one source for the home page and `/about` (`MONSTERS`, `CAVE_FLOORS`, `GEAR_ITEMS`, `HELPER_RANKS`, `HELPER_ROLES`, `TITLE_RULES`, `RULES`). `game/web/account.test.mjs` (block 13) fails when any of them differs from the Blood code.

## Done when
- `bun run build`, `typecheck`, `test` in `site/`, and `node --test game/web/account.test.mjs` pass
- Checked in Chrome at 1280x800: link from home, direct reload, every table of contents link, no console errors
- [ ] I see it

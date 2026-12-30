# 007 - Safe updates for saves

## Goal
No update, and no step back to an older version, can cost anybody their hero.

## Today
- An account save the game cannot read is already left alone (`apply_cloud` in `sync_choice.js`).
- **A guest's hero is not safe.** When `read_save` refuses the save in the browser, the game starts a new hero and
  `saveGame` writes over the old one. That happens as soon as a version with a longer save is taken back.
- The database keeps only the last save of each hero.
- `SAVE_CAP` in `window.js` is 64 words and the save has 50. Steps 015 and 024 need more.

## Rules
- A refused browser save is copied to `floor_zero_save_kept` before anything writes over it. On every start, when the
  current hero is fresh and the kept save loads, it comes back and the copy is removed
- `SAVE_CAP`: 64 -> 128
- New table `hero_save_history` (user, words, time): one row for each hero and hour, and the newest 20 stay
- Only write a history row when the save in the database is about to change, with the OLD words
- The way to add words, written into `docs/blood-ui.md`: only at the end, a new length of its own, in `read_save`
  and `is_valid_save_length` in the same change, and a test that the older length still loads

## Files
`game/web/window.js`, `game/web/account.test.mjs`, `site/src/routes/api/stats.ts`, `site/db/schema.sql`, `docs/blood-ui.md`.
Put the "keep or bring back" choice into `sync_choice.js`, so plain node can test it.

## Risks
- `SAVE_CAP` also sizes the buffer for picture names and account text: only make it bigger
- Save and history must be written in one database transaction
- Try it on a local Postgres in Docker, not on the database in `site/.env`

## Done when
- Test: a 60 word save is refused, kept, and comes back once a game that knows it starts
- Test: a normal save still loads and leaves no kept copy
- On a local Postgres: 30 saves with changed times leave 20 rows, and a second save in the same hour adds none
- `blood check`, `blood test`, `node game/web/account.test.mjs` and `bun run --cwd site typecheck` pass

## Progress log
- Browser: `open_save_slot` in `sync_choice.js` loads, keeps and writes the hero, `window.js` only calls it. The kept
  save is a list, because going back twice can leave two heroes, and each one remembers his account
- A new hero made after a refused one no longer counts as the newer save of that account: after the next update the game
  asks which one to keep. Before, he was uploaded over the hero in the account without asking
- `SAVE_CAP` is 128. No Blood change
- Database: `hero_save_history`, one transaction, saves of one hero wait for each other
- Measured on Postgres 17 in Docker, with the real POST handler and a fake session: 30 saves an hour apart leave 20 rows,
  one more in the same hour adds none, the same words add none. 20 times two first saves at once: 1 row each, nothing lost.
  20 saves at once: all good, 1 row. A failing history insert, a failing save and a cut connection: 500, the old save is whole
- In headless Chrome with the real game: 60 words are kept and stay kept on the next start, a kept save the game knows
  comes back, a normal save leaves no copy
- `node game/web/account.test.mjs` and the typecheck pass (a fresh worktree needs `bun run build` in `site` first, it makes
  `routeTree.gen.ts`)
- `blood check` and `blood test` in `game/` refuse to load (`ui.Cmds is not bound`), the same without this change: they
  cannot see `pkg/ui`, see task 003. The preview tests were not run, no Blood changed
- Before this goes live: run `site/db/schema.sql` on the real database. Without the table every account save answers 500

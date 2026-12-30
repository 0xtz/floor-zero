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

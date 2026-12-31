# 032: party rooms are always on, and an old tab cannot save over a trip

Follow-ups to 031, asked by the user on 2026-12-31.

## What was done
- `HAS_ROOMS` is gone. `/api/rooms` has rooms when `ROOMS_URL` and `ROOMS_SECRET` are set. `server.ts` alone sets its own.
  When one is missing online: an error in the log, `has_rooms: false`, and playing alone still works
- New column `hero_stats.party_saved_at`, written with each save of the party server. The rule: a save of a browser is refused (409)
  when the hero it is based on (`based_on`, the `updated_at` it loaded) is older than that. Looked at in the same transaction as the save.
  The list in memory that did this for `server.ts` alone is gone
- The game: after a 409 the tab always loads the hero of the account. What that old tab played since is dropped.
  Found on the way: two tabs in one browser share a note about whose save is newer. The old tab could mark its hero as newer than the trip
  and send him again after the 409, this time accepted. Now a tab notes what it began with itself
- `site/db/migrate.ts` (`bun run --cwd site db:migrate`) runs `site/db/schema.sql`. It refuses everything that does more than add
- The site tests no longer get the real `DATABASE_URL` from `site/.env`

## Done when
- [x] a test repeats the overwrite (XP 82 -> 0) and it is refused, also tried on a real Postgres in Docker. Without the new check it fails there
- [x] `db:migrate` run twice on a throwaway Postgres with the tables of 031: the first run adds one column, the second nothing
- [x] site typecheck and tests, game tests, blood check and test pass
- [ ] `db:migrate` on the real database, after a backup (order in `docs/online.md`)
- [ ] released: Railway, then Vercel
- [ ] the user has played it and said it works

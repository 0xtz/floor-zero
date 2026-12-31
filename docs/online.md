# The game online

Since 2026-12-30: https://floor-zero.0xtz.me, also https://floor-zero-eight.vercel.app (Vercel, project `floor-zero` in the team `0xdev-team`).
For one player. Party rooms need a server that stays on, so they come with Railway or something like it (step 020 on).

## Release
`./run.sh vercel --prod` builds on this computer and sends only the finished site (`site/.vercel/output`). No GitHub needed.
It stops when a secret is in the build. Tests, `view.txt` and the test pages stay out. Without `--prod` it is only a preview,
and there login does not work, because the settings exist for production only.
A new checkout first needs `cd site && vercel link --project floor-zero --scope 0xdev-team`.

Go back: `vercel rollback` in `site/`, or "Instant Rollback" on the Vercel page.

## Settings (only on Vercel, never in git)
- `DATABASE_URL`: the Neon database, Frankfurt. The functions run in `fra1`, next to it (`vite.config.ts`)
- `BETTER_AUTH_SECRET`: made for Vercel, not the one of the local `.env`
- `BETTER_AUTH_TRUSTED_ORIGINS`: `https://floor-zero.0xtz.me`, the second address where login works. Its DNS is at Namecheap
- `BETTER_AUTH_URL`: `https://floor-zero-eight.vercel.app`. Other addresses need the line above, or login fails there

## Good to know
- **The local game and the online game use the same database.** Before a table is changed: `pg_dump`, and only add.
  Backups are in `~/floor-zero-backups`, outside of git
- Tables are not changed by a release. Do that first, by hand: better-auth's own tables, then `site/db/schema.sql`
- Login tries are counted in the table `rateLimit`: 3 in 10 seconds for each visitor. Vercel sets `x-forwarded-for` itself,
  a visitor cannot fake it (tried)
- `/api/rooms` says if there are party rooms. Only `server.ts` has them (`HAS_ROOMS`). Without them nobody is asked at the gate
- Neon Free sleeps after 5 minutes, so the first login may be slower

## Party server (step 022, owner steps by hand)
Before running a party server on Railway (or rolling deploys):
1. **Add the lock column to the real database** (safe to run twice, after a `pg_dump` backup). The server still runs while the column is missing (it falls back to the in-memory lock), so you can add it before or after deploying:
   ```sql
   ALTER TABLE hero_stats ADD COLUMN IF NOT EXISTS in_party_since TIMESTAMPTZ;
   ```
   (Also included in `site/db/schema.sql`.)
2. **Railway shutdown grace period:** set Railway to wait at least **10 seconds** after `SIGTERM` before `SIGKILL` (`RAILWAY_DEPLOYMENT_DRAINING_SECONDS=10` or service shutdown timeout >= 10 s). On `SIGTERM`, `site/server.ts` stops accepting new rooms, sends every party hero home, saves all of them, tells everyone "The game was updated", and exits within 9 seconds (`SHUTDOWN_TIMEOUT_MS = 9_000`, `STOP_MAX_MS = 7_500`).
3. **Crash recovery:** while a party runs, the server refreshes `in_party_since = NOW()` every 5 seconds. If the server dies with `kill -9`, heartbeats stop and the lock automatically expires **15 seconds** after the last heartbeat, so nobody is locked forever. Heroes keep what was saved on the last new floor.

## Titles and floor records (step 024, owner steps by hand)
After a `pg_dump` backup, add the 2 new nullable columns to the real database (safe to run twice). The site and game still work fully before these columns are added (login, save, load, and board all fall back gracefully):
```sql
ALTER TABLE hero_stats ADD COLUMN IF NOT EXISTS chosen_title INTEGER;
ALTER TABLE hero_stats ADD COLUMN IF NOT EXISTS best_floor10_tenths INTEGER;
```
(Also included in `site/db/schema.sql`.)

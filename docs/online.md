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

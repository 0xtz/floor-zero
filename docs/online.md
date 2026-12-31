# The game online

Since 2026-12-30: https://floor-zero.0xtz.me, also https://floor-zero-eight.vercel.app (Vercel, project `floor-zero` in the team `0xdev-team`).
Site, game, login and saves are on Vercel. Party rooms need a server that stays on: that is Railway, and it does nothing else (step 031, below).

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
- `/api/rooms` says if there are party rooms, where they are, and gives a ticket for them. Without `HAS_ROOMS` nobody is asked at the gate
- Neon Free sleeps after 5 minutes, so the first login may be slower

## Party rooms on Railway (step 031)
The page asks Vercel `GET /api/rooms` and gets the address of the party server and a ticket: "this is user X", signed, good for 60 seconds.
With it the browser opens `wss://<railway>/ws/party`. The party server checks where the page comes from and the ticket,
and loads and saves the hero in Neon itself. No login cookie goes there.

Make the secret once, and never put it in git: `openssl rand -hex 32`

**Railway, variables**
- `DATABASE_URL`: the same Neon database as on Vercel
- `ROOMS_SECRET`: the secret, 32 signs or more
- `ROOMS_ORIGINS`: `https://floor-zero.0xtz.me,https://floor-zero-eight.vercel.app`. The pages that may connect, with commas between.
  This also makes it a party server only: just `/ws/party` and `/health`, everything else is 404
- `RAILWAY_DEPLOYMENT_DRAINING_SECONDS`: `10`, see below
- `PORT` comes from Railway. No `BETTER_AUTH_...` is needed there

**Railway, settings**
- Builder: the `Dockerfile` in the root of the repo. No start command: the one in the image is right
- Region: Amsterdam (EU West), near the database in Frankfurt
- Replicas: 1, never more. Rooms live in the memory of one server
- Serverless (sleeping): off
- Healthcheck path: `/health`. It does not ask the database
- Networking: make a public domain. That is `ROOMS_URL`

**Vercel, variables** (Production)
- `HAS_ROOMS`: `1`
- `ROOMS_URL`: `https://<the domain of Railway>`, with `https://`
- `ROOMS_SECRET`: the same one as on Railway

**In this order:** the lock column below, Railway, look at `https://<railway>/health` (`ok`), the Vercel variables, `./run.sh vercel --prod`
(variables only count from the next release). To switch the rooms off: remove `HAS_ROOMS` and release again.

**Every release with a new `surface.wasm` goes to both.** The party server tells the browser which one it runs. When it is not the same, the player reads
"Please reload" and gets no party, until both are updated.

**Not solved yet:** a tab that was open with the old hero during a trip can save over the trip when it is over. While the trip runs it cannot.
`server.ts` alone remembers this in memory, but Vercel does not see that memory. It needs one more column in `hero_stats`. The hero from before is in `hero_save_history`.

**On this computer:** `./run.sh serve` starts both, the party server on port 8082 (`ROOMS_PORT`) with a new secret each time.
After `./run.sh build` start it again. `bun server.ts` alone (`./run.sh online`) has site and rooms in one, without any of these variables.

## Party server (step 022, owner steps by hand)
Before running a party server on Railway (or rolling deploys):
1. **Add the lock column to the real database** (safe to run twice, after a `pg_dump` backup). With the rooms on Railway this has to be there **before** `HAS_ROOMS` is set: it is the only way Vercel knows that a hero is in a party. Without it another tab can save over him:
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

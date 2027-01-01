# The game online

Since 2026-12-30: https://floor-zero.0xtz.me, also https://floor-zero-eight.vercel.app (Vercel, project `floor-zero` in the team `0xdev-team`).
Site, game, login and saves are on Vercel. Party rooms need a server that stays on: that is Railway, and it does nothing else (step 031, below).

## Release
A push or a merge to `main` releases the real site: Vercel builds it (`site/vercel.json`, the project's Root Directory on Vercel is `site`). Railway does the same for the party rooms.
A pull request gets its own test page. It has no database and no login, only Production has those variables: play as a guest there.
Other branches build nothing.

By hand, without GitHub: `./run.sh vercel --prod` builds on this computer and sends only the finished site (`site/.vercel/output`).
It stops when a secret is in the build. Tests and the test pages stay out. Without `--prod` it is only a preview,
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
- Tables are not changed by a release. Do that first: `bun run --cwd site db:migrate`. It runs `site/db/schema.sql`, only adds, and is safe to run twice.
  A new, empty database first needs better-auth's own tables
- Login tries are counted in the table `rateLimit`: 3 in 10 seconds for each visitor. Vercel sets `x-forwarded-for` itself,
  a visitor cannot fake it (tried)
- `/api/rooms` says if there are party rooms, where they are, and gives a ticket for them. There are always party rooms: when a Vercel variable for them is missing,
  it writes an error to the log and nobody is asked at the gate, but playing alone still works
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
- `railway.json` sets the builder, 1 replica (never more: rooms live in the memory of one server), no sleeping, the healthcheck `/health` and 10 seconds to stop
- `Dockerfile.rooms` has only the rooms server and `surface.wasm`: no site, no game page. Without `ROOMS_ORIGINS` it does not start.
  The other `Dockerfile` is all in one, for `./run.sh online`
- Region: Amsterdam (EU West), near the database in Frankfurt
- Networking: make a public domain. That is `ROOMS_URL`

**Vercel, variables** (Production, next to the ones under Settings)
- `ROOMS_URL`: `https://<the domain of Railway>`, with `https://`
- `ROOMS_SECRET`: the same one as on Railway

**Release, in this order**
1. Backup: `pg_dump` into `~/floor-zero-backups`
2. `bun run --cwd site db:migrate`. It takes `DATABASE_URL`, from `site/.env` when it is not set, and first prints which database that is
3. Railway: release, then look at `https://<railway>/health` (`ok`)
4. Vercel: the same push to `main`, or `./run.sh vercel --prod`. Changed variables only count from this release on

The database comes first, because Vercel learns only from it that a hero is in a party (`in_party_since`) or was in one (`party_saved_at`).
Railway comes before Vercel, so that the trips are already marked when the site starts to look.

**Every release with a new `surface.wasm` goes to both.** The party server tells the browser which one it runs. When it is not the same, the player reads
"Please reload" and gets no party, until both are updated.

**A tab with the hero from before a trip cannot save over the trip** (step 032). Each save of the party server writes `hero_stats.party_saved_at`.
A browser sends which hero its save is based on, and when that is older the site answers 409 and the tab loads the hero from the account.

**On this computer:** `./run.sh serve` starts both, the party server on port 8082 (`ROOMS_PORT`) with a new secret each time.
After `./run.sh build` start it again. `bun server.ts` alone (`./run.sh online`) has site and rooms in one, without any of these variables.

## Party server (step 022, owner steps by hand)
Before running a party server on Railway (or rolling deploys):
1. **The columns `in_party_since` and `party_saved_at` must be in the real database**: `bun run --cwd site db:migrate`, after a backup. Without them another tab can save over a hero in a party.
2. **Railway shutdown grace period:** set Railway to wait at least **10 seconds** after `SIGTERM` before `SIGKILL` (`RAILWAY_DEPLOYMENT_DRAINING_SECONDS=10` or service shutdown timeout >= 10 s). On `SIGTERM`, `site/server.ts` stops accepting new rooms, sends every party hero home, saves all of them, tells everyone "The game was updated", and exits within 9 seconds (`SHUTDOWN_TIMEOUT_MS = 9_000`, `STOP_MAX_MS = 7_500`).
3. **Crash recovery:** while a party runs, the server refreshes `in_party_since = NOW()` every 5 seconds. If the server dies with `kill -9`, heartbeats stop and the lock automatically expires **15 seconds** after the last heartbeat, so nobody is locked forever. Heroes keep what was saved on the last new floor.

## Titles and floor records (step 024, owner steps by hand)
The columns `chosen_title` and `best_floor10_tenths` also come with `db:migrate`. The site and game still work before they are there.

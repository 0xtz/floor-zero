# 031: party rooms on Railway, the rest stays on Vercel

Decided by the user on 2026-12-31: site, game, login and saves stay on Vercel.
Railway runs only the party server (`/ws/party`). Replaces the "everything on Railway" plan of 009.

## How it fits together
- The browser gets the game from Vercel as now.
- At the gate, `GET /api/rooms` on Vercel answers `{ has_rooms, url, ticket }`:
  `url` is the Railway address, `ticket` is a short-lived signed note "this is user X" (HMAC with `ROOMS_SECRET`, 60 s).
  No login cookie has to cross to the other address.
- The browser opens `wss://<railway>/ws/party?ticket=...`. Railway checks the ticket and the `Origin`
  (only the Vercel addresses in `ROOMS_ORIGINS`), then loads and saves the hero straight from Neon by user id.
- Same Docker image on Railway as now, started in a rooms-only mode: no pages, only `/ws/party` and `/health`.
- Both sides must run the same `surface.wasm`: Railway answers its wasm version, and the browser says
  "the game was updated, reload" when they differ, instead of a broken party.

## Variables
- Vercel: `HAS_ROOMS=1`, `ROOMS_URL`, `ROOMS_SECRET`
- Railway: `DATABASE_URL`, `ROOMS_SECRET` (the same one), `ROOMS_ORIGINS`
- `ROOMS_SECRET`: new, 32 random bytes, never in git

## Files
`site/src/routes/api/rooms.ts`, `site/server.ts`, `site/src/rooms/lobby.ts` (if needed), `game/web/src/party.ts`,
`docs/online.md`, `Dockerfile` (start command only if needed)

## Not in this step
Moving anything else off Vercel. A second room server (rooms live in memory: one copy only).

## Done when
- [x] locally: site on one port, rooms server on another, a party of two plays floor 1 and both heroes are saved
- [x] a bad, old or copied-to-another-user ticket is refused, and a foreign page is refused
- [x] site typecheck and tests, game tests, blood check and test pass
- [ ] online: two browsers on the Vercel address play a party through Railway
- [ ] the user has played it and said it works
- [x] (added by the user) plain `./run.sh serve` also starts the party server on 8082, so the gate hint and parties work locally

## Open
- A tab that still has the old hero can save over the trip after it is over (tried: Vercel answers 200). `server.ts` alone
  remembers party saves in memory, Vercel cannot see that. It needs a new column in `hero_stats`, for example `party_saved_at`

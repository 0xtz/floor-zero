# 008 - One server program

## Goal
One container runs the home page, the game, login and saves. Later the party rooms live in it too.

## Rules
- New `site/server.ts`, only `Bun.serve`, no new package. The built site already has a `fetch` function to call.
  Tried on 2026-12-30: home page, `/game/surface.wasm` and a WebSocket all worked this way
- Files come from `dist/client`, everything else goes to the site. A path must stay inside that folder
- `/assets/*` has a hash in its name: keep it for a year. `/game/*` has none: `no-cache` with an `ETag`, so
  after an update nobody runs an old `map.js` with a new `surface.wasm`
- gzip for text and wasm files, made once at the start
- `GET /health` answers 200, and does not ask the database (Neon sleeps, and would be kept awake)
- The port is `PORT`, or 8080
- On SIGTERM: take no new requests, finish the open ones, end within 10 seconds
- `Dockerfile` in the root, so it can copy `game/web` (`site/public/game` is only a link to it). It does not build
  Blood: `surface.wasm` is in git. `.dockerignore`: `assets`, `.git`, `node_modules`, `.env*`
- `./run.sh serve` stays as it is. New: `./run.sh online` builds and starts the container here

## Files
`site/server.ts`, `site/package.json` (`start`), `Dockerfile`, `.dockerignore`, `run.sh`, `docs/outline.md`

## Risks
- `surface.wasm` in git can be older than the `.blood` files: note "run `./run.sh build` before a release" in step 010's list
- `vite preview` is not made for real use, so `start` must not use it any more

## Done when
- `./run.sh online` shows the home page and the game, and login and saving work with a local Postgres
- A second load of the game answers 304 for files that did not change
- `/game/../server.js` and `/.env` answer 404, and no `.env` is inside the image
- After changing one line in `map.js` and building again, a normal reload shows the change

## Progress log
- 2026-12-30: Added `site/server.ts`, `site/server.test.ts`, `Dockerfile`, `.dockerignore`, `start`/`test` scripts in `site/package.json`, `./run.sh online`, and updated `docs/outline.md`. Verified `bun run build`, `bun run typecheck`, `bun test server.test.ts`, Docker build (368MB, non-root `bun`, ~24MiB RAM), gzip/ETag/304, path safety, sign-up/sign-in and `/api/stats` against a throwaway Postgres, `map.js` reload cache busting, and `docker stop` (~0.2s, exit code 0).

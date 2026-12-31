# 030: game/web in TypeScript

The user asked on 2026-12-31: the browser code of the game moves from JavaScript to TypeScript.
The game must play exactly the same after this step. Only the language changes.

## What to do
- Move every hand-written `game/web/*.js` into `game/web/src/*.ts` with `git mv` (history stays), and type it.
  `strict: true`. No `any` except at the wasm memory and JSON edges, and name those with a type.
- Tests `game/web/*.test.mjs` become `game/web/src/*.test.ts`, run with `bun`.
- `game/web/art/catalog.js` is written by `assets/build_art.py`: leave it as JS, or let the script write `.ts`. Pick one and say so.
- Build: `bun build` turns `game/web/src` into plain JS that the browser loads. Output goes to a git-ignored folder
  (for example `game/web/dist/`). `index.html`, `room_test.html`, `sounds.html` load the built files.
- `./run.sh build` also builds the TS. `./run.sh serve` keeps working (watch mode or a build first, your choice, say which).
- `Dockerfile` builds the TS too, so the container serves the built game.
- `game/web/tsconfig.json`, and one typecheck command (TypeScript is already in `site/`).
- Update file names in comments in `site/src`, `site/server.ts`, `docs/`, `AGENTS.md` that point at the old `.js` files.

## Not in this step
- No new classes, factories or injection yet. First the same code with types. Better structure is the next step,
  file by file, once the types show where it is needed.
- No change in behavior, numbers, texts or look.

## Done when
- [x] typecheck passes with no errors
- [x] all game/web tests pass with bun
- [x] `./run.sh build`, then in `/home/tz/.local/blood/src/.blood/ui-preview`:
      `/home/tz/.local/blood/blood --db db check preview` and `... test preview` pass
- [x] `bun run --cwd site typecheck` and `bun run --cwd site test` pass
- [x] the game opens on http://localhost:8080, town, Guild, dungeon gate hint, a fight and a party room work as before
- [ ] the user has played it and said it works

# Floor Zero — Docs Outline

Single index of docs, scripts, and key files so you don't need to search the repo.

## Quick start (`run.sh`)
- `./run.sh` or `./run.sh all` — rebuild all `.blood` files of `game/` in `game/blood-tmp`, copy only `surface.wasm` into `game/web/` (preserves `index.html`, `style.css`, `render.ts`), then serve at `http://localhost:8080`
- `./run.sh art` — rebuild `game/web/art/` from the images in `assets/`
- `./run.sh build` — build only: the wasm, and `game/web/src` (TypeScript) into `game/web/dist` (not in git)
- `./run.sh serve` or `./run.sh dev` — serve only: skips the wasm, builds the TypeScript once at the start, and starts the party server on port 8082 next to it. After an edit there: `bun run --cwd site build:game`, then reload
- `bun run --cwd site typecheck` checks site and game, `bun run --cwd site test:game` runs the tests in `game/web/src`
- `./run.sh online` — build the Docker image (`Dockerfile` + `site/server.ts`) and run it on port 8081 (override with `PORT`; pass an env file via `ONLINE_ENV`)
- `./run.sh vercel --prod` — release to the real address, see [online.md](online.md)
- Override defaults with env vars: `BLOOD=/path/to/blood`, `PORT=8080`, `PREVIEW_HEIGHT=360`

## Project docs
- [AGENTS.md](../AGENTS.md) — project goal, core loop, rules, scope boundaries, and working rules
- [tasks/progress.md](../tasks/progress.md) — step-by-step checklist; tick only after testing confirms it works
- [docs/blood-ui.md](blood-ui.md) — toolchain paths, `pkg/ui` + `pkg/ui/web` API notes, text clipping gotcha, corner rivet pattern, and wasm/FFI rules

- [docs/monsters.md](monsters.md) — monster sprites, and which floor uses which

## Map of the Blood code (`game/`)
One package, one `namespace preview`: a folder only says where to look. Each file does one job, the sentence here is also at its top. Rules never use screens: `content` and `map` <- `dungeon` <- `hero` and `town` <- `screens` <- `party` <- `exports`. What breaks that today: [tasks/032](../tasks/032-split-code.md).

### game/content/
- [heroes](../game/content/heroes.blood) — The heroes anyone can look like, and the stats of a new hero.
- [skills](../game/content/skills.blood) — The two skills of each hero, with all their numbers.
- [helpers](../game/content/helpers.blood) — Who the Guild hires out: roles, ranks, prices and their share of the XP.
- [monsters](../game/content/monsters.blood) — Every monster, written once. Any dungeon may use any of them.
- [deep_caves](../game/content/deep_caves.blood) — The Deep Caves: which monsters wait on each floor, how many, how fast, and its picture.
- [difficulty](../game/content/difficulty.blood) — The same for every dungeon: how fast monsters come, the numbers of the rush, and how much more there is for more fighters.
- [items](../game/content/items.blood) — Everything the Guild sells or a chest and a monster can give.
- [titles](../game/content/titles.blood) — The titles, and what each one asks for.

### game/map/
- [deep_caves](../game/map/deep_caves.blood) — The walls of every floor of the Deep Caves, traced over its painting.
- [first_town](../game/map/first_town.blood) — The first town: its walls, its spots and its picture.
- [guild](../game/map/guild.blood) — The walls of the Guild, and the places in it he can use.
- [walk](../game/map/walk.blood) — How anyone walks: tiles, walls, and sliding around corners.
- [find_way](../game/map/find_way.blood) — The way to a tapped spot in the Guild, around its furniture.
- Tests: [rooms_tests](../game/map/rooms_tests.blood), [walk_tests](../game/map/walk_tests.blood)

### game/dungeon/
- [types](../game/dungeon/types.blood) — What is in a dungeon: fighters, monsters, stones and things on the floor, and the states they can be in.
- [fighter](../game/dungeon/fighter.blood) — One hero or helper in the dungeon: is he up, in the air or guarded, and how his waits pass.
- [floor](../game/dungeon/floor.blood) — One floor: its room, its doors, how many monsters and kills it has for who is there, and arriving on it.
- [spawn](../game/dungeon/spawn.blood) — Where and when monsters come out of the cracks, alone or as a pack.
- [rush](../game/dungeon/rush.blood) — The monster rush: when it comes, its warning, its end and its crystal.
- [chase](../game/dungeon/chase.blood) — Seeing somebody, and walking to him around walls.
- [monsters](../game/dungeon/monsters.blood) — What monsters do: pick a target, chase, strike and rest.
- [combat](../game/dungeon/combat.blood) — A hit on a monster, by hand or by anything else, and what the dead leave behind.
- [skills](../game/dungeon/skills.blood) — The hero skills at work: dash, ring, shot, guard, heal, rage and chill.
- [props](../game/dungeon/props.blood) — What lies or flies in the dungeon: bombs, blasts, bolts, shots and opened chests.
- [loot](../game/dungeon/loot.blood) — Stones, crystals, fangs and chests: how often, how much, and picking them up.
- [helpers](../game/dungeon/helpers.blood) — What a helper does in a fight: his role, his skill and his hits.
- [follow](../game/dungeon/follow.blood) — How a helper keeps up with the one he follows.
- Tests: [floor_tests](../game/dungeon/floor_tests.blood), [spawn_tests](../game/dungeon/spawn_tests.blood), [rush_tests](../game/dungeon/rush_tests.blood), [monsters_tests](../game/dungeon/monsters_tests.blood), [combat_tests](../game/dungeon/combat_tests.blood), [helpers_tests](../game/dungeon/helpers_tests.blood)

### game/hero/
- [model](../game/hero/model.blood) — Everything the game knows about one hero, and the short questions about it.
- [stats](../game/hero/stats.blood) — Levels, stat points, what gear adds, and the three abilities he earns by how he plays.
- [titles](../game/hero/titles.blood) — Titles, and the best time for each floor.
- [health](../game/hero/health.blood) — How he loses HP, gets it back, falls and dies.
- [fight](../game/hero/fight.blood) — What he does to monsters: swings, skills, their waits, and the reward.
- [helpers](../game/hero/helpers.blood) — The helpers who came along with him.
- [items](../game/hero/items.blood) — What he carries: gold, gear, potions, and what he picks up on a floor.
- [trip](../game/hero/trip.blood) — One trip: through the gate, down the stairs, and home again.
- [tick](../game/hero/tick.blood) — One moment of the game alone: the keys, the windows, the hero, then the world.
- [save](../game/hero/save.blood) — The saved hero: writing it as a list of numbers, and reading every older one.
- [settings](../game/hero/settings.blood) — The settings the hero keeps: look, sound, zoom, and what only the browser can do.
- Tests: [stats_tests](../game/hero/stats_tests.blood), [titles_tests](../game/hero/titles_tests.blood), [health_tests](../game/hero/health_tests.blood), [items_tests](../game/hero/items_tests.blood), [skills_tests](../game/hero/skills_tests.blood), [trip_tests](../game/hero/trip_tests.blood), [tick_tests](../game/hero/tick_tests.blood), [save_tests](../game/hero/save_tests.blood), [helpers_tests](../game/hero/helpers_tests.blood), [helper_roles_tests](../game/hero/helper_roles_tests.blood), [balance_tests](../game/hero/balance_tests.blood)

### game/town/
- [town](../game/town/town.blood) — Walking in town: the fire, the gate and the steps of the Guild.
- [guild](../game/town/guild.blood) — Inside the Guild: its door, what Mumble says, and walking to a tapped place.
- [hire](../game/town/hire.blood) — The helpers for hire: who stands there, their price, hiring and sending away.
- [shop](../game/town/shop.blood) — The Guild's list: choosing with the keys, buying and selling.
- Tests: [shop_tests](../game/town/shop_tests.blood), [town_tests](../game/town/town_tests.blood), [guild_tests](../game/town/guild_tests.blood), [hire_tests](../game/town/hire_tests.blood)

### game/screens/
- [theme](../game/screens/theme.blood) — Colors, buttons, tiles and screen widths used by every screen.
- [hud](../game/screens/hud.blood) — The bars and buttons over the map.
- [hotbar](../game/screens/hotbar.blood) — The bar of keys at the bottom: attack, jump, skills and items.
- [hero_sheet](../game/screens/hero_sheet.blood) — The hero sheet: stats, titles, skills, gear and what he carries.
- [shop](../game/screens/shop.blood) — The window of the Guild's list.
- [helper_card](../game/screens/helper_card.blood) — The card of a helper for hire.
- [settings](../game/screens/settings.blood) — The settings window: the hero picker, the game and the account.
- [map_numbers](../game/screens/map_numbers.blood) — What the map draws, as a list of numbers for the browser.
- [victory](../game/screens/victory.blood) — The panel after the first win on floor 10.
- [draw](../game/screens/draw.blood) — Puts all screens together, the one place that decides what is shown.
- [messages](../game/screens/messages.blood) — Every message a button can send, and what it does.
- Tests: [screens_tests](../game/screens/screens_tests.blood)

### game/party/
- [types](../game/party/types.blood) — A party: its heroes, the keys they hold, and the rules in numbers.
- [room](../game/party/room.blood) — Before the trip: joining with a save, and hiring helpers.
- [rules](../game/party/rules.blood) — The rules only a party has: falling and helping up, stairs that wait for everybody, and sharing.
- [lost](../game/party/lost.blood) — A player without a connection: the computer walks and fights for him.
- [step](../game/party/step.blood) — One moment of a party: every hero in turn, then the world once.
- [state](../game/party/state.blood) — What the server sends to each browser, and what a hero takes home.
- Tests: [room_tests](../game/party/room_tests.blood), [fall_tests](../game/party/fall_tests.blood), [stairs_tests](../game/party/stairs_tests.blood), [sharing_tests](../game/party/sharing_tests.blood), [lost_tests](../game/party/lost_tests.blood), [state_tests](../game/party/state_tests.blood), [step_tests](../game/party/step_tests.blood)

### game/exports/
- [hero](../game/exports/hero.blood) — What the browser calls for the hero alone: each moment, save, settings, look, art and room.
- [party](../game/exports/party.blood) — What the server and the browser call for a party.

### game/
- [bots_tests](../game/bots_tests.blood) — For many tests: heroes, parties and gear to start with, and bots that play.

## Other key files
- [assets/build_art.py](../assets/build_art.py) — turns `assets/heroes` and `assets/monsters` sheets into `game/web/art/`
- [game/web/src/account.ts](../game/web/src/account.ts) — profile menu and cloud save; the rules are in [sync_choice.ts](../game/web/src/sync_choice.ts), checked by `bun game/web/src/account.test.ts`
- [game/web/src/icons.ts](../game/web/src/icons.ts) — draws the item pictures in the shop
- [game/web/src/stage.ts](../game/web/src/stage.ts) — plays the hero in town
- [game/web/index.html](../game/web/index.html) — full-viewport host shell, Google Fonts loader, and font-ready boot script
- [game/web/style.css](../game/web/style.css) — Core Keeper Cavern palette tokens, `#surface` layout, loader screen, and error banner styles
- [game/web/src/render.ts](../game/web/src/render.ts) — customized `FACES` table (`Silkscreen` for display/bold, `JetBrains Mono` for body/mono)
- [game/web/surface.wasm](../game/web/surface.wasm) — compiled Blood UI wasm bundle (generated by `./run.sh build`)
- [site/server.ts](../site/server.ts) — single Bun production server for the home page, `/game/*`, `/health`, login and saves (checked by `bun run test` in `site/`)
- [site/src/rooms/lobby.ts](../site/src/rooms/lobby.ts) — party rooms: code, places, Ready, countdown and all limits; [room.ts](../site/src/rooms/room.ts) walks the players, checked by `bun run test` in `site/`
- [game/web/src/party.ts](../game/web/src/party.ts) — the question at the dungeon gate, the room window and walking with friends (styles in `party.css`, drawing in [room_view.ts](../game/web/src/room_view.ts), also used by `room_test.html`)
- [site/src/routes/about.tsx](../site/src/routes/about.tsx) — public `/about` page ("About the game"); its numbers are in [site/src/data/game_data.ts](../site/src/data/game_data.ts), checked against the Blood code by `web/src/account.test.ts`; see [tasks/029-about-page.md](../tasks/029-about-page.md)
- [Dockerfile](../Dockerfile) — multi-stage Bun container image for the site and game

## Blood repo docs (`~/.local/blood/src/`, outside this repo)
- [pkg/ui/README.md](../../../.local/blood/src/pkg/ui/README.md) — `pkg/ui` overview
- [pkg/ui/web/README.md](../../../.local/blood/src/pkg/ui/web/README.md) — browser host adapter
- [tools/ui-preview/README.md](../../../.local/blood/src/tools/ui-preview/README.md) — preview build script and wire contract
- [tools/ui-preview/frame.blood](../../../.local/blood/src/tools/ui-preview/frame.blood) — `@export` wrapper template
- [docs/guide/ffi.md](../../../.local/blood/src/docs/guide/ffi.md) — `@export` and `wasm32` rules
- [docs/targets.md](../../../.local/blood/src/docs/targets.md) — build targets

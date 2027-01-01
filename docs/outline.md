# Floor Zero — Docs Outline

Single index of docs, scripts, and key files so you don't need to search the repo.

## Quick start (`run.sh`)
- `./run.sh` or `./run.sh all` — build the package `game/` (`game/package.blood`) into `game/web/surface.wasm` (preserves `index.html`, `styles/`, `src/`), then serve at `http://localhost:8080`
- `./run.sh art` — rebuild `game/web/art/` from the images in `assets/`
- `./run.sh build` — build only: the wasm, and `game/web/src` (TypeScript) into `game/web/dist` (not in git)
- `./run.sh serve` or `./run.sh dev` — serve only: skips the wasm, builds the TypeScript once at the start, and starts the party server on port 8082 next to it. After an edit there: `bun run --cwd site build:game`, then reload
- `bun run --cwd site typecheck` checks site and game, `bun run --cwd site test:game` runs the tests in `game/web/src`
- `./run.sh online` — build the Docker image (`Dockerfile` + `site/server.ts`) and run it on port 8081 (override with `PORT`; pass an env file via `ONLINE_ENV`)
- Override defaults with env vars: `BLOOD=/path/to/blood`, `PORT=8080`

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
- `deep_caves_2`, `_3`, `_4`, `_7`, `_8`, `_9` in `game/map/` — The walls of the big floors: 4, 8 or 16 pictures as one open room. Made by `assets/build_floors.py`.
- [pictures](../game/map/pictures.blood) — How the pictures of a big floor lie beside each other, and where its doors are.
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
- [spit](../game/dungeon/spit.blood) — A monster that spits: it stops away from its target and shoots.
- [armour](../game/dungeon/armour.blood) — A monster that is armoured in front.
- [swoop](../game/dungeon/swoop.blood) — A monster that swoops through its target and flies off.
- [slam](../game/dungeon/slam.blood) — A monster that slams the ground all around it.
- [charge](../game/dungeon/charge.blood) — A monster that aims, runs in a straight line, and is stunned at a wall.
- [swarm](../game/dungeon/swarm.blood) — Monsters that call each other and come from different sides.
- [loot](../game/dungeon/loot.blood) — Stones, crystals, fangs and chests: how often, how much, and picking them up.
- [helpers](../game/dungeon/helpers.blood) — What a helper does in a fight: his role, his skill and his hits.
- [follow](../game/dungeon/follow.blood) — How a helper keeps up with the one he follows.
- Tests: [floor_tests](../game/dungeon/floor_tests.blood), [spawn_tests](../game/dungeon/spawn_tests.blood), [rush_tests](../game/dungeon/rush_tests.blood), [monsters_tests](../game/dungeon/monsters_tests.blood), [combat_tests](../game/dungeon/combat_tests.blood), [helpers_tests](../game/dungeon/helpers_tests.blood), [minds_tests](../game/dungeon/minds_tests.blood), [moves_tests](../game/dungeon/moves_tests.blood), [charge_tests](../game/dungeon/charge_tests.blood)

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
- Tests: [stats_tests](../game/hero/stats_tests.blood), [titles_tests](../game/hero/titles_tests.blood), [health_tests](../game/hero/health_tests.blood), [items_tests](../game/hero/items_tests.blood), [skills_tests](../game/hero/skills_tests.blood), [trip_tests](../game/hero/trip_tests.blood), [tick_tests](../game/hero/tick_tests.blood), [save_tests](../game/hero/save_tests.blood), [helpers_tests](../game/hero/helpers_tests.blood), [helper_roles_tests](../game/hero/helper_roles_tests.blood), [balance_tests](../game/hero/balance_tests.blood), [big_floors_tests](../game/hero/big_floors_tests.blood)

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

### game/sound/ — every sound and music, made from numbers (no audio files)
- [voices](../game/sound/voices.blood) — The building blocks: a seeded dice, ringing modes, filtered noise and loose grains.
- [materials](../game/sound/materials.blood) — What things are made of: how their modes lie, ring and how strong they are.
- [tone](../game/sound/tone.blood) — A held note of many overtones: horn, bowed string, growl.
- [room](../game/sound/room.blood) — The stone hall, and the last pass over a sound: soft ends and its place in the loudness order.
- [catalog](../game/sound/catalog.blood) — Every sound by its number: kinds, length, loudness.
- [moves](../game/sound/moves.blood) — Step, jump, landing, dash.
- [hits](../game/sound/hits.blood) — Swing, hit, Power Strike, being hurt, armour, falling.
- [monsters](../game/sound/monsters.blood) — Windup, attack and death of a big beast, spit, stamp and slam.
- [cries](../game/sound/cries.blood) — The voices of the other monsters: slime, goblin, critter, frog, shell, stone, ghost.
- [dungeon](../game/sound/dungeon.blood) — Breaking wall, bomb, stone, chest, stairs, war horn.
- [skills](../game/sound/skills.blood) — Blade ready, bolt, heal, shield, rage, cold.
- [music](../game/sound/music.blood) — The three loops: their length and strength, put into the cave.
- [score](../game/sound/score.blood) — The theme, and how a line is played: phrasing, timing, who plays.
- [town_music](../game/sound/town_music.blood) — The theme warm and whole: harp, felt piano, flute, cello, music box.
- [dungeon_music](../game/sound/dungeon_music.blood) — Broken pieces of the theme, low cellos, far choir, drips.
- [boss_music](../game/sound/boss_music.blood) — The theme darkened: horn, low strings, war drum, choir.
- [instruments](../game/sound/instruments.blood) — Harp, felt piano, music box, drums.
- [held](../game/sound/held.blood) — Cello, wooden flute, horn, choir.
- [hall](../game/sound/hall.blood) — The long echo of the music.
- Tests: [sound_tests](../game/sound/sound_tests.blood), [music_tests](../game/sound/music_tests.blood)

### game/exports/
- [frame](../game/exports/frame.blood) — What the browser calls to open, step and draw the screen. Copied from Blood's `tools/ui-preview`.
- [hero](../game/exports/hero.blood) — What the browser calls for the hero alone: each moment, save, settings, look, art and room.
- [party](../game/exports/party.blood) — What the server and the browser call for a party.
- [sound](../game/exports/sound.blood) — The samples of a sound or a music.

### game/
- [bots_tests](../game/bots_tests.blood) — For many tests: heroes, parties and gear to start with, and bots that play.

## Other key files
- [assets/build_art.py](../assets/build_art.py) — turns `assets/heroes` and `assets/monsters` sheets into `game/web/art/`
- [assets/build_floors.py](../assets/build_floors.py) — joins several room pictures to one big floor without inner walls, and writes its walls for Blood
- [game/web/src/account.ts](../game/web/src/account.ts) — profile menu and cloud save; the rules of saving are in `save/`
- [game/web/src/icons.ts](../game/web/src/icons.ts) — draws the item pictures in the shop
- [game/web/src/stage.ts](../game/web/src/stage.ts) — plays the hero in town
- [game/web/src/sound.ts](../game/web/src/sound.ts) — which sound plays when, and getting its samples from the wasm
- [game/web/src/audio.ts](../game/web/src/audio.ts) — plays sounds and music, and keeps the volumes
- [game/web/sounds.html](../game/web/sounds.html) — a page to listen to every sound and music
- [game/web/index.html](../game/web/index.html) — full-viewport host shell, Google Fonts loader, and font-ready boot script
- `game/web/styles/` — the looks of the game page, one file for each part. `index.html` links them, the order counts
- [game/web/surface.wasm](../game/web/surface.wasm) — compiled Blood UI wasm bundle (generated by `./run.sh build`)
- [site/server.ts](../site/server.ts) — single Bun production server for the home page, `/game/*`, `/health`, login and saves (checked by `bun run test` in `site/`)
- [site/src/rooms/lobby.ts](../site/src/rooms/lobby.ts) — party rooms: code, places, Ready, countdown and all limits; checked by `bun run test` in `site/`
- `site/src/styles/` — the looks of the site. [home.css](../site/src/styles/home.css) lists the files, the order counts
- [site/src/routes/about.tsx](../site/src/routes/about.tsx) — public `/about` page ("About the game"); its parts are in `site/src/components/about/`, its numbers in [game_data.ts](../site/src/data/game_data.ts) and [blood_numbers.ts](../site/src/shared/blood_numbers.ts), checked against the Blood code by `web/src/same_numbers.test.ts`; see [tasks/029-about-page.md](../tasks/029-about-page.md)
- [Dockerfile](../Dockerfile) — multi-stage Bun container image for the site and game

## Browser code by folder (`game/web/src/`)
`window.ts` runs the game: each frame it steps Blood and calls the folders below. The Blood code decides, they only show.

### window/ — the parts of `window.ts`, one open game
- [hero_save.ts](../game/web/src/window/hero_save.ts) — The save of the hero between the game and this browser. blood checks the numbers on load,.
- [load_wasm.ts](../game/web/src/window/load_wasm.ts) — Loads the compiled game, and counts which version it is.
- [map_game.ts](../game/web/src/window/map_game.ts) — What the map may ask and tell the game, see MapGame in map/types.ts. in a party the friends' server answers.
- [open_game.ts](../game/web/src/window/open_game.ts) — One open game in WebAssembly: its handle, and memory for what goes in and out.
- [party_state.ts](../game/web/src/window/party_state.ts) — A party trip runs on the server: puts its state into the game here, and walks my own hero until the server answers.
- [planes.ts](../game/web/src/window/planes.ts) — The lists of a frame (boxes, texts, buttons) as buffers in the memory of the game. each one grows when it is too small.
- [read_frame.ts](../game/web/src/window/read_frame.ts) — Reads one finished step of the game out of its memory: what to draw, and the buttons and texts.
- [settings_window.ts](../game/web/src/window/settings_window.ts) — The settings window is drawn by blood, the volumes live in audio.ts and the hero in the account. this carries them back and forth.

### host/ — starts the game and gives it keys, mouse and focus
- [access_node.ts](../game/web/src/host/access_node.ts) — What one page element of the game looks like from outside: its place, its words for screen readers, and hiding it.
- [events.ts](../game/web/src/host/events.ts) — Small questions about keys, focus and page elements.
- [fail.ts](../game/web/src/host/fail.ts) — Tells the player that the game cannot run.
- [frame_digest.ts](../game/web/src/host/frame_digest.ts) — One number for a whole frame, to see if it changed.
- [page_parts.ts](../game/web/src/host/page_parts.ts) — What the host adds to the page: canvases on top, its style, and the lines for screen readers.
- [semantics.ts](../game/web/src/host/semantics.ts) — Real page elements for everything Blood draws: focus, clicks, keys and screen readers. one long function, it shares its variables.
- [start.ts](../game/web/src/host/start.ts) — Starts a surface: loads it, runs its frames and hands it the events. one long function, it shares its variables.

### render/ — paints the windows and texts of Blood
- [bands.ts](../game/web/src/render/bands.ts) — Sorts quads, strokes and texts into the bands and layers they are drawn in.
- [clip.ts](../game/web/src/render/clip.ts) — Clips, rounded corners, and the focus frame that is not drawn.
- [colors.ts](../game/web/src/render/colors.ts) — Reads the colors and gradients that Blood packs into numbers.
- [quads.ts](../game/web/src/render/quads.ts) — Draws boxes on a 2d canvas.
- [renderer.ts](../game/web/src/render/renderer.ts) — Draws a whole frame on a 2d canvas.
- [strokes.ts](../game/web/src/render/strokes.ts) — Draws lines and curves on a 2d canvas.
- [text.ts](../game/web/src/render/text.ts) — Fonts, and drawing the texts of a frame.
- [types.ts](../game/web/src/render/types.ts) — What the painters share: colors, clips and the layers of a frame.

### map/ — the town, the Guild and the dungeon with everyone in it
- [art.ts](../game/web/src/map/art.ts) — Pictures: loading them, and showing one cell of a sheet.
- [camera.ts](../game/web/src/map/camera.ts) — How the camera follows the hero, looks ahead and shakes.
- [draw.ts](../game/web/src/map/draw.ts) — Draws one moment of the map from the numbers of Blood.
- [early.ts](../game/web/src/map/early.ts) — A tap a moment too early still counts.
- [elements.ts](../game/web/src/map/elements.ts) — The page elements of the map, made once.
- [hit_feel.ts](../game/web/src/map/hit_feel.ts) — How heavy a hit looks: the monster and the swing hold still for a moment.
- [keys.ts](../game/web/src/map/keys.ts) — Keys and taps on the map.
- [monsters.ts](../game/web/src/map/monsters.ts) — Draws monsters, and the cracks they come out of.
- [mumble.ts](../game/web/src/map/mumble.ts) — Draws Mumble at the counter of the Guild.
- [people.ts](../game/web/src/map/people.ts) — Draws heroes, helpers and who is for hire.
- [props.ts](../game/web/src/map/props.ts) — Draws bombs, bolts, chests and what skills leave behind.
- [room.ts](../game/web/src/map/room.ts) — The room: its picture, its light, and what hides who stands behind it.
- [rules.ts](../game/web/src/map/rules.ts) — What the map reads out of read_surface_tick, and the keys to walk. numbers Blood knows too are in site/src/shared/blood_numbers.ts.
- [sparks.ts](../game/web/src/map/sparks.ts) — Sparks where a monster is hit.
- [weapon_trail.ts](../game/web/src/map/weapon_trail.ts) — The trail of each weapon, and when each pose of a swing is shown.
- [state.ts](../game/web/src/map/state.ts) — What the map remembers from one frame to the next.
- [types.ts](../game/web/src/map/types.ts) — Who and what is on the map, and what the map asks the game.
- [update_map.ts](../game/web/src/map/update_map.ts) — Runs the map: each frame it sends the held keys to Blood and draws the answer.

### party/ — playing with friends
- [banners.ts](../game/web/src/party/banners.ts) — The bars over the game: the room bar (in town and dungeon), lying down, watching, connection lost.
- [connection.ts](../game/web/src/party/connection.ts) — Coming in, staying connected, coming back after a cut, and leaving.
- [create_party.ts](../game/web/src/party/create_party.ts) — Playing with friends: what window.ts gets of it.
- [gate.ts](../game/web/src/party/gate.ts) — The question at the dungeon gate, and the buttons of the window.
- [room_bar.ts](../game/web/src/party/room_bar.ts) — The buttons of the room bar: copy the link, Helpers, Watch; and Ready at the gate.
- [messages.ts](../game/web/src/party/messages.ts) — The texts for what the party server says, and sending. the messages themselves are in site/src/shared/party_protocol.ts.
- [rejoin_code.ts](../game/web/src/party/rejoin_code.ts) — The room this tab goes back to after a reload.
- [room.ts](../game/web/src/party/room.ts) — The room: joining in town, returning from trips, and helper cards.
- [state.ts](../game/web/src/party/state.ts) — What the party knows right now. every file here reads and changes it.
- [town.ts](../game/web/src/party/town.ts) — Friends standing and walking in town: picture only, 120 ms late smooth interpolation.
- [town.test.ts](../game/web/src/party/town.test.ts) — Tests: town friend interpolation and Guild hiding.
- [trip.ts](../game/web/src/party/trip.ts) — The dungeon with friends: what the server says, my own steps before it answers, and what the map draws.
- [window.ts](../game/web/src/party/window.ts) — The window at the gate: asking, waiting, and the room. only its frame, room.ts fills it.

### save/ — the hero in this browser and in the account
- [decide.test.ts](../game/web/src/save/decide.test.ts) — Tests: which hero counts, the one here or the one of the account. run: bun game/web/src/save/decide.test.ts.
- [decide.ts](../game/web/src/save/decide.ts) — Which hero counts, the one here or the one of the account.
- [hero_words.ts](../game/web/src/save/hero_words.ts) — Reads the numbers of a saved hero.
- [marker.ts](../game/web/src/save/marker.ts) — Whose hero is in this browser.
- [party_sync.test.ts](../game/web/src/save/party_sync.test.ts) — Tests: the account after a party trip, and a second tab. run: bun game/web/src/save/party_sync.test.ts.
- [save_help.ts](../game/web/src/save/save_help.ts) — For the tests of saves: heroes, storage, timers and answers.
- [save_queue.ts](../game/web/src/save/save_queue.ts) — Sends the newest save to the account: waits a moment, tries again when offline, and once more when the page closes.
- [save_slot.test.ts](../game/web/src/save/save_slot.test.ts) — Tests: a hero the game cannot load is kept and comes back. run: bun game/web/src/save/save_slot.test.ts.
- [save_slot.ts](../game/web/src/save/save_slot.ts) — The hero in this browser, and the kept ones the game could not load.
- [sync.test.ts](../game/web/src/save/sync.test.ts) — Tests: sending the hero to the account and taking him from there. run: bun game/web/src/save/sync.test.ts.
- [sync_runner.ts](../game/web/src/save/sync_runner.ts) — Keeps the hero of the account up to date. no page elements here, so the tests run without a browser.
- [types.ts](../game/web/src/save/types.ts) — A saved hero and whose he is.

### Shared by game, site and party server (`site/src/shared/`)
A fixed value has one home. What two of them need is here, what only one file needs stays in that file.
It is in `site/src` because the party server on Railway only gets that folder.
- [avatars.ts](../site/src/shared/avatars.ts) — The heroes a player can choose: names, colors, pictures and their two skills.
- [blood_numbers.ts](../site/src/shared/blood_numbers.ts) — The numbers of the Blood code that browser, server or site need too. each has the name of its Blood constant,.
- [game_exports.ts](../site/src/shared/game_exports.ts) — What surface.wasm exports, and how much room its answers need. the browser and the party server run the same file.
- [party_protocol.ts](../site/src/shared/party_protocol.ts) — What the browsers and the party server say to each other. a change here changes both sides, and needs a new PARTY_VERSION.
- [sound_settings.ts](../site/src/shared/sound_settings.ts) — The volumes this browser keeps. the game and the Settings page of the site read and write the same ones.

### Party server (`site/src/rooms/`)
- [hire_helpers.ts](../site/src/rooms/hire_helpers.ts) — Takes the helpers of the room along when the trip starts, and lets their owners pay.
- [lobby.test.ts](../site/src/rooms/lobby.test.ts) — Tests: friends meet in a room, count down and start.
- [lobby_town.test.ts](../site/src/rooms/lobby_town.test.ts) — Tests: town positions, ready toggle, shopping before the trip, and two trips in a row.
- [lobby.ts](../site/src/rooms/lobby.ts) — The party rooms: 2 or 3 friends meet with a code, walk in town, ready up and go down together.
- [lobby_helpers.test.ts](../site/src/rooms/lobby_helpers.test.ts) — Tests: helpers hired in the room, and who pays when.
- [lobby_limits.test.ts](../site/src/rooms/lobby_limits.test.ts) — Tests: how many rooms, tabs and wrong codes, bad messages, and coming back mid-trip.
- [lobby_messages.ts](../site/src/rooms/lobby_messages.ts) — What browsers may say in the lobby, the answers, and the limits.
- [party_dungeon.ts](../site/src/rooms/party_dungeon.ts) — One party in the compiled game: opens it, and turns the calls of surface.wasm into words, texts and answers.
- [party_game.test.ts](../site/src/rooms/party_game.test.ts) — Tests: one party trip: keys, lost and coming back, saves.
- [party_game.ts](../site/src/rooms/party_game.ts) — Runs one real party dungeon on the server with the same surface.wasm as playing alone.
- [party_offers.ts](../site/src/rooms/party_offers.ts) — Who the Guild offers a player in the room.
- [party_player.ts](../site/src/rooms/party_player.ts) — One player of a party that runs: what the lobby gives, and what the trip remembers about him.
- [refresh_hero.ts](../site/src/rooms/refresh_hero.ts) — Reads the hero and his helper offers again after he bought something in town.
- [town_places.ts](../site/src/rooms/town_places.ts) — Passes on where friends stand in town, and stops who sends too much.
- [party_room.ts](../site/src/rooms/party_room.ts) — One room with its players and helpers: who is ready, who is hired, and what everybody sees.
- [party_saves.ts](../site/src/rooms/party_saves.ts) — Saves the heroes of a party to the database, one write at a time for each, and tries again when it fails.
- [party_wire.ts](../site/src/rooms/party_wire.ts) — The bytes of a party trip on the server: what the keys say, and packing the state.
- [room.ts](../site/src/rooms/room.ts) — What the party rooms and the dungeon of a party share: how many players, how fast, and the compiled game.
- [start_party.ts](../site/src/rooms/start_party.ts) — From a full room to a running dungeon: locks the accounts, loads the heroes again, starts the party.
- [test_help.ts](../site/src/rooms/test_help.ts) — For the tests of the party server: the real game, and a socket that remembers what it was sent.
- [ticket.test.ts](../site/src/rooms/ticket.test.ts) — Tests: the ticket that proves who opens a party socket.
- [ticket.ts](../site/src/rooms/ticket.ts) — The note a browser takes from the site to the party server: "this is user X", signed with ROOMS_SECRET.
- [wrong_codes.ts](../site/src/rooms/wrong_codes.ts) — Counts wrong room codes for each account, so nobody finds a room by guessing.

### Styles of the game page (`game/web/styles/`)
- [danger.css](../game/web/styles/danger.css) — What hurts: the monster rush, cracks in the wall, bombs and bolts. chests too.
- [loading.css](../game/web/styles/loading.css) — The loading screen, and the error when the game cannot start.
- [page.css](../game/web/styles/page.css) — The colors, the page itself, and the profile menu.
- [party_bars.css](../game/web/styles/party_bars.css) — Over the game with friends: names, lying down, watching, connection lost.
- [party_window.css](../game/web/styles/party_window.css) — The window at the dungeon gate, and the room of the party.
- [paused.css](../game/web/styles/paused.css) — The game stands still.
- [people.css](../game/web/styles/people.css) — Heroes, helpers and monsters, and what is written over them.
- [places.css](../game/web/styles/places.css) — Doors, stairs and the places of the town with their names.
- [skills.css](../game/web/styles/skills.css) — The skills of the heroes, and the bar of the Power Strike.
- [stones.css](../game/web/styles/stones.css) — What monsters leave behind: magic stones, fangs and crystals.
- [world.css](../game/web/styles/world.css) — The town or dungeon behind everyone: painting, light, stones in the way, camp fire.

## Blood repo docs (`~/.local/blood/src/`, outside this repo)
- [pkg/ui/README.md](../../../.local/blood/src/pkg/ui/README.md) — `pkg/ui` overview
- [pkg/ui/web/README.md](../../../.local/blood/src/pkg/ui/web/README.md) — browser host adapter
- [tools/ui-preview/README.md](../../../.local/blood/src/tools/ui-preview/README.md) — preview build script and wire contract
- [tools/ui-preview/frame.blood](../../../.local/blood/src/tools/ui-preview/frame.blood) — `@export` wrapper template
- [docs/guide/ffi.md](../../../.local/blood/src/docs/guide/ffi.md) — `@export` and `wasm32` rules
- [docs/targets.md](../../../.local/blood/src/docs/targets.md) — build targets

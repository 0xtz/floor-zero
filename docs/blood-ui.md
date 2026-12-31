# Floor Zero — Blood UI (`pkg/ui` + `pkg/ui/web`) Notes

Verified against `blood 0.0.26` (`/home/tz/.local/blood/blood`) and the Blood repo at `/home/tz/.local/blood/src` (outside this repo, so VS Code does not index it).

## Toolchain
- Blood compiler: `/home/tz/.local/blood/blood` (not on default `PATH`)
- Linker tools: `/usr/bin/clang`, `/usr/bin/wasm-ld`
- Target: `wasm32-unknown-unknown --emit cdylib`

## Commands

Build the game (all `.blood` files under `game/`, sources to `game/web/surface.wasm`):
```sh
./run.sh build
```
`BLOOD_SRC=/path/to/copy` uses your own copy of the Blood folder, so two builds do not disturb each other.

Run local dev server:
```sh
python3 -m http.server 8080 -d game/web
```
Open `http://localhost:8080`.

*(First compile loads `std` + `pkg/ui` into `/home/tz/.local/blood/src/.blood/ui-preview` (~20s). Rebuilds reuse the loaded db and cache the last 8 `.wasm` modules.)*

## App contract (`ui-preview` / `pkg/ui/web`)
File must be in `namespace preview` and define:
- `pub struct Model { ... }` (default-constructible)
- `pub enum Msg { ... }` (`@derive(Copy, Eq)`)
- `pub fn draw(s: Model, mut v: ui.View<Msg>)`
- `pub fn on(mut s: Model, move change: Msg, move cmds: ui.Cmds<Msg>) -> ui.Cmds<Msg>`

Output bundle in `game/web/`:
- `surface.wasm` (~852 KB) + `abi.js`, `editor.js`, `host.js`, `render.js`, `trap.js`, `window.js` (~156 KB) + `ui.wgsl` + `index.html`.
- Host expects `@export` symbols wrapped by `/home/tz/.local/blood/src/tools/ui-preview/frame.blood`: `open_surface`, `close_surface`, `step_surface`, `edit_surface`, `read_surface_*`.

## Verified `pkg/ui` API notes
- `ui.Style` (`/home/tz/.local/blood/src/pkg/ui/style.blood:254`):
  - Corners: `corners: ui.CornerShape.Sharp` (also `Rounded`, `Squircle`, `Capsule`, `Circle`)
  - Fills/borders/ink: `bg`, `hover_bg`, `pressed_bg`, `border`, `hover_border`, `pressed_border`, `border_w`, `color`, `hover_color`, `pressed_color`
  - Layout/type: `pad: ui.Insets`, `font: ui.Font { size_pt, face, explicit_face: true }` (`ui.FACE_BOLD`, `ui.FACE_MONO`, etc.)
  - Effects: `shadow_blur`, `shadow_dy`, `shadow_alpha`, `scale`, `rotation`, `opacity`, `animate`, `transition`
- `View.rect` (`/home/tz/.local/blood/src/pkg/ui/view.blood:3000`): takes **3 args**, NOT 5:
  `v.rect("divider", ui.Box { style: divider_style, w: .Fill, h: .Fixed { pt: 2.0 } })`
- `View.button_styled(key, label, style_id, move msg)` (`/home/tz/.local/blood/src/pkg/ui/view.blood:1525`): styled button with hover/press states and keyboard activation (Enter/Space).
- **Text clipping gotcha (`ui.web`):** Wasm layout estimates text widths using proportional `system-ui` metrics, so wider pixel/mono fonts (`Silkscreen`, `JetBrains Mono`) clip on the right with `.Hug`. Always use `v.text_box(..., .Fill, .Fixed { pt: ... }, style)` and `v.button_box(..., .Fixed { pt: width }, .Fixed { pt: height }, style, move msg)`, and apply `font` + `color` directly on the text node's style (not only its parent container). A `text_box` ignores `bg`: put it in a `v.col` with the background (see the keycap in `hotbar_slot`).
- `ui.Color.from_rgb(0xRRGGBBu32, alpha)`.

## Wasm / FFI gotchas (`/home/tz/.local/blood/src/docs/guide/ffi.md`)
- **No mutable globals** between `@export` calls.
  - Option A: host passes state in/out (`mut s: S` flat `@repr(C)` or value params).
  - Option B: Blood stores state in `std.hot` behind an opaque `u64` handle (`try_box_new` / `try_box_take` / `box_put` / `try_box_drop` — used by `frame.blood`).
- JS interop: `u32` arrives signed (`x >>> 0`), `u64` is `BigInt`, scratch buffers use `blood_alloc(n, 16) >>> 0` / `blood_free(p, n)`.
- Recreate `new Uint8Array(e.memory.buffer, ...)` after any call that could trigger `memory.grow`.
- Zero wasm imports in `ui.web` (`window.ts` throws on unexpected imports).

## Key repo references
- `/home/tz/.local/blood/src/pkg/ui/README.md` — `pkg/ui` overview
- `/home/tz/.local/blood/src/pkg/ui/web/README.md` — browser host adapter
- `/home/tz/.local/blood/src/tools/ui-preview/README.md` — staging script & wire contract
- `/home/tz/.local/blood/src/tools/ui-preview/frame.blood` — `@export` wrapper template
- `/home/tz/.local/blood/src/docs/guide/ffi.md` — `@export` & wasm32 rules
- `/home/tz/.local/blood/src/docs/targets.md` — build targets

## Custom fonts & full-screen host overrides
`build.sh` copies default `render.js` (`system-ui` fonts) and `index.html` (488px preview card) into its output dir. To keep our own, `./run.sh build` lets it write to `game/blood-tmp` and copies only `surface.wasm` from there.
- `game/web/src/render/text.ts` (`FACES` table at the top): map `FACE.bold`/`semibold`/`medium` to `Silkscreen` and `FACE.regular`/`mono` to `JetBrains Mono`.
- Numbers are always JetBrains Mono: the Silkscreen link in `index.html` asks for letters and signs only (its 4 looks like a 9), so digits fall back to the next font in `FACES`. A new sign must be added to that link.
- `game/web/index.html`: load Google Fonts, link the files of `./styles/`, set `#surface` with `data-height="auto"`, and await `document.fonts.ready` (with timeout fallback) before `import('./dist/host.js')`.
- `game/web/styles/page.css` and `loading.css`: Core Keeper Cavern tokens, full-viewport `#surface`, matching loader screen, and error banner styles.

## Outer corner rivet pattern (`v.stack`)
To straddle a panel's border corners in pure Blood without negative offsets:
- Wrap in `v.stack("panel_frame", ui.Box { w: .Fixed { pt: 548.0 }, h: .Hug }, ...)`.
- Layer 1: inset panel by `pad: ui.Insets.all(4.0)` (`540pt` inner panel).
- Layer 2: full-size `v.col` with `justify: ui.Justify.SpaceBetween` holding top/bottom `rivet_row`s of `10x10pt` copper squares (`border_w: 1.0`, `border: .Some(col_bg())`).

## Game status
The steps that are built are in `tasks/progress.md`, ticked when confirmed.

## Save game
- `game/web/src/window.ts` with its `window/` folder is customized (do not overwrite it with the stock copy): `window/hero_save.ts` loads `localStorage.floor_zero_save` on open and writes it after any step that changes it.
- The save is a list of `u32` words written by `write_save` and validated by `read_save` in `game/hero/save.blood`.
- Adding words to the save, all in one change:
  - Only at the end. Never move, remove or reuse a word, and leave `SAVE_VERSION` alone: another version refuses every old hero.
  - The new layout gets a length of its own, in `read_save` (the old length becomes an `OLD_..._SAVE_WORDS`) and in `is_valid_save_length` in `site/src/lib/save-hero.ts`.
  - A test that a save of the length before still loads.
  - A new hero must have 0 in every new word. If not, teach `is_fresh_hero` in `save/hero_words.ts` about it, or kept heroes never come back.
  - `SAVE_CAP` in `site/src/shared/game_exports.ts` (128 words) must have room for it.
- A save the game refuses is never written over (`open_save_slot` in `save/save_slot.ts`). It moves to `floor_zero_save_kept`, a list of `{ words, marker }`, where `marker` says whose account it was. On a start with a new hero (`is_fresh_hero`) the newest kept one that loads comes back and leaves the list. A hero with any progress is not replaced: then both stay, and there is no button yet to get the kept one.
- If the browser has no room for the copy, nothing is saved over the refused hero.
- In the database `hero_save_history` has the words from before the first change of each hour, the newest 20 for each hero, written in the same transaction as the save. The table must exist before the site that writes it goes live, or every save to an account fails.
- The exports are named `read_surface_save` / `read_surface_load` because the preview package only allows `read_surface_*` symbols.
- Changed the code, but not the game? `bun game/web/src/replay.test.ts BEFORE.wasm` plays the same random keys in an older `surface.wasm` (copy it out of the repo first) and in the new one, and compares every number. It takes a few seconds, also prints what happened in the fights, and fails when something never happened. `--speed` measures the time per tick instead.
- Tests: after `./run.sh build`, run `blood --db db test preview` inside `/home/tz/.local/blood/src/.blood/ui-preview`.

## Content and art
- `game/content/` says who exists: heroes, monsters (each written once) and dungeons (which monster is on each floor, `deep_caves.blood`). `game/hero/` holds the rules, `game/screens/` what is shown. `current_hero` (`hero/model.blood`) is where a choice between several heroes goes, `monster_of`, `kills_needed`, `pace_of` and `dungeon_room` (`dungeon/floor.blood`) the one between several dungeons.
- `assets/heroes/` and `assets/monsters/` hold the original AI sheets. `./run.sh art` (`assets/build_art.py`) turns them into `game/web/art/` and `catalog.js`; never edit those by hand.
- The file name is the link: `art: "cave_slime"` uses `assets/monsters/cave_slime.*`.
- `run.sh` empties the preview package and copies every `.blood` file of `game/` into it, folders too. All of them are one package and `namespace preview`, so nothing is imported. Only `screens/draw.blood` goes through `build.sh`, which wants one view file and stages it as `view.blood`.
- `read_surface_art` names the images. `game/web/src/stage.ts` shows the idle hero in town (surface slot 1); `game/web/src/map/` draws the dungeon (slot 2).
- `assets/backgrounds/NAME.jpg` is an 8:3 picture from before the walkable maps, not shown now.

### Real-time world (Town & Dungeon)
- `game/map/` owns all maps, one file for each place:
  - `town_room()`: a scrollable `80×56` grid of 24 px tiles (`TOWN_TILE`, `1920×1344`; dungeon rooms keep 48 px, `tile_size` tells them apart by width) isekai starter town (`assets/maps/town.jpg` → `game/web/art/maps/town.webp`) with solid castle walls, cottages, campfire park (`HEAL`), Adventurer's Guild Hall (`GUILD`), and north Dungeon Gate archway (`DUNGEON`).
  - `deep_caves_room()` (regular floors 1 to 4 and 6 to 9) and `deep_caves_boss_room()` (mini boss on floor 5 and boss on floor 10): `42×28` (`2016×1344`), traced over `assets/maps/deep_caves.jpg` and `deep_caves_boss.jpg`. `deep_caves_map` in `content/deep_caves.blood` names the painting of a floor, `./run.sh art` makes its `.webp`.
  - A new painting needs a new grid, and the spots in `dungeon/spawn.blood` (`CAVE_SPAWNS`, `BOSS_SPAWN`) and `dungeon/floor.blood` (`STAIRS_X`, `EXIT_X`, `CHEST_SPOTS`...) must fit it. A test checks that all of them are on connected floor.
  - `FRONTS` in `map/room.ts` cuts out the painted parts that hide whoever stands behind them (south arch, pillars).
- Town spots are at the `TOWN_` constants in `map/first_town.blood`: the spot that heals is beside the fire, while `TOWN_FIRE_X/Y` carries the HEAL name. The names over the gate and the stall are moved onto the painting by margins in `styles/places.css`. A test checks that all places can be walked to.
- `round_corner` slides a blocked walker sideways only into an opening within `CORNER_REACH` that is `CORNER_DEPTH` deep, so walls with small corners do not pull him along. `leave_nook` does the same for diagonal walking, around a lamp post.
- Esc (`TAPS_ESCAPE`, first thing in `use_windows`): closes the Victory panel, else the shop, else the settings, else the Hero Sheet, else sets `is_paused`, and then `tick` returns at once. `scene_state` tells the browser (paused, at the Guild, shop or Victory open). Opening the Hero Sheet in the dungeon pauses the fight without setting `SCENE_PAUSED` so its buttons keep working. The map draws with its own `clock` (`map/state.ts`), which stands still while paused. Another window having the focus also pauses, with its own text.
- Monsters on regular floors (1 to 4 and 6 to 9) come out near a living hero: first any free `CAVE_SPAWNS` wall crack within `NEAR_SPAWN_MAX` (460 px) and in sight, otherwise a visible floor crack (`FACE_UP`, `.map_crack.is_floor`, 220 to 360 px away, in sight, `feet_fit`, and at least `EXIT_SPAWN_CLEAR` 220 px from the south exit), with fallback to any free `CAVE_SPAWNS` spot. State `FOE_EMERGE` is each `Monster`'s `crack_ms` of cracking (pure CSS; `shown_state_ms` scales it to `0..1000` ms for `map/monsters.ts`) and `LEAP_MS` of leaping. Until it lands nobody can hit it, it hits nobody, and it does count for the number on the floor. Bosses on floors 5 and 10 rise out of the stone circle the same way (`FACE_UP`).
- Pick only walls around the open middle: monsters that land behind the broken L walls stay there unseen, and the simulated player in the boss tests runs out of time.
- `game/dungeon/` owns the monsters: spawning (`Foe.kind` 0 is the floor's main monster 2 of 3, kind 1 its other monster 1 of 3), pack rhythm (`Pace.pack`, staggered by `PACK_GAP_MS` 240 ms, `LONELY_SPAWN_MS` 400 ms when empty), `Foe.is_pack` (spawned monsters chase the nearest living hero right after emerging unless the hero hides with a Lantern), dynamic party/helper scaling (`live_heroes`, `active_helpers`, `scaled_kills_needed`, `scaled_most`, `scaled_pack`, `scaled_max_hp`; 2P ≈ 1.8x, 3P ≈ 2.6x, bosses stay 1 monster and scale HP only, helpers with a role add extra monsters only and no boss HP), sight, chase, attack, swings, kills, following a wall that blocks the chase (`chase`), north stairs down (glow and `DEEPER` when the kill count opens them or on floors up to `best_floor`), south arch (`EXIT`, always open), and wave respawning once a regular floor is emptied (boss floors 5 and 10 stay cleared). How fast each floor spawns is the `Pace` table in `content.blood` (`deep_caves_pace`). All doors use `walks_into`.
- Full-screen viewport + floating RPG HUD (`game/screens/`): top-left hero unit frame (LV badge, HP & XP bars, Gold, Stones), top-center place name (in town only for the first 2 seconds, `TITLE_MS`), top-right buttons, centered toggleable Hero Sheet, Adventurer's Guild Sheet, & Victory panel (shown once on the first floor 10 clear; waits while open and closes on X, Enter, Esc or `Keep playing`), event toast under the place name (including floor level hint and open-stairs notice), and bottom-center action hotbar. Borders are only for buttons, bars and real panels.
- Below `NARROW_WIDTH` (980) the place name goes under the top bar and a toast takes its place; below `PHONE_WIDTH` (760, also in one media query in `styles/skills.css`) the buttons sit above the hotbar. Keep the HUD above y 170 and in the lowest 92 px, or it covers the hero at the north and south arch.
- The profile button in the top right corner and its menu are HTML (`index.html`, filled by `account.ts`), so blood keeps `PROFILE_PLACE` free there. The game waits while the menu is open. Hero sheet in it does the same as the `I` key (`TAPS_SHEET`). Log out saves the hero to the account first.
- The settings window (`O` key or the profile menu) is Blood: `settings_panel`. It exists because a web page like `/settings` always ends full screen. `window/settings_window.ts` reads `read_surface_settings` after each step (volumes go to `audio.ts`, a hero to save goes to `/api/stats`) and answers through `read_surface_settings_load`, and `read_surface_account` for the player's name and how the saving goes. Tabs are `TAB_`: Hero, Game, Account. What only the browser can do (log out, sign in, full screen, open a page) is an `ASK_` number, the same as in `ASKS` in `window/settings_window.ts`. `settings_height` sizes the window from the screen. The name can only be changed on `/settings`, Rename goes there.
- A new hero look goes into `LOOKS` and `LOOK_COUNT` (`content/heroes.blood`), `SKILLS` (`content/skills.blood`), `HERO_COLORS` and `HERO_TALL` (`map/people.ts`), and `AVATAR_OPTIONS` (`site/src/shared/avatars.ts`), in the same order. `bun game/web/src/same_numbers.test.ts` fails when they differ.
- The Heal, Guild, Dungeon and (in the dungeon) Town buttons exist only on a touch screen without a keyboard, which has no way to walk: `map/update_map.ts` sends the `IS_TOUCH` bit with the held keys.
- Every kill leaves one magic stone of the monster that died: `stone_value` in `content/monsters.blood` is its gold, `.map_stone.NAME` in `styles/stones.css` its color and size (without one it looks like the slime's). Rare drops next to it: purple crystal (1 in 40, kind 2, 25 gold) and rare fang (1 in 60 on non-boss kills, kind 3, worth 20× the monster's stone). New stones stop dropping once `MAX_FLOOR_STONES` (60) lie on the floor so `read_surface_tick` stays within `TICK_CAP` (1024, the fullest floor needs 545). Touching stones adds to `trip_stones`, which follows the same rule as `trip_xp`: kept in town, lost on death. The Guild buys them.
- `deep_caves_kills` and `deep_caves_level` in `content/deep_caves.blood` set each floor's kill count and suggested level hint.
- `game/web/src/map/` sends held keys through `read_surface_tick` every frame, uses a consistent camera zoom and hero size (64 px tall) across town and dungeon, sizes each monster next to him (`BODIES`, which the reaches in `game/dungeon/` fit), and draws the returned state.
- A reload in the dungeon (`word 5 = 0`) puts the hero at the south door of the saved floor with saved HP, trip XP and stones (floor kills restart). A dying hero is saved with `word 5 = 1`, so a reload still wakes him in town.
- `assets/heroes_map/NAME.jpg` is the hero from above: 4 columns, 3 rows (down, up, right). Left is the right row flipped.
- `assets/heroes_map/NAME_1.jpg` is the same hero's action sheet: 4 columns, 4 rows (attack down, up, right, then hurt and 3 fall poses). Optional: without it the walk sheet is used.

### Fighters
- `Dungeon.fighters` holds one `Fighter` for each hero or helper, at most `MOST_FIGHTERS` (4). What belongs to one of them is there (place, waits, guard, rage, dash, `sight`...), what belongs to the floor is in `Dungeon`. I am `s.me`, 0 when I play alone, and then the others are helpers. In a party they are friends (`ME` is only for tests).
- `who` in `swing`, `cast`, `rush`, `hurt` and `pick_up_stones`, and `owner` in a `Prop`, are places in that list. So taking one out of the middle breaks `owner`, `Foe.target` and the bits in `hit_by`.
- `Foe.target` is who a monster is after. It keeps him while it sees him, else `find_target` takes the nearest one it can see, and with nobody in sight it follows the old one. A strike that began (`FOE_WINDUP`) stays on its target. A hit that wakes a monster makes the one who hit its target.
- `move_foes` returns the attack that hit each fighter (0 = none). `move_props` takes the attack of each fighter and returns the kills of each.

### One moment, and a party
- `tick` (alone) is `use_windows` (pause and windows, may stop everything), `pass_moment` (waits, toast), then `tick_town`, or `fall` for who lies there, or `tick_hero` (keys, walking, hits, items) and `tick_world` (bombs, bolts, helpers, chest and stones, spawning, monsters, doors). The order and every `roll` must stay, `replay.test.ts` checks it.
- `game/party/` runs 1 to 4 heroes in one dungeon. Each has a whole `Model`. `Party.dungeon` is swapped into the `Model` of the one whose turn it is (`lend`) and out again (`give_back`), so no list is copied and all rules are the ones from alone. Outside of his turn a `Model` there has a dungeon without fighters: do not read it.
- `party_step`: every hero in turn, then once bombs and bolts, what they won, chest and stones, spawning and monsters, hits and doors. A window or Esc only makes that hero stand still. What each early end of `tick` means there is in `tasks/019-party-in-blood.md`.
- Who goes home or dies keeps his place in `fighters` and gets `is_gone`: no monster sees him. A fallen friend gets `is_fallen` (ignored by monsters, still drawn so friends can revive him). A cleared floor counts for all who stand on it. Full kill XP, stones, crystals, fangs and chest gold go to every standing hero; Power Strike (`fights_won`) counts only for the last hit, and chest gear goes only to the key user.
- In a party (`021`): first fall lasts 20 s, second 15 s, third+ 10 s on a trip. A standing friend within 50 px for 3 s revives at 30% HP with 2 s guard (multiple helpers don't double speed, who swings does not help until the swing is over, being hit doesn't reset, walking away resets). While fallen, the trip is kept; it is lost only on timeout, all-down, or disconnect/leave (`write_home_save` and `read_surface_party_leave` enforce this). Esc never pauses and says so once. Open stairs require floor cleared or `floor <= min(best_floor)` across non-home members, nobody fallen, and either all standing within 150 px or 10 s after the first arrives. South door and scroll take only that hero home with his trip. Dead heroes can watch the live dungeon from the room until the others finish.
- `reset_town_spawn` calls `end_hunt`, which sends all hired helpers away and heals the others. With helpers in a party (023) that must only be the ones of this hero.
- Exports, for a server. `party` is a `BigInt`, `who` the place from `join`. A bad handle, place, length or save is refused, nothing traps. Only pointers must be right: from `blood_alloc`, with room for the length, and two buffers must not overlap.

| `read_surface_party_...` | Gives |
|---|---|
| `open(seed)` | the party, `0n` when there is no room. The seed decides monsters and chests, so take a random one |
| `offers(save_ptr, words, look, out_ptr, 19, text_ptr, bytes)` | stateless: reads a save, prepares town offers (refunding unworked town-hired helpers, keeping offers if town-hired, rotating otherwise like entering the Guild), writes `[gold, offer_num, text_len, hero_level, (look, role, rank, work_level, price) * 3]` and 3 `look_name\trole_name\trank_name\n` lines so the server never recomputes offers or prices in TypeScript. Returns `19`, or `0` when invalid |
| `hire(party, who, plate, want_offer)` | `true` when player `who`'s Guild offer at `plate` (0..2) is hired before the first `step`, enforcing at most 3 fighters (helpers included), no duplicate `(who, plate)`, matching `want_offer`, and sufficient gold (deducted from `who`'s freshly loaded save). In a party, helpers follow the player who paid, leave (`is_gone = true`) when that player goes home/dies/60 s lost, stay while he is only lost or fallen, add `+30%` monster HP each (0% in solo), take `10%` trip XP from everybody, follow the last hit of any connected real player (never a lost computer-played hero), heal everybody, fetch stones for everybody, and never revive, hold up stairs, stop all-down, appear as watchable, or gain XP |
| `join(party, save_ptr, words, look)` | the place 0 to 3, or -1. Only before the first `step`. A hero saved in a dungeon walks home first, who is hired in town is paid back. `look` is a number of `LOOKS`, the save does not know it |
| `keys(party, who, dx, dy, held)` | true. What he holds from now on, the same bits as `read_surface_tick`. A short press counts once in the next step, so send a tap only once |
| `step(party, ms)` | true while somebody is in the dungeon. The first one starts the trip on floor 1. At most 50 ms count |
| `state(party, who, out_ptr, numbers, text_ptr, bytes)` | how many numbers: 62 of the party (list at `PARTY_HEADER` in `party/state.blood`: adds `needed` kills at 48, `potion_ms` at 49, `fall_left_ms` + `revive_part` per place at 50..57, `stair_wait_left_ms` at 58, `stair_missing_bits` at 59, `watch_who` at 60, `lost_bits` at 61), then the ones of `read_surface_tick` (from `watch_who`'s camera when watching), friends like helpers, with `state[9]` overridden by the party stairs rule. The text is the message, a line break, the note. 0 when something does not fit: 1100 numbers and 1000 bytes are enough |
| `lost(party, who, is_lost)` | true when a hero who is in the dungeon is marked lost (or back). While lost, the computer plays him with the helper movement (`follow`, `find_prey`, `go_to`, `swing`), using no potions, scrolls, skills, golden keys, or the south exit; he can still fall and die normally |
| `save(party, who, out_ptr, words)` | 65, the same save as alone, as if the hero went home right now (`word 5 = 1`, trip XP/stones/fangs kept and level-up applied; titles, chosen title and best times copied unchanged) without changing the running party. A fallen/dead hero (`hp == 0`) loses his trip and is saved in town with max hp; one already home is saved as is |
| `leave(party, who)` | true when a hero who was in the dungeon is marked home (`in_town = true`, `is_gone = true`) so monsters ignore him and stairs do not wait for him; a fallen hero dies the normal death and loses his trip; if nobody remains standing, remaining fallen heroes die at once |
| `apply(handle, data_ptr, floats, text_ptr, bytes)` | puts the player's own numbers and text from `state` into the local `Model` for the HUD. Gives back the keys the server has to hear, because a window was opened or closed here with the mouse, or -1 when the numbers are bad |
| `walk(handle, x, y, dx, dy, ms, out_ptr, 3)` | true when the local hero is walked from `(x, y)` using the exact same walls and speed as the server (prediction only; no monsters, hits, or side effects) |
| `close(party)` | true, and its memory is free |

Who saves the hero around a trip:

- The server reads him from the database when the countdown ends, not when he joins. From then on the account is locked: `POST /api/stats` answers 409, `GET` says `in_party`.
- The server writes him on each new floor, and when he goes home, falls or is gone. It tries again until it works, and only then unlocks the account. Stopping the server waits for it too.
- The browser waits for `in_party` to end and then always takes the hero of the account (`reload_from_account` in `save/sync_runner.ts`). Until then the game stands still.
- Each save of a browser says which hero it began with (`based_on`, the `updated_at` it loaded). Older than the last party save (`hero_stats.party_saved_at`): 409, and that tab loads the account again.

#### Party WebSocket wire format (step 020–023)
The messages, numbers and close codes are in `site/src/shared/party_protocol.ts`, for both sides.
- `hello` (server -> browser, JSON): `{ t: 'hello', version: 4, heroes: [...] }`. A browser with another `PARTY_VERSION` shows "Please reload" and disconnects.
- `room` (server -> browser, JSON): `{ t: 'room', code, me, is_playing, is_walking: false, count, seats, helpers, my_offers }`. `helpers` lists placed helpers with `{ id, owner_seat, owner_name, plate, look, hero, name, role, rank, level, price }`; `my_offers` (gold + the player's own 3 Guild offers with `taken`) is sent privately to each player's own socket.
- `helper_add` / `helper_remove` (browser -> server, JSON): `{ t: 'helper_add' | 'helper_remove', plate: 0 | 1 | 2 }`. No price, offer, or gold is ever accepted from the browser; extra fields close the socket with `1002`. Gold is deducted only when the countdown ends from the freshly loaded save. When a real friend joins a full room, the helper hired last makes room.
- `notice` / `helper_skip` (server -> browser, JSON): short room notices (e.g. a friend took a helper's place) and skipped-helper notices when a payer could not afford a helper at countdown end (`why: 'gold' | 'changed' | 'full'`).
- `leave` (browser -> server, JSON): `{ t: 'leave' }`. Explicit Leave button: goes home right away instead of starting the 60 s lost-connection grace window.
- `done` (server -> browser, JSON): `{ t: 'done', why: 'home' | 'dead' | 'left' | 'updated' | 'error', watching?: true }` after the server saves the hero (`watching: true` keeps the socket open for a dead player to watch live `MSG_PARTY_STATE` updates until the last friend finishes or they leave; `updated` is sent on SIGTERM after saving).
- `MSG_PARTY_KEYS = 3` (browser -> server, 12 bytes, max 16, little-endian): `[type=3 (u8), dx+1 (u8), dy+1 (u8), 0 (u8), held (u32), seq (u32)]`. Taps are accumulated and cleared once per step so every tap counts exactly once. The server pings every 2 s (a hidden tab still answers); 5 s without a message or pong, or socket close, marks the hero lost (played by the computer for 60 s, then sent home; server closes silent sockets with `4002`). Bad shape, oversized payload, or >60 messages/s closes only that socket.
- `MSG_PARTY_STATE = 4` (server -> browser, little-endian): 16-byte header `[type=4 (u8), who (u8), tick (u16), last_seq (u32), num_floats (u16), text_len (u16), 0 (u32)]`, followed by `num_floats` `f32` values from `read_surface_party_state` and `text_len` UTF-8 bytes (`message\nnote`). No other player's save is ever sent.
- `sight` is how far monsters see that fighter, so a lantern works for the one who carries it.

### Helpers
- They are hired in the Guild (see Helpers for hire). A helper is a `Fighter` with `is_helper`; `hired` is his plate + 1, 0 for one of a test. `helper.test.ts` puts any look in with `read_surface_helper`, the game itself never calls it.
- `role` in `LOOKS` says what he does, `ROLES` in `content/helpers.blood` has the numbers. His own `hp`, `attack`, `defense` and `speed` are in `Fighter` (`add_helper`), mine are in `Model`. A look without a role (`NO_ROLE`) only follows: monsters ignore him, he never uses `roll`, and the fight is number for number the one without him. `helper.test.ts` checks that.
- They follow my lead: `lead` sets `lead_ms` to 6 seconds when a hit of a hero lands (all damage goes through `hurt`, and a CHILL that reaches a monster counts too). `helper_acts` attacks only as long as it runs, a rush ends with it.
- Each goes for the monster nearest to himself, within `LEAD_REACH` of me (`find_prey`). When his feet cannot go there in a straight line he follows me instead, so walls are only a matter for `follow`.
- `is_ignored` is who monsters do not see: a helper who lies there (`is_down`) or has no role. `find_shield` comes before everything else in `nearest_seen` and `find_target`, except on boss floors (5 and 10) where `Foe.skip_shield` makes a boss alternate off a shield after finishing an attack at him (falling back to the shield if nobody else is standing or seen). `spawn` stays away from heroes only: a helper near the stone circle must not keep the boss away.
- A fallen helper keeps his place in `fighters`. `enter_floor` lets him stand up. `end_hunt` (home, death, a loaded save) sends the hired ones away and makes those of a test whole again.
- With `has_second` (from rank C on) he also uses the other skill of his hero when it is RING, CHILL or RAGE (`helps_now`: a monster is near enough). A `CHILL` cast by a helper lasts half as long on boss floors; the hero's own `CHILL` keeps its full duration.
- `reward` takes my kills and theirs apart, only mine count for `fights_won`. Two kills in one moment must come in one call, or a cleared floor can be missed.
- `follow`: his place is behind me (`helper_place`). He goes there with `chase`, the same wall following monsters use. When his feet cannot go there in a straight line (`can_walk_to`) he goes to where he could last walk to me instead. `sees` is not enough for this: he would get caught at corners.
- More than `FOLLOW_LOST` away, or `FOLLOW_STUCK_MS` in which his own steps brought him no closer: he appears at his place. My steps do not count, or running away from him would look like being stuck.
- After the props `read_surface_tick` writes `HELPER_SIZE` (8) numbers for each helper: x, y, facing, look, swing time, HP part, what he does, its time. What he does is a sum: 1 walks, 2 guard, 4 dash, 8 lies there, 16 just hit, 32 rage. Their count is not written, they are what is left at the end. None in town.
- In `map/elements.ts` I am `me` and each helper is in `helpers`, all made by `make_person`. Each has a `root` with his own `--hero` colors, and his own guard, rage and trail. Each prop's first number is `kind + owner * 100` (`PROP_OWNER_STEP`), so `owner == 0` keeps the exact old numbers for me, and `owner > 0` tells `map/props.ts` which helper's colors to use and to draw it smaller and half as bright (`.is_helper`). For `PROP_HEAL` the 5th number (`more`) is the fighter index who was healed (`0` = me, `1..3` = helper), so the heal light stays on the right fighter.
- Their faces (`.map_faces`) are HTML in the map, under my bars. They have no z-index, so every window lies on top of them.
- `bun game/web/src/helper.test.ts` walks 200 times 60 seconds on each floor in the real game with 1 to 3 helpers (about 20 seconds). `--where` lists where one had to appear. Run it after a change to `chase`, `follow`, `helper_acts` or a room.

### Hero skills
- `SKILLS` in `game/content/skills.blood`, in the order of `LOOKS`: two for each hero, `V` from level 0 and `Z` from `SECOND_SKILL_LEVEL` (4). Seven kinds (DASH, RING, SHOT, GUARD, HEAL, RAGE, CHILL), all started by `cast` in `dungeon/skills.blood`; no code is about a single hero. The hero picker shows them too; the site has its own copy of names and kinds, `HERO_SKILLS` in `site/src/lib/avatars.ts`, checked by `same_numbers.test.ts`. `use_skill` in `floor_zero_ui.blood` decides whether one may start.
- Keys are held bits like X and C (`HOLDS_SKILL`, `HOLDS_SECOND_SKILL`). He aims the way he walks (8 ways), standing still the way he looks.
- `skill_ms` is the wait of each key. It belongs to the key, not to the hero, so another hero does not end it. It goes on in town. It is not saved: every load sets `WHOLE_WAIT`, which becomes the whole wait of the hero's skill at the first moment of play, and again when the account answers with another hero.
- `rush` moves a dash in steps of `DASH_STEP` with `feet_fit`, so it stops at walls and painted stones. `hit_by` in `Foe` has one bit for each dash or shot (`skill_bit`), so each hits a monster once. Four fighters with 8 bits each use all 32: a fifth needs another way. While `is_guarded` (GUARD or a dash) no hit lands.
- A chilled monster gets half of the time in `move_foes`. `attack_now` is the attack with RAGE, use it for everything the hero does.
- `end_skills` stops what is at work: on death, in town and on each new floor. A window or a pause only holds it.
- In the hotbar the slots of V and Z fill up while they wait (`ready_part`, drawn again in `FILL_STEPS` steps). On a touch screen, or when the row would be too wide, they are two buttons at the right edge instead (`needs_skill_buttons`, `skill_buttons`).
- `read_surface_tick` writes `TICK_HEADER` (25) numbers first, the last three are the time left of guard and rage and the pixels left of a dash. In the dungeon, number 18 (`guild_y`, unused there) carries `rush_state` (`0` = none/done, `1` = 2 s warning, `2` = 20 s active rush). A chilled monster has 20 added to its state. A prop has 5 numbers.
- The looks are in `styles/skills.css` (`.is_shot`, `.is_ring`, `.is_chill`, `.is_heal`, `.map_guard`, `.map_rage`, `.map_trail`) in the hero's two `HERO_COLORS`. With reduced motion they do not grow, rise, blink or flicker.
- The simulated player uses them when `boss_wins` gets a `look`: a test checks that all heroes beat floor 10 within 2 levels of each other.

### Helpers for hire
- `offers_of(number, my look)` makes the three on the plates from nothing but the offer number, with dice of its own: `roll` and so the fights stay the same. Rank and price come from the number alone. When one would be my own hero, another one stands there with the same rank. Changing `RANKS`, `LOOKS` or a role changes who stands there for everybody, also for who is hired already.
- `make_offers` gives the next number only when I walk into the Guild, after 4 more `fights_won`, and never while somebody is hired.
- `hire` pays and pays back, only while his card is open. `bring_hired` puts them beside me at the gate and after a reload in the dungeon, there with half HP or still down. `match_hired` looks them up again when the account answers with another hero.
- `helper_share` is taken from the trip's XP in `go_town` only. `HELPER_AHEAD` is how far above my level one works.
- The plates are `PLACES` from `FIRST_PLATE` on, and walls in `guild_room`, so I walk around whoever stands there. The card is the list window with `counter` on that plate and `CHOOSE_HIRE`.
- Inside the Guild `read_surface_tick` writes 5 numbers for each plate behind the `TICK_HEADER`: x, y, look, rank, is hired. `map/people.ts` draws them in `draw_offer` and gets the names from `read_surface_look_name`.
- The role badges are `badges.jpg`, in picture slots 400 and up (`icons.ts`), not in the order of the shop pictures.

### Guild and shop
- `SHOP` in `game/content/items.blood` is the whole list: name, kind, price, amount and how many the hero can have. Gear of one kind does not add up, `bonus` picks the best one owned.
- The place in `SHOP` is also the picture number and the place in the save. Add new items at the end, raise `ITEM_COUNT`, and raise the `21` in the array types and the `53` in the save tests. The first 20 (`ITEM_WORDS`) are saved together, the Fang Blade has a word of its own behind `best_floor`, so nothing before it moves. `read_save` tells old layouts apart by their length, so give the last one its own length there, like `OLD_ITEMS_SAVE_WORDS`, `OLD_43_SAVE_WORDS` and `OLD_44_SAVE_WORDS`. The API in `site/src/lib/save-hero.ts` has the same list of lengths.
- Pictures: `assets/items/shop.jpg` (1 row of 4), then `shop_1.jpg` and `shop_2.jpg` (2 rows of 4 each). `game/web/src/icons.ts` draws them in surface slots 100 and up. An item without a picture shows text only. The Fang Blade borrows the picture of the Magic Sword there.
- The Fang Blade costs a rare fang on top of its gold (`NO_FANG` in `offer`) and is never in a chest. Fangs are counted apart from the stones (`fangs`, `trip_fangs`), so `Sell All` leaves them; `sell_fang` sells one at a time, at the average of what they are worth. The frame never starts on that button.
- The Guild is a room (`guild_room` in `map/guild.blood`, 84x56 tiles of 24 px, `is_in_guild`). It counts as town: `in_town` stays true, the save does not know it, a reload wakes in town. Walking up its steps goes in (`takes_guild_door`), and so do X or a click at the stall (`X Enter`) and the Guild button on a touch screen. `leave_guild` always puts him at `TOWN_DOOR_X/Y`.
- `PLACES` in `map/guild.blood` is what he can use: where his feet must be, and which part of the picture a tap means. `use_place` does it. The reception opens the list without the shop (`counter`), the shop corner opens all of it. `open_list` refuses from anywhere else.
- Inside, `read_surface_tick` has 4 as number 9 (so the gate question in `party/gate.ts` stays quiet), what he stands at as number 7, the way out as 14 and 15, and the place of the prompt as 17 and 18.
- A tap or click on the floor walks there: `read_surface_walk_to`, `find_way` (from tile to tile, made once for each tap). A key ends it.
- Inside he walks 1.6 times as fast (`GUILD_PACE`), or the reception would be 4.6 seconds from the door.
- Mumble is only in `map/mumble.ts` (`MUMBLE`, `draw_mumble`): his line is the toast from `greeting`. He is in `catalog.heroes_map` but in no list of heroes. The two pictures load near the door (`load_guild`), not at the start.
- While `is_at_guild` (a list is open) the hero stands still and `use_shop` gets the keys: `choice` is the gold frame (a place in `SHOP`, `CHOOSE_SELL`, `CHOOSE_FANG` or `CHOOSE_CLOSE`), `move_choice` follows `shop_rows`, the same rows the panel draws. A held arrow repeats (`MENU_FIRST_MS`, `MENU_NEXT_MS`), X acts once for each press. Gold fill always means chosen; on touch there is no frame and all buttons are gold.
- After Tab the browser's focus ring replaces the frame (`IS_TABBED`), Enter and X press that button, an arrow key goes back to the frame.
- `show_choice` scrolls the list from Blood (`win.eph.scroll_by`). It counts on `CELL_HEIGHT` and `ROW_GAP`, and on the shop's being the only open `v.scroll` (the Hero Sheet has one too, but is never open with the shop).
- The Hero Sheet scrolls under its header when the window is too short (`list_room` in `hero_sheet`): wheel, up/down keys (`scroll_sheet`) or a finger. `pkg/ui/web` has no touch scrolling, so `host/start.ts` turns an up or down swipe into scroll events (`panTouch`), in the shop too.
- `change_text` shows gear against what is worn (`+4 Attack vs now`).
- Walking is not a `Msg`, so the ui does not draw again by itself: whatever changes the HUD inside `tick` must raise `ui_rev`.
- The save has 18 base words, then 20 item counts, then 5 stat-point words (`stat_points`, `spent_hp`, `spent_attack`, `spent_defense`, `spent_speed`), then `best_floor` (0 to 10), then the Fang Blade, `fangs`, `trip_fangs`, `fangs_value` and `trip_fangs_value`, then the skills known when the trip began (`skill_bits`: 1 Tough Skin, 2 Power Strike, 4 Quick Feet, so the Status Update survives a reload), then the offer number (1 to 999983, 0 = none yet), `fights_won` when it was made, and the helper bits (1, 2, 4 hired, 8, 16, 32 fallen), then `title_bits` (word 53, bits 0..5, and in bits 6..11 which of them are new on this trip), `chosen_title` (word 54, `0` = none, `1..6` = title index + 1), and 10 `best_times` (words 55..64, tenths of a second, `0` = none, floor 6 always `0`) = 65 words. A dying hero is saved with bits 0, or a reload would bring the gold back. Older saves (13, 15, 18 to 35, 43, 44, 50 or 53 words) still load; saves of 43 words and older migrate `best_floor` to `floor - 1` (or 5 when old `boss_beaten` was 1) and reset `boss_beaten` to false.
- Tools (`TOOLS` in `SHOP`): bomb `B`, fire bolt `F` (needs the spell book), blue potion `E`, scroll `R`, golden key, lantern. Chest and purple crystal are `NOT_SOLD`: pictures only, with `most: 0`.
- Bombs, blasts, bolts and chests are `props` in `dungeon/props.blood` (`move_props`), with their numbers at the top of that file. Crystals (`is_crystal`) and rare fangs (`is_fang`) are `Stone`s, so they follow the rules of stones.
- The hotbar lists only owned items (`hotbar_slots`) and drops its words when they do not fit.
- Leveling follows a steeper curve (`50 * (level + 1)² + 100 * level³`: 50 → 300 → 1250 → 3500 → 7650 → 14300 → 24050 → 37500 XP; cumulative to level 8 = 88,600 XP; always >= the old curve so existing saves load). Each level up restores full HP and grants 2 spendable Stat Points (`+5 HP`, `+1 ATK`, `+1 DEF`, `+1 SPD`) in the Hero Sheet. `damage_dealt` always deals at least a quarter of attack, rounded up. Both `go_town` and `fall` compare the hero with `before` (a `Status`, taken on entering the dungeon or dungeon reload) and open the sheet as a Status Update when he has a new level or skill.
- Healing potions (`Potion` / `H` and `Big Potion` / `G`) share an 8 s cooldown (`POTION_WAIT_MS = 8000` on `Fighter.potion_ms`). In a party it runs per player on the server and is sent in header word 49; it is not saved, and reloading inside the dungeon sets `WHOLE_WAIT` so reloading never shortens it (starting in town starts ready). Blue potion, fire bolt, and healer helpers are untouched.

### Add a monster
1. Save the sheet as `assets/monsters/fire_bat.jpg` (4 columns, 4 rows: idle, attack, hurt, fall, on magenta).
2. In `game/content/monsters.blood`, add a `fire_bat()` function like the others and use it on a floor in `content/deep_caves.blood`. Give its stone a look in `styles/stones.css` (`.map_stone.fire_bat`).
3. Run `./run.sh art`, then `./run.sh build`.

### Add a dungeon or a town
There is one of each today. What a second one needs, all of it still to do:
- Dungeon: `content/NAME.blood` (monsters, kills, pace, picture of each floor) and `map/NAME.blood` (walls), next to the ones of `deep_caves`. The choice between them goes into `monster_of`, `kills_needed` and `pace_of` (`dungeon/floor.blood`), `dungeon_room`, and where `deep_caves_level` and `deep_caves_map` are called (`hero/trip.blood`, `exports/hero.blood`).
- `is_boss_floor`, `DEEP_CAVES_SAFE`, `DEEP_CAVES_MINI_BOSS` and `LAST_FLOOR` are the floors of the Deep Caves, and many rules in `dungeon/`, `hero/` and `party/` ask them. So are the spots of cracks, stairs and chests.
- Town: `map/NAME.blood` next to `first_town`. The `TOWN_` spots are read directly in `town/`, `hero/trip.blood`, `hero/model.blood` and `screens/map_numbers.blood`.
- Which dungeon or town a hero is in needs a word at the end of the save.

# Floor Zero — Blood UI (`pkg/ui` + `pkg/ui/web`) Notes

Verified against `blood 0.0.26` (`/home/tz/.local/blood/blood`) and the Blood repo at `/home/tz/.local/blood/src` (outside this repo, so VS Code does not index it).

## Toolchain
- Blood compiler: `/home/tz/.local/blood/blood` (not on default `PATH`)
- Linker tools: `/usr/bin/clang`, `/usr/bin/wasm-ld`
- Target: `wasm32-unknown-unknown --emit cdylib`

## Commands

Build 100% Blood UI (`game/floor_zero_ui.blood` -> `game/web/`):
```sh
PREVIEW_HEIGHT=360 BLOOD=/home/tz/.local/blood/blood \
  /home/tz/.local/blood/src/tools/ui-preview/build.sh game/floor_zero_ui.blood game/web
```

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
- `surface.wasm` (~852 KB) + `abi.js`, `editor.js`, `host.js`, `render.js`, `trap.js`, `window.js` (~156 KB) + `ui.wgsl` + `index.html` + `view.txt`.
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
- Zero wasm imports in `ui.web` (`window.js` throws on unexpected imports).

## Key repo references
- `/home/tz/.local/blood/src/pkg/ui/README.md` — `pkg/ui` overview
- `/home/tz/.local/blood/src/pkg/ui/web/README.md` — browser host adapter
- `/home/tz/.local/blood/src/tools/ui-preview/README.md` — staging script & wire contract
- `/home/tz/.local/blood/src/tools/ui-preview/frame.blood` — `@export` wrapper template
- `/home/tz/.local/blood/src/docs/guide/ffi.md` — `@export` & wasm32 rules
- `/home/tz/.local/blood/src/docs/targets.md` — build targets

## Custom fonts & full-screen host overrides
`build.sh` copies default `render.js` (`system-ui` fonts) and `index.html` (488px preview card) into its output dir. To preserve your overrides when rebuilding, run `./run.sh build` (which builds to `game/blood-tmp` and copies only `surface.wasm` + `view.txt`), or manually:
```sh
PREVIEW_HEIGHT=360 BLOOD=/home/tz/.local/blood/blood \
  /home/tz/.local/blood/src/tools/ui-preview/build.sh game/floor_zero_ui.blood game/blood-tmp \
  && cp game/blood-tmp/surface.wasm game/blood-tmp/view.txt game/web/ \
  && rm -rf game/blood-tmp
```
- `game/web/render.js` (`FACES` table around line 8): map `FACE.bold`/`semibold`/`medium` to `Silkscreen` and `FACE.regular`/`mono` to `JetBrains Mono`.
- Numbers are always JetBrains Mono: the Silkscreen link in `index.html` asks for letters and signs only (its 4 looks like a 9), so digits fall back to the next font in `FACES`. A new sign must be added to that link.
- `game/web/index.html`: load Google Fonts, link `./style.css`, set `#surface` with `data-height="auto"`, and await `document.fonts.ready` (with timeout fallback) before `import('./host.js')`.
- `game/web/style.css`: Core Keeper Cavern tokens, full-viewport `#surface`, matching loader screen, and error banner styles.

## Outer corner rivet pattern (`v.stack`)
To straddle a panel's border corners in pure Blood without negative offsets:
- Wrap in `v.stack("panel_frame", ui.Box { w: .Fixed { pt: 548.0 }, h: .Hug }, ...)`.
- Layer 1: inset panel by `pad: ui.Insets.all(4.0)` (`540pt` inner panel).
- Layer 2: full-size `v.col` with `justify: ui.Justify.SpaceBetween` holding top/bottom `rivet_row`s of `10x10pt` copper squares (`border_w: 1.0`, `border: .Some(col_bg())`).

## Game status
Steps 1–18 are built; see `tasks/progress.md` for what is confirmed.

## Save game
- `game/web/window.js` is customized (do not overwrite it with the stock copy): it loads `localStorage.floor_zero_save` on open and writes it after any step that changes it.
- The save is a list of `u32` words written by `write_save` and validated by `read_save` in `game/floor_zero_ui.blood`. Bump `SAVE_VERSION` when the layout changes; old saves are then ignored.
- The exports are named `read_surface_save` / `read_surface_load` because the preview package only allows `read_surface_*` symbols.
- Tests: after `./run.sh build`, run `blood --db db test preview` inside `/home/tz/.local/blood/src/.blood/ui-preview`.

## Content and art
- `game/content.blood` says who exists: heroes, monsters (each written once) and dungeons (which monster is on each floor). `game/floor_zero_ui.blood` holds the rules and screens. `current_hero` and `monster_on` there are where a choice between several heroes or dungeons goes.
- `assets/heroes/` and `assets/monsters/` hold the original AI sheets. `./run.sh art` (`assets/build_art.py`) turns them into `game/web/art/` and `catalog.js`; never edit those by hand.
- The file name is the link: `art: "cave_slime"` uses `assets/monsters/cave_slime.*`.
- `run.sh` copies `content.blood`, `map.blood` and `dungeon.blood` next to the view in the preview package, because `build.sh` stages a single view file.
- `read_surface_art` names the images. `game/web/stage.js` shows the idle hero in town (surface slot 1); `game/web/map.js` draws the dungeon (slot 2).
- `assets/backgrounds/NAME.jpg` is one 8:3 picture for the town screen, picked by `first_town_background` in `content.blood`. `deep_caves_1` is not used now that fights happen on the map.

### Real-time world (Town & Dungeon)
- `game/map.blood` owns both maps:
  - `town_room()`: a scrollable `40×28` (`1920×1344`) isekai starter town (`assets/maps/town.jpg` → `game/web/art/maps/town.webp`) with solid castle walls, cottages, campfire park (`HEAL`), Adventurer's Guild Hall (`GUILD`), and north Dungeon Gate archway (`DUNGEON`).
  - `first_room()`: a `20×14` (`960×672`) dungeon floor shared by floors 1–5.
- `game/dungeon.blood` owns the monsters: spawning, sight, chase, attack, swings, kills, north stairs down (`DEEPER`, unlocked by kill count), south exit door (`EXIT TO TOWN`, always open), and wave respawning after an 8s cooldown (`RESPAWN_COOLDOWN_MS`) once a regular floor is emptied (the boss floor stays cleared).
- Full-screen viewport + floating RPG HUD (`game/floor_zero_ui.blood`): top-left hero unit frame (LV badge, HP & XP bars, Gold, Stones), top-center place name (in town only for the first 2 seconds, `TITLE_MS`), top-right buttons, centered toggleable Hero Sheet & Adventurer's Guild Sheet, and bottom-center event toast above the action hotbar. Borders are only for buttons, bars and real panels.
- Below `NARROW_WIDTH` (980) the place name goes under the top bar; below `PHONE_WIDTH` (660) the buttons do too and the dungeon hotbar has two rows. `map.js` (`top`, `bottom`) and one media query in `style.css` use the same widths, so the dungeon room never lies under the title or the toast at its edges.
- Heal and Enter Dungeon buttons exist only on a touch screen without a keyboard, which has no way to walk: `map.js` sends the `IS_TOUCH` bit with the held keys.
- Every kill leaves a magic stone (the boss one worth 5). Touching it adds to `trip_stones`, which follows the same rule as `trip_xp`: kept in town, lost on death. The Guild buys them.
- `deep_caves_kills` in `content.blood` is how many kills each floor needs.
- `game/web/map.js` sends held keys through `read_surface_tick` every frame, uses a consistent camera zoom and hero size (64 px tall) across town and dungeon, sizes each monster next to him (`BODIES`), and draws the returned state.
- A reload always wakes the hero in town.
- `assets/heroes_map/NAME.jpg` is the hero from above: 4 columns, 3 rows (down, up, right). Left is the right row flipped.
- `assets/heroes_map/NAME_1.jpg` is the same hero's action sheet: 4 columns, 4 rows (attack down, up, right, then hurt and 3 fall poses). Optional: without it the walk sheet is used.

### Guild and shop
- `SHOP` in `game/content.blood` is the whole list: name, kind, price, amount and how many the hero can have. Gear of one kind does not add up, `bonus` picks the best one owned.
- The place in `SHOP` is also the picture number and the place in the save. Add new items at the end, raise `ITEM_COUNT`, and raise the `12` in the array types and the `30` in the save tests.
- Pictures: `assets/items/shop.jpg` (1 row of 4), then `shop_1.jpg` and `shop_2.jpg` (2 rows of 4 each, the last one is for the next step and not used yet). `game/web/icons.js` draws them in surface slots 100 and up. An item without a picture shows text only.
- Standing in front of the Guild stall (`is_near_guild`, around `TOWN_GUILD_X`, `TOWN_GUILD_Y` in `map.blood`) sets `is_at_guild`, which shows the panel.
- Walking is not a `Msg`, so the ui does not draw again by itself: whatever changes the HUD inside `tick` must raise `ui_rev`.
- The save has 18 base words, then 12 item counts, then 5 stat-point words (`stat_points`, `spent_hp`, `spent_attack`, `spent_defense`, `spent_speed`) = 35 words. Older saves (13, 15, or 30 words) still load.
- Leveling follows a DanMachi-style steep curve (`50 * (level + 1)²`: 50 → 200 → 450 → 800 → 1250 XP). Each level up restores full HP and grants 2 spendable Stat Points (`+5 HP`, `+1 ATK`, `+1 DEF`, `+1 SPD`) in the Hero Sheet.

### Add a monster
1. Save the sheet as `assets/monsters/fire_bat.jpg` (4 columns, 4 rows: idle, attack, hurt, fall, on magenta).
2. In `game/content.blood`, add a `fire_bat()` function like the others and use it on a dungeon floor.
3. Run `./run.sh art`, then `./run.sh build`.

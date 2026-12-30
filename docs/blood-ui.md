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
- **Text clipping gotcha (`ui.web`):** Wasm layout estimates text widths using proportional `system-ui` metrics, so wider pixel/mono fonts (`Silkscreen`, `JetBrains Mono`) clip on the right with `.Hug`. Always use `v.text_box(..., .Fill, .Fixed { pt: ... }, style)` and `v.button_box(..., .Fixed { pt: width }, .Fixed { pt: height }, style, move msg)`, and apply `font` + `color` directly on the text node's style (not only its parent container).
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

## Sprites
- `python3 assets/make_sprite.py SHEET OUT.png [CELL]` turns an AI sheet (4 columns, square cells, magenta background) into a clean png in `game/web/`. CELL is 50 by default, 64 for `stone_golem` and `deep_wraith`.
- Hero rows: idle, walk (unused), step back, attack, hurt, fall. Monster rows: idle, attack, hurt, fall.
- Blood picks the move (`ANIM_*` in `game/floor_zero_ui.blood`, exported with the monster's floor by `read_surface_anim`); `game/web/stage.js` (`MOVES`, same order) plays it in the `v.surface("stage", 1, ...)` slot.

# 027 - Zoom setting

## Goal
Some players want to see the hero closer. The settings window (key O) gets a "Zoom" row.

## Rules
- 100% to 200% in steps of 25, start 100%. 100% looks exactly like today
- Same look and same keys and buttons as the volume rows
- It changes the picture at once, in town, Guild and dungeon, and in the party room
- Only the world gets bigger. HUD, buttons and windows keep their size
- The camera still follows the hero and never shows anything outside the map
- Kept in this browser (localStorage) like the volumes, not in the save. No new save words
- A broken or missing stored value means 100%

## Files
- `game/floor_zero_ui.blood`: the row, and one number added at the END of what `read_surface_settings` and
  `read_surface_settings_load` exchange
- `game/web/window.js`: pass the number both ways, same order as the Blood side
- `game/web/map.js`: `const zoom = ...` near the camera, times the setting
- `game/web/room_view.js`: the same line for the party room
- `game/web/surface.wasm`: built with `./run.sh build`

## Risks
- Taps in the Guild turn a screen point into a map point. They must still hit the right place at 200%
- The settings window must still fit on a phone (390x844) with one more row
- 014 changes `map.js` and `dungeon.blood` at the same time: keep the diff small, do not touch its parts

## Done when
- Blood test: the zoom stays between 100 and 200, and the volumes still come back unchanged
- `node game/web/replay.test.mjs BEFORE.wasm` is equal: the fights did not change
- Seen in a browser: 100% as before, 200% in town, Guild and dungeon at the map edges, still 200% after a reload,
  a tap in the Guild at 200% goes to the right place

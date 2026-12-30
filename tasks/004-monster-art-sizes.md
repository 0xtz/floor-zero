# `004-monster-art-sizes`: All monsters and heroes at the right size

## Metadata

- Status: `completed`
- Owner: `Antigravity / Claude Opus 5.5`
- Preferred worker class: `implementer`
- Depends on: none
- Blocks: `005-floors-and-app-integration`

## Objective

The 10 new monsters look right next to the hero, with sharp pixels and their own stones.

## Context

Shared contract for tasks 001 to 005:

- The save grows from 43 to **44 words**. Word 43 (the last) is `best_floor`: the deepest floor ever cleared, 0 to 10. Words 0 to 42 do not move.
- Word 5 is 1 in town and 0 in the dungeon, word 6 is the floor (now 1 to 10), word 12 is `boss_beaten`.
- Blood accepts these save lengths: 13, 15, 18 to 35, 43, 44. Every word is at most 1000000.
- `POST /api/stats` takes `{ "save_words": [...] }` and answers `{ "stats": row }`. The row has `user_id`, `save_words` and `updated_at`.
- In the numbers of `read_surface_tick` a stone's kind is 0 or 1 (monster), 2 (purple crystal) or **3 (rare fang)**.
- Floor 5 is the mini boss and floor 10 the boss. Both use the room and map `deep_caves_boss`.

Without an entry in `BODIES` a kobold is 103 px tall next to a 64 px hero. `find_cell` in `build_art.py` finds no real pixel grid (score near 1.0) in kobold, dungeon_lizard, frog_shooter, killer_ant, war_shadow, silver_ape, horn_brute and lantern_sage_1. The cell of 109 is only the limit of its search.

## Files to inspect

- `assets/build_art.py`
- `game/web/map.js`
- `game/web/style.css`
- `game/web/art/catalog.js`
- `docs/art_style.md`
- `docs/monsters.md`

## Files expected to change

- `assets/build_art.py`
- `game/web/map.js`
- `game/web/style.css`
- `game/web/art/catalog.js`
- `game/web/art/monsters/`
- `game/web/art/heroes_map/lantern_sage_1.png`
- `docs/monsters.md`

## Instructions

1. `build_art.py`: a small table of cell sizes set by hand for sheets without a grid (about 64 for monsters, 64 for lantern_sage_1 to match its walk sheet). A sheet with a weak score and no entry stops with a clear message. Run `./run.sh art`.
2. `BODIES` for all 15 monsters, measured from the built sheets. Target body heights on screen: low_level_slime 34, killer_ant 44, dungeon_lizard 40, frog_shooter 48, cave_bat 52, kobold 54, crystal_beetle 52, war_shadow 74, silver_ape 96, horn_brute 116. Leave the 5 old monsters as they are.
3. Every chosen hero stands 64 px tall in `map.js`, instead of the fixed 64 / 47.
4. `style.css`: a stone look for each new monster like the existing `.map_stone.NAME` ones, and `.map_stone.is_fang` for stone kind 3, clearly rarer than the crystal. `map.js` sets `is_fang`.
5. Look at the result: make one contact sheet picture in /tmp with every monster next to the hero, and check it.
6. In `docs/monsters.md` add the floor and shown name of each used monster from `tasks/003-ten-floors.md`.
7. Preserve existing names, comment style (short, plain English) and architecture.
8. Do not expand scope without reporting it. Do not commit. Never touch the live database or read `site/.env`.

## Non-goals

- New drawings
- `account.js`, `window.js`, `index.html`, any `.blood` file

## Acceptance criteria

- [x] Every monster is within 4 px of its target height
- [x] No sheet is cut off
- [x] Sprites of the 5 old monsters are unchanged
- [x] No unrelated changes are introduced.

## Verification

```bash
./run.sh art && node --check game/web/map.js && git status --short game/web/art
```

Expected result:

- Every command passes.

## Risks and notes

- Webp maps are rebuilt by the same script; restore them with git if only their bytes changed.

## Progress log

- `2026-12-30 12:35` Task created from the audit and the user's decisions.

## Completion summary

All 15 monsters and 5 heroes sized and checked on a contact sheet, a stone look for each monster and the fang, floor table in `docs/monsters.md`. Started by agy, finished by the parent. Old 5 monster sprites and the maps are unchanged.

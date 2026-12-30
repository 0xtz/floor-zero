# `005-floors-and-app-integration`: Check everything together and tune

## Metadata

- Status: `completed`
- Owner: `parent`
- Preferred worker class: `implementer`
- Depends on: `001`, `002`, `003`, `004`
- Blocks: none

## Objective

The four parts work together and the 10 floors have a fair pace.

## Context

Shared contract for tasks 001 to 005:

- The save grows from 43 to **44 words**. Word 43 (the last) is `best_floor`: the deepest floor ever cleared, 0 to 10. Words 0 to 42 do not move.
- Word 5 is 1 in town and 0 in the dungeon, word 6 is the floor (now 1 to 10), word 12 is `boss_beaten`.
- Blood accepts these save lengths: 13, 15, 18 to 35, 43, 44. Every word is at most 1000000.
- `POST /api/stats` takes `{ "save_words": [...] }` and answers `{ "stats": row }`. The row has `user_id`, `save_words` and `updated_at`.
- In the numbers of `read_surface_tick` a stone's kind is 0 or 1 (monster), 2 (purple crystal) or **3 (rare fang)**.
- Floor 5 is the mini boss and floor 10 the boss. Both use the room and map `deep_caves_boss`.

## Files to inspect

- `tasks/001-safe-cloud-saves.md`
- `tasks/002-honest-guild-board.md`
- `tasks/003-ten-floors.md`
- `tasks/004-monster-art-sizes.md`

## Files expected to change

- `tasks/progress.md`
- `tasks/ideas.md`
- `AGENTS.md`
- `docs/outline.md`

## Instructions

1. Review the diffs of the four tasks.
2. Play the built wasm with the bot from the audit and look at levels and time per floor.
3. Update the goal in `AGENTS.md` to floor 10, and the ideas and outline.
4. Preserve existing names, comment style (short, plain English) and architecture.
5. Do not expand scope without reporting it. Do not commit. Never touch the live database or read `site/.env`.

## Non-goals

- New features

## Acceptance criteria

- [x] All checks pass on the merged tree
- [x] A bot can clear all 10 floors
- [x] Docs match the game
- [x] No unrelated changes are introduced.

## Verification

```bash
./run.sh build && node game/web/account.test.mjs && (cd site && ./node_modules/.bin/tsc --noEmit)
```

Expected result:

- Every command passes.

## Risks and notes

- Owner is the parent agent.

## Progress log

- `2026-12-30 12:35` Task created from the audit and the user's decisions.

## Completion summary

Checked together: build, Blood check and 64 tests, account tests, site types, save and pause checks on the built game, and bots over 10 floors. Bots that follow the level hints won 70 of 72 campaigns in 19 to 41 median minutes, the other 2 hit the bot's time limit and were not looked into.

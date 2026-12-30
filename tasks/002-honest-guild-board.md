# `002-honest-guild-board`: Server works out the board from the save

## Metadata

- Status: `completed`
- Owner: `Antigravity / Claude Opus 5.5`
- Preferred worker class: `implementer`
- Depends on: none
- Blocks: `005-floors-and-app-integration`

## Objective

The API trusts only a valid save, and the site describes the real game.

## Context

Shared contract for tasks 001 to 005:

- The save grows from 43 to **44 words**. Word 43 (the last) is `best_floor`: the deepest floor ever cleared, 0 to 10. Words 0 to 42 do not move.
- Word 5 is 1 in town and 0 in the dungeon, word 6 is the floor (now 1 to 10), word 12 is `boss_beaten`.
- Blood accepts these save lengths: 13, 15, 18 to 35, 43, 44. Every word is at most 1000000.
- `POST /api/stats` takes `{ "save_words": [...] }` and answers `{ "stats": row }`. The row has `user_id`, `save_words` and `updated_at`.
- In the numbers of `read_surface_tick` a stone's kind is 0 or 1 (monster), 2 (purple crystal) or **3 (rare fang)**.
- Floor 5 is the mini boss and floor 10 the boss. Both use the room and map `deep_caves_boss`.

## Files to inspect

- `site/src/routes/api/stats.ts`
- `site/src/data/game_data.ts`
- `site/src/components/caves_section.tsx`
- `site/src/components/account_section.tsx`
- `site/src/routes/login.tsx`
- `tasks/003-ten-floors.md`
- `game/content.blood`

## Files expected to change

- `site/src/routes/api/stats.ts`
- `site/src/data/game_data.ts`
- `site/src/components/caves_section.tsx`
- `site/src/components/account_section.tsx`
- `site/src/routes/login.tsx`
- `site/src/styles/home.css`
- `site/db/schema.sql`

## Instructions

1. POST: require `save_words`, accept only the lengths and limits in the contract, level at most 1000, floor 1 to 10, `best_floor` at most 10. Work out level (word 1), xp (3), gold (17), skills (word 9 >= 30 Tough Skin, word 10 >= 10 Power Strike, word 11 >= 3 Quick Feet) and `deepest_floor` on the server. Ignore the same fields in the body.
2. `deepest_floor` now means deepest floor cleared: word 43, or for older lengths floor - 1 (5 when word 12 is 1). No new database columns.
3. Reject bodies over 8 KB. Board order: `deepest_floor`, `level`, `updated_at`. Drop gold from the order, keep the column. Only list heroes with `save_words`.
4. PATCH of the avatar must not change `updated_at`: the game uses it to notice newer saves.
5. `site/db/schema.sql`: `CREATE TABLE IF NOT EXISTS hero_stats` with the columns and types the queries use. Say in a comment that the types are worked out from the queries and that better-auth makes its own tables with its CLI.
6. Update `game_data.ts` and the caves section to the 10 floors and numbers in `tasks/003-ten-floors.md`, with sheet sizes from `game/web/art/catalog.js` (task 004 may change cell sizes, so read sizes in ratios where the component allows, and tell the parent). Boss drops one stone. Quick Feet: `Leave 3 times while a monster chases you`.
7. Hero name input: `autoComplete="off"`, and a hint that it is shown on the public board.
8. Preserve existing names, comment style (short, plain English) and architecture.
9. Do not expand scope without reporting it. Do not commit. Never touch the live database or read `site/.env`.

## Non-goals

- Replaying fights on the server
- Changing the live database
- Files in `game/`

## Acceptance criteria

- [x] Forged level, gold or floor in the body has no effect
- [x] The site shows 10 floors with the numbers of task 003
- [x] Avatar change keeps `updated_at`
- [x] No unrelated changes are introduced.

## Verification

```bash
cd site && ./node_modules/.bin/tsc --noEmit
```

Expected result:

- Every command passes.

## Risks and notes

- `site/dist` is ignored by git, leave it.
- An older deployed table may have rows with the old meaning of `deepest_floor`; keep GREATEST.

## Progress log

- `2026-12-30 12:35` Task created from the audit and the user's decisions.

## Completion summary

Server works out the board from the save, site shows 10 floors, `site/db/schema.sql` added. Started by agy, finished by the parent after the agy Opus limit. `tsc --noEmit` passes. Not run against a real database.

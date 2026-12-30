# `001-safe-cloud-saves`: Never lose a hero between browser and account

## Metadata

- Status: `completed`
- Owner: `Antigravity / Gemini Neon`
- Preferred worker class: `implementer`
- Depends on: none
- Blocks: `005-floors-and-app-integration`

## Objective

Signing in, reloading or being offline never silently replaces a newer hero.

## Context

Shared contract for tasks 001 to 005:

- The save grows from 43 to **44 words**. Word 43 (the last) is `best_floor`: the deepest floor ever cleared, 0 to 10. Words 0 to 42 do not move.
- Word 5 is 1 in town and 0 in the dungeon, word 6 is the floor (now 1 to 10), word 12 is `boss_beaten`.
- Blood accepts these save lengths: 13, 15, 18 to 35, 43, 44. Every word is at most 1000000.
- `POST /api/stats` takes `{ "save_words": [...] }` and answers `{ "stats": row }`. The row has `user_id`, `save_words` and `updated_at`.
- In the numbers of `read_surface_tick` a stone's kind is 0 or 1 (monster), 2 (purple crystal) or **3 (rare fang)**.
- Floor 5 is the mini boss and floor 10 the boss. Both use the room and map `deep_caves_boss`.

Today `boot` in `account.js` always loads the cloud save over the local one. A test showed a level 6 local hero replaced by an old level 2 one while the menu said saved.

## Files to inspect

- `game/web/account.js`
- `game/web/window.js`
- `game/web/index.html`
- `game/web/map.js`
- `game/web/style.css`
- `site/src/routes/api/stats.ts`

## Files expected to change

- `game/web/account.js`
- `game/web/window.js`
- `game/web/index.html`

## Instructions

1. Keep a small marker in localStorage next to the save: account `user_id`, whether the local save is synced, and the server `updated_at` of the last sync. All storage access stays in try/catch.
2. On boot when signed in: same words = synced. No cloud save = upload the local hero at once. Marker of this account and synced = cloud wins. Marker of this account, not synced, and server `updated_at` unchanged = local wins and uploads. A brand new local hero (level 0, no xp, gold or items) = cloud wins.
3. In every other case with two different heroes (guest hero and cloud hero, or both changed), ask with a native `<dialog>`: show level and gold of each and two buttons, `Keep this browser` and `Keep account`. The game waits while it is open. It cannot be closed without choosing.
4. A local hero that belongs to a different account is never uploaded to this one: cloud wins, and with no cloud save start a fresh hero.
5. If GET fails, show `Offline, not saved to your account` and retry with growing waits up to 60 s. Retry a failed POST the same way. The server answering `signed_in: false` is a guest, not an error.
6. Send only `save_words` in POST. Remove `derive_payload` and the duplicated skill thresholds.
7. Never send saves at the same time in the wrong order: on pagehide the newest words must win.
8. If `read_surface_load` refuses the cloud words, keep the local save.
9. Task 004 owns `map.js` and `style.css`. Put dialog styles in a `<style>` block in `index.html`, reusing the color variables.
10. Preserve existing names, comment style (short, plain English) and architecture.
11. Do not expand scope without reporting it. Do not commit. Never touch the live database or read `site/.env`.

## Non-goals

- Accounts, avatars or login changes
- Multi-tab merging

## Acceptance criteria

- [x] Newer local progress survives a reload with a stale cloud save
- [x] Guest hero and cloud hero ask the player
- [x] A guest hero uploads right after signing in to a new account
- [x] Failed GET and POST retry by themselves
- [x] No unrelated changes are introduced.

## Verification

```bash
node --check game/web/account.js && node --check game/web/window.js
node game/web/account.test.mjs
```

Expected result:

- Every command passes.

## Risks and notes

- Leave one small self-check, `game/web/account.test.mjs`, plain node with asserts and fakes. Put the decision (local, cloud, ask, fresh) in one pure exported function so it is easy to test. `account.js` imports `map.js`, which needs a DOM, so keep that function in its own small file `game/web/sync_choice.js`.

## Progress log

- `2026-12-30 12:35` Task created from the audit and the user's decisions.

## Completion summary

Cloud saves decided in `game/web/sync_choice.js`, checked by `node game/web/account.test.mjs`. The parent also fixed a crash when the browser blocks storage. Hero choice and upload tried in Chrome with a fake account, not with a real one.

# 035 — Party server speed

Measured on this computer (Bun 1.5.0, Linux x64, 50 parties of 3 players, 3 runs each).
No game rules, numbers, balance, save format, database, `surface.wasm` or `PARTY_VERSION` changed.
Scripts lived outside the repo in `/tmp/fz035/`.

## Before and after

### Pure step benchmark (50 parties, 1,200 ticks = 60,000 party steps, median of 3 runs)

| Metric | Before | After | Change |
| --- | ---: | ---: | ---: |
| Total wall time | 330.6 ms | 263.2 ms | -20.4% |
| Step avg | 0.0054 ms | 0.0043 ms | -20.4% |
| Step p95 | 0.0176 ms | 0.0134 ms | -23.9% |
| Step p99 | 0.0266 ms | 0.0166 ms | -37.6% |
| Step p99.9 | 0.0482 ms | 0.0334 ms | -30.7% |
| Step max | 0.468 ms | 0.487 ms | same (first-call/JIT) |
| End RSS memory | 363.4 MB | 168.7 MB | -53.6% |
| RSS per party (at open) | 1.166 MB | 1.190 MB | same (wasm linear memory) |
| Start avg per party | 1.491 ms | 1.484 ms | same |
| Bytes per message | 666.3 B | 666.3 B | unchanged |

### Active step breakdown (50 parties, 400 ticks = 20,000 active steps, median of 3 runs)

| Metric | Before | After | Change |
| --- | ---: | ---: | ---: |
| Total time | 215.0 ms | 164.0 ms | -23.7% |
| `step` (wasm) | 0.0050 ms (46.3%) | 0.0049 ms (60.3%) | unchanged |
| `read_state` + `encode` | 0.0057 ms (53.7%) | 0.0032 ms (39.7%) | -43.9% |
| `max_read_call` | 0.251 ms (mid-run GC) | 0.207 ms (`tick=0` only) | GC spikes gone |

### Real WebSocket load (50 parties, 150 real sockets on `127.0.0.1`, 5 s, median of 3 runs)

| Metric | Before (`setInterval`) | After (`setInterval` + 1 ms tolerance) |
| --- | ---: | ---: |
| CPU (% of 1 core) | 21.2% | 12.6% |
| All 50 parties `advance()` avg | 4.52 ms | 2.61 ms |
| All 50 parties `advance()` p99 | 7.40 ms | 4.16 ms |
| Step gap avg | 50.45 ms | 50.13 ms |
| Step gap p99 | 57.58 ms | 51.67 ms |
| Step gap max | 57.70 ms (run 1: 94.64 ms) | 52.06 ms |
| Gaps > 65 ms / > 85 ms | run 1 had 3 (runs 2-3 had 0) | 0 / 0 in all 3 runs |

Note: another agent was also running on this machine during the earlier WebSocket runs, so part of the WS CPU drop reflects lower background noise. The pure in-process runs above show the exact isolated saving.

## What changed and why

1. **Zero-copy state packet packing** ([party_wire.ts](../site/src/rooms/party_wire.ts), [party_dungeon.ts](../site/src/rooms/party_dungeon.ts), [party_game.ts](../site/src/rooms/party_game.ts))
   - Before: every player on every step allocated `Float32Array.slice()`, `Uint8Array.slice()`, a `new Map()` in `broadcast_and_check_saves()`, a `new ArrayBuffer()` and `new DataView()` in `encode_party_state()`, and a `new TextDecoder()` when going home.
   - Verified in Bun 1.5.0 that `ws.send(Uint8Array)` copies synchronously before returning (sent 5 messages from one reused buffer and overwrote it with `0xff`; client received `[1, 2, 3, 4, 5]`).
   - After: `PartyDungeon.read_state_packet()` packs header, float bytes, and text bytes directly from wasm memory into a module-level 4-slot reusable buffer (~21.6 KB total for the whole server) and reuses one `TextDecoder`. `PartyGame.broadcast_and_check_saves()` sends straight from two small arrays without `new Map()`.
   - Result: -20% total step time, -44% read+encode time, -38% p99 step time, and -54% peak RSS (363 MB to 169 MB).

2. **1 ms early-fire tolerance in `PartyGame.advance()`** ([party_game.ts](../site/src/rooms/party_game.ts))
   - Before: if `accumulator_ms` was `49.6 ms` when the 50 ms timer fired, `Math.floor(accumulator_ms / 50)` returned `0`, skipping that tick and stalling for **100 ms**.
   - After: when `accumulator_ms >= STEP_MS - 1`, it runs 1 step and subtracts `STEP_MS`, leaving `accumulator_ms` slightly negative (e.g. `-0.4 ms`). The long-run rate stays exactly 20.0 Hz and sub-millisecond timer jitter never causes a skipped tick.

## What I tried and took out

- **`setTimeout` drift-free loop in `site/server.ts`**: when one tick finished late, the next `setTimeout` shortened its wait to catch back up to `next_step_at`. That made `elapsed` fall under 49 ms more often and caused 39 skipped ticks (>85 ms gap) in steady state. `setInterval` keeps a steady ~50.1-50.4 ms spacing and gave 0 skipped ticks in all 3 runs, so I reverted `site/server.ts` back to `setInterval`.
- **Omitting unchanged text bytes on the wire**: text averages 54.5 B out of 666.3 B (8.2%, ~1 kB/s per player). Skipping unchanged text requires a wire format change, bumping `PARTY_VERSION`, and editing `game/web/src/party/trip.ts` (which step 036 is touching at the same time). Not worth it for 1 kB/s.
- **Changing `INTERP_DELAY_MS = 100` in `game/web/src/party/trip.ts`**: with 20 Hz updates (50 ms step), 100 ms (2 ticks) is the minimum safe buffer against normal internet jitter without causing remote-player stalls.
- **Reordering DB calls in `start_party.ts`**: `wait_for_db_unlock`, `load_hero`, and `lock_account_db` already run in parallel across players with `Promise.all`. Their order is required for safety (`load_hero` must wait for the old server's unlock so it reads fresh words, and `lock_account_db` must only lock after `load_hero` succeeds).
- **Splitting `lobby.ts` array copies (`[...this.games]`, etc.)**: step 036 is editing `lobby*.ts`, and the CPU cost is negligible compared to wasm stepping and socket sends.

## What is left that only distance can explain

- Round trip to Railway is ~67 ms.
- At 20 Hz (`STEP_MS = 50`), a changed key waits 0-50 ms (25 ms average) for the next server step.
- Other players and monsters are interpolated 100 ms behind (`INTERP_DELAY_MS = 100`) to smooth network jitter.
- Local player walking is already predicted on the client, so the server CPU (~0.0043 ms per party step, ~12.6% of one core for 50 full parties) is not the bottleneck.

## Changed when the parent checked it
- After a step that ran 1 ms early, a second timer tick right behind it counted as step -1 and gave the party 50 ms extra. Now it counts as 0, with a test
- Checked again with a reader that does not read: 20,000 messages from the reused buffer, none changed

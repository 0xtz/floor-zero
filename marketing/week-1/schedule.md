# Floor Zero — Week 1 X Schedule (Build in Public)

**Timezone:** Morocco (GMT+1 / Africa/Casablanca)
**Start date:** Thursday, December 31, 2026 (today)
**Cadence:** 2 posts/day, spaced 6 hours apart (avoids X's ~60-minute author-diversity decay)
**Video spec:** Every MP4 in `media/` is 10–12 seconds (clears X's minimum video duration threshold) with readable on-screen labels for muted viewers.

## Profile setup (before Post 1A)
- **Bio:** `Building Floor Zero for fun 🇲🇦 A browser dungeon RPG written in Blood + WebAssembly. No game engine, no audio files.`
- **Pinned post:** Pin **Post 1A** right after publishing.
- **First 30 minutes:** Stay online to answer early replies. Every reply chain compounds reach.

---

## Day 1 — Thu Dec 31, 2026

### Post 1A · 14:30 GMT+1 · Intro (Pin this)
- **Media:** [day1_a_intro.mp4](file:///home/tz/0xtz/floor-zero/marketing/week-1/media/day1_a_intro.mp4) (14.4s real gameplay: Town Plaza -> Dungeon Gate -> Floor 1)
- **Length:** 264 chars

```text
Who else loves dungeon RPGs where you start at level 0 with nothing?

Building one for fun in the browser with Blood + WebAssembly 🇲🇦

How you play unlocks your skills. Take hits for Tough Skin, attack for Power Strike, run for Quick Feet. 10 floors to the boss.
```

### Post 1B · 20:30 GMT+1 · Tech Stack
- **Media:** [day1_b_stack.png](file:///home/tz/0xtz/floor-zero/marketing/week-1/media/day1_b_stack.png)
- **Length:** 235 chars

```text
I skipped Unity and Godot for my browser RPG.

The whole dungeon simulation and UI are written in Blood, compiled to one 1.2 MB WebAssembly file, with a thin JS canvas layer on top. One Bun server runs the site, saves, and co-op rooms.
```

---

## Day 2 — Fri Jan 1, 2027

### Post 2A · 14:00 GMT+1 · Core Loop
- **Media:** [day2_a_loop.mp4](file:///home/tz/0xtz/floor-zero/marketing/week-1/media/day2_a_loop.mp4) (10.7s real Floor 1 gameplay)
- **Length:** 229 chars

```text
The loop in Floor Zero is simple: go down a floor, kill monsters, grab magic stones, sell them at the Guild, and buy better gear.

If you die down there you keep your level, gold, and gear, and lose everything from that trip.
```

### Post 2B · 20:00 GMT+1 · Procedural Audio
- **Media:** [day2_b_audio.mp4](file:///home/tz/0xtz/floor-zero/marketing/week-1/media/day2_b_audio.mp4) (12.0s real `/game/sounds.html` recording with SFX audio)
- **Length:** 213 chars

```text
Every sound effect and music track in Floor Zero is generated in 383 lines of JS, with zero audio files.

Footsteps, sword swings, and Power Strike are wave sweeps, filters, and envelopes stored as plain objects.
```

---

## Day 3 — Sat Jan 2, 2027

### Post 3A · 14:00 GMT+1 · Co-op Gameplay
- **Media:** [day3_a_coop.mp4](file:///home/tz/0xtz/floor-zero/marketing/week-1/media/day3_a_coop.mp4)
- **Length:** 209 chars

```text
Co-op in Floor Zero takes a room code and up to 3 friends.

When a friend goes down in the dungeon, you can pick them up before the timer runs out. Miss it and they go back to town with the normal death penalty.
```

### Post 3B · 20:00 GMT+1 · Authoritative WASM Server
- **Media:** [day3_b_wasm_server.png](file:///home/tz/0xtz/floor-zero/marketing/week-1/media/day3_b_wasm_server.png)
- **Length:** 241 chars

```text
Co-op rooms run the exact same surface.wasm on my Bun server at 20 Hz.

Browsers send 12-byte key packets instead of position, damage, or loot. Mean step time is 4.1 microseconds, and there is only one copy of the game rules to maintain.
```

---

## Day 4 — Sun Jan 3, 2027

### Post 4A · 14:00 GMT+1 · Monster Lineup
- **Media:** [day4_a_monsters.png](file:///home/tz/0xtz/floor-zero/marketing/week-1/media/day4_a_monsters.png)
- **Length:** 235 chars

```text
10 floors of monsters in Floor Zero 🇲🇦

Floor 1 starts with Cave Slimes and Bone Rats. Floor 5 hits you with the Horn Brute mini-boss. Floor 6 is a safe campfire. Floor 10 is the Deep Wraith.

Which one looks like it ends the most runs?
```

### Post 4B · 20:00 GMT+1 · Loading Speed Pass
- **Media:** [day4_b_webp_perf.png](file:///home/tz/0xtz/floor-zero/marketing/week-1/media/day4_b_webp_perf.png)
- **Length:** 258 chars

```text
Spent a day cutting load weight on the browser build:

- Switched every sprite sheet to lossless WebP
- Turned on Brotli
- Streamed WASM instantiation
- Deferred non-critical preloads

Every monster sprite stayed pixel-identical and shrank about 30%.
```

---

## Day 5 — Mon Jan 4, 2027

### Post 5A · 14:00 GMT+1 · Guild Hall & Helpers
- **Media:** [day5_a_helpers.mp4](file:///home/tz/0xtz/floor-zero/marketing/week-1/media/day5_a_helpers.mp4) (12.7s real gameplay: walking into Guild Hall past Mumble & Rank E helper)
- **Length:** 231 chars

```text
In Floor Zero you walk into the Guild Hall, talk to Mumble, and hire NPC helpers for one hunt.

Four roles: Shield, Scout, Mage, and Healer, ranked F to S. They make a tough floor easier, and they still cannot carry an AFK player.
```

### Post 5B · 20:00 GMT+1 · Bot-Tested Helper Balance
- **Media:** [day5_b_bot_balance.png](file:///home/tz/0xtz/floor-zero/marketing/week-1/media/day5_b_bot_balance.png)
- **Length:** 254 chars

```text
I run bot fights to balance my RPG helpers.

Cutting Shield HP nearly in half still let bosses die 2 levels early. Blocking the first hit and forcing the boss to walk bought too much free damage.

Fix: bosses now switch off the shield every second attack.
```

---

## Day 6 — Tue Jan 5, 2027

### Post 6A · 14:00 GMT+1 · Lag Prediction
- **Media:** [day6_a_prediction.mp4](file:///home/tz/0xtz/floor-zero/marketing/week-1/media/day6_a_prediction.mp4)
- **Length:** 260 chars

```text
How browser co-op stays responsive at 100 ms lag:

Your hero walks locally with the same Blood wall code. When the server packet lands, under 4 px off is ignored, 4 to 60 px slides over 100 ms, and over 60 px snaps. Friends and monsters render 100 ms behind.
```

### Post 6B · 20:00 GMT+1 · 800,000-Tick Replay Tests
- **Media:** [day6_b_replay.png](file:///home/tz/0xtz/floor-zero/marketing/week-1/media/day6_b_replay.png)
- **Length:** 214 chars

```text
Before merging a refactor in Floor Zero, I replay 40 full runs against the previous WASM build.

800,000 game ticks checked in 3 seconds. If solo play drifts by one frame after a multiplayer change, the test fails.
```

---

## Day 7 — Wed Jan 6, 2027

### Post 7A · 14:00 GMT+1 · Rare Drops & Floor 6 Campfire
- **Media:** [day7_a_fang_blade.png](file:///home/tz/0xtz/floor-zero/marketing/week-1/media/day7_a_fang_blade.png)
- **Length:** 198 chars

```text
Every monster kill in Floor Zero has a 1-in-60 chance to drop a fang.

You can craft it into the Fang Blade, or push to Floor 6 and rest by the campfire before the harder half of the dungeon starts.
```

### Post 7B · 20:00 GMT+1 · Real Chrome E2E Bugs
- **Media:** [day7_b_chrome_bugs.png](file:///home/tz/0xtz/floor-zero/marketing/week-1/media/day7_b_chrome_bugs.png)
- **Length:** 256 chars

```text
Two multiplayer bugs I only caught running two Chrome windows against Docker Postgres tonight 🇲🇦

1. A second tab could overwrite a live co-op hero. Fixed with a 409 lock on /api/stats.
2. dialog.close() fires async and killed the WebSocket on entry.
```

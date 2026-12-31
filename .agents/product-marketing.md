# Product Marketing Context

**Document version:** v2
**Last updated:** 2026-12-31

## Product Overview
**One-liner:** A real-time browser dungeon RPG built from scratch in Blood and WebAssembly, where a level 0 hero unlocks skills based on how they play.
**What it does:** Floor Zero drops you into a 10-floor dungeon from a small hub town. You fight monsters in real time, grab magic stones, sell them at the Guild, buy gear, hire NPC helpers or team up with 2–3 friends over a room code, and push down to the Floor 10 Deep Wraith boss.
**Product category:** Indie browser action RPG / roguelite dungeon crawler
**Product type:** Free browser game (desktop/laptop keyboard-first)
**Business model:** Free to play (build-in-public pre-launch; no public URL yet)

## Target Audience
**Primary audiences:**
1. Indie game enthusiasts and browser RPG players who like dungeon-anime progression loops (zero to strong, risk/reward runs, guild ranks, co-op).
2. Developers, systems programmers, and WebAssembly/game-dev builders curious about non-mainstream stacks (Blood -> WASM, zero game engine, single-WASM server+client co-op, procedural WebAudio, bot-tested balance).
3. Moroccan and MENA indie dev / gaming community cheering on a local solo-built game.

**Jobs to be done:**
- Play a crisp, instant-load dungeon RPG in a laptop browser without installs or heavy tutorials.
- Follow an honest technical build-in-public journey with real numbers, bugs, and playable progress.

## Differentiation
- **Skills earned by play, not skill trees:** Start at level 0 with zero skills. Take heavy damage -> Tough Skin. Win fights by attacking -> Power Strike. Run away often -> Quick Feet.
- **Zero game engine:** Game rules, dungeon simulation, and UI are written in Blood and compiled to a single 1.2 MB `surface.wasm`.
- **One WASM for solo and multiplayer:** Co-op party rooms run the exact same `surface.wasm` on a Bun server at 20 Hz (4.1 µs mean step). Browsers only send 12-byte key packets.
- **Zero audio files:** All SFX and music are synthesized from numbers in 383 lines of JS (`game/web/sound.js`).
- **Bot-verified balance:** Automated bot fights prove hired Guild helpers make dungeons easier without ever carrying an AFK player.
- **Built in Morocco 🇲🇦:** Distinct founder identity woven naturally into bio and select build-in-public posts.

## Brand Values
**1. Honest numbers only.**
Every technical or gameplay claim comes directly from code, tests, or measured runs.
*Costs us:* No inflated benchmarks, fake user stats, or hype language.

**2. Play earns progress.**
Death sends you back to town keeping level, gold, and gear, while losing this trip's XP and magic stones. Helpers assist, never win alone.
*Costs us:* Stricter balance testing (automated bot suites) and turning down auto-play shortcuts.

**3. Small, fast, no bloat.**
One Bun server, lossless WebP sprites, Brotli, streamed WASM, no audio files, laptop-keyboard first.
*Costs us:* Skipping mobile support and heavy third-party engines.

## Brand Voice
| Attribute | Means | Doesn't mean | Example line |
|-----------|-------|--------------|--------------|
| Plain and direct | Short sentences, concrete nouns, real numbers | Corporate hype or LinkedIn broetry | "Co-op rooms run the exact same surface.wasm on my Bun server at 20 Hz." |
| Builder-first | Share real bugs, tradeoffs, and fixes | Manufactured vulnerability or fake drama | "Two bugs I only caught running two real Chrome windows against Docker Postgres:" |
| Grounded | Mention Morocco naturally as where it's built | Spamming flags or slogans on every post | "Building Floor Zero from Morocco 🇲🇦, a browser RPG where you start at level 0." |

**Tone by context:**
- **X (Twitter):** Short (under 280 chars), specific first 8 words, zero em dashes, zero AI tells, paired with pixel art visuals or 10–15s gameplay/code clips.

**Never use (and why):**
- "It's not X, it's Y", "Here's the thing", "Game-changer", "Excited to announce", em dashes, emoji bullet lists, "Thoughts? / Agree?" (AI tells and X muted/negative-signal bait).

## Proof Points (Verified from Repo)
- `surface.wasm`: ~1.2 MB (`1,287,674` bytes)
- Co-op server tick: `20 Hz`, `12-byte` key packets, `4.1 µs` mean step
- Deterministic replay check: `40 runs × 20,000 steps = 800,000 ticks in 3 seconds`
- Test suite: `161` Blood tests, `63` server tests, `4` web test suites
- Procedural audio: `383` lines of JS in `game/web/sound.js`, zero audio files
- Sprite compression pass: lossless WebP cut sprite sheets ~30% (`deep_wraith` 63 KB -> 41 KB, `cave_bat` 126 KB -> 84 KB)
- Monster roster: 10 floors (Cave Slime & Bone Rat on Floor 1 -> Horn Brute mini-boss on Floor 5 -> safe campfire on Floor 6 -> Deep Wraith boss on Floor 10)
- Rare drop: `1 in 60` kills drops a fang to craft the Fang Blade
- Co-op netcode prediction: `< 4 px` ignore, `4–60 px` slide over `100 ms`, `> 60 px` snap; friends & monsters rendered `100 ms` behind; `409` lock on `POST /api/stats` during a party run

## Goals
**Primary goal:** Build an engaged audience on X (developers + indie RPG fans + Moroccan tech/gaming community) before public launch.
**Conversion action:** Profile clicks, follows, replies, and DM shares (no external URL until deployed).

## Learnings
*Decisions and tested lessons. Newest first.*
| Date | Learning | Evidence | Applies to | Status |
|------|----------|----------|------------|--------|
| 2026-12-31 | Use `🇲🇦` flag only (never write "from Morocco"); lead with casual "building for fun" tone and real gameplay footage instead of mocked animations | Founder feedback | X | active |
| 2026-12-31 | Include Morocco / 🇲🇦 in bio plus 2–3 posts per week, keeping the rest global game/tech focused | Founder preference | X | active |
| 2026-12-31 | No live URL yet; keep posts pure build-in-public without links | Pre-deploy stage | X | active |

## Changelog
- v2 (2026-12-31) — Switched to flag-only `🇲🇦`, casual "building for fun" opener, and real gameplay footage rule after founder review.
- v1 (2026-12-31) — Initial context drafted from codebase and founder social preferences.

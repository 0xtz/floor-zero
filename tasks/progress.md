# Progress

Confirmed by the user: steps 1 to 31 (hello world, fights, skills, save, pixel art, walking,
real-time dungeon, magic stones, hero moves, Guild and shop, UI cleanup, cave paintings, boss room,
special items, X and C keys).

## Now (one at a time, "Check" = what I should see)
- [x] 32. Monsters come out of the walls. Check: the wall cracks first, then a monster jumps out
- [x] 32b. No free Town button in the dungeon. Check: I leave by the exit or with a scroll
- [x] 32c. Town and Guild feel good. Check: walls fit the painting, I open the Guild with a key, buy with the keyboard, and Esc closes or pauses
- [x] 32d. Home page. Check: the first page shows Floor Zero and Play, and Play opens the game
- [x] 32e. Walking and doors. Check: the legs move when I walk, each new floor starts in the south door, and leaving puts me at the town gate
- [x] 32f. Deeper floors spawn faster. Check: floor 4 fills up about twice as fast as floor 1, and after killing everybody the next monster comes right away
- [x] 32g. Stones by monster. Check: each monster drops its own stone, a slime on floor 2 gives 1 gold and a rat 2, and the boss drops one big red stone worth 50
- [x] 33. Status update in town. Check: XP waits until I am home, then a sheet opens by itself and shows my new level, what grew in green, and new skills. Without a new level or skill it stays closed
- [x] 33b. Profile in the corner. Check: my hero's face is in the top right corner and opens a menu with hero sheet, change hero, full screen, home page and log out, and the game waits meanwhile
- [x] 33c. Better settings page. Check: /settings shows my hero big with level, floors and gold, and I can change hero, name and sound, and a new name shows on the Guild board
- [x] 33d. Hero descriptions on the settings page. Check: picking a hero shows its name and a short description. Skills of each hero come later
- [x] 33e. Save hero button and a wider settings page. Check: picking a hero only shows it, Save hero keeps it after a reload
- [x] 33f. Items on the hero sheet. Check: I opens the sheet, and under my gear I see each potion, bomb, key and tool with its number and key
- [x] 33g. Settings window in the game. Check: O or the corner menu opens it, full screen stays, all heroes are shown, a click shows one big, Save hero keeps it, and sound, music and mute work
- [x] 33h. Bigger settings window with tabs. Check: the hero is big on the left, Hero, Game and Account tabs work, Log out is under Account, and it fits a phone

## Next, details in tasks/ideas.md
- [x] 34. Rare drops. Built, check: about 1 kill in 60 drops a glowing gold fang worth 20 of that monster's stones
- [x] 35. Mini boss, now on floor 5. Built, check: the Horn Brute waits there alone, and the Deep Wraith on floor 10
- [x] 36. Safe floor, now floor 6. Built, check: no monsters, the stairs are open, and the camp fire heals me to full
- [x] 37. A different room for each floor. Built, check: each floor has its own stones and light, and monsters still find me around them
- [x] 37b. Fang Blade. Built, check: Sell All keeps my fangs, and at the Guild I can sell a fang or pay 150 gold and 1 fang for the Fang Blade (+14 Attack)
- [x] 37c. New skill after a reload. Built, check: unlock a skill in the dungeon, reload, go home, and the sheet shows it as new
- [x] 37d. Hero sheet in a short window. Built, check: the list scrolls and Close stays visible
- [x] 37e. Hero skills, `006-hero-skills`. Built, check: V uses my hero's own skill, it fills up before I can use it again, Z comes at level 4, and another hero has other skills
- [x] 37f. Skills in the hero picker. Built, check: a click on a hero in Settings (game and home page) shows both skills of that hero
- [ ] 38. (needs new paintings, and the audit decision was one town for now) Fire town and Ember Forge, then the other towns in docs/art_style.md
- [ ] Later: login and saves online. Only then a web app framework (TanStack Start) and a database

## Online, helpers and party (order and decisions in tasks/plan-007-025.md)
- [x] `007-safe-updates` - No update can cost anybody their hero
  - Owner: `Claude Opus 5.6, medium`
  - Depends on: none
  - Update: Merged. The table `hero_save_history` is in the Neon database since 2026-12-30, heroes and accounts unchanged
  - Validation: Save tests, type check, 91 Blood tests, and together with 008 on a throwaway database: history, 20 rows, 20 saves at once, a missing table
  - Blocker: none, confirmed 2026-12-30
- [x] `008-one-server` - One container for site, game and saves
  - Owner: `Antigravity / Gemini Neon, medium`
  - Depends on: none
  - Update: Built, merged and confirmed by the user
  - Validation: Type check, 8 server tests, container run and bad paths checked again by the parent. Login and saving tried by the worker on a throwaway database
- [x] `011-many-fighters` - The dungeon can hold 4 fighters, nothing looks different
  - Owner: `Claude Opus 5.6, medium`
  - Depends on: boxes 33 to 37f
  - Update: Merged. Ticked by the parent on the user's word ("if u tested stuff mark it", 2026-12-30)
  - Validation: Replay of 800,000 steps equal to the game before, 96 Blood tests, no old number changed, checked again by the parent
- [x] `012-helper-follows` - One helper walks with me and never gets stuck
  - Owner: `Claude Opus 5.6, medium`
  - Depends on: `011`
  - Update: Merged and online, confirmed by the user 2026-12-30. Only with `?helper=moss_scout` in the address
  - Validation: Game without a helper equal in 800,000 steps, 100 Blood tests, 2,000 walks of 60 s (at most 5 of 200 need "appears beside me"), checked again by the parent
- [x] `017-two-browsers-walk` - Two browsers see each other walk on a test page
  - Owner: `Antigravity / Gemini Neon, medium`
  - Depends on: `008`
  - Update: Merged. Ticked by the parent on the user's word, the party room (018) walks the same way. Fixed: the server took 9 seconds to stop with players connected
  - Validation: 19 server tests, two pages in Chrome, checked again by the parent with the rules of 011. The real server is open
- [~] `013-shield-and-scout` - Two roles fight beside me, fall and get up
  - Owner: `Claude Opus 5.6, medium`
  - Depends on: `012`
  - Update: Built and merged, not online yet, waits for the user's test. `?helper=iron_delver,moss_scout&helper_level=3`
  - Validation: Game without a helper equal in 800,000 steps, 114 Blood tests, 2,000 walks with fighting helpers, checked again by the parent. For 016: the shield takes 98% of the attacks
- [~] `026-guild-hall` - I walk into the Guild like a house, Mumble greets me
  - Owner: `Claude Opus 5.6, medium`
  - Depends on: `013` merged
  - Update: Built and merged, not online yet, waits for the user's test
  - Validation: Dungeon equal in 800,000 steps, 127 Blood tests, keys and touch in Chrome, checked again by the parent
- [~] `014-mage-and-healer` - The other two roles
  - Owner: `Antigravity / Gemini Neon, medium`
  - Depends on: `013`, `026` merged
  - Update: Built and merged, not online yet, waits for the user's test. The parent fixed the sounds of helper skills (they were silent) and made the heal light brighter
  - Validation: Game without a helper equal in 800,000 steps, 133 Blood tests, 2,000 walks with all four roles, all mages and both healers seen in Chrome, checked again by the parent
- [~] `015-guild-hire` - Rent helpers on the rug in the Guild
  - Owner: `Claude Opus 5.6, medium`
  - Depends on: `014` merged
  - Update: Built and merged, not online yet, waits for the user's test. Save is 53 words, game and server must go online together. The `?helper=` address is gone
  - Validation: Game without a helper equal in 800,000 steps, 142 Blood tests, 15 rules broken on purpose were all caught, the whole way in Chrome at 100% and 200%, checked again by the parent
- [~] `016-helper-balance` - Bots prove that helpers help and never win alone
  - Owner: `Antigravity / Gemini Neon, medium`, last changes by the parent
  - Depends on: `015` merged
  - Update: Built and merged, not online yet, waits for the user's test: does a boss with a shield still feel like a fight? A shield draws only every second attack of a boss, a helper's freeze is half as long on bosses. The shield got limits of his own, see the task file
  - Validation: Game without a helper equal in 800,000 steps, 151 Blood tests in 41 s, 2,000 walks. Standing or running never wins
- [~] `027-zoom-setting` - Zoom in closer from the settings window, asked by the user 2026-12-31
  - Owner: `Antigravity / Gemini Helium, medium`
  - Depends on: nothing, runs beside `014`
  - Update: Built and merged, not online yet, waits for the user's test. Kept in the browser (`floor_zero_zoom`), not in the save
  - Validation: Fights equal in 800,000 steps, 127 Blood tests, town, Guild and dungeon in Chrome, checked again by the parent. The party room has the same line but was not opened
- [~] `018-party-room` - Friends join with a code, choose heroes, press Ready
  - Owner: `Claude Opus 5.6, medium`
  - Depends on: `017`
  - Update: Built and merged. The user tests it later: two windows, only on this computer. It also fixed the Docker image, which did not start since 017
  - Validation: 47 server tests, and by the parent in the final Docker image: two accounts in two Chrome profiles, 24 checks. Real phone, Safari, Firefox and two houses are open
- [~] `019-party-in-blood` - 2 to 4 heroes in one dungeon, played by bots
  - Owner: `Claude Opus 5.6, medium`
  - Depends on: `011`
  - Update: Built and merged, not online yet. Nothing to see before 020. Until 021 whoever reaches open stairs takes everybody down
  - Validation: Playing alone equal in 800,000 steps, 159 Blood tests, 4 bots clear floors 1 to 5, checked again by the parent. One step with 4 players 0.005 ms, measured by the worker
- [~] At most 3 fighters for now, asked by the user 2026-12-31: me and 2 helpers, or 3 friends
  - Owner: `parent`
  - Update: Three helpers still wait on the rug, I take two of them. Waits for the user's test
  - Validation: Game without a helper equal in 800,000 steps, 160 Blood tests, 47 server tests. The card and the room page were not looked at in a browser
- [~] Faster loading, asked by the user 2026-12-31
  - Owner: `Antigravity / Gemini Helium, medium`
  - Update: Merged, not online yet. Sprites are lossless WebP (`./run.sh art` makes them), the server also sends Brotli
  - Validation: All 57 pictures pixel for pixel the same, 160 Blood tests, 49 server tests, home page and town seen in Chrome, checked by the parent
- [~] `020-party-goes-down` - Friends fight together in the real dungeon, over the network
  - Owner: `Antigravity / Gemini Helium`, saving and walking fixed by the parent
  - Depends on: `018`, `019`
  - Update: Merged, not online yet. Waits for the user's test with two browsers
  - Validation: Two Chromes with a throwaway database, without lag and with 100 ms: kills, floor 2, home, closed tab, second tab. 161 Blood tests, 63 server tests, playing alone equal in 800,000 steps
- [~] `028-harder-and-fun` - Harder fights, monsters come to you, more for 2 and 3 players, asked by the user 2026-12-31
  - Owner: `Antigravity / Gemini Helium, high`, checked by the parent
  - Depends on: `020`
  - Update: Merged, not online yet. Waits for the user's test. Levels need more XP, gear costs more, healing potions wait 8 seconds
  - Validation: 166 Blood tests, 63 server tests, 4 web tests. Bots: floor 10 boss 0 of 20 up to level 7, 15 of 20 at level 8, about 9.7 hours of bot play to beat it. Two Chromes with and without lag
- [~] `021-party-rules` - Help up a fallen friend, share XP and stones, take the stairs together
  - Owner: `Antigravity / Gemini Helium, high`, checked and corrected by the parent
  - Depends on: `020`, `028`
  - Update: Merged, not online yet. Waits for the user's test with two browsers
  - Validation: 176 Blood tests, 65 server tests, 4 web tests, playing alone equal in 800,000 steps. Bots: 1, 2 and 3 heroes beat both bosses at about the same level. Two Chromes: fall, help up, die and watch, stairs, going home
- [~] `022-lost-connection` - Come back after a lost connection, second tab, updates and crashes
  - Task file: `tasks/022-lost-connection.md`
  - Depends on: `020`, `021`
  - Update: Built, checked and merged 2026-12-31. The computer plays a lost friend for 60 s, then he goes home with what he had
  - Also fixed: after the party died the hero could stand still without a word (closing "Saving your hero" too early)
  - Blocker: before party rooms go online the owner adds the column `in_party_since` by hand (`docs/online.md`). Without it the game still runs

- [~] `023-helpers-in-party` - Fill an empty place in the room with a hired helper
  - Task file: `tasks/023-helpers-in-party.md`
  - Depends on: `015`, `021`, `022`
  - Update: Built, checked and merged 2026-12-31. Waits for the user's test with two browsers
  - Validation: 185 Blood tests, 75 server tests, 4 web tests, playing alone equal in 800,000 steps. Bots: 2 heroes and a helper beat both bosses at the same level as 3 heroes, standing heroes never win

- [~] `024-titles-and-records` - Titles for special deeds, best time for each floor
  - Task file: `tasks/024-titles-and-records.md`
  - Depends on: `013`, `015`
  - Update: Built, checked and merged 2026-12-31. Waits for the user's test
  - Validation: 191 Blood tests, 80 server tests, 4 web tests, playing alone equal in 800,000 steps. Chrome with and without the new columns
  - Blocker: for titles and times on the board the owner adds two columns by hand (`docs/online.md`). Without them the game still runs

- [~] `029-about-page` - A public page about the whole game, asked by the user 2026-12-31
  - Task file: `tasks/029-about-page.md`
  - Update: Built, checked and merged 2026-12-31. Old monster, floor and shop numbers on the home page are right again
  - Validation: `account.test.mjs` compares the numbers of the site with the game. 80 server tests

- [x] `009-go-online` - The game has a real address, on Vercel, for one player
  - Owner: `parent`
  - Depends on: `007`, `008`
  - Update: Live on https://floor-zero.0xtz.me and https://floor-zero-eight.vercel.app. Confirmed by the user 2026-12-30: own hero, new progress, right pictures on the Guild board. Setup in `docs/online.md`
  - Validation: Sign up, save, phone size, login limit and secrets checked on the real address
- [!] `010-backup-and-undo` - Waits. Party online needs Railway or another server that stays on

## Audit work, 2026-12-30 (task files in tasks/)
User decisions: 10 floors, one town. Cleared floors can be skipped. Very rare drops. Crack time by monster.
Free hero switching. Skills not decided, so not changed.

- [x] `001-safe-cloud-saves` - Never lose a hero between browser and account
  - Owner: `Antigravity / Gemini Neon`
  - Depends on: none
  - Update: Done
  - Validation: `account.test.mjs` passes, hero choice and upload work in Chrome with a fake account
- [x] `002-honest-guild-board` - Server works out the board from the save
  - Owner: `Antigravity / Claude Opus 5.5, finished by parent`
  - Depends on: none
  - Update: Done
  - Validation: `tsc --noEmit` passes, not tried on a real database
- [x] `003-ten-floors` - Ten floors, skip cleared ones, reload resumes, victory
  - Owner: `Antigravity / Gemini Neon`
  - Depends on: none
  - Update: Done
  - Validation: 64 of 64 Blood tests pass
- [x] `004-monster-art-sizes` - All monsters and heroes at the right size
  - Owner: `Antigravity / Claude Opus 5.5, finished by parent`
  - Depends on: none
  - Update: Done
  - Validation: Sizes checked on a contact sheet, old sprites unchanged
- [x] `005-floors-and-app-integration` - Check everything together and tune
  - Owner: `parent`
  - Depends on: `001` to `004`
  - Update: Done, level hints lowered to what bots measured
  - Validation: Bots won 70 of 72 campaigns, 2 hit the time limit
- [~] `030-typescript` - game/web from JS to TypeScript, same game, asked by the user 2026-12-31
  - Task file: `tasks/030-typescript.md`
- [~] `031-rooms-on-railway` - party server on Railway, everything else stays on Vercel (user, 2026-12-31)
  - Task file: `tasks/031-rooms-on-railway.md`
- [~] `032-rooms-always-on` - no HAS_ROOMS switch, an old tab cannot save over a party trip, db:migrate (user, 2026-12-31)
  - Task file: `tasks/032-rooms-always-on.md`
- [~] `032-split-code` - the big Blood files are 92 files with one job each, same game to the byte (user, 2026-12-31)
  - Task file: `tasks/032-split-code.md`
- [~] `033-split-web` - the big TypeScript and CSS files are smaller files with one job each, same game and site (user, 2026-12-31)
  - Task file: `tasks/033-split-web.md`
- [~] `025-monster-rush` - 1 floor in 8 wakes up: 2 s warning, 20 s of monsters, double stones and a crystal. No monsters come out at the south entrance any more
  - Task file: `tasks/025-monster-rush.md`
  - Validation: 196 Blood tests, 90 site tests, web tests, types and build pass. Alone the bot needs potions, floor 7 is the hardest (18%), running always works. The user has not played it yet

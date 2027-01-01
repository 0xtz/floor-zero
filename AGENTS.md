# Floor Zero

The rules and screens are Blood: `.blood` files in `game/`, one package in `namespace preview`. Map of the files: docs/outline.md.
Run `blood guide` for syntax/laws, `blood guide std` for typed stdlib signatures, and `blood guide list` for all topics.
After edits run `./run.sh build`, then `blood check` and `blood test` in `game/`. The package is `game/package.blood`, the versions of Blood's ui packages are pinned there and in `package.lock`.

## Goal
A small browser RPG where a level 0 hero gets stronger by going
deeper into a dungeon, alone, with hired helpers or with friends.
Done = I can play from level 0, beat the boss on floor 10, and it
feels like my choices shaped my skills.

## Core loop
Town -> dungeon -> fight -> XP and magic stones -> sell at the Guild
-> buy gear -> level up / new skill -> town

## Rules
- Hero starts at level 0 with no skills
- Stats: HP, Attack, Defense, Speed
- Real-time fights on a top-down map: hit, Power Strike, jump
- Deeper floor = stronger monsters, more XP
- Skills unlock from how you play:
  - Take lots of damage -> Tough Skin
  - Win many fights by attacking -> Power Strike
  - Run away often -> Quick Feet
- Death = back to town, keep level, keep gold and gear,
  lose this trip's XP and magic stones
- Helpers: hired at the Guild for one hunt, at most 2. They make it
  easier but never win alone. Bots check this
- Party: 2 or 3 friends with a room code. The server runs the dungeon,
  browsers only send keys. At most 3 fighters for now, helpers included
- In a party a fallen friend can be helped up. Too late = the normal death

## Tech
- Blood compiled to WebAssembly for the game rules. Browser code in TypeScript (game/web/src), built with bun
- Read https://github.com/anomalyco/blood before coding, don't guess syntax
- Text and buttons, plus pixel art sprites
- Browser code in folders (game/web/src: window, host, render, map, party, save), the page they are drawn on in game/web/styles
- Laptop only (keyboard, big screen). No phone testing, no phone features
- Sounds and music are made in Blood (game/sound), the browser only plays them (game/web/src/audio.ts), no audio files
- Home page in site/ (TanStack Start), Play opens the game from game/web
- `./run.sh build` builds the game, `./run.sh serve` starts home page on http://localhost:8080 and the game on http://localhost:8080/game, and the party rooms on 8082
- Online: site, game, login and saves on Vercel, party rooms on Railway (docs/online.md). Both are `site/`, and `server.ts` can also do all in one
- Party rooms run the same surface.wasm on the server. No second copy of the rules
- A fixed value has one home. What Blood, browser, site or party server share is in
  `site/src/shared/` (numbers of Blood, party messages, exports, heroes), with the name it has in Blood.
  `same_numbers.test.ts` checks it
- Save words are only added at the end. A new length goes into read_save and
  api/stats.ts in the same change
- Database changes only add. Never drop or rename in the release that stops using something

## Not now
Public rooms with strangers, chat, fighting each other, trading,
full inventory (bag), story

## Working rules
- Use RTK for shell commands: `rtk git status`, `rtk grep`, `rtk ls`. It keeps the output short. Only when it cuts something you need: `rtk proxy <command>`
- One job per file, about 400 lines, at most 500. Tests in `*_tests.blood`. Split before you
  add to a file that is too big.
- Do only the current step, then stop so I can test it
- Run blood check and test before saying it's done
- Ask before adding anything not listed here
- Tick the box when I confirm it works
- What comes next: tasks/ideas.md, in order. Do not ask which one, take the next.
- New pictures: use the style, themes and prompts in docs/art_style.md, and keep that file updated

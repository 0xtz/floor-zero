# Floor Zero

This is a Blood package (`package.blood` + `.blood` files).
Run `blood guide` for syntax/laws, `blood guide std` for typed stdlib signatures, and `blood guide list` for all topics.
Run `blood check` and `blood test` after edits (both auto-sync disk).

## Goal
A small browser RPG where a level 0 hero gets stronger by going
deeper into a dungeon. Done = I can play from level 0, beat the
boss on floor 5, and it feels like my choices shaped my skills.

## Core loop
Town -> dungeon -> fight -> XP -> level up / new skill -> town

## Rules
- Hero starts at level 0 with no skills
- Stats: HP, Attack, Defense, Speed
- Turn-based fights: Attack, Skill, Run
- Deeper floor = stronger monsters, more XP
- Skills unlock from how you play:
  - Take lots of damage -> Tough Skin
  - Win many fights by attacking -> Power Strike
  - Run away often -> Quick Feet
- Death = back to town, keep level, lose this trip's XP

## Tech
- Blood compiled to WebAssembly, minimal JS/HTML
- Read https://github.com/anomalyco/blood before coding, don't guess syntax
- Text and buttons, plus pixel art sprites (step 19)

## Not now
Sound, multiplayer, inventory, shop, story

## Working rules
- Do only the current step, then stop so I can test it
- Run blood check and test before saying it's done
- Ask before adding anything not listed here
- Tick the box when I confirm it works
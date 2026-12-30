# Art style and prompts

How to make new pictures that look like the same game.
To make a new place: pick a theme below, copy the prompt, replace every [WORD].

## The style
- Top-down 3/4 view, 2D pixel art, crisp pixels, dark outline, no blur
- Dark and calm floor, brighter characters, small warm or glowing lights
- Base colors: #10191c #1a2727 #354c4a #7f6343 #c99658 #f3c45d #62d18c #e8e0cf
- Our own names, heroes and art, nothing copied from an anime

## Always
- Attach a picture we already have, so the style stays the same:
  - town: `assets/maps/town.jpg`
  - dungeon room: `assets/maps/deep_caves.jpg`
  - boss room: `assets/maps/deep_caves_boss.jpg`
  - hero moves: `assets/heroes_map/explorer.jpg`
  - monster: `assets/monsters/cave_slime.jpeg`
  - items: `assets/items/shop.jpg`
- Towns and dungeons: 3:2 landscape, biggest size (ours are 4992x3328)
- Sprites and items: flat magenta #FF00FF background
- Names in snake_case. More of the same sheet: `name_1`, `name_2`
- A new sheet or map must also be added to the game (`assets/build_art.py`, code)

## Themes: one town, one dungeon, one theme
The user's idea: every town has its own theme (fire, water, dark magic and more).
The theme changes the colors, lights, plants, houses, monsters and boss.
The style, the camera and the places of the doors stay the same.

| # | Theme | Town | Dungeon | Colors | Lights |
|---|---|---|---|---|---|
| 1 | Cave (built) | stone and timber houses, pine forest | `deep_caves`: teal stone, moss | #10191c #1f2c2b #465e5b | copper torches, cyan crystals; violet in the boss room |
| 2 | Fire | black stone houses, forges, ash, lava canals | `ember_forge`: dark basalt, thin lava cracks | #1a1110 #3a2320 #6b3a2c | orange lava, red crystals |
| 3 | Water | white and blue houses on canals, small bridges, boats | `sunken_halls`: wet blue tiles, shells, shallow pools | #0d1a24 #1c3442 #3f6b7a | blue lanterns, pearl glow |
| 7 | Dark magic | crooked purple roofs, dead trees, candles, old towers | `hollow_crypt`: black stone, bones, flat ritual circles | #120f1a #251d33 #4b3a63 | violet flames, green candles |

Only theme 1 is built. Names, colors and details of the others are first ideas and can change.

First ideas for monsters (boss last):
- Fire: ember slime, ash hound, forge imp, lava golem, Cinder King
- Water: bubble slime, shell crab, reef spearman, coral golem, Tide Queen
- Dark magic: shadow slime, bone crow, cursed squire, grave golem, Hollow Priest

## What each town changes in play
Every theme also changes how the dungeon plays. Ideas, none built yet.
Town order: Cave, Fire, Water, Ice, Poison forest, Clockwork, Dark magic, Mirror (the last one).

| Theme | Town | Dungeon twist | Boss |
|---|---|---|---|
| Fire | black stone houses, forges, lava canals | lava cracks light up, then burn you | Cinder King |
| Water | blue and white houses, canals, boats | puddles slow you and the monsters | Tide Queen |
| Ice | snowy roofs, frozen lake | you slide on ice | Frost Warden |
| Poison forest | houses in giant mushrooms | green clouds hurt you, keep moving | Rot Mother |
| Clockwork | brass pipes, steam, big gears | moving gears and steam traps | The Iron Clock |
| Dark magic | crooked purple roofs, dead trees, candles | dead monsters can stand up one more time | Hollow Priest |
| Mirror | the first town, backwards and empty | you fight dark copies of yourself | Your Shadow |

Extra towns, no place in the order yet:

| Theme | Town | Dungeon twist | Boss |
|---|---|---|---|
| Storm | windmills on high cliffs | lightning hits marked spots | Thunder Roc |
| Desert | sand houses, colorful market | monsters jump out of the sand | Buried Pharaoh |
| Candy | cute cake houses | cute at first, then the monsters bite | Sugar Witch |
| Sky | floating islands, white towers | you can fall off the edge | Fallen Angel |

For every town:
- Theme gear: a fire sword is strong in the ice town, a water sword in the fire town
- Each boss drops a key that opens the road to the next town
- Each theme has its own stone color, and deeper towns pay more
- One secret room with a chest in each dungeon

Theme words to paste into the prompts:

| Word | Fire | Water | Dark magic |
|---|---|---|---|
| [PLACE] | volcanic forge cavern | flooded underground temple | cursed crypt |
| [WALLS] | rough black basalt | wet blue stone with coral and shells | black stone with old carvings and roots |
| [FLOOR] | dark basalt slabs, thin cooled lava cracks, a little ash | worn blue tiles, small shallow puddles, a little seaweed | black stone slabs, cracks, a little dust and candle wax |
| [TORCHES] | orange fire bowls | blue glass lanterns | violet flame torches |
| [CRYSTALS] | red and orange | pearl white and aqua | violet and sickly green |
| [OUTSIDE] | black cliffs and rivers of lava | deep sea water and rocky reefs | dead forest and purple fog |
| [HOUSES] | black stone houses with copper roofs, forges and chimneys | white and blue houses, canals, small bridges and boats | crooked timber houses with purple roofs, old towers, dead trees and candles |

## Prompt: town
```text
Sprawling top-down 3/4 orthogonal 2D pixel-art RPG fantasy town map, same pixel-art style, pixel size, outlines and camera angle as the attached town, but a different town with its own theme: [THEME]. 3:2 wide landscape.

Layout:
- A large town enclosed by thick stone walls on all 4 sides, outside the walls: [OUTSIDE].
- Wide main avenues forming a central '+' crossroads with a town square in the middle, plus side streets, alleys and an outer ring road.
- Top center, in the north wall: a grand stone dungeon entrance archway with [TORCHES] on both sides.
- Town square: a warm campfire plaza on the west side, and a large Guild Hall with a striped market awning on the east side.
- 24 to 30 houses in blocks filling all 4 quarters: [HOUSES]. Different from the attached town.
- Clear, wide walkable streets between every block.

Mood and colors: dark and cozy, main colors [COLORS], light from [TORCHES]. Streets calmer than the houses, so characters stand out.

Crisp pixel art, flat full-bleed game map, edge to edge.
No characters, no people, no text, no letters, no labels, no UI, no border frame, no perspective tilt, no blur.
```

## Prompt: dungeon room
```text
Top-down 3/4 orthogonal 2D pixel-art RPG dungeon room, same pixel-art style, pixel size, outlines, floor slab size and camera angle as the attached room, but a different place: [PLACE]. 3:2 wide landscape. One single closed room filling the whole image edge to edge.

Layout, seen from above, symmetrical left and right:
- Thick walls along all 4 edges, [WALLS], thin border, about 1/20 of the image width on the sides.
- Top center, in the north wall: a stone archway with stairs going down into darkness, unlit, same place and size as in the attached image.
- Bottom center, at the south wall: a small stone archway door with a faint green glow, same place and size as in the attached image.
- [OBSTACLES]
- Everything else is open flat walkable floor: [FLOOR]. Keep wide clear space for fighting.

Mood and colors: [COLORS], [TORCHES] on the outer walls, tiny glowing [CRYSTALS] crystals growing only on the walls. Floor darker and calmer than the walls, so characters stand out clearly. Even light over the whole floor.

Crisp pixel art, clean readable edges between floor and wall.
No characters, no monsters, no items, no chests, no text, no letters, no labels, no UI, no border frame, no perspective tilt, no blur.
```
[OBSTACLES] in `deep_caves`: Four L-shaped low broken stone walls, one near each corner,
about a quarter of the way in from the sides. One square block of rock in the center.

## Prompt: boss room
The dungeon room prompt, attach that dungeon's own room, and change:
- [OBSTACLES]: Four thick round broken stone pillars, one near each corner of the room,
  about a quarter of the way in from the sides. The center is empty, with a large cracked
  ancient stone circle carved flat into the floor, simple worn shapes, fully walkable.
- Mood, add: the deepest and oldest part, dangerous and silent, larger crystals on the
  walls, some old bones lying close to the walls. Use a second light color
  (`deep_caves_boss` changed copper torches to cold violet ones).
- Add to the "No" line: no boss, no runes that look like letters.

## Prompt: hero, walking
```text
Pixel art sprite sheet of the attached hero for a top-down 2.5D game. Camera looks down at an angle: we see the top of the helmet and the full body. Same outfit, palette and pixel size as attached.
Exactly 4 columns and 3 rows, equal square cells, image size 1664x1248, one full-body pose per cell, same size and same foot position in every cell.
Row 1: walking down, toward the camera. Row 2: walking up, away from the camera. Row 3: walking right.
In each row: standing, left foot forward, standing, right foot forward.
Sword on the belt in every pose, empty hands.
Flat solid magenta #FF00FF background. No text, grid lines, shadows or scenery.
```
No left row: the game flips the right one.

## Prompt: hero, attack, hurt and fall (`name_1`)
```text
Use the attached character EXACTLY: same outfit, same colors, same proportions, same pixel size, same top-down 3/4 RPG view.

Make a pixel art sprite sheet: 4 columns x 4 rows, 16 equal square cells, square 1:1 image. Each row is one animation, read left to right.
Row 1: sword attack facing DOWN (toward the viewer): 1 sword pulled back, 2 fast swing, 3 full reach, 4 recover
Row 2: sword attack facing UP (seen from behind): same 4 steps
Row 3: sword attack facing RIGHT (side view): same 4 steps
Row 4: facing DOWN: 1 hit and leaning back, 2 falling to the knees, 3 falling over, 4 lying on the ground

Same character size in every cell, about 70% of the cell height. Feet on the same line, body centered. The whole body and sword stay inside the cell. Big clear poses, each frame different from the one before. Crisp square pixels, dark outline, no blur, no anti-aliasing.
Flat solid magenta background #FF00FF, no magenta on the character. No shadow, no slash effect, no text, no grid lines, no borders.
```

## Prompt: monster
```text
Pixel art sprite sheet of one game monster: [MONSTER]. Same style and pixel size as the attached monster. Side view, facing left. Exactly 4 columns and 4 rows, equal square cells, image size 1664x1664, same foot position in every cell.
Row 1: idle, 4 clearly different poses. Row 2: attack, moving to the left. Row 3: getting hurt. Row 4: defeated, falling apart.
Main colors: [COLORS], with bright readable edges so it stands out on a dark floor.
Flat solid magenta #FF00FF background, no magenta on the monster. No text, grid lines, shadows or scenery.
```

## Prompt: items
```text
Same pixel art style, pixel size and outline as the attached icons. 8 item icons, 4 columns x 2 rows of equal square cells, wide 2:1 image. One item centered in each cell, same size, about 70% of the cell.
Row 1: [4 ITEMS]
Row 2: [4 ITEMS]
Crisp square pixels, dark outline, no blur, no anti-aliasing. Flat solid magenta background #FF00FF, no magenta on the items. No shadow, no text, no grid lines, no borders.
```

## Before saving a picture
- Rooms: both arches in the same place as in `deep_caves`, the middle open, floor and wall easy to tell apart
- Sheets: right number of rows, all poses inside their cells, nothing cut off

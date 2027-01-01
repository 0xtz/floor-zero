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

## Prompt: more pictures of the Deep Caves (big floors)
A big floor is several pictures joined to one map, see tasks/037. The user wants one theme: the same floor and walls
everywhere, only other stones. `assets/build_floors.py` takes the walls away where two pictures meet, so a floor is one open
cave and any picture fits beside any other. The slabs must stay 56 px of 2016. The first picture and the one with the stairs stay `deep_caves`.
Attach `assets/maps/deep_caves.jpg`. Save as `assets/maps/deep_caves_1.jpg` to `deep_caves_6.jpg`.
```text
Make 6 separate images, one after another, never a collage. Each one is the attached cave room again, with the stones in other places. Same place, same theme, same art: someone walking from one room to the next must feel he is still in the same cave.

Keep EXACTLY as in the attached image, in all 6:
- the floor: same square stone slabs, same size, same grid, same colors, same cracks, dirt patches and small tufts of grass
- the outer rock walls: same shape, place, thickness and colors on all 4 sides
- the copper torches and small cyan crystals on the walls near the corners, the same light, the same dark teal colors
- the pixel-art style, pixel size, outlines, camera angle, 3:2 wide landscape, biggest size, one closed room filling the whole image

Change only this:
- REMOVE both archways: no stairs in the north wall, no door in the south wall. The same rock wall simply goes on there. No openings anywhere.
- The middle third of each of the 4 walls is plain rock, no torches or crystals there.
- REMOVE the four broken brick walls and the center rock. Put the obstacles listed below instead, made of the same grey stone and the same bricks as in the attached image.
- Keep a wide empty cross of floor: from the middle of each wall straight to the room center, nothing stands on it.

Obstacles of the 6 rooms:
1. One big rock with a flat top in each quarter of the room, like the center rock of the attached image, each a different shape.
2. Short straight pieces of low broken brick wall, two in each quarter, some lying across and some upright.
3. Groups of three or four round boulders, one group in each quarter, different sizes.
4. Two broken round stone pillars in each quarter, some tall, some only a stump.
5. One heap of fallen rocks and rubble in each quarter, as if a bit of the ceiling came down.
6. One corner of low broken brick wall in each quarter, turned a different way each time, with one rock beside it.

No new colors, no new materials, no plants other than the small grass tufts, no water, no wood, no bones, no big crystals.
Crisp pixel art, clean readable edges between floor, walls and obstacles.
No characters, no monsters, no items, no chests, no text, no letters, no labels, no UI, no border frame, no perspective tilt, no blur.
```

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

## Pictures for steps 007 to 025
Helpers and friends use the hero pictures we have. New pictures: `badges.jpg` for 015 (done), and two for the Guild hall (026).

### Step 015: badges (done)
`build_art.py` cuts `items/badges` with a stricter magenta mask, because the glow of the staff is close to magenta. The first four are used now, `ROLE_BADGES` says which role has which.
Attach `assets/items/shop_2.jpg`. Save as `assets/items/badges.jpg`. Shown small, so big and simple shapes.
```text
Same pixel art style, pixel size and outline as the attached icons. 8 badge icons, 4 columns x 2 rows of equal square cells, wide 2:1 image. One icon centered in each cell, same size, about 70% of the cell. Big simple shapes that are still clear at 24 pixels.
Row 1: a round iron shield with a copper rim, a short wooden staff with a glowing violet crystal, a small green healing flask with a white leaf on it, a brown leather boot with a small green feather
Row 2: a rolled parchment contract with a red wax seal, a round copper guild medal with a plain star, a curved war horn made of bone with copper rings, two small crossed banners in teal and gold
Main colors: #10191c #354c4a #7f6343 #c99658 #f3c45d #62d18c #e8e0cf, violet #7e63a3.
Crisp square pixels, dark outline, no blur, no anti-aliasing. Flat solid magenta background #FF00FF, no magenta on the icons. No shadow, no text, no letters, no numbers, no grid lines, no borders.
```

### Needed for step 026: the Guild hall from inside
Attach `assets/maps/town.jpg` and `assets/maps/deep_caves.jpg`. Save as `assets/maps/guild_hall.jpg`.
```text
Top-down 3/4 orthogonal 2D pixel-art RPG interior map: the inside of an adventurers' Guild Hall. Same pixel-art style, pixel size, outlines and camera angle as the attached images: the building style of the attached town, and the room layout, floor slab size and scale of the attached dungeon room. 3:2 wide landscape, biggest size. One single closed room filling the whole image edge to edge. A standing person would be about 1/20 of the image height.

Layout, seen from above:
- Thick walls along all 4 edges: dark timber beams on grey stone, thin border, about 1/20 of the image width on the sides.
- Bottom center, in the south wall: a wide open double door with warm daylight, same place and size as the south archway in the attached dungeon room.
- Top center: a long reception counter of dark wood with copper edges, an open ledger, a small brass bell and one lantern on it. Clear free floor behind the counter, wide enough for one person to stand there, and shelves with scrolls on the wall behind.
- Left side, halfway up: a shop corner with an L-shaped counter, and behind it racks with swords, armor and potion bottles.
- Right side, halfway up: a big teal rug with gold trim, completely empty, with three round copper plates set flat into the floor in one row from left to right, far apart. This is where helpers wait.
- Upper right wall: a large wooden notice board with blank parchment sheets and red wax seals.
- Lower left corner: a stone fireplace with a warm fire, two round tables and a few stools close to the wall.
- Lower right corner: barrels, crates and a few plants close to the wall.
- Everything else is open flat walkable floor of worn wooden planks. A wide clear path leads from the door to the reception, to the shop corner and to the rug.

Mood and colors: cozy, warm and safe, main colors #10191c #1a2727 #354c4a #7f6343 #c99658 #f3c45d #62d18c, light from copper lanterns and the fireplace, teal banners with a plain gold star on the walls. Floor calmer and darker than the furniture, so characters stand out clearly. Even light over the whole floor.

Crisp pixel art, clean readable edges between floor, furniture and wall.
No characters, no people, no animals, no text, no letters, no numbers, no labels, no UI, no border frame, no perspective tilt, no blur.
```

### Built in step 026: Mumble, the Guild mascot
Attach `assets/heroes_map/explorer.jpg`. Save as `assets/heroes_map/mumble.jpg`. No second sheet: he never fights.
```text
Pixel art sprite sheet for a top-down 2.5D game, same style, pixel size, outline and camera angle as the attached hero, but a different character: Mumble, the friendly mascot of an adventurers' guild. A small, round, chubby mole standing on two legs, soft dark brown fur, big pink nose, tiny happy eyes, round copper goggles pushed up on his forehead, a teal guild vest with gold trim and one round copper medal with a plain star, a little lantern on his belt, big digging paws. No weapon. Cute and funny, an original design. He is shorter and wider than the hero, about 60% of the cell height.
Exactly 4 columns and 3 rows, equal square cells, image size 1664x1248, one full-body pose per cell, facing the viewer in every cell, same size and same foot position in every cell.
Row 1, waiting: standing, breathing in, standing, blinking with closed eyes.
Row 2, welcome: one paw half up, paw high up waving to the left, paw high up waving to the right, paw half up with a big smile.
Row 3, talking: mouth open, mouth closed and pointing to the side, both paws up and happy, small bow.
Main colors: #2b2118 #6b4a34 #e89b8c #3f7f86 #c99658 #f3c45d #e8e0cf.
Flat solid magenta #FF00FF background, no magenta on the character. No text, letters, grid lines, shadows or scenery.
```

### Only when the idea is chosen (tasks/ideas.md)

Biting chest. Attach `assets/monsters/cave_slime.jpeg`. Save as `assets/monsters/biting_chest.jpg`.
```text
Pixel art sprite sheet of one game monster: a living treasure chest, dark old wood with copper bands, a wide mouth with short uneven stone teeth under the lid, one amber eye in the lock, four short root-like legs. Same style and pixel size as the attached monster. Side view, facing left. Exactly 4 columns and 4 rows, equal square cells, image size 1664x1664, same foot position in every cell.
Row 1: idle, 4 clearly different poses, in the first one it is closed and looks like a normal chest. Row 2: attack, jumping and biting to the left. Row 3: getting hurt. Row 4: defeated, falling apart into planks and a few gold coins.
Main colors: #3a2a1c #7f6343 #c99658 #f3c45d #e8e0cf, with bright readable edges so it stands out on a dark floor.
Flat solid magenta #FF00FF background, no magenta on the monster. No text, grid lines, shadows or scenery.
```

Traveling trader. Attach `assets/heroes_map/explorer.jpg`. Save as `assets/heroes_map/lamp_trader.jpg`. No second sheet: he never fights.
```text
Pixel art sprite sheet for a top-down 2.5D game, same style, pixel size and camera angle as the attached hero, but a different person: an old traveling trader, short and round, long grey braided beard, patched dark green coat, wide flat straw hat, a tall wooden backpack frame full of small lamps, pots and rolled cloth. No weapon, empty hands. Camera looks down at an angle: we see the top of the hat and the full body.
Exactly 4 columns and 3 rows, equal square cells, image size 1664x1248, one full-body pose per cell, same size and same foot position in every cell.
Row 1: walking down, toward the camera. Row 2: walking up, away from the camera. Row 3: walking right.
In each row: standing, left foot forward, standing, right foot forward.
Main colors: #1a2d26 #3c8c5e #7f6343 #c99658 #f3c45d #e8e0cf.
Flat solid magenta #FF00FF background. No text, grid lines, shadows or scenery.
```

Gear from monster parts. Attach `assets/items/shop_2.jpg`. Save as `assets/items/parts.jpg`.
```text
Same pixel art style, pixel size and outline as the attached icons. 8 item icons, 4 columns x 2 rows of equal square cells, wide 2:1 image. One item centered in each cell, same size, about 70% of the cell.
Row 1: a curved yellow monster fang, a blue crystal beetle shell plate, a tuft of silver fur tied with string, a small dark glass drop with violet smoke inside
Row 2: a sword with a blade carved from a big fang and a leather grip, a breastplate made of blue crystal beetle shells, a pair of boots with silver fur, a dark ring with a violet stone
Crisp square pixels, dark outline, no blur, no anti-aliasing. Flat solid magenta background #FF00FF, no magenta on the items. No shadow, no text, no grid lines, no borders.
```

Pet, three ages in one sheet. Attach `assets/heroes_map/explorer.jpg`. Save as `assets/heroes_map/ember_newt.jpg`. The import needs a new row count (9).
```text
Pixel art sprite sheet of one small friendly pet for a top-down 2.5D game, same style, pixel size and camera angle as the attached hero: a round little cave newt with teal skin, big amber eyes, a glowing orange tail tip and tiny leaf-shaped gills. Three ages of the same animal.
Exactly 4 columns and 9 rows, equal square cells, one full-body pose per cell, same foot position in every cell.
Rows 1 to 3: baby, very small and round, about 30% of the cell height. Row 1 walking down toward the camera, row 2 walking up seen from behind, row 3 walking right.
Rows 4 to 6: young, longer body, about 40% of the cell height, same three directions.
Rows 7 to 9: grown, strong legs, small crest on the head, brighter tail, about 50% of the cell height, same three directions.
In each row: standing, left feet forward, standing, right feet forward.
Main colors: #1a2727 #3f7f86 #62d18c #f39c5d #f3c45d #e8e0cf.
Flat solid magenta #FF00FF background, no magenta on the animal. No text, grid lines, shadows or scenery.
```

Titles, records, monster rush, quest board, Guild rank and secret rooms need no picture: text, code effects and `badges.jpg` are enough.

## Before saving a picture
- Rooms: both arches in the same place as in `deep_caves`, the middle open, floor and wall easy to tell apart
- Sheets: right number of rows, all poses inside their cells, nothing cut off

## Starter characters (planned: 2 female, 2 male)
Keep `explorer` as the built-in default. For each new starter character, generate 2 matching sheets with `assets/heroes_map/explorer.jpg` attached as style reference:
1. `assets/heroes_map/<id>.jpg` — walking sheet (`1664x1248`, 4 columns x 3 rows, `#FF00FF` background)
2. `assets/heroes_map/<id>_1.jpg` — attack, hurt and fall sheet (`1:1`, 4 columns x 4 rows, `#FF00FF` background)
3. No picture: a line in `WEAPONS` (`game/web/src/map/weapon_trail.ts`) for the trail of the weapon. The code draws it in the hero's two colors (`HERO_COLORS`)

| ID | Gender | Visual silhouette | Colors |
|---|---|---|---|
| `moss_scout` | Female | dark braid, hooded moss-green cloak, light leather vest, slim short sword | #1a2d26 #3c8c5e #62d18c #7f6343 #e8e0cf |
| `ember_blade` | Female | red-brown ponytail, dark iron pauldrons, copper-trimmed scarf, curved saber | #2c1d1c #b85c3a #f39c5d #7f6343 #e8e0cf |
| `iron_delver` | Male | open steel helm, short brown beard, slate tunic, leather belt, broadsword | #1e252c #6d8394 #d8e0e6 #7f6343 #c99658 |
| `lantern_sage` | Male | short dark hair, round copper goggles, violet-slate travel coat, small belt lantern, straight blade | #211c2c #7e63a3 #c7a9f3 #c99658 #f3c45d |
| `rose_blade` | Female | long wavy blonde hair with blush-pink ribbon, pastel rose-pink and cream ruffled tunic, pleated skirt, gold heart clasp, white capelet, slim sword | #3b2230 #e89bb0 #f6d5df #f5eadc #f3c45d #7f6343 |
| `dawn_patron` | Female | long black hair in twin high pigtails with silver star clips, blue eyes, sleeveless white mini-dress, blue ribbon under chest and around arms, small glowing golden lantern-staff | #1a2433 #f6f2e8 #4f8fd8 #f3c45d #101010 |
| `pack_scout` | Female | very short petite girl, brown hair in a side ponytail, brown eyes, oversized dark hooded cloak, massive heavy adventurer backpack, compact hand crossbow | #23251e #49473a #8c6239 #d49a6a #c8b68e |
| `spark_runner` | Male | teenage boy, messy fluffy pale silver hair, bright amber eyes, light leather breastplate over a dark tunic, fingerless gloves, curved black short dagger with glowing teal runes | #1a232b #4caeb6 #dce4ea #b17d5c #d3823d |
| `forge_smith` | Male | tall athletic young man, spiky copper-orange hair, grey eyes, rugged red and black smith tunic with rolled-up sleeves, metal shoulder guard, massive glowing crimson greatsword | #26181a #d86838 #b83838 #f5a65b #7c808a |
| `dusk_blade` | Female | slender teenage girl, long straight black hair with bangs, dark violet eyes, dark teal and cream light armor with a short cloth sash, long curved katana | #16262a #3b7a7d #e8d8b8 #7b5ca8 #282838 |
| `gold_fox` | Female | graceful young woman, long golden-blonde hair, green eyes, fluffy golden fox ears and a large bushy golden fox tail, crimson and cream robe, golden folding fan | #2e181e #c84858 #f0b858 #f8e8c8 #3b8c58 |
| `wind_rapier` | Female | slender young woman, long straight pale-gold hair, amber eyes, silver and blue breastplate over a white tunic, blue arm guards, sleek silver rapier | #1b2533 #8fa8c8 #c8ced8 #f0d490 #7fd89a |
| `gold_captain` | Male | youthful petite man, neat blond hair, blue eyes, white and blue noble armor with a short cape, long silver spear | #192438 #4888c8 #e8eef4 #f2c665 #c8c8d8 |
| `green_archmage` | Female | tall graceful elf woman, very long emerald-green hair, green eyes, pointed ears, ornate green and gold mage robes, tall wooden staff with a glowing crystal orb | #14261e #48a878 #386858 #e8c45a #b8e8d0 |
| `axe_bulwark` | Male | short stocky muscular dwarf man, thick braided orange-brown beard, heavy full-plate silver and brown armor, dual-wielding massive battleaxes | #242126 #9898a8 #686878 #885848 #d47438 |
| `twin_blades` | Female | tall tanned athletic woman, long dark brown hair in a ponytail, dark eyes, blue and gold warrior outfit, twin curved machete-like blades | #1e2434 #3276b8 #e8b848 #583838 #e8a878 |
| `giant_sword` | Female | tall tanned athletic woman, short dark brown hair, bright expressive eyes, yellow and brown warrior outfit, massive steel broadsword | #2b2118 #d8a83c #784838 #f0b884 #b8c8d8 |

Paste into the **hero, walking** prompt (`assets/heroes_map/<id>.jpg`) and replace the first line's outfit description with the row above; then attach the generated `<id>.jpg` when generating `<id>_1.jpg` with the **hero, attack, hurt and fall** prompt.

All characters (built and planned, with outfit lines to paste): `docs/characters.md`.

## Site SEO & favicon art
- **OG social preview** (`assets/og_raw.jpg` -> `site/public/og.png`, `1200x630`): Deep Caves room backdrop (`assets/maps/deep_caves.jpg`) with explorer (`assets/heroes_map/explorer.jpg`) on the left, cave slimes (`assets/monsters/cave_slime.jpeg`) and emerald crystals on the right, riveted copper border, and centered gold pixel-art title `FLOOR ZERO` / `BROWSER DUNGEON RPG`.
- **Favicon & app icon** (`assets/favicon_raw.jpg` -> `site/public/favicon.ico`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, plus hand-coded pixel-grid `site/public/favicon.svg`): 1:1 riveted copper frame over a dark teal stone archway with a downward golden sword piercing a glowing emerald crystal.

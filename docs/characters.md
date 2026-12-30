# Characters

All our own names and looks. The outfit lines were first written from an anime cast,
then renamed and changed (hair, eye colors, weapons, tiny details) so nothing is copied.
Do not put the old names anywhere in the repo or the game.

How to make one: paste the outfit line into the **hero, walking** prompt in
`docs/art_style.md`, attach `assets/heroes_map/explorer.jpg`, save as `assets/heroes_map/<id>.jpg`.
Then attach that picture and make `<id>_1.jpg` with the **attack, hurt and fall** prompt.
Add both to the game (`assets/build_art.py`, code).
In code the hero goes, in the same order, into `LOOKS` and `LOOK_COUNT` (`game/content.blood`, then `./run.sh build`),
`AVATARS` (`game/web/account.js`) and `site/src/lib/avatars.ts`. `node game/web/account.test.mjs` fails when they differ.

Box ticked = both sheets exist and are in `game/web/art/catalog.js`.

## Built
- [x] `explorer` — default hero, built into the game
- [x] `moss_scout` — dark braid, hooded moss-green cloak, light leather vest, slim short sword
- [x] `ember_blade` — red-brown ponytail, dark iron pauldrons, copper-trimmed scarf, curved saber
- [x] `iron_delver` — open steel helm, short brown beard, slate tunic, leather belt, broadsword
- [x] `lantern_sage` — short dark hair, round copper goggles, violet-slate travel coat, small belt lantern, straight blade
- [x] `rose_blade` — long wavy blonde hair with blush-pink ribbon, rose-pink and cream ruffled tunic, gold heart clasp, white capelet, slim sword
- [x] `dawn_patron` — **Linnet Vale**: petite young woman, long black hair in twin high pigtails with small silver star clips, blue eyes, sleeveless white mini-dress, blue ribbon tied under the chest and around the arms, small glowing golden lantern-staff, gentle glowing golden aura
- [x] `pack_scout` — **Tuck Pebblewick**: very short petite girl, brown hair in a side ponytail, brown eyes, oversized dark hooded cloak, carrying a massive heavy adventurer backpack, compact hand crossbow, alert scouting pose
- [x] `spark_runner` — **Kit Larkin**: teenage boy, messy fluffy pale silver hair, bright amber eyes, light leather breastplate over a dark tunic, fingerless gloves, curved black short dagger with glowing teal runes, agile dashing stance, white-blue spark aura
- [x] `forge_smith` — **Brann Emberforge**: tall athletic young man, spiky copper-orange hair, grey eyes, rugged red and black smith tunic with rolled-up sleeves, metal shoulder guard, holding a massive glowing crimson greatsword, flame slash effect
- [x] `dusk_blade` — **Hana Kurogane**: slender teenage girl, long straight black hair with bangs, dark violet eyes, dark teal and cream light armor with a short cloth sash, long curved katana, dark purple gravity aura
- [x] `gold_fox` — **Suzu Hanabi**: graceful young woman, long golden-blonde hair, green eyes, fluffy golden fox ears and a large bushy golden fox tail, elegant crimson and cream robe, holding a golden folding fan, swirling golden spirit aura
- [x] `wind_rapier` — **Selene Aurelle**: slender young woman, long straight pale-gold hair, amber eyes, stoic expression, silver and blue breastplate over a white tunic, blue arm guards, sleek silver rapier, swirling green wind currents around the blade
- [x] `gold_captain` — **Cael Brightspear**: youthful petite man, neat blond hair, blue eyes, white and blue noble armor with a cape, long silver spear, golden heroic aura
- [x] `green_archmage` — **Elowen Thistle**: tall graceful elf woman, very long emerald-green hair, green eyes, pointed ears, ornate green and gold mage robes, tall wooden staff with a glowing crystal orb, swirling elemental magic circles
- [x] `axe_bulwark` — **Dorn Stonebeard**: short stocky muscular dwarf man, thick braided orange-brown beard, heavy full-plate silver and brown armor, dual-wielding massive battleaxes, rugged tank stance

## To make (10)
Role in brackets is a first idea for play, not built.

### Heroes of the guild
- [ ] `twin_blades` — **Vesh Ravenhart** (fast, two blades): tall tanned athletic woman, long dark brown hair in a ponytail, dark eyes, blue and gold warrior outfit, twin curved machete-like blades, fierce aggressive combat stance
- [ ] `giant_sword` — **Vey Ravenhart** (sister, huge sword): tall tanned athletic woman, short dark brown hair, bright expressive eyes, yellow and brown warrior outfit, massive double-headed broadsword, energetic leaping pose
- [ ] `ember_wolf` — **Garr Moonfang** (kicks, fire boots): tall lean wolf-man, spiky silver-grey hair, sharp yellow eyes, wolf ears and tail, dark leather jacket and metal greaves, flaming boots, ferocious kicking pose with fire trails
- [ ] `wand_apprentice` — **Nimue Fernleaf** (young mage): petite young elf girl, shoulder-length golden hair, blue eyes, pointed ears, white and green mage tunic with a short cape, sleek wooden wand, glowing multi-colored magic orbs

### Rivals and others
- [ ] `silver_queen` — **Isolde Veyl** (charm, boss idea): tall stunning woman, long flowing silver hair, violet eyes, ornate white and silver regal gown with intricate jewelry, glowing purple charm aura
- [ ] `black_titan` — **Brakk Dunmar** (huge warrior, boss idea): towering heavily muscular man, short dark hair, small curved tusks, scarred face, heavy dark steel armor, colossal black greatsword, overwhelming dark red aura
- [ ] `tavern_ranger` — **Wren Alder** (elf swordswoman): slender athletic elf woman, short blonde hair, sky-blue eyes, pointed ears, green hooded cloak over a dark tavern-style tunic and leggings, wooden and steel longsword, luminous emerald wind sparks
- [ ] `guild_clerk` — **Nell Quillfeather** (Guild shop NPC): young half-elf woman, short brown hair, emerald-green eyes, slightly pointed ears, round glasses, crisp dark green and white guild clerk uniform holding a clipboard
- [ ] `sky_runner` — **Zeph Ardenne** (fast, airborne): young woman, short blue hair, blue eyes, round glasses, blue and white winged sandals, holding a glowing metallic orb, agile airborne pose
- [ ] `wyrm_girl` — **Lyra Wyrmling** (friendly monster girl): young dragon-girl, long flowing silver-blue hair, golden eyes, small curved horns on her head, a glowing red jewel on her forehead, white feathered wings, simple white dress

# Monsters Checklist

This file tracks which monster sprites are done (`[x]`) vs still to make (`[ ]`). The floors in the headings and texts are ideas, the table is what the game uses.

## In the game now

| Floor | Monster | Sprite | Other monster | Sprite |
|---|---|---|---|---|
| 1 | Cave Slime | `cave_slime.png` | Bone Rat | `bone_rat.png` |
| 2 | Tunnel Goblin | `tunnel_goblin.png` | Cinder Slime | `low_level_slime.png` |
| 3 | Kobold | `kobold.png` | Cave Lizard | `dungeon_lizard.png` |
| 4 | Crystal Beetle | `crystal_beetle.png` | Echo Bat | `cave_bat.png` |
| 5 | Horn Brute (mini boss) | `horn_brute.png` | none | |
| 6 | none, safe floor with a camp fire | | | |
| 7 | Claw Shade | `war_shadow.png` | Bog Frog | `frog_shooter.png` |
| 8 | Stone Golem | `stone_golem.png` | Crimson Ant | `killer_ant.png` |
| 9 | Silver Ape | `silver_ape.png` | Stone Golem | `stone_golem.png` |
| 10 | Deep Wraith (boss) | `deep_wraith.png` | none | |

Most monsters act the same: they chase, wind up for 450 ms, strike, then rest for 700 ms. On boss floors (5 and 10) the rest is 400 ms and the swing hits everybody standing close. Five have a move of their own: the Bog Frog also spits from range, the Crystal Beetle is armoured in front and turns slowly, the Echo Bat swoops through its target and flies off, the Stone Golem slams the ground around it, and the Crimson Ants call each other and come from different sides in packs. Everything else differs only in numbers (HP, attack, speed, XP, stones). The other ranged attacks, screeches and moves in the texts below are ideas, not in the game yet. Checked against `game/dungeon/monsters.blood` and `game/content/monsters.blood`. The Horn Brute also charges in a straight line and is stunned when he runs into a wall (`game/dungeon/charge.blood`).

## Low Difficulty: Floors 1–4

- [x] Goblin (`tunnel_goblin.png`) : Small, green-skinned humanoid monsters that serve as the weakest starter enemies on the very first floors.
- [x] Kobold (`kobold.png`) : Dog-headed humanoid monsters roughly equal to Goblins in strength that often hunt in small groups.
- [x] Dungeon Lizard (`dungeon_lizard.png`) : Fast, scaly reptilian monsters that begin appearing between Floors 2 and 4.
- [x] Cinder Slime (Invented) (`low_level_slime.png`) : Slow-moving gelatinous blobs on Floor 3 that leave behind mildly irritating ash trails and drop low-grade flint shards.

## Low Difficulty: Floors 5–9

- [x] Frog Shooter (`frog_shooter.png`) : Amphibian monsters found around Floor 6 that attack adventurers from a distance using high-pressure projectiles.
- [x] Killer Ant (`killer_ant.png`) : Aggressive insectoid monsters on Floors 5–9 known for swarming and overwhelming unprepared rookies.
- [x] War Shadow (`war_shadow.png`) : Fast, dark humanoid monsters starting on Floor 6 with three knife-like claws on each hand, notorious as "newbie killers."
- [x] Echo Bat (Invented) (`cave_bat.png`) : Blind cavern bats on Floor 8 that emit disorienting screeches to confuse solo adventurers before swooping in.

## Low-to-Medium Difficulty: Floors 10–12 (Mist Labyrinth)

- [ ] Needle Rabbit : Agile, aggressive rabbit monsters encountered in the thick mist starting on Floor 10.
- [ ] Orc : Large, pig-headed monsters with heavy physical strength that begin spawning in the Mist Labyrinth.
- [x] Silverback (`silver_ape.png`) : Towering white-and-silver ape monsters on Floors 11–12 capable of crushing poorly armored fighters with their massive arms.
- [ ] Hard Armored : Armadillo-like monsters over 1.5 meters tall on Floors 11–13 boasting the highest physical defense in the Upper Floors.
- [ ] Infant Dragon : Rare, 4-meter-long dragon whelps on Floors 11–12 estimated at Level 2 strength that act as the unofficial boss of the Upper Floors.
- [ ] Mist Stalker (Invented) : Translucent, panther-like predators on Floor 11 that blend seamlessly into the fog to ambush distracted parties.

## Medium Difficulty: Floors 13–17 (Early Middle Floors)

- [ ] Almiraj : White-furred, horned rabbits on Floors 13–14 that fight with Level 2 threat levels whenever they attack in packs.
- [ ] Dungeon Worm : Ambush predators measuring 2–3 meters long on Floors 13–15 that burst directly through bedrock walls and floors.
- [ ] Hellhound : Black canine monsters on Floors 13–17 that breathe lethal magic fire, forcing adventurers to wear fire-resistant Salamander Wool.
- [ ] Crystal Mantis : Rare insectoid monsters mostly on Floor 15 whose crystalline exoskeletons deflect almost all magic attacks.
- [x] Minotaur (`horn_brute.png`) : Towering bull-headed monsters on Floors 15–17 that represent the benchmark for Level 2 strength and can paralyze rookies with their roar.
- [ ] Goliath : The massive Level 4 Floor Boss (Monster Rex) that spawns from the Great Wailing Wall on Floor 17.
- [ ] Magma Tortoise (Invented) : Heavy, slow-moving reptiles on Floor 16 with superheated shells that scorch melee weapons on contact.

## Other Done Monster Sprites

- [x] Bone Rat (`bone_rat.png`)
- [x] Cave Slime (`cave_slime.png`)
- [x] Crystal Beetle (`crystal_beetle.png`)
- [x] Deep Wraith (`deep_wraith.png`)
- [x] Stone Golem (`stone_golem.png`)

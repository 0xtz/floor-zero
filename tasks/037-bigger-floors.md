# 037: bigger floors

Asked by the user on 2026-12-31: a floor is several pictures joined to one map, so there is something to discover.
Confirmed: one joined map without loading, the same layout every trip.

| Floor | Pictures | Layout (across x down) |
|---|---|---|
| 1, 5, 6, 10 | 1 | as before |
| 2, 3 | 4 | 2 x 2 |
| 4, 7 | 8 | 4 x 2 |
| 8, 9 | 16 | 4 x 4 |

## Steps, the user tests after each
1. [x] Floor 2 with 4 pictures, all from the painting we have. The user played it: "feels good"
2. [ ] Monsters, helpers and party on the big map: play it with friends who split up
3. [ ] Hidden stairs, more kills, more chests, small map of the pictures he has seen
4. [~] (same theme, only other stones) 6 new paintings without doors, the game cuts the openings. Prompts are in docs/art_style.md, the user makes them
5. [ ] Floors with 8 and 16, bots check the balance

## How it works
- `deep_caves_size` in `game/content/deep_caves.blood` says how many pictures a floor has. Everything else follows from it
- `game/map/pictures.blood`: he comes in at the bottom left, the stairs are at the top right
- `game/map/deep_caves_2.blood`: the walls of all four pictures as one room. Arches nobody uses are blocked with stones
- `game/web/src/map/room.ts` finds the open walls in the tiles and paints floor over them (`map_passage`)
- Monsters come in the picture the hero is in. One that is 1200 px from everybody is gone and another comes near him
- A room with small tiles (town, Guild) starts with `%`: a 2 x 2 floor is as wide as the Guild, so the width no longer tells them apart

## Monsters in his face on arriving, reported by the user the same day
- The first one came after 0.3 s and as close as 300 px from the door
- Now nothing comes for 1.5 s, and never closer than 600 px to the door, on every floor

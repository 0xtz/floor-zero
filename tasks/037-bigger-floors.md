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
   Then the user wanted one big open space, not rooms: floors 2 and 3 have no walls inside any more [~] built, not played yet
2. [ ] Monsters, helpers and party on the big map: play it with friends who split up
3. [ ] Hidden stairs, more kills, more chests, small map of the pictures he has seen
4. [~] 6 new pictures, same theme, only other stones. Made by the user: `assets/maps/deep_caves_1.jpg` to `_6`. 2 and 6 are not on a floor yet
5. [ ] Floors with 8 and 16, bots check the balance

## How it works
- `deep_caves_size` in `game/content/deep_caves.blood` says how many pictures a floor has. Everything else follows from it
- `game/map/pictures.blood`: he comes in at the bottom left, the stairs are at the top right
- `assets/build_floors.py` (part of `./run.sh art`) says which picture lies where. It replaces the inner walls with floor, lets the
  outer wall go on, and writes both the pictures (`deep_caves_floor_N_I.webp`) and the walls (`game/map/deep_caves_N.blood`)
- `game/web/src/map/room.ts` lays the pictures side by side and loads those of the next floor early
- Monsters come in the picture the hero is in. One that is 1200 px from everybody is gone and another comes near him
- A room with small tiles (town, Guild) starts with `%`: a 2 x 2 floor is as wide as the Guild, so the width no longer tells them apart

## Monsters in his face on arriving, reported by the user the same day
- The first one came after 0.3 s and as close as 300 px from the door
- Now nothing comes for 1.5 s, and never closer than 600 px to the door, on every floor

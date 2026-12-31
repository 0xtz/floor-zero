# 037: bigger floors

Asked by the user on 2026-12-31: a floor is several pictures joined to one map, so there is something to discover.
Confirmed: one joined map without loading, the same layout every trip.

| Floor | Pictures | Layout (across x down) |
|---|---|---|
| 1, 5, 6, 10 | 1 | as before |
| 2, 3 | 4 | 2 x 2 |
| 4, 7 | 8 | 4 x 2 |
| 8, 9 | 16 | 4 x 4 |

## Steps
1. [x] Floors 2 and 3 with 4 pictures, one open space without inner walls. The user played it: "feels good"
2. [~] Floors 4 and 7 with 8 pictures, 8 and 9 with 16. Built, not played by the user yet
3. [~] Kills to open the stairs: 5, 8, 9, 12, 1, 0, 12, 13, 14, 1. Each picture has a chest 1 time in 4, a big floor always has one
4. [x] 6 new pictures by the user, all in use
5. [x] Bots: one hero of the suggested level + 1 clears each big floor alone (`big_floors_tests.blood`). With 20 kills on floor 9 he lost 3 of 4
- No small map: the user does not think it is needed. The stairs are always top right and the message says it
- The title Fast Feet is now 8 minutes for floors 1 to 5, it was 6. Best times from the small floors stay, so they are hard to beat
- Open: friends who split up in a party. Bots play it together, nobody has tried it by hand

## How it works
- `deep_caves_size` in `game/content/deep_caves.blood` says how many pictures a floor has. Everything else follows from it
- `game/map/pictures.blood`: he comes in at the bottom left, the stairs are at the top right
- `assets/build_floors.py` (part of `./run.sh art`) says which picture lies where. It replaces the inner walls with floor, lets the
  outer wall go on, and writes both the pictures (`deep_caves_floor_N_I.webp`) and the walls (`game/map/deep_caves_N.blood`)
- The browser gets the walls as text: `ROOM_CAP` in `site/src/shared/game_exports.ts` must hold the biggest floor
- `game/web/src/map/room.ts` lays the pictures side by side and loads those of the next floor early
- Monsters come in the picture the hero is in. One that is 1200 px from everybody is gone and another comes near him
- A room with small tiles (town, Guild) starts with `%`: a 2 x 2 floor is as wide as the Guild, so the width no longer tells them apart

## Monsters in his face on arriving, reported by the user the same day
- The first one came after 0.3 s and as close as 300 px from the door
- Now nothing comes for 1.5 s, and never closer than 600 px to the door, on every floor

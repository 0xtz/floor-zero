# 021 - Party rules

## Goal
Playing together is fair, and nobody has to fight over anything.

## Rules, first numbers
- **XP:** every hero who is standing gets the full XP of every kill, wherever on the floor. The fight counts for Power Strike only for the one who
  made the last hit
- **Stones, crystals, fangs:** whoever touches one picks it up for all who are standing, each gets their own copy.
  Chest gold the same way. Gear from a chest goes to the one who used the key
- **Fallen friend:** at 0 HP you lie there for 20 seconds. A friend stands within 50 px for 3 seconds: you get up with 30% HP and 2 seconds of guard.
  Being hit does not stop it, walking away starts it again. The second fall on a trip gives 15 seconds, all after that 10
- Time over: the normal death. You wake in town and lose this trip's XP and stones. You can watch from the room until the others are back
- All down at once: everybody dies at once
- **Pause:** none. Esc says so once. Rest on floor 6
- **Going down:** the stairs open for all when the floor is cleared, or when even the weakest of the party has cleared it before. Everybody standing
  must be within 150 px, or 10 seconds pass after the first one is there. Then all go. Nobody goes down while a friend lies on the floor
- **Going home:** the south door and the scroll are for me alone, and I keep my trip. The others go on
- **Monsters:** same attack and speed. HP 160% for 2, 220% for 3, 280% for 4 heroes. One more monster at the same time for each friend. The number of kills
  goes up by 25% for each friend, bosses stay one. When somebody leaves, the new numbers count from the next monster on
- The victory window does not stop the others

## Files
`game/party.blood`, `game/dungeon.blood`, `game/content.blood`, `game/floor_zero_ui.blood`, `game/web/map.js`, `game/web/style.css`

## Risks
- The XP for everybody makes a party level faster. That is wanted, but measure it: at most 1.5 times as fast as alone
- A strong friend can pull a new hero through. The stairs rule for the weakest slows that, and level 0 dies in one hit on floor 7
- Two fighters at a time can lift each other forever on a boss: the shorter times stop it

## Done when
- Test: every rule above, one test each
- Bots: 2, 3 and 4 equal heroes win floors 5 and 10 at the same level as one hero alone, within 1 level
- Bots: XP per minute for each is between 1.0 and 1.5 times playing alone
- Two of us played from floor 1 to 5, and one was helped up

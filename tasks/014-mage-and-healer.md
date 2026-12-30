# 014 - Mage and healer

## Goal
The other two roles, both keep their distance.

## Rules, first numbers

| Role | HP | Attack | Attack from | Skill he uses | Heroes |
|---|---|---|---|---|---|
| Mage | 70% | 90% | 250 px | SHOT, green_archmage uses CHILL | lantern_sage, green_archmage, gold_fox |
| Healer | 80% | 40% | close | HEAL | dawn_patron, explorer, pack_scout |

- Mage: a small bolt every 1600 ms. It hits the first monster and stops at walls. He steps back when a monster is closer
  than 110 px. He only shoots when he sees the monster
- Healer: when somebody standing is below 70% HP he heals the one with the smallest part, 10% of that one's max HP,
  every 8 seconds. Me first when both are the same. Not a fallen one
- Healer hits only what comes close to him. He heals also when I do not fight, so walking around after a fight is useful
- The rule "they follow my lead" from 013 also counts for the mage
- His small bolt uses the free 4th bit of V in `hit_by`. One bolt lives 900 ms, so there is only one at a time

## Files
`game/content.blood`, `game/dungeon.blood`, `game/web/map.js`, `game/web/style.css`

## Risks
- Healing can make a fight endless. If 016 shows it, make the time longer, not the heal smaller
- Heal light and bolt must look different from mine: smaller and half as bright

## Done when
- Test: the mage never shoots through walls, and keeps at least 110 px when there is room
- Test: the healer takes the weakest, never goes over full HP, and waits his 8 seconds
- Test: with 4 fighters and all bombs, shots and stones the numbers still fit `TICK_CAP`
- I see: I can tell all four roles apart in a fight

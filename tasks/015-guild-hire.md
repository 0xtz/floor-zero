# 015 - Hire helpers at the Guild

## Goal
Before a hunt I choose up to 3 helpers at the Guild and pay in gold.

## Ranks, first numbers

| Rank | Chance | Level | Price |
|---|---|---|---|
| F | 35% | 0 | 10 |
| E | 25% | 1 | 20 |
| D | 18% | 2 | 40 |
| C | 12% | 4 | 80 |
| B | 6% | 6 | 150 |
| A | 3% | 8 | 300 |
| S | 1% | 10 | 600 |

From rank C he also uses his second skill when it is one of his role's kinds, or RING, RAGE or CHILL.

## Rules
- Three offers: hero, role and rank. Never my own hero, never the same one twice, and always at least one shield or healer
- He works at most 2 levels above mine. The card says it: "Rank A · works at level 5 for you"
- I pay at once. In town I can send him away and get all gold back. Once I walk through the gate the gold is gone
- The hunt ends when I go home, use a scroll or die. Then they are gone
- They take 10% of the trip's XP each, once, when I get home: "Your helpers took 24 XP". They take no stones, fangs or chest gold
- **No free new offers:** the offers come from a number in the save. A reload shows the same three. New ones come in town
  after at least 4 more kills
- A reload in the dungeon keeps them: who had fallen is still down, the others have half HP
- **On the rug, not in a tab** (changed 2026-12-31, the Guild is a room since 026): the three offers stand on the three plates.
  I walk to one, the prompt shows his name, X opens his card: big hero picture, role badge, rank, level, price, Hire or Close.
  A hired one shows it on his card and in the room, and the card has "Send away" instead. The rest of the room works as before
- An empty plate is fine only when no offer exists. Not enough gold: the button says so and does nothing
- Looks without a role (`NO_ROLE`) are never offered
- Remove the `?helper=` test switch from `window.js` only if the tests in `helper.test.mjs` keep their own way in
- Laptop only: no phone or touch work

## Save, 50 -> 53 words
- 50: the offer number, 1 to 999983. 0 = not made yet
- 51: `fights_won` when these offers were made
- 52: bits: 1, 2, 4 who is hired, 8, 16, 32 who has fallen

If 024 is built first, these three come behind its words instead.

Next number: `(number * 48271 + fights_won) % 999983 + 1`, counted in `u64`. No word may go over 1,000,000.

## Files
`game/content.blood`, `game/floor_zero_ui.blood`, `game/web/icons.js`, `site/src/routes/api/stats.ts` (length 53), `game/web/account.test.mjs`, `docs/blood-ui.md`.
Picture: `badges.jpg`, prompt in `docs/art_style.md`. Until it is there, show the role as a word.

Also, for the rug: `game/map.blood`, `game/web/map.js`, `game/web/window.js`, `game/web/style.css`.

## From 026
- Feet on the plates: x 1355, 1525, 1695, y 733. The rug is one entry in `PLACES` in `map.blood`: give each plate its own entry,
  and a word in `PLACES` in `map.js`
- The tick leaves helpers out in town. Write the offers behind the old numbers, never move an old one
- Plates are free floor and `find_way` knows only walls, so somebody standing there must block and be walked around
- `end_hunt` is where helpers are sent away

## Risks
- `icons.js` numbers the shop pictures by their order in the catalog. Keep `badges` out of that list and give it its own slots,
  or every shop picture moves
- `show_choice` counts on one open list in the Guild: only the open tab may have one

## Done when
- Test: over 10,000 offers each rank comes as often as the table says, within 1 point
- Test: 50 reloads in town show the same offers, and 3 kills do not change them but 4 do
- Test: send away gives all gold back, but not after the gate. Gold never goes below 0
- Test: 50 word saves still load, 53 word saves are accepted by game and server, wrong bits are refused or cleaned
- I see: hire, hunt, come home, they are gone, and there are new offers

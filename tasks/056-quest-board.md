# 056: quest board

Idea 5 in `tasks/ideas.md`: three quests on a board at the Guild.

## Steps
1. [ ] The Guild shows 3 quests, for example "bring 5 bat stones" and "clear floor 3 without a potion"
2. [ ] Each quest tracks its goal during the trip
3. [ ] New quests come after each trip home, never by a reload
4. [ ] Quest progress is saved with new save words, added at the end of the save. `read_save` and `site/src/routes/api/stats.ts` change in the same change

Reward of a quest: to be set when built.

## Checks
- Needs new save words: see the rule in `AGENTS.md`
- Check: a quest shows on the board, counts up on the trip, and a new one comes only after going home

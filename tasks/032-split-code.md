# 032 Split the big Blood files

Only moves code. The game must play exactly the same. Status: done on the branch `refactor/split-blood`, waiting for the test by hand.

## Decided from the code
- The old files are cut by a script (every function, struct, constant and test with its comments), nothing is typed again.
- One file for each place: `content/deep_caves`, `map/deep_caves`, `map/first_town`, so the next dungeon or town is a new file. What else a second one needs: end of docs/blood-ui.md.
- `map.blood` (922 lines) is split too: grids, places and walking are different jobs. The rest follows the wished structure.
- `dungeon/doors` is in `dungeon/floor`, 25 lines were too few for a file. New: `chase` (used by monsters and helpers),
  `props` (bombs, bolts), `follow` (how a helper keeps up), `fighter` (waits, up or down).
- `hero/loop` is called `hero/tick`, like its function. New: `health`, `fight`, `items`, `trip`, `helpers`.
- `screens/map_numbers` writes what the map draws. The party needs it too, so it is not in `exports/`.
- Shared test helpers: `bots_tests.blood`. Tests that play with a whole hero are in `hero/`, so `dungeon/` stays without him.
- Many files are under 150 lines: joining them would give them two jobs.

## Build
`run.sh` empties `pkg/preview` in the Blood folder and copies every `.blood` file of `game/` into it. The old `run.sh` does not empty it:
who builds an older commit after this one must delete `pkg/preview` there first, or every function exists twice. `build.sh` wants one
"view" file and stages it as `view.blood`: that is `screens/draw.blood`, so it is left out of the copy.

## Files
Lines, then what is in it. Constants stand with the code that uses them.


### content/
- **heroes.blood** (47): The heroes anyone can look like, and the stats of a new hero.
  - `Hero`, `Look`, `explorer`. constants `LOOK_COUNT`, `LOOKS`
- **skills.blood** (120): The two skills of each hero, with all their numbers.
  - `Skill`. 9 constants
- **helpers.blood** (63): Who the Guild hires out: roles, ranks, prices and their share of the XP.
  - `Role`, `Rank`. 13 constants
- **monsters.blood** (77): Every monster, written once. Any dungeon may use any of them.
  - `Monster`, `cave_slime`, ... to deep_wraith
- **deep_caves.blood** (98): The Deep Caves: which monsters wait on each floor, how many, how fast, and its picture.
  - `is_boss_floor`, `deep_caves`, `deep_caves_other`, `deep_caves_map`, `deep_caves_kills`, `deep_caves_level`, `deep_caves_pace`. constants `DEEP_CAVES_FLOORS`, `DEEP_CAVES_MINI_BOSS`, `DEEP_CAVES_SAFE`
- **difficulty.blood** (34): The same for every dungeon: how fast monsters come, the numbers of the rush, and how much more there is for more fighters.
  - `Pace`. 14 constants
- **items.blood** (64): Everything the Guild sells or a chest and a monster can give.
  - `Item`. 20 constants
- **titles.blood** (36): The titles, and what each one asks for.
  - constants `TITLE_COUNT`, `TITLE_SLIME_SWEEPER`, `TITLE_UNTOUCHED`, `TITLE_FAST_FEET`, `TITLE_EMPTY_POCKETS`, `TITLE_FANG_COLLECTOR`, `TITLE_DEEP_WALKER`, `ALL_TITLE_BITS`, `SLIME_SWEEPER_AT`, `FAST_FEET_MS`, `FANG_COLLECTOR_AT`, `MIN_RECORD_TENTHS`, `MOST_RECORD_MS`, `TITLES`, `TITLE_HINTS`

### map/
- **deep_caves.blood** (320): The walls of every floor of the Deep Caves, traced over its painting.
  - `deep_caves_room`, `deep_caves_boss_room`, `deep_caves_room_2`, `deep_caves_room_3`, `deep_caves_room_4`, `deep_caves_room_6`, `deep_caves_room_7`, `deep_caves_room_8`, `deep_caves_room_9`, `cave_room`. 6 constants
- **first_town.blood** (92): The first town: its walls, its spots and its picture.
  - `first_town_background`, `town_room`. 20 constants
- **guild.blood** (129): The walls of the Guild, and the places in it he can use.
  - `Area`, `Place`, `guild_room`, `is_plate`, `is_out_of_guild`, `is_inside`, `place_near`. 19 constants
- **walk.blood** (154): How anyone walks: tiles, walls, and sliding around corners.
  - `Walker`, `room_cols`, `room_rows`, `tile_size`, `tile_at`, `is_wall`, `feet_fit`, `slide`, `walk`, `is_way_open`, `round_corner`, `leave_nook`, `step_back`. 14 constants
- **find_way.blood** (81): The way to a tapped spot in the Guild, around its furniture.
  - `free_spot`, `is_way_clear`, `guild_spot`, `find_way`
- **rooms_tests.blood** (141): Tests: every room is closed, and all of it can be reached.
  - 4 tests
- **walk_tests.blood** (66): Tests: walking, walls and corners.
  - 5 tests

### dungeon/
- **types.blood** (214): What is in a dungeon: fighters, monsters, stones and things on the floor, and the states they can be in.
  - `Path`, `Foe`, `Stone`, `Prop`, `Fighter`, `Dungeon`, `Kills`, `Found`. 20 constants
- **fighter.blood** (59): One hero or helper in the dungeon: is he up, in the air or guarded, and how his waits pass.
  - `is_in_air`, `less`, `is_guarded`, `is_down`, `is_ignored`, `walk_speed`, `pass_time`, `end_skills`. 8 constants
- **floor.blood** (159): One floor: its room, its doors, how many monsters and kills it has for who is there, and arriving on it.
  - `monster_of`, `kills_needed`, `pace_of`, `live_heroes`, `active_helpers`, `scaled_kills_needed`, `scaled_most`, `scaled_pack`, `scaled_max_hp`, `is_cleared`, `dungeon_room`, `part_of`, `roll`, `enter_floor`, `end_hunt`, `walks_into`, `takes_stairs`, `takes_exit`. 9 constants
- **spawn.blood** (205): Where and when monsters come out of the cracks, alone or as a pack.
  - `shown_state_ms`, `is_clear_of_entrance`, `is_spawn_free`, `spawn_anchor`, `spawn_pack_alert`, `add_foe`, `spawn`, `alive_foes`, `spawn_some`. 16 constants
- **rush.blood** (99): The monster rush: when it comes, its warning, its end and its crystal.
  - `rush_most`, `can_rush_floor`, `rush_odds_hit`, `plan_rush`, `rush_shown`, `drop_rush_crystal`, `rush_step`. 4 constants
- **chase.blood** (58): Seeing somebody, and walking to him around walls.
  - `distance`, `sees`, `step_to`, `chase`. constants `DETOUR_MS`, `DETOUR_LEAST_MS`
- **monsters.blood** (223): What monsters do: pick a target, chase, strike and rest.
  - `set_state`, `find_shield`, `nearest_seen`, `find_target`, `nearest_fighter`, `think`, `move_foes`, `is_chased`, `is_hunted`. 12 constants
- **combat.blood** (96): A hit on a monster, by hand or by anything else, and what the dead leave behind.
  - `can_fight`, `add_kills`, `is_in_swing`, `lead`, `hurt`, `swing`, `hurt_once`. 6 constants
- **skills.blood** (103): The hero skills at work: dash, ring, shot, guard, heal, rage and chill.
  - `skill_place`, `skill_bit`, `cast`, `rush`. 6 constants
- **props.blood** (117): What lies or flies in the dungeon: bombs, blasts, bolts, shots and opened chests.
  - `fly`, `move_props`. 11 constants
- **loot.blood** (60): Stones, crystals, fangs and chests: how often, how much, and picking them up.
  - `drop_stone`, `pick_up_stones`. 12 constants
- **helpers.blood** (293): What a helper does in a fight: his role, his skill and his hits.
  - `move_helpers`, `move_party_helpers`, `helper_acts`, `main_slot`, `helps_now`, `find_heal_target`, `back_away`, `find_prey`, `is_wound_up_at`. 13 constants
- **follow.blood** (110): How a helper keeps up with the one he follows.
  - `stop_following`, `helper_place`, `go_to`, `face`, `can_walk_to`, `follow`. 11 constants
- **floor_tests.blood** (58): Tests: the doors, and that everything on a floor can be reached.
  - 2 tests
- **spawn_tests.blood** (218): Tests: where and how fast monsters come, and how many for a party.
  - `time_to_spawn`. 10 tests
- **rush_tests.blood** (68): Tests: the monster rush.
  - 2 tests
- **monsters_tests.blood** (130): Tests: monsters see, chase, pick a target and hit.
  - 6 tests
- **combat_tests.blood** (74): Tests: swings, bombs, bolts and skills hit the right monster for the right fighter, and stones.
  - 4 tests
- **helpers_tests.blood** (76): Tests: helpers walk behind a hero and stay near him.
  - 2 tests

### hero/
- **model.blood** (177): Everything the game knows about one hero, and the short questions about it.
  - `Model`, `current_hero`, `needed_now`, `is_cleared_now`, `is_floor_open`, `stones_text`, `trip_text`, `say`. 4 constants
- **stats.blood** (116): Levels, stat points, what gear adds, and the three abilities he earns by how he plays.
  - `Status`, `has_tough_skin`, `has_power_strike`, `has_quick_feet`, `status_of`, `has_grown`, `xp_needed`, `bonus`, `set_stats`, `level_up`, `toggle_stats`, `spend_stat`. 8 constants
- **titles.blood** (76): Titles, and the best time for each floor.
  - `is_solo_run`, `title_bit`, `has_title`, `grant_title`, `pick_title`, `reset_run_timers`, `record_floor_clear`, `format_tenths`
- **health.blood** (81): How he loses HP, gets it back, falls and dies.
  - `hp_after_hit`, `damage_dealt`, `lose_trip`, `take_hit`, `fall`, `heal`, `rest_at_fire`
- **fight.blood** (96): What he does to monsters: swings, skills, their waits, and the reward.
  - `skill_of`, `has_skill`, `ready_part`, `power_wait`, `attack_now`, `attacks_now`, `pass_waits`, `use_skill`, `swing_at_foes`, `reward`. constants `FILL_STEPS`
- **helpers.blood** (58): The helpers who came along with him.
  - `move_my_helpers`, `helper_of`, `add_helper`, `hit_helpers`
- **items.blood** (102): What he carries: gold, gear, potions, and what he picks up on a floor.
  - `add_gold`, `is_gear`, `gain_item`, `drink`, `potion_ready_part`, `pick_up`, `use_chest`, `find_gear`. constants `MOST_GOLD`
- **trip.blood** (185): One trip: through the gate, down the stairs, and home again.
  - `reset_town_spawn`, `return_home`, `enter_floor_now`, `arrive`, `enter_dungeon`, `can_go_deeper`, `go_deeper`, `go_town`, `clear_floor`, `takes_doors`
- **tick.blood** (203): One moment of the game alone: the keys, the windows, the hero, then the world.
  - `hero_speed_px`, `tick`, `use_windows`, `pass_moment`, `tick_hero`, `tick_world`, `find_things`. 18 constants
- **save.blood** (218): The saved hero: writing it as a list of numbers, and reading every older one.
  - `skill_bits`, `write_save`, `read_save`. 14 constants
- **settings.blood** (97): The settings the hero keeps: look, sound, zoom, and what only the browser can do.
  - `toggle_settings`, `pick_look`, `save_look`, `clamp_zoom`, `write_settings`, `read_account`, `read_settings`. 16 constants
- **stats_tests.blood** (160): Tests: levels, stats and the abilities earned by playing.
  - 9 tests
- **titles_tests.blood** (188): Tests: titles and best floor times.
  - 5 tests
- **health_tests.blood** (84): Tests: hits, falling, death and healing.
  - 5 tests
- **items_tests.blood** (339): Tests: potions, bombs, bolts, scrolls, chests, stones and fangs.
  - 14 tests
- **skills_tests.blood** (339): Tests: the skills of every hero.
  - `hero_with`, `skill_key`, `chase_way`, `make_busy`, `is_clean`. 15 tests
- **trip_tests.blood** (80): Tests: floors, stairs, the safe floor, and going home.
  - 3 tests
- **tick_tests.blood** (141): Tests: windows stop the game, and a reload ends the rush.
  - 5 tests
- **save_tests.blood** (193): Tests: saves come back, also old ones, and bad ones are refused.
  - `old_words`. 6 tests
- **helpers_tests.blood** (315): Tests: helpers who follow, take hits, and share a hunt.
  - `count_hits`, `lead_after`, `refill_hero`. 10 tests
- **helper_roles_tests.blood** (407): Tests: what shield, scout, mage and healer do.
  - `target_with_shield_at`. constants `GOLD_FOX`. 13 tests
- **balance_tests.blood** (290): Tests: which level beats which boss, with gear, tools and helpers. Bots play it.
  - `BotBatch`, `first_win`, `bot_batch`, `first_win_with`, `gold_after_trips`. 5 constants. 13 tests

### town/
- **town.blood** (42): Walking in town: the fire, the gate and the steps of the Guild.
  - `is_near_guild`, `tick_town`. constants `GUILD_REACH`
- **guild.blood** (136): Inside the Guild: its door, what Mumble says, and walking to a tapped place.
  - `greeting`, `enter_guild`, `leave_guild`, `takes_guild_door`, `use_place`, `walk_to`, `follow_goal`, `tick_guild`. constants `GUILD_PACE`, `GREET_MS`, `GOAL_MS`
- **hire.blood** (168): The helpers for hire: who stands there, their price, hiring and sending away.
  - `Offer`, `plate_of`, `plate_bit`, `next_dice`, `can_protect`, `offers_of`, `my_offers`, `make_offers`, `is_hired`, `count_hired`, `can_hire`, `work_level`, `hire`, `bring_hired`, `match_hired`, `hired_bits`, `helper_share`. constants `NEW_OFFERS_AFTER`, `MOST_OFFER_NUMBER`
- **shop.blood** (164): The Guild's list: choosing with the keys, buying and selling.
  - `shop_rows`, `first_choice`, `open_list`, `move_choice`, `use_shop`, `sell_stones`, `fang_price`, `take_fang`, `sell_fang`, `offer`, `buy`. 12 constants
- **shop_tests.blood** (169): Tests: the list of the Guild, buying and selling.
  - 6 tests
- **town_tests.blood** (43): Tests: walking in town.
  - 2 tests
- **guild_tests.blood** (241): Tests: the door of the Guild and walking inside.
  - 11 tests
- **hire_tests.blood** (260): Tests: offers, hiring, sending away, and what a hunt costs.
  - `open_card`, `price_on`, `on_a_hunt`. 7 tests

### screens/
- **theme.blood** (191): Colors, buttons, tiles and screen widths used by every screen.
  - `col_bg`, `col_panel`, `col_inset`, `col_stone_line`, `col_stone_border`, `col_copper`, `col_rivet`, `col_gold`, `col_gold_light`, `col_gold_btn`, `col_gold_press`, `col_text`, `col_text_dark`, `col_hp`, `col_hp_bg`, `col_hp_border`, `col_btn_bg`, `col_btn_hover`, `col_btn_press`, `col_btn_border`, `rivet_row`, `pixel_button`, `stat_tile`, `skill_line`, `place_box`, `shop_text`, `col_muted`, `range_row`, `describe_picked`. 4 constants
- **hud.blood** (61): The bars and buttons over the map.
  - `hud_bar`, `top_buttons`
- **hotbar.blood** (136): The bar of keys at the bottom: attack, jump, skills and items.
  - `Slot`, `slot_width`, `hotbar_slots`, `hotbar_width`, `needs_skill_buttons`, `hotbar_slot`, `skill_buttons`. 8 constants
- **hero_sheet.blood** (232): The hero sheet: stats, titles, skills, gear and what he carries.
  - `scroll_sheet`, `item_key`, `carried_items`, `items_box`, `gear_cell`, `hero_sheet`. constants `SHEET_SCROLL`
- **shop.blood** (234): The window of the Guild's list.
  - `show_choice`, `effect_text`, `columns_for`, `is_chosen`, `choice_style`, `change_text`, `shop_cell`, `shop_group`, `shop_panel`. constants `CELL_HEIGHT`, `ROW_GAP`, `FANG_ROW`
- **helper_card.blood** (83): The card of a helper for hire.
  - `helper_skills`, `helper_card`. constants `BADGE_SLOTS`, `CARD_WIDTH`, `CARD_PICTURE`
- **settings.blood** (232): The settings window: the hero picker, the game and the account.
  - `skill_text`, `volume_row`, `look_grid`, `look_picture`, `look_words`, `look_preview`, `volumes`, `setting_line`, `settings_tabs`, `settings_page`, `between`, `page_width`, `wide_settings_width`, `settings_height`, `settings_panel`. 11 constants
- **map_numbers.blood** (169): What the map draws, as a list of numbers for the browser.
  - `scene_state`, `is_beside`, `jump_height`, `write_tick`. 6 constants
- **victory.blood** (35): The panel after the first win on floor 10.
  - `victory_panel`
- **draw.blood** (249): Puts all screens together, the one place that decides what is shown.
  - `draw`
- **messages.blood** (74): Every message a button can send, and what it does.
  - `Msg`, `on`
- **screens_tests.blood** (46): Tests: the screens fit and list the right things.
  - 4 tests

### party/
- **types.blood** (55): A party: its heroes, the keys they hold, and the rules in numbers.
  - `PartyKeys`, `Party`. 10 constants
- **room.blood** (63): Before the trip: joining with a save, and hiring helpers.
  - `party_join`, `prepare_offers`, `party_hire`
- **rules.blood** (257): The rules only a party has: falling and helping up, stairs that wait for everybody, and sharing.
  - `dismiss_helpers_of`, `active_helper_share`, `is_standing`, `fall_limit_ms`, `fall_left_ms`, `has_fallen_hero`, `standing_count`, `min_best_floor`, `party_stairs_open`, `stairs_missing_bits`, `party_die`, `kill_player`, `check_all_down`, `share_xp`, `give_found`, `share_found`, `share_chest_gold`, `party_enter_floor`, `tick_fallen`, `party_stairs_step`, `tell_cleared`
- **lost.blood** (70): A player without a connection: the computer walks and fights for him.
  - `nearest_connected`, `lost_slot_of`, `lost_turn`
- **step.blood** (200): One moment of a party: every hero in turn, then the world once.
  - `lend`, `give_back`, `take_turn`, `party_step`
- **state.blood** (208): What the server sends to each browser, and what a hero takes home.
  - `write_party`, `write_home_save`, `apply_party`. 11 constants
- **room_tests.blood** (262): Tests: joining, hiring, and what helpers do in a party.
  - 8 tests
- **fall_tests.blood** (157): Tests: falling, helping up, and everybody down.
  - 5 tests
- **stairs_tests.blood** (128): Tests: the stairs, the south door and the kill goal of a party.
  - 4 tests
- **sharing_tests.blood** (143): Tests: what is shared, and what belongs to one hero.
  - 5 tests
- **lost_tests.blood** (62): Tests: the computer plays for a lost player.
  - 2 tests
- **state_tests.blood** (92): Tests: what is sent, and the save a hero takes home.
  - 3 tests
- **step_tests.blood** (206): Tests: heroes in one dungeon do not disturb each other, and one alone plays like the game alone.
  - 6 tests

### exports/
- **hero.blood** (122): What the browser calls for the hero alone: each moment, save, settings, look, art and room.
  - `read_surface_save`, `read_surface_load`, `read_surface_settings`, `read_surface_account`, `read_surface_settings_load`, `read_surface_helper`, `art_names`, `read_surface_walk_to`, `read_surface_look_name`, `read_surface_art`, `read_surface_room`, `read_surface_tick`
- **party.blood** (160): What the server and the browser call for a party.
  - `read_surface_party_open`, `read_surface_party_offers`, `read_surface_party_hire`, `read_surface_party_join`, `read_surface_party_keys`, `read_surface_party_step`, `read_surface_party_state`, `read_surface_party_save`, `read_surface_party_apply`, `read_surface_party_walk`, `read_surface_party_lost`, `read_surface_party_leave`, `read_surface_party_close`. constants `OFFER_WORDS_OUT`

### game/
- **bots_tests.blood** (448): For many tests: heroes, parties and gear to start with, and bots that play.
  - `BotFight`, `fight_floor_above`, `party_save`, `party_of`, `party_in_middle`, `bot_keys`, `party_with_helper`, `skills_to_use`, `beats_boss`, `boss_wins`, `with_tools`, `at_guild`, `go_to_counter`, `enter_middle`, `in_dungeon`, `as_hero`, `with_helpers`, `refill`, `play_on`, `in_guild`, `save_of`, `reload`, `add_bot_helpers`, `bot_fight`. 18 constants

## Wrong dependencies today (not fixed here)
- `dungeon/` uses nothing from `hero/`, `town/` or `screens/`. But it knows how it is drawn: `shown_state_ms`, `DRAW_CRACK_MS`, `rush_shown` are for `map.ts`, `CRACK_AWAY` is only used by a test.
- `Model` holds rules and screens together: open windows, chosen tab, `ui_rev`, toast, touch. So hero, town and party rules set windows and texts themselves.
- `town/shop`: `move_choice` and `first_choice` need `shop_columns`, how many columns the window shows.
- `hero/` uses `town/`: `model` (`CHOOSE_CLOSE`), `trip`, `save` and `settings` (hired helpers), `tick` (`tick_town`).
- `party/state` uses `screens/map_numbers`.

- `exports/party`: `read_surface_party_leave` decides rules itself (going home or dying, telling that a floor is cleared).
- The floors of the Deep Caves (`LAST_FLOOR`, `DEEP_CAVES_SAFE`, `is_boss_floor`) are asked all over `dungeon/`, `hero/` and `party/`.

## Seen, for later
- Nothing uses `place_box`, `col_panel` and `STAT_SPEED`.
- `give_found` (party) and `pick_up` (alone) build the same message twice.
- Very long functions: `draw` (246 lines), `party_step` (161), `helper_acts` (139), `read_save` (138), `hero_sheet` (137), `write_tick` (133).
- About 25 comments still say `web/map.js`, `web/window.js` and so on. Since task 030 these are `.ts` files in `game/web/src`.
- `bun run typecheck` and `bun run test` in `site/` fail in a fresh copy until `bun run build` ran once.

## Removed
`game/main.blood`, `game/package.blood`, `game/floor_zero.wasm` (the first hello version) and `game/web/view.txt`. Nothing used them.

## Proof
- `surface.wasm` is byte for byte the one from before, after every folder and at the end. Replay: equal, 40 runs of 20,000 steps.
- Blood tests: 196 of 196, before and after.
- All 1087 functions, structs, constants and tests exist exactly once with the same text. Five differ in a comment that named an old file.
- Web tests, typecheck, site build, 90 of 90 site tests.
- Chrome: town, hero sheet, Guild, a fight alone, a room with two browsers and a fight in it. No errors.

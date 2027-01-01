# 058: sounds made in Blood, and better ones

All sounds, music and the synth move from the browser into `game/sound/`. Each sound comes from a material and an event (a click, ringing modes, loose grains) in a small stone room, not from a pitch sweep.

## Steps
1. [ ] Every sound and the three music loops are made in Blood
2. [ ] Several kinds of each sound that repeats, never the same one twice in a row, steps go left and right
3. [ ] Loudness order: explosion, Power Strike and horn on top, hits in the middle, steps far below
4. [ ] Music with fewer notes and instruments: plucked strings in town, drone and drips in the dungeon, drums for a boss
5. [ ] The unused WebGPU drawing is gone
6. [ ] The three loops are composed anew around one theme: town plays it whole, dungeon in pieces, boss darkened
7. [ ] Monsters have 8 voices (slime, goblin, critter, frog, shell, stone, ghost, brute), the two kinds on a floor never the same

## Checks
- Rules in `game/sound`, exports `read_surface_sound` and `read_surface_music`. `find_sounds` stays in `game/web/src/sound.ts`, playing in `audio.ts`. The save does not change
- A small synth of our own: Blood's `pkg/audio` works on stereo buffers of its own and its cues are interface sounds
- All effects are made at the first key or click (about 0.11 s), a music loop when it first plays (0.11 to 0.17 s)
- Built, not ticked: the user has not listened to it yet
- Music: theme and loops in `score.blood` and `*_music.blood`, instruments in `instruments.blood` and `held.blood`, the echo in `hall.blood`. Town 78 s, dungeon 96 s, boss 73 s
- Check: listen in the game and on `/game/sounds.html`: hits have weight and no two in a row are the same, the horn is a horn, the music stays under the effects

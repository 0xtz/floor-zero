# Floor Zero on X, week 1

Times are your own clock. Bio: Building Floor Zero for fun 🇲🇦 A browser dungeon RPG written in Blood + WebAssembly. No game engine, no audio files.

## Done

- [x] 1A, Thu Dec 31
- [x] 1B, Thu Dec 31
- [x] 2A, Fri Jan 1

## To post

### [x] 2B, Fri Jan 1 20:00

```text
Floor Zero has zero audio files 🇲🇦

Every hit, footstep and song is generated in Blood, the same language that runs the monsters.

Sound on 🔊
```

### [ ] 3A, Sat Jan 2 14:00
RECORD: two players fighting, one falls and gets helped up

```text
Floor Zero has co-op now. Share a room code and go down with up to 2 friends.

If one of you falls, stand next to them for 3 seconds to get them back up. Too slow and they wake up in town without their loot.
```

### [ ] 3B, Sat Jan 2 20:00
[day3_b_wasm_server.png](media/day3_b_wasm_server.png)

```text
Solo and co-op in Floor Zero run the same WebAssembly file.

In the dungeon your browser only sends which keys you press, 12 bytes at a time. The server runs the fight 20 times a second, so there is one copy of the rules.
```

### [ ] 4A, Sun Jan 3 14:00
[day4_a_monsters.png](media/day4_a_monsters.png)

```text
Some of the monsters in Floor Zero 🇲🇦

Floor 1 is slimes and rats. The Horn Brute waits on floor 5, the Deep Wraith on floor 10.

Which one would you not want to meet?
```

### [ ] 4B, Sun Jan 3 20:00
[day4_b_webp_perf.png](media/day4_b_webp_perf.png)

```text
Made my browser game load faster:

- sprites are lossless WebP now
- Brotli on the server
- the wasm compiles while it downloads
- art you don't need yet loads later

Monster sprites got about a third smaller, and every pixel is the same.
```

### [ ] 5A, Mon Jan 4 14:00
[day5_a_helpers.mp4](media/day5_a_helpers.mp4)

```text
You can hire helpers at the Guild in Floor Zero, for one hunt.

Shield, Scout, Mage or Healer, ranked F to S. They make a floor easier, but if you just stand there you still lose.
```

### [ ] 5B, Mon Jan 4 20:00
RECORD: Shield helper against the Horn Brute (old card shows numbers that were undone)

```text
I use bots to check if the helpers in my RPG are too strong.

The Shield was. I cut his HP by 40% and bosses still died just as early. What he really gives you is time to hit.

So I gave him his HP back. Now a boss goes for him only every second attack.
```

### [ ] 6A, Tue Jan 5 14:00
RECORD: walking in co-op with 100 ms lag

```text
How co-op in my browser game feels at 100 ms lag:

Your hero moves right away, before the server answers. If the server disagrees by under 4 px I ignore it. Up to 60 px he slides over, more than that he jumps there.

Friends are drawn 100 ms in the past.
```

### [ ] 6B, Tue Jan 5 20:00
SCREENSHOT: the real terminal (old card has old file names and test counts)

```text
When I clean up the code of Floor Zero, a script plays the old and the new build with the same random keys.

40 runs, 800,000 game ticks, about 3 seconds. If a single number is different, it fails.
```

### [ ] 7A, Wed Jan 6 14:00
SCREENSHOT: a fang on the floor and the Fang Blade in the shop (old card is not the real game)

```text
Normal monsters in Floor Zero have a 1 in 60 chance to drop a fang.

Bring one home and the Guild can forge the Fang Blade. Die on the way and the fang is gone.

Would you go one floor deeper with it?
```

### [ ] 7B, Wed Jan 6 20:00
RECORD: two Chrome windows entering the dungeon (old card lists a bug that was not found this way)

```text
A bug I only found by playing co-op in two real Chrome windows 🇲🇦

Closing a dialog fires its close event a moment later. My code took that as "player left" and cut the connection right when the dungeon started.
```

#!/usr/bin/env python3
"""Join several room pictures to one open floor without walls between them. ./run.sh art runs it.

FLOORS says which picture lies where. For each floor it writes
  game/web/art/maps/deep_caves_floor_N_I.webp  picture I, row by row, its inner sides without a wall
  game/map/deep_caves_N.blood                  the walls of the whole floor
The hero comes in at the bottom left and the stairs are top right, so these two are always deep_caves.
All pictures have the same slabs of 56 px, that is why floor from one fits into another.
"""
import re
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent
GAME = ROOT.parent / "game"
W, H = 2016, 1344
COLS, ROWS = 42, 28
# 0 is deep_caves, 1 is deep_caves_1 and so on. the same one is never beside itself
FLOORS = {
    2: ["30", "01"],
    3: ["40", "05"],
    4: ["6310", "0524"],
    7: ["2450", "0163"],
    8: ["5120", "3645", "1532", "0261"],
    9: ["2630", "4156", "3524", "0163"],
}

# the walls of a room without stones, then what stands in each picture: first and last row, first and last column
EMPTY = (["#" * 42] * 4 + ["###" + "." * 36 + "###"] + ["##" + "." * 38 + "##"] * 7 + ["###" + "." * 36 + "###"] * 8
         + ["##" + "." * 38 + "##"] * 5 + ["###" + "." * 36 + "###"] * 2 + ["#" * 42])
DIP = [(4, 4, 16, 25), (5, 5, 17, 24)]  # the north wall comes down in the middle
BUMP = [(26, 26, 16, 25)]  # and the south wall up
CORNERS = [(6, 6, 5, 9), (7, 10, 5, 5), (6, 6, 32, 36), (7, 10, 36, 36), (20, 24, 5, 5), (23, 24, 5, 9), (20, 24, 36, 36), (23, 24, 32, 36)]
STONES = {
    "deep_caves_1": BUMP + [(7, 9, 8, 10), (7, 9, 31, 34), (20, 22, 8, 10), (20, 22, 31, 33)],
    "deep_caves_2": DIP + BUMP + [(6, 6, 6, 9), (6, 6, 32, 35), (7, 10, 13, 13), (7, 10, 28, 28), (23, 24, 6, 9), (23, 24, 32, 35), (20, 23, 13, 13), (20, 23, 28, 28)],
    "deep_caves_3": DIP + BUMP + [(7, 7, 8, 10), (8, 8, 8, 11), (9, 9, 9, 10), (7, 7, 31, 33), (8, 8, 30, 33), (9, 9, 31, 32),
                                  (20, 20, 8, 9), (21, 22, 8, 11), (20, 20, 32, 33), (21, 22, 30, 33)],
    "deep_caves_4": DIP + BUMP + [(5, 8, 7, 8), (7, 8, 12, 13), (7, 8, 28, 29), (5, 8, 33, 34), (20, 23, 7, 8), (21, 23, 12, 13), (21, 23, 28, 29), (20, 23, 33, 34)],
    "deep_caves_5": DIP + BUMP + [(7, 9, 7, 10), (7, 9, 31, 34), (21, 23, 7, 10), (21, 23, 31, 34)],
    "deep_caves_6": [(4, 4, 16, 25)] + BUMP + CORNERS + [(7, 8, 6, 7), (7, 8, 34, 35), (21, 22, 6, 7), (21, 22, 34, 35)],
}


def load(name):
    return np.asarray(Image.open(ROOT / "maps" / f"{name}.jpg").convert("RGB").resize((W, H), Image.LANCZOS), dtype=np.float32)


def tiles_of(name):
    if name == "deep_caves":
        code = (GAME / "map/deep_caves.blood").read_text()
        text = re.search(r'fn deep_caves_room\(\).*?r#"(.*?)"#', code, re.S).group(1).split("\n")
    else:
        text = EMPTY
    tiles = [list(row) for row in text]
    assert len(tiles) == ROWS and all(len(row) == COLS for row in tiles), name
    for top, bottom, left, right in STONES.get(name, []):
        for row in range(top, bottom + 1):
            tiles[row][left:right + 1] = "#" * (right + 1 - left)
    return tiles


def ramp(size, low, high):
    """0 before low, 1 after high"""
    return np.clip((np.arange(size, dtype=np.float32) - low) / (high - low), 0, 1)


def box(left, top, right, bottom, soft=32):
    """1 inside, fading out over `soft` pixels to its edges. an edge outside the picture does not fade"""
    x = ramp(W, left, left + soft) * (1 - ramp(W, right - soft, right))
    y = ramp(H, top, top + soft) * (1 - ramp(H, bottom - soft, bottom))
    return y[:, None] * x[None, :]


def lay(under, over, mask):
    return under + (over - under) * mask[:, :, None]


plain = load("deep_caves_1")
# open floor from between its rocks, repeated over a whole picture
FLOOR = np.roll(np.tile(plain[336:1120, 616:1400], (2, 3, 1)), (336 % 784, 616 % 784), (0, 1))[:H, :W]
FAR = 4000


def tint(picture):
    """the color without the brightness, only the large glows"""
    color = picture - picture.mean(2, keepdims=True)
    small = Image.fromarray(np.clip(color * 2 + 128, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(24))
    return (np.asarray(small, dtype=np.float32) - 128) / 2


def without_glow(picture, near):
    """takes away the light of torches that are gone"""
    return picture + (tint(FLOOR).mean((0, 1)) - tint(picture)) * near[:, :, None]


def moved(dx, dy):
    """the plain picture moved, for a piece of its outer wall at another place"""
    return np.roll(plain, (dy, dx), (0, 1))


def join(name, west, east, north, south):
    """the picture with floor instead of a wall on each side that has a neighbour"""
    picture = load(name)
    near = np.zeros((H, W), np.float32)
    if west: near = np.maximum(near, 1 - ramp(W, 300, 480)[None, :])
    if east: near = np.maximum(near, ramp(W, W - 480, W - 300)[None, :])
    if north: near = np.maximum(near, 1 - ramp(H, 380, 520)[:, None])
    # the outer walls keep theirs
    if not west: near = near * ramp(W, 240, 340)[None, :]
    if not east: near = near * (1 - ramp(W, W - 340, W - 240))[None, :]
    if not north: near = near * ramp(H, 340, 420)[:, None]
    picture = without_glow(picture, near)
    keep = np.ones((H, W), np.float32)
    if west: keep *= ramp(W, 184, 232)[None, :]
    if east: keep *= 1 - ramp(W, W - 232, W - 184)[None, :]
    if north: keep *= ramp(H, 208, 240)[:, None]
    if south: keep *= 1 - ramp(H, 1184, 1220)[:, None]
    # the arch or the bow of the wall in the middle reaches further in
    if north: keep *= 1 - box(696, -FAR, 1320, 328)
    if south: keep *= 1 - box(816, 1088, 1200, FAR)
    picture = lay(FLOOR, picture, keep)
    # the outer wall goes on where a wall between two pictures met it
    for is_joined, x in ((west, 0), (east, W)):
        if not is_joined: continue
        if not north: picture = lay(picture, moved(x - 1008, 0), box(x - 264, -FAR, x + 264, 224, 32))
        if not south: picture = lay(picture, moved(x - 504, 0), box(x - 264, 1232, x + 264, FAR, 32))
    for is_joined, y in ((north, 0), (south, H)):
        if not is_joined: continue
        if not west: picture = lay(picture, moved(0, y - 672), box(-FAR, y - 192, 184, y + 288, 32))
        if not east: picture = lay(picture, moved(0, y - 672), box(W - 184, y - 192, FAR, y + 288, 32))
    return picture


for floor, letters in FLOORS.items():
    layout = [["deep_caves" if n == "0" else f"deep_caves_{n}" for n in row] for row in letters]
    down, across = len(layout), len(layout[0])
    walls = []
    for y, names in enumerate(layout):
        rows = [[] for _ in range(ROWS)]
        for x, name in enumerate(names):
            west, east, north, south = x > 0, x < across - 1, y > 0, y < down - 1
            out = GAME / f"web/art/maps/deep_caves_floor_{floor}_{y * across + x}.webp"
            picture = np.clip(join(name, west, east, north, south) + 0.5, 0, 255).astype(np.uint8)
            Image.fromarray(picture).save(out, quality=85, method=6)
            print(f"ok: {out.relative_to(ROOT.parent)}")
            tiles = tiles_of(name)
            for r in range(ROWS):
                for c in range(COLS):
                    # open the sides to a neighbour, but not the outer wall that goes on there
                    in_wall = (r < 4 and not north) or (r > 26 and not south) or (c < 3 and not west) or (c > 38 and not east)
                    at_side = (west and c < 3) or (east and c > 38) or (north and r < 6) or (south and r > 24)
                    if at_side: tiles[r][c] = "#" if in_wall else "."
                rows[r] += tiles[r]
        walls += ["".join(row) for row in rows]
    text = "\n".join(walls)
    (GAME / f"map/deep_caves_{floor}.blood").write_text(f'''/// The walls of floor {floor} of the Deep Caves: {across * down} pictures, joined to one open room.
namespace preview

// made by assets/build_floors.py, do not edit. it also makes the pictures
fn deep_caves_room_{floor}() -> str {{
    r#"{text}"#
}}
''')

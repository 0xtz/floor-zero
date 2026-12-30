#!/usr/bin/env python3
"""Turn an AI sprite sheet (4 columns, magenta background) into a clean transparent png.

usage: python3 assets/make_sprite.py SHEET OUT.png [CELL]
CELL is the real pixels per pose: 50 by default, 64 for stone golem and deep wraith.
"""
import sys

import numpy as np
from PIL import Image

COLUMNS = 4
CELL = int(sys.argv[3]) if len(sys.argv) > 3 else 50

src, out = sys.argv[1:3]
img = np.asarray(Image.open(src).convert("RGB")).astype(int)
height, width, _ = img.shape
size = width / (COLUMNS * CELL)  # screen pixels per real pixel
rows = height / size / CELL
assert abs(rows - round(rows)) < 0.02, f"not a grid of square cells: {rows:.2f} rows"
rows = round(rows)

sprite = np.zeros((rows * CELL, COLUMNS * CELL, 4), np.uint8)
for y in range(rows * CELL):
    for x in range(COLUMNS * CELL):
        # median of the block's middle, so jpeg blur at the edges is ignored
        y0, x0 = int((y + 0.3) * size), int((x + 0.3) * size)
        r, g, b = np.median(img[y0 : y0 + 4, x0 : x0 + 4].reshape(-1, 3), axis=0)
        if min(r, b) - g < 30:
            sprite[y, x] = r, g, b, 255

# identical idle poses would look frozen: lower the body 1px over the feet in poses 3 and 4 to breathe
idle = sprite[:CELL, :CELL].copy()
feet = np.where(idle[..., 3].any(axis=1))[0].max()
knees = feet - 5
breath = idle.copy()
breath[1 : knees + 1] = idle[:knees]
breath[0] = 0
poses = [sprite[:CELL, col * CELL : (col + 1) * CELL].astype(int) for col in range(COLUMNS)]
changed = max(int((np.abs(pose - poses[0]).sum(axis=2) > 40).sum()) for pose in poses)
is_frozen = changed < CELL
if is_frozen:
    for col, pose in enumerate([idle, idle, breath, breath]):
        sprite[:CELL, col * CELL : (col + 1) * CELL] = pose

Image.fromarray(sprite).save(out, optimize=True)
print(f"ok: {out} {COLUMNS}x{rows} poses, {CELL}px each, feet at {feet + 1}, idle changed {changed}px, breathing added: {is_frozen}")

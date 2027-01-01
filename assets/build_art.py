#!/usr/bin/env python3
"""Turn every AI sprite sheet in assets/ into game art. Run it with ./run.sh art

assets/heroes/NAME.jpg    6 rows: idle, walk, step back, attack, hurt, fall
assets/heroes_map/NAME.jpg  3 rows, seen from above: walk down, walk up, walk right
assets/heroes_map/mumble.jpg  no hero, the mole of the Guild. 3 rows, all seen from the front: waiting, waving, talking
assets/heroes_map/NAME_1.jpg  4 rows, the same hero: attack down, attack up, attack right, hurt + 3 fall
assets/monsters/NAME.jpg  4 rows: idle, attack, hurt, fall
assets/items/shop.jpg     1 row: potion, iron sword, steel sword, magic sword
assets/items/shop_1.jpg   2 rows, more of the same: big potion, 3 armors / 2 boots, 2 rings
assets/items/shop_2.jpg   2 rows: bomb, key, chest, book / blue potion, lantern, scroll, crystal
assets/items/badges.jpg   2 rows, not for the shop: shield, staff, flask, boot / contract, medal, horn, banners
Sheets have 4 columns of square cells on a magenta background.
assets/backgrounds/NAME.jpg  one 8:3 picture with the ground at the bottom
assets/maps/NAME.jpg  one 3:2 dungeon map. town.webp is made by hand, this script leaves it alone
Writes game/web/art/<kind>/NAME and game/web/art/catalog.js.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent
OUT = ROOT.parent / "game/web/art"
COLUMNS = 4
ROWS = {"heroes": 6, "heroes_map": 3, "monsters": 4, "items": 1}
MORE_ROWS = {"heroes_map": 4, "items": 2}  # NAME_1, NAME_2: more of the same sheet
BACKGROUND = (1080, 405)  # twice the size it is shown at, for sharp screens
MAPS = ["deep_caves", "deep_caves_boss", "guild_hall"]  # not town: its webp is made by hand
MAP_SIZE = (2016, 1344)
# sheets drawn without a real pixel grid: art pixels per pose, set by hand
CELLS = {
    "monsters/kobold": 64,
    "monsters/dungeon_lizard": 64,
    "monsters/frog_shooter": 64,
    "monsters/killer_ant": 64,
    "monsters/war_shadow": 64,
    "monsters/silver_ape": 64,
    "monsters/horn_brute": 64,
    "heroes_map/lantern_sage_1": 64,  # same as its walk sheet
    "heroes_map/rose_blade_1": 64,  # same as its walk sheet
    "heroes_map/dawn_patron": 64,  # same as its attack sheet
    "heroes_map/spark_runner": 64,  # same as its attack sheet
    "heroes_map/axe_bulwark": 64,  # same as its attack sheet
}
# a sword tip drawn past its square: (row, column, x, n) drops n art pixels of width at x of that pose
CUTS = {"heroes_map/giant_sword_1": [(2, 2, 55, 8), (3, 1, 0, 2)]}
WEAK_GRID = 2  # a real grid scores 2.5 or more, no grid about 1


def find_cell(img):
    """Real pixels per pose: the pixel grid whose lines land on the most color edges."""
    width = img.shape[1]
    edges = np.abs(np.diff(img, axis=1)).sum(axis=(0, 2))
    scores = {}
    for cell in range(24, 110):
        size = width / COLUMNS / cell
        lines = np.round(np.arange(1, COLUMNS * cell) * size).astype(int) - 1
        scores[cell] = edges[lines].mean() / edges.mean()
    # half the real size scores the same, so take the largest of the good ones
    cell = max(cell for cell, score in scores.items() if score > 0.9 * max(scores.values()))
    return cell, scores[cell]


def build(src, out, rows, can_breathe):
    img = np.asarray(Image.open(src).convert("RGB")).astype(int)
    height, width, _ = img.shape
    if abs(height / (width / COLUMNS) - rows) > 0.02:
        sys.exit(f"{src}: expected {COLUMNS}x{rows} square cells, got {width}x{height}")
    name = f"{out.parent.name}/{out.stem}"
    cell = CELLS.get(name)
    if not cell:
        cell, score = find_cell(img)
        if score < WEAK_GRID:
            sys.exit(f"{src}: no pixel grid found (score {score:.2f}), add its cell size to CELLS in build_art.py")
    size = width / (COLUMNS * cell)

    # median of each block's middle, so jpeg blur at the edges is ignored
    ys = ((np.arange(rows * cell) + 0.3) * size).astype(int)[:, None] + np.arange(4)
    xs = ((np.arange(COLUMNS * cell) + 0.3) * size).astype(int)[:, None] + np.arange(4)
    blocks = img[ys[:, None, :, None], xs[None, :, None, :]]
    rgb = np.median(blocks.reshape(rows * cell, COLUMNS * cell, 16, 3), axis=2)
    for row, col, at, n in CUTS.get(name, []):
        band = rgb[row * cell : (row + 1) * cell]
        left, end = col * cell, (col + 1) * cell
        band[:, left + at : end] = band[:, left + at + n : end + n].copy()
        band[:, end : end + n] = (255, 0, 255)  # the spilled tip in the next pose
    if name == "items/badges":  # the glow of the staff is magenta with a little white in it, its crystal is far from that
        pink = np.minimum(rgb[..., 0], rgb[..., 2]) - rgb[..., 1]
        solid = pink < 125
        beside = sum(np.roll(solid, step, axis).astype(int) for step in (1, -1) for axis in (0, 1))
        # single sparks, and edges with the background shining through. the crystal is more blue than red
        solid &= (beside > 0) & ((beside == 4) | (pink < 35) | (rgb[..., 2] > rgb[..., 0] + 20))
    elif out.parent.name == "items":  # purple glass and crystal stay, they have some green and magenta has none
        solid = (rgb[..., 1] > 50) | (np.minimum(rgb[..., 0], rgb[..., 2]) < 110)
    else:
        # violet/pink clothes and highlights carry green, while the pure magenta backdrop has none
        solid = (np.minimum(rgb[..., 0], rgb[..., 2]) - rgb[..., 1] < 30) | (rgb[..., 1] > 45)
    sprite = np.zeros((rows * cell, COLUMNS * cell, 4), np.uint8)
    sprite[solid] = np.dstack([rgb, np.full(solid.shape, 255)])[solid]

    # nearly identical idle poses look frozen: lower the body 1px over the feet in poses 3 and 4
    idle = sprite[:cell, :cell].copy()
    feet = int(np.where(idle[..., 3].any(axis=1))[0].max()) + 1
    poses = [sprite[:cell, c * cell : (c + 1) * cell].astype(int) for c in range(COLUMNS)]
    is_frozen = can_breathe and all((np.abs(p - poses[0]).sum(axis=2) > 40).sum() < cell for p in poses)
    if is_frozen:
        breath = idle.copy()
        breath[1 : feet - 5] = idle[: feet - 6]
        breath[0] = 0
        for col, pose in enumerate([idle, idle, breath, breath]):
            sprite[:cell, col * cell : (col + 1) * cell] = pose

    out.parent.mkdir(parents=True, exist_ok=True)
    # zero hidden RGB under transparent pixels for tighter lossless WebP compression
    sprite[sprite[..., 3] == 0] = 0
    Image.fromarray(sprite).save(out, format="WEBP", lossless=True, quality=100, method=4)
    print(f"ok: {out.relative_to(ROOT.parent)} cell {cell}px, feet {feet}{', added breathing' if is_frozen else ''}")
    return {"file": f"{out.parent.name}/{out.name}", "cell": cell, "feet": feet, "rows": rows}


def build_background(src, out):
    img = Image.open(src).convert("RGB")
    if abs(img.width / img.height - 8 / 3) > 0.05:
        sys.exit(f"{src}: expected an 8:3 picture, got {img.width}x{img.height}")
    out.parent.mkdir(parents=True, exist_ok=True)
    img.resize(BACKGROUND, Image.LANCZOS).save(out, quality=88)
    print(f"ok: {out.relative_to(ROOT.parent)}")
    return {"file": f"{out.parent.name}/{out.name}"}


def build_map(src, out):
    img = Image.open(src).convert("RGB")
    if img.width * 2 != img.height * 3:
        sys.exit(f"{src}: expected a 3:2 picture, got {img.width}x{img.height}")
    out.parent.mkdir(parents=True, exist_ok=True)
    img.resize(MAP_SIZE, Image.LANCZOS).save(out, quality=92, method=6)
    print(f"ok: {out.relative_to(ROOT.parent)}")


catalog = {}
for kind in [*ROWS, "backgrounds"]:
    catalog[kind] = {}
    for src in sorted((ROOT / kind).iterdir()):
        if src.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}:
            if src.stem in catalog[kind]:
                sys.exit(f"{src}: two images are named {src.stem}")
            if kind == "backgrounds":
                catalog[kind][src.stem] = build_background(src, OUT / kind / f"{src.stem}.webp")
            else:
                is_more = kind in MORE_ROWS and (src.stem[-2:-1] == "_" or src.stem == "badges")
                rows = MORE_ROWS[kind] if is_more else ROWS[kind]
                catalog[kind][src.stem] = build(src, OUT / kind / f"{src.stem}.webp", rows, not is_more and kind != "items")
(OUT / "catalog.js").write_text(
    "// made by assets/build_art.py, do not edit\nexport default " + json.dumps(catalog, indent=2) + "\n"
)
for name in MAPS:
    build_map(ROOT / "maps" / f"{name}.jpg", OUT / "maps" / f"{name}.webp")

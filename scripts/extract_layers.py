"""Split source/windmill-island.png into the layers the web app animates.

Run with:
  uv run --with numpy --with pillow --with opencv-python-headless python scripts/extract_layers.py

Writes to src/assets/:
  island.png   island and tower, sails and fantail painted out, transparent sky
  scene.json   geometry and sky colors the app needs

The clouds are not taken from the picture; the app generates them.
"""

import json
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "source" / "windmill-island.png"
OUT = ROOT / "src" / "assets"
DEBUG = Path(sys.argv[sys.argv.index("--debug") + 1]) if "--debug" in sys.argv else None

# Measured on the source image (pixel coordinates). The first three sails are
# rectangles fitted to the sail pixels over the sky; the fourth crosses the
# tower, so it is the line from its tip toward the hub.
SAIL_POLYGONS = [
    [(314.1, 618.4), (241.6, 472.2), (270.5, 457.9), (342.9, 604.1)],
    [(359.5, 623.3), (336.4, 598.6), (439.4, 502.3), (462.5, 527.1)],
    [(390.1, 781.0), (314.9, 644.8), (344.9, 628.3), (420.1, 764.5)],
    [(225.5, 747.4), (202.3, 719.8), (320.3, 620.7), (343.5, 648.3)],
]
SAIL_MARGIN = 3
HUB_NOSE = (346, 628)
HUB_NOSE_RADIUS = 8
FANTAIL_CENTER = (170, 630)
FANTAIL_RADIUS = 44
SHAFT_KEEP = [(292, 612), (350, 612), (355, 640), (292, 642)]
FANTAIL_SHAFT_KEEP = [(176, 622), (232, 610), (232, 640), (176, 640)]
FANTAIL_STRUT_KEEP = [(195, 628), (236, 650), (236, 667), (193, 642)]
# Tower silhouette (outer edge of its outline), x as a function of y.
TOWER_LEFT = ([590, 612, 650, 680, 720, 760, 800], [222, 226, 228, 230, 232, 235, 236])
TOWER_RIGHT = ([590, 612, 650, 680, 700, 730, 760, 790], [326, 314, 317, 319, 321, 326, 333, 340])
TOWER_ROWS = (590, 860)
ROOF_BOTTOM = 612
# Red/white stripe boundaries down the tower at x=290. Stripes grow taller
# lower down, so copying uses stripe phase, not a fixed pixel offset.
STRIPE_EDGES = [604, 621, 644, 667, 695, 720, 750, 774, 802, 830]
WINDOWS = [(240, 617, 257, 645), (243, 662, 260, 688), (248, 726, 266, 753), (248, 794, 266, 822)]
# The window the lower-left sail crosses is rebuilt from the intact one below it.
WINDOW_REBUILD = ((242, 661, 262, 692), (6, 65))
TOWER_SEED = (290, 760)
ISLAND_SEARCH_BOX = (60, 430, 900, 1200)  # x0, y0, x1, y1


def load():
    im = np.asarray(Image.open(SRC).convert("RGB")).astype(np.float32)
    return im


def fit_sky(im):
    """Fit a smooth cubic surface per channel to the pixels that are plainly sky."""
    h, w, _ = im.shape
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    sky = (b - r > 110) & (b > g + 25) & (b > 150)
    ys, xs = np.nonzero(sky)
    pick = np.random.default_rng(0).choice(len(xs), size=min(60000, len(xs)), replace=False)
    xs, ys = xs[pick], ys[pick]

    def features(x, y):
        x = x / w * 2 - 1
        y = y / h * 2 - 1
        return np.stack([np.ones_like(x), x, y, x * x, x * y, y * y,
                         x ** 3, x * x * y, x * y * y, y ** 3], axis=-1)

    model = np.zeros_like(im)
    gx, gy = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32))
    full = features(gx, gy)
    for _ in range(3):
        a = features(xs.astype(np.float32), ys.astype(np.float32))
        for c in range(3):
            coef, *_ = np.linalg.lstsq(a, im[ys, xs, c], rcond=None)
            model[..., c] = full @ coef
        resid = np.abs(im[ys, xs] - model[ys, xs]).max(axis=1)
        keep = resid < 14
        xs, ys = xs[keep], ys[keep]
    return model


def polygon_mask(shape, poly):
    m = np.zeros(shape[:2], np.uint8)
    cv2.fillPoly(m, [np.array(poly, np.int32)], 255)
    return m


def paint_out_sails(im, sky):
    """Remove the sails and fantail blades so the static layer has none.

    Over the sky the pixels become the sky model, so the island matte drops
    them. Over the tower body each pixel is copied from the same stripe phase
    one period below or above, at the same relative position across the
    tower, which keeps the stripes, their curve and the shading. Under the roof
    eave each row is interpolated between the pixels on either side.
    """
    h, w, _ = im.shape
    region = np.zeros((h, w), np.uint8)
    for poly in SAIL_POLYGONS:
        region |= polygon_mask(im.shape, poly)
    k = 2 * SAIL_MARGIN + 1
    region = cv2.dilate(region, np.ones((k, k), np.uint8))
    cv2.circle(region, FANTAIL_CENTER, FANTAIL_RADIUS, 255, -1)
    for keep in (SHAFT_KEEP, FANTAIL_SHAFT_KEEP, FANTAIL_STRUT_KEEP):
        region &= ~polygon_mask(im.shape, keep)
    cv2.circle(region, HUB_NOSE, HUB_NOSE_RADIUS, 0, -1)
    region = region > 0

    in_window = np.zeros((h, w), bool)
    for x0, y0, x1, y1 in WINDOWS:
        in_window[y0:y1, x0:x1] = True

    def edges(y):
        return np.interp(y, *TOWER_LEFT), np.interp(y, *TOWER_RIGHT)

    out = im.copy()
    xs = np.arange(w)
    top, bottom = TOWER_ROWS
    for y in range(h):
        row = region[y]
        if not row.any():
            continue
        if not (top <= y < bottom):
            out[y, row] = sky[y, row]
            continue
        left, right = edges(y)
        in_tower = (xs >= np.ceil(left)) & (xs <= np.floor(right))
        out[y, row & ~in_tower] = sky[y, row & ~in_tower]
        fill = in_tower & row
        if y < ROOF_BOTTOM:
            known = in_tower & ~row
            if known.any():
                for c in range(3):
                    out[y, fill, c] = np.interp(xs[fill], xs[known], im[y, known, c])
            continue
        phase = np.interp(y, STRIPE_EDGES, np.arange(len(STRIPE_EDGES)))
        for x in xs[fill]:
            u = (x - left) / (right - left)
            for k in (1, -1, 2, -2):
                target = phase + 2 * k
                if not (0 <= target <= len(STRIPE_EDGES) - 1):
                    continue
                ys = int(round(np.interp(target, np.arange(len(STRIPE_EDGES)), STRIPE_EDGES)))
                if not (ROOF_BOTTOM <= ys < bottom):
                    continue
                ls, rs = edges(ys)
                xsrc = int(round(ls + u * (rs - ls)))
                if not region[ys, xsrc] and not in_window[ys, xsrc]:
                    out[y, x] = im[ys, xsrc]
                    break

    (x0, y0, x1, y1), (dx, dy) = WINDOW_REBUILD
    for y in range(y0, y1):
        for x in range(x0, x1):
            if not region[y, x]:
                continue
            src = im[y + dy, x + dx]
            r, g, b = src
            stripe = src.min() > 170 or (r > 90 and r > g + 50 and r > b + 20)
            if not stripe:
                out[y, x] = src
    return out, region.astype(np.uint8) * 255


def fill_small_holes(mask, max_area):
    inv = (~mask).astype(np.uint8)
    n, labels, stats, _ = cv2.connectedComponentsWithStats(inv, connectivity=4)
    out = mask.copy()
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] <= max_area:
            out[labels == i] = True
    return out


def extract_island(im, sky):
    h, w, _ = im.shape
    diff = np.abs(im - sky).max(axis=2)
    x0, y0, x1, y1 = ISLAND_SEARCH_BOX
    cand = np.zeros((h, w), bool)
    cand[y0:y1, x0:x1] = diff[y0:y1, x0:x1] > 26
    n, labels = cv2.connectedComponents(cand.astype(np.uint8), connectivity=8)
    mask = labels == labels[TOWER_SEED[1], TOWER_SEED[0]]
    mask = fill_small_holes(mask, 60)

    core = cv2.erode(mask.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)
    ring = cv2.dilate(mask.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)
    band = ring & ~core

    # Foreground color for edge pixels: spread core colors outward.
    fg = cv2.inpaint(np.clip(im, 0, 255).astype(np.uint8),
                     (~core).astype(np.uint8) * 255, 3, cv2.INPAINT_TELEA).astype(np.float32)
    num = ((im - sky) * (fg - sky)).sum(axis=2)
    den = ((fg - sky) ** 2).sum(axis=2) + 1e-3
    a_band = np.clip(num / den, 0, 1)

    alpha = np.zeros((h, w), np.float32)
    alpha[core] = 1
    alpha[band] = a_band[band]
    rgb = np.where(core[..., None], im, fg)

    ys, xs = np.nonzero(alpha > 0.01)
    bx0, by0, bx1, by1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
    rgba = np.dstack([rgb, alpha * 255])[by0:by1, bx0:bx1]
    return rgba, (int(bx0), int(by0), int(bx1 - bx0), int(by1 - by0))


def main():
    im = load()
    h, w, _ = im.shape
    sky = fit_sky(im)
    clean, sail_mask = paint_out_sails(im, sky)

    island_rgba, island_box = extract_island(clean, sky)
    OUT.mkdir(parents=True, exist_ok=True)
    Image.fromarray(np.clip(island_rgba, 0, 255).astype(np.uint8), "RGBA").save(OUT / "island.png", optimize=True)

    rows = np.linspace(0, h - 1, 9).astype(int)
    stops = [
        {"offset": round(float(r / (h - 1)), 3),
         "color": "#%02x%02x%02x" % tuple(int(v) for v in np.clip(sky[r].mean(axis=0), 0, 255))}
        for r in rows
    ]
    scene = {
        "width": w,
        "height": h,
        "island": dict(zip(["x", "y", "width", "height"], island_box)),
        "skyStops": stops,
    }
    (OUT / "scene.json").write_text(json.dumps(scene, indent=2) + "\n")

    if DEBUG:
        DEBUG.mkdir(parents=True, exist_ok=True)
        Image.fromarray(np.clip(sky, 0, 255).astype(np.uint8)).save(DEBUG / "sky.png")
        Image.fromarray(np.clip(clean, 0, 255).astype(np.uint8)).save(DEBUG / "clean.png")
        Image.fromarray(sail_mask).save(DEBUG / "sail_mask.png")
    print(json.dumps({k: v for k, v in scene.items() if k != "skyStops"}, indent=1))


if __name__ == "__main__":
    main()

"""Cut cloud sprites out of the generated sheets in source/clouds/.

Each sheet is a set of separate clouds painted on a flat blue background.
The cloud's alpha and color are recovered by unblending it from that blue,
so the sprites sit on any sky.

Run with:
  uv run --with numpy --with pillow --with opencv-python-headless python scripts/extract_clouds.py

Writes src/assets/clouds/<sheet>-<n>.png and src/assets/clouds.json.
The sheet's file name says which kind of cloud it holds: <kind>-sheet*.png,
with kind one of cumulus, big, wisp, bank.
"""

import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SHEETS = ROOT / "source" / "clouds"
OUT = ROOT / "src" / "assets" / "clouds"
MANIFEST = ROOT / "src" / "assets" / "clouds.json"
MIN_AREA = {"cumulus": 3000, "big": 3000, "wisp": 600, "bank": 8000}
# Wisps and torn bits within this many pixels of a cloud belong to it.
GROUP_DISTANCE = {"cumulus": 14, "big": 6, "wisp": 22, "bank": 24}
PAD = 4


def fit_background(im):
    """A smooth quadratic surface per channel through the plainly blue pixels."""
    h, w, _ = im.shape
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    blue = (b - r > 100) & (b > g + 25)
    ys, xs = np.nonzero(blue)
    pick = np.random.default_rng(0).choice(len(xs), size=min(80000, len(xs)), replace=False)
    xs, ys = xs[pick].astype(np.float32), ys[pick].astype(np.float32)

    def features(x, y):
        x = x / w * 2 - 1
        y = y / h * 2 - 1
        return np.stack([np.ones_like(x), x, y, x * x, x * y, y * y], axis=-1)

    gx, gy = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32))
    a = features(xs, ys)
    model = np.zeros_like(im)
    for c in range(3):
        coef, *_ = np.linalg.lstsq(a, im[ys.astype(int), xs.astype(int), c], rcond=None)
        model[..., c] = features(gx, gy) @ coef
    return model


def unblend(im, bg):
    """Alpha and color of white cloud painted over the background."""
    span = np.maximum(248 - bg, 1)
    a = ((im - bg) / span)[..., :2].mean(axis=2)
    # Shaded parts of a cloud are blue-gray, not see-through: reach full
    # opacity well before pure white.
    a = np.clip(a / 0.6, 0, 1)
    a = np.clip((a - 0.06) / 0.94, 0, 1)
    # Inside the outline a cloud is solid, so another cloud behind it never
    # shows through; only the outer few pixels stay soft.
    inside = cv2.distanceTransform((a > 0.15).astype(np.uint8), cv2.DIST_L2, 5)
    a = np.maximum(a, np.clip((inside - 2) / 6, 0, 1))
    safe = np.maximum(a, 1e-3)[..., None]
    color = np.clip((im - (1 - a[..., None]) * bg) / safe, 0, 255)
    return a, color


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob("*.png"):
        old.unlink()
    sprites = []
    for sheet in sorted(SHEETS.glob("*-sheet*.png")):
        kind = sheet.name.split("-")[0]
        im = np.asarray(Image.open(sheet).convert("RGB")).astype(np.float32)
        h, w, _ = im.shape
        a, color = unblend(im, fit_background(im))

        k = 2 * GROUP_DISTANCE[kind] + 1
        grouped = cv2.dilate((a > 0.05).astype(np.uint8), np.ones((k, k), np.uint8))
        n, labels, stats, _ = cv2.connectedComponentsWithStats(grouped, connectivity=8)
        found = 0
        for i in sorted(range(1, n), key=lambda i: (stats[i, 1] // 200, stats[i, 0])):
            if stats[i, cv2.CC_STAT_AREA] < MIN_AREA[kind]:
                continue
            ys, xs = np.nonzero((labels == i) & (a > 0.02))
            x0, y0, x1, y1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
            if x0 == 0 or y0 == 0 or x1 == w or y1 == h:
                print(f"  skipped a cloud cut by the edge of {sheet.name}")
                continue
            x0, y0, x1, y1 = max(x0 - PAD, 0), max(y0 - PAD, 0), min(x1 + PAD, w), min(y1 + PAD, h)
            cw, ch = x1 - x0, y1 - y0
            alpha = a[y0:y1, x0:x1] * (labels[y0:y1, x0:x1] == i)
            x, y = x0, y0
            rgba = np.dstack([color[y:y + ch, x:x + cw], alpha * 255]).astype(np.uint8)
            found += 1
            name = f"{sheet.stem.replace('-sheet', '')}-{found}.png"
            Image.fromarray(rgba, "RGBA").save(OUT / name, optimize=True)
            sprites.append({"file": name, "kind": kind, "width": int(cw), "height": int(ch)})
        print(f"{sheet.name}: {found} clouds")
    MANIFEST.write_text(json.dumps(sprites, indent=2) + "\n")


if __name__ == "__main__":
    main()

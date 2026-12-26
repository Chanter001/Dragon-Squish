#!/usr/bin/env python3
"""Stage 5: composite and edge diagnostics; does not approve or publish production art."""
from pathlib import Path
import json
import numpy as np
from PIL import Image, ImageDraw

cloud_path = Path("companion-experiment/companion-cloud-grabcut.full-canvas.png")
vapor_path = Path("companion-vapor-alpha-experiment/vapor-alpha-aware.full-canvas.png")
out = Path("companion-composite-review")
out.mkdir(parents=True, exist_ok=True)

cloud = np.asarray(Image.open(cloud_path).convert("RGBA"), dtype=np.uint16)
vapor = np.asarray(Image.open(vapor_path).convert("RGBA"), dtype=np.uint16)
if cloud.shape != vapor.shape or cloud.shape[:2] != (1254, 1254):
    raise SystemExit(f"Canvas mismatch: cloud={cloud.shape}, vapor={vapor.shape}")

# Vapor is behind the cloud. Standard straight-alpha source-over compositing.
ca = cloud[:, :, 3:4] / 255.0
va = vapor[:, :, 3:4] / 255.0
out_a = ca + va * (1.0 - ca)
numerator = cloud[:, :, :3] * ca + vapor[:, :, :3] * va * (1.0 - ca)
out_rgb = np.divide(numerator, np.maximum(out_a, 1e-8), out=np.zeros_like(numerator), where=out_a > 0)
merged = np.dstack([np.clip(out_rgb, 0, 255), np.clip(out_a * 255, 0, 255)]).astype(np.uint8)
Image.fromarray(merged, "RGBA").save(out / "companion-composite.full-canvas.png")

# Diagnostic crop: show same pixels against checker, white, and charcoal backgrounds.
crop_box = (810, 90, 1010, 265)
crop = Image.fromarray(merged, "RGBA").crop(crop_box).resize((800, 700), Image.Resampling.LANCZOS)
for name, bg in [("checker", None), ("white", (250,250,250)), ("charcoal", (48,48,56))]:
    if bg is None:
        canvas = Image.new("RGB", crop.size, (238,238,238))
        d = ImageDraw.Draw(canvas)
        for y in range(0,700,20):
            for x in range(0,800,20):
                if ((x//20)+(y//20))%2:
                    d.rectangle((x,y,x+19,y+19), fill=(205,205,205))
    else:
        canvas = Image.new("RGB", crop.size, bg)
    canvas.paste(crop, (0,0), crop)
    canvas.save(out / f"composite-on-{name}.jpg", quality=94)

def alpha_stats(arr):
    a = arr[:, :, 3]
    ys, xs = np.nonzero(a > 0)
    return {
        "nonzero_pixels": int(np.count_nonzero(a)),
        "soft_pixels_1_to_254": int(np.count_nonzero((a > 0) & (a < 255))),
        "opaque_pixels": int(np.count_nonzero(a == 255)),
        "bbox": None if len(xs) == 0 else [int(xs.min()), int(ys.min()), int(xs.max()+1), int(ys.max()+1)]
    }

metrics = {
    "canvas": [1254, 1254],
    "composite_order": "vapor behind cloud",
    "cloud": alpha_stats(cloud),
    "vapor": alpha_stats(vapor),
    "composite": alpha_stats(merged),
    "warning": "Diagnostic composite only. It does not repair occluded pixels, remove all edge contamination, or approve the companion for runtime."
}
(out / "metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
print(json.dumps(metrics, indent=2))

# Stage 5 pipeline trigger and reproducibility marker.

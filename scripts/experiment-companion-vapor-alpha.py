#!/usr/bin/env python3
"""Stage 4: alpha-aware manual silhouette prior for the companion vapor trail."""
from pathlib import Path
import json
import cv2
import numpy as np
from PIL import Image, ImageDraw

SOURCE = Path("assets/银白龙姬与云灵伙伴(2).png")
OUT = Path("companion-vapor-alpha-experiment")
OUT.mkdir(parents=True, exist_ok=True)
rgba = np.array(Image.open(SOURCE).convert("RGBA"))
h, w = rgba.shape[:2]
if (w, h) != (1254, 1254):
    raise SystemExit(f"Expected 1254x1254 master, got {w}x{h}")

# A narrow hand-guided silhouette around the visible wisp, deliberately excluding
# the blue cloud and the character's hand. All coordinates refer to the master canvas.
poly = np.array([
    [832, 215], [839, 197], [850, 184], [867, 177], [882, 180],
    [894, 190], [903, 202], [914, 211], [923, 220], [917, 232],
    [904, 239], [887, 242], [870, 238], [854, 232], [840, 225]
], dtype=np.int32)

prior = np.zeros((h, w), np.uint8)
cv2.fillPoly(prior, [poly], 255)
# Preserve original alpha rather than inventing opacity from RGB color classification.
# Slightly feather only the polygon boundary, then multiply with source alpha.
soft_prior = cv2.GaussianBlur(prior, (5, 5), 0.8)
source_alpha = rgba[:, :, 3].astype(np.float32) / 255.0
alpha = np.clip(source_alpha * (soft_prior.astype(np.float32) / 255.0), 0, 1)
# Reject isolated near-transparent noise while retaining genuinely soft vapor.
alpha[alpha < 0.035] = 0
layer = rgba.copy()
layer[:, :, 3] = np.round(alpha * 255).astype(np.uint8)
Image.fromarray(layer, "RGBA").save(OUT / "vapor-alpha-aware.full-canvas.png")
Image.fromarray(layer[:, :, 3], "L").save(OUT / "vapor-alpha-aware-mask.png")

# Checkerboard preview at native crop scale.
x0, y0, x1, y1 = 820, 165, 940, 255
crop = Image.fromarray(layer, "RGBA").crop((x0, y0, x1, y1)).resize((720, 540), Image.Resampling.LANCZOS)
preview = Image.new("RGB", crop.size, (238,238,238))
draw = ImageDraw.Draw(preview)
for yy in range(0,540,18):
    for xx in range(0,720,18):
        if ((xx//18)+(yy//18))%2:
            draw.rectangle((xx,yy,xx+17,yy+17),fill=(205,205,205))
preview.paste(crop,(0,0),crop)
preview.save(OUT / "vapor-alpha-aware-preview.png")

# Show polygon over the source crop for manual boundary review.
ctx = Image.fromarray(rgba, "RGBA").crop((x0,y0,x1,y1)).convert("RGB").resize((720,540),Image.Resampling.LANCZOS)
arr = np.array(ctx).copy()
local = (poly - np.array([x0,y0])) * 6
cv2.polylines(arr,[local.astype(np.int32)],True,(255,35,35),2)
Image.fromarray(arr).save(OUT / "vapor-alpha-aware-context.png")

metrics = {
    "canvas": {"width":w,"height":h},
    "source_alpha_preserved": True,
    "polygon_points": poly.tolist(),
    "nonzero_output_alpha_pixels": int(np.count_nonzero(layer[:,:,3])),
    "warning": "Alpha-aware manual silhouette candidate only. Polygon boundary still requires visual review; not approved for production."
}
(OUT / "metrics.json").write_text(json.dumps(metrics,ensure_ascii=False,indent=2),encoding="utf-8")
print(json.dumps(metrics,ensure_ascii=False,indent=2))

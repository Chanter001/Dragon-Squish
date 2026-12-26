#!/usr/bin/env python3
"""Stage 3: separate the lavender vapor trail from the cloud; diagnostics only."""
from pathlib import Path
import json
import cv2
import numpy as np
from PIL import Image, ImageDraw

SOURCE = Path("assets/银白龙姬与云灵伙伴(2).png")
OUT = Path("companion-vapor-experiment")
OUT.mkdir(parents=True, exist_ok=True)
rgba = np.array(Image.open(SOURCE).convert("RGBA"))
h, w = rgba.shape[:2]
if (w, h) != (1254, 1254):
    raise SystemExit(f"Expected 1254x1254 master, got {w}x{h}")

# The trail is a distinct lavender-grey wisp below-left of the blue cloud.
# Keep the ROI tight so the nearby character hair is not treated as a candidate.
x0, y0, x1, y1 = 820, 170, 925, 260
rgb = rgba[y0:y1, x0:x1, :3].copy()
rh, rw = rgb.shape[:2]
hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)

# Start with probable foreground only in a hand-bounded curved band.
mask = np.full((rh, rw), cv2.GC_BGD, np.uint8)
poly = np.array([[8,48],[20,31],[39,20],[57,18],[75,28],[89,43],
                 [82,58],[67,70],[48,76],[29,70],[15,62]], np.int32)
cv2.fillPoly(mask, [poly], cv2.GC_PR_FGD)

# Lavender-grey pixels provide positive seeds. Saturated blue cloud pixels are excluded.
lavender = cv2.inRange(hsv, np.array([105, 8, 55]), np.array([165, 125, 245]))
blue = cv2.inRange(hsv, np.array([82, 55, 35]), np.array([140, 255, 255]))
mask[(lavender > 0) & (blue == 0) & (mask == cv2.GC_PR_FGD)] = cv2.GC_FGD

# Add definite background border and exclude the upper-right cloud body.
mask[:3, :] = cv2.GC_BGD
mask[-3:, :] = cv2.GC_BGD
mask[:, :3] = cv2.GC_BGD
mask[:, -3:] = cv2.GC_BGD
mask[:12, 55:] = cv2.GC_BGD

bgd = np.zeros((1, 65), np.float64)
fgd = np.zeros((1, 65), np.float64)
cv2.grabCut(rgb, mask, None, bgd, fgd, 10, cv2.GC_INIT_WITH_MASK)
candidate = np.where((mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)

# Preserve the vapor's connected sweep while rejecting isolated noise.
n, labels, stats, _ = cv2.connectedComponentsWithStats(candidate, 8)
parts = [(int(stats[i, cv2.CC_STAT_AREA]), i) for i in range(1, n)]
if not parts:
    raise SystemExit("No vapor candidate detected")
# Keep components above a modest threshold; the wisp may contain translucent gaps.
keep = np.zeros_like(candidate)
for area, idx in parts:
    if area >= 10:
        keep[labels == idx] = 255

# A small blur retains softness; this is a candidate matte, not alpha reconstruction.
alpha_roi = cv2.GaussianBlur(keep, (5, 5), 0.9)
full_alpha = np.zeros((h, w), np.uint8)
full_alpha[y0:y1, x0:x1] = alpha_roi
layer = rgba.copy()
layer[:, :, 3] = np.minimum(layer[:, :, 3], full_alpha)
Image.fromarray(layer, "RGBA").save(OUT / "vapor-trail-candidate.full-canvas.png")
Image.fromarray(full_alpha, "L").save(OUT / "vapor-trail-mask.png")

# Checkerboard preview.
crop = Image.fromarray(layer, "RGBA").crop((x0, y0, x1, y1)).resize((630, 540), Image.Resampling.LANCZOS)
preview = Image.new("RGB", crop.size, (238, 238, 238))
draw = ImageDraw.Draw(preview)
for yy in range(0, 540, 18):
    for xx in range(0, 630, 18):
        if ((xx // 18) + (yy // 18)) % 2:
            draw.rectangle((xx, yy, xx+17, yy+17), fill=(205,205,205))
preview.paste(crop, (0,0), crop)
preview.save(OUT / "vapor-trail-preview.png")

# Context contour for judging leakage into hair/background.
context = Image.fromarray(rgb).resize((630,540), Image.Resampling.LANCZOS)
contours, _ = cv2.findContours(keep, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
arr = np.array(context).copy()
for c in contours:
    cv2.polylines(arr, [(c*6).astype(np.int32)], True, (255,35,35), 2)
Image.fromarray(arr).save(OUT / "vapor-trail-context.png")

metrics = {
    "canvas": {"width": w, "height": h},
    "roi": {"x": x0, "y": y0, "width": rw, "height": rh},
    "selected_pixels": int(np.count_nonzero(full_alpha)),
    "components_kept": sum(1 for area, _ in parts if area >= 10),
    "method": "Tight-ROI GrabCut with lavender-grey foreground seeds and curved prior",
    "warning": "Experimental vapor candidate. Original alpha and hidden pixels are not reconstructed; inspect edge leakage before any use."
}
(OUT / "metrics.json").write_text(json.dumps(metrics, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps(metrics, ensure_ascii=False, indent=2))

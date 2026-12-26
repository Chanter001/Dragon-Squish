#!/usr/bin/env python3
"""Experimental companion-cloud isolation. Outputs are diagnostics, never production assets."""
from pathlib import Path
import json
import cv2
import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(".")
SOURCE = ROOT / "assets" / "银白龙姬与云灵伙伴(2).png"
OUT = Path("companion-experiment")
OUT.mkdir(parents=True, exist_ok=True)

image = Image.open(SOURCE).convert("RGBA")
rgba = np.array(image)
h, w = rgba.shape[:2]
if (w, h) != (1254, 1254):
    raise SystemExit(f"Unexpected master dimensions: {w}x{h}; expected 1254x1254")

# Fixed, documented search window based on the approved master portrait.
x0, y0, x1, y1 = 815, 95, 1005, 255
roi = rgba[y0:y1, x0:x1, :3]
hsv = cv2.cvtColor(roi, cv2.COLOR_RGB2HSV)

# Select saturated blue/cyan pixels; keep this as a candidate mask only.
blue = cv2.inRange(hsv, np.array([82, 45, 35]), np.array([132, 255, 255]))
# Include connected blue details while rejecting isolated specks.
num, labels, stats, _ = cv2.connectedComponentsWithStats((blue > 0).astype(np.uint8), 8)
if num <= 1:
    raise SystemExit("No blue companion component detected in the configured ROI")
candidates = []
for idx in range(1, num):
    area = int(stats[idx, cv2.CC_STAT_AREA])
    if area >= 12:
        candidates.append((area, idx))
if not candidates:
    raise SystemExit("No sufficiently large blue component found")
# Keep nearby blue components in the ROI; preserve detached details only when substantial.
keep = np.zeros(blue.shape, dtype=np.uint8)
for area, idx in candidates:
    keep[labels == idx] = 255

# Gentle close/open removes pinholes without pretending to reconstruct occluded pixels.
kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
keep = cv2.morphologyEx(keep, cv2.MORPH_CLOSE, kernel)
keep = cv2.morphologyEx(keep, cv2.MORPH_OPEN, kernel)
# Small feather for inspection; not a final hair/edge matte.
alpha_roi = cv2.GaussianBlur(keep, (3, 3), 0.55)
full_alpha = np.zeros((h, w), dtype=np.uint8)
full_alpha[y0:y1, x0:x1] = alpha_roi

cutout = rgba.copy()
cutout[:, :, 3] = np.minimum(cutout[:, :, 3], full_alpha)
Image.fromarray(cutout, "RGBA").save(OUT / "companion-candidate.full-canvas.png")
Image.fromarray(full_alpha, "L").save(OUT / "candidate-mask.png")

# Checkerboard preview of the isolated candidate.
crop = Image.fromarray(cutout, "RGBA").crop((x0, y0, x1, y1))
scale = 3
crop = crop.resize((crop.width * scale, crop.height * scale), Image.Resampling.NEAREST)
checker = Image.new("RGB", crop.size, (238, 238, 238))
draw = ImageDraw.Draw(checker)
tile = 18
for yy in range(0, checker.height, tile):
    for xx in range(0, checker.width, tile):
        if ((xx // tile) + (yy // tile)) % 2:
            draw.rectangle((xx, yy, xx + tile - 1, yy + tile - 1), fill=(205, 205, 205))
checker.paste(crop, (0, 0), crop)
checker.save(OUT / "companion-candidate-preview.png")

# Source crop with candidate contour, so the selected region can be judged in context.
context = Image.fromarray(rgba, "RGBA").crop((x0, y0, x1, y1)).convert("RGB").resize((570, 480))
contour, _ = cv2.findContours(keep, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
contour_img = np.array(context).copy()
for c in contour:
    c = (c * 3).astype(np.int32)
    cv2.polylines(contour_img, [c], True, (255, 40, 40), 2)
Image.fromarray(contour_img).save(OUT / "selection-context.png")

metrics = {
    "source": str(SOURCE),
    "canvas": {"width": w, "height": h},
    "search_roi": {"x": x0, "y": y0, "width": x1-x0, "height": y1-y0},
    "selected_pixels": int(np.count_nonzero(full_alpha)),
    "candidate_components": len(candidates),
    "largest_component_area": max(area for area, _ in candidates),
    "warning": "Experimental blue-pixel selection only. No occluded hair/vapor reconstruction; not approved for runtime or rigging."
}
(OUT / "metrics.json").write_text(json.dumps(metrics, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps(metrics, ensure_ascii=False, indent=2))

#!/usr/bin/env python3
"""Stage-2 experiment: preserve the pale cloud body with GrabCut; diagnostics only."""
from pathlib import Path
import json
import shutil
import cv2
import numpy as np
from PIL import Image, ImageDraw

SOURCE = Path("assets/银白龙姬与云灵伙伴(2).png")
OUT = Path("companion-experiment")
OUT.mkdir(parents=True, exist_ok=True)
rgba = np.array(Image.open(SOURCE).convert("RGBA"))
h, w = rgba.shape[:2]
if (w, h) != (1254, 1254):
    raise SystemExit(f"Expected 1254x1254 master, got {w}x{h}")

# Keep a byte-for-byte reference copy beside diagnostics so layer candidates
# can be reviewed against the approved master without changing runtime assets.
shutil.copy2(SOURCE, OUT / "approved-master-reference.png")

# ROI includes the cloud and the start of its vapor trail. Coordinates are master-canvas pixels.
x0, y0, x1, y1 = 815, 95, 1005, 255
rgb = rgba[y0:y1, x0:x1, :3].copy()
rh, rw = rgb.shape[:2]

# The cloud body occupies this inner rectangle. GrabCut classifies pale interior pixels
# from context rather than requiring every foreground pixel to be saturated blue.
mask = np.full((rh, rw), cv2.GC_BGD, np.uint8)
# Probable foreground region around the cloud silhouette.
cv2.ellipse(mask, (105, 75), (82, 68), 0, 0, 360, cv2.GC_PR_FGD, -1)
# Strong blue outline/eyes are definite foreground seeds.
hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)
blue = cv2.inRange(hsv, np.array([88, 65, 45]), np.array([138, 255, 255]))
mask[blue > 0] = cv2.GC_FGD
# Pixels well outside the expected cloud are definite background.
mask[:8, :] = cv2.GC_BGD
mask[:, :15] = cv2.GC_BGD
mask[:, 180:] = cv2.GC_BGD
mask[145:, :] = cv2.GC_BGD

bgd = np.zeros((1, 65), np.float64)
fgd = np.zeros((1, 65), np.float64)
cv2.grabCut(rgb, mask, None, bgd, fgd, 8, cv2.GC_INIT_WITH_MASK)
cloud_mask = np.where((mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)

# Retain only the main cloud-shaped component, avoiding unrelated hair/vapor fragments.
n, labels, stats, _ = cv2.connectedComponentsWithStats(cloud_mask, 8)
components = [(int(stats[i, cv2.CC_STAT_AREA]), i) for i in range(1, n)]
if not components:
    raise SystemExit("GrabCut found no cloud foreground")
_, largest = max(components)
cloud_mask = np.where(labels == largest, 255, 0).astype(np.uint8)
# Remove tiny holes but do not aggressively smooth the silhouette.
kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
cloud_mask = cv2.morphologyEx(cloud_mask, cv2.MORPH_CLOSE, kernel)
alpha_roi = cv2.GaussianBlur(cloud_mask, (3, 3), 0.45)

full_alpha = np.zeros((h, w), np.uint8)
full_alpha[y0:y1, x0:x1] = alpha_roi
cutout = rgba.copy()
cutout[:, :, 3] = np.minimum(cutout[:, :, 3], full_alpha)
Image.fromarray(cutout, "RGBA").save(OUT / "companion-cloud-grabcut.full-canvas.png")
Image.fromarray(full_alpha, "L").save(OUT / "cloud-grabcut-mask.png")

# Isolated crop on checkerboard.
crop = Image.fromarray(cutout, "RGBA").crop((x0, y0, x1, y1)).resize((570, 480), Image.Resampling.LANCZOS)
preview = Image.new("RGB", crop.size, (238, 238, 238))
draw = ImageDraw.Draw(preview)
for yy in range(0, 480, 18):
    for xx in range(0, 570, 18):
        if ((xx // 18) + (yy // 18)) % 2:
            draw.rectangle((xx, yy, xx + 17, yy + 17), fill=(205, 205, 205))
preview.paste(crop, (0, 0), crop)
preview.save(OUT / "cloud-grabcut-preview.png")

# Context view with segmentation contour.
context = Image.fromarray(rgb).resize((570, 480), Image.Resampling.LANCZOS)
contours, _ = cv2.findContours(cloud_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
arr = np.array(context).copy()
for c in contours:
    cv2.polylines(arr, [(c * 3).astype(np.int32)], True, (255, 35, 35), 2)
Image.fromarray(arr).save(OUT / "cloud-grabcut-context.png")

metrics = {
    "source": str(SOURCE),
    "canvas": {"width": w, "height": h},
    "roi": {"x": x0, "y": y0, "width": rw, "height": rh},
    "selected_pixels": int(np.count_nonzero(full_alpha)),
    "largest_component_pixels": int(stats[largest, cv2.CC_STAT_AREA]),
    "method": "GrabCut with blue definite-foreground seeds and cloud-shaped probable-foreground prior",
    "warning": "Cloud-body candidate only. Vapor trail is deliberately not included; no hidden pixels reconstructed. Not approved for runtime."
}
(OUT / "metrics.json").write_text(json.dumps(metrics, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps(metrics, ensure_ascii=False, indent=2))

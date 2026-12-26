#!/usr/bin/env python3
"""Stage 9: remove detached low-alpha fragments from the cloud-only sprite."""
from pathlib import Path
import json
import cv2
import numpy as np
from PIL import Image, ImageDraw

SRC = Path("companion-cloud-only-review/companion-cloud-only.full-canvas.png")
OUT = Path("companion-cloud-refined-review")
OUT.mkdir(parents=True, exist_ok=True)
img = Image.open(SRC).convert("RGBA")
rgba = np.asarray(img).copy()
alpha = rgba[:, :, 3]

# At alpha >= 48 the reviewed cloud body forms one connected component.
# Keep that component, then expand by a tiny radius to preserve antialiased edges.
binary = (alpha >= 48).astype(np.uint8)
count, labels, stats, _ = cv2.connectedComponentsWithStats(binary, 8)
if count <= 1:
    raise SystemExit("No cloud component found")
largest = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
core = (labels == largest).astype(np.uint8)
kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
allowed = cv2.dilate(core, kernel, iterations=1)
refined_alpha = np.where(allowed > 0, alpha, 0).astype(np.uint8)
rgba[:, :, 3] = refined_alpha
refined = Image.fromarray(rgba, "RGBA")
refined.save(OUT / "companion-cloud-refined.full-canvas.png")
Image.fromarray(refined_alpha, "L").save(OUT / "companion-cloud-refined-mask.png")

box = (810, 95, 1005, 260)
crop = refined.crop(box).resize((780, 660), Image.Resampling.LANCZOS)
def checker(size):
    bg = Image.new("RGB", size, (238, 238, 238))
    d = ImageDraw.Draw(bg)
    for y in range(0, size[1], 20):
        for x in range(0, size[0], 20):
            if ((x // 20) + (y // 20)) % 2:
                d.rectangle((x, y, x + 19, y + 19), fill=(205, 205, 205))
    return bg
for name, color in [("checker", None), ("white", (255,255,255)), ("charcoal", (42,46,56))]:
    bg = checker(crop.size) if color is None else Image.new("RGB", crop.size, color)
    bg.paste(crop, (0,0), crop)
    bg.save(OUT / f"refined-on-{name}.jpg", quality=96)

poses = [(-8,0),(0,-5),(8,0),(0,5)]
sheet = Image.new("RGB", (1240,1056), (238,238,238))
for i,(dx,dy) in enumerate(poses):
    moved = Image.new("RGBA", refined.size, (0,0,0,0))
    moved.alpha_composite(refined, (dx,dy))
    frame = moved.crop(box).resize((620,528), Image.Resampling.LANCZOS)
    bg = checker(frame.size); bg.paste(frame,(0,0),frame)
    sheet.paste(bg,((i%2)*620,(i//2)*528))
sheet.save(OUT / "refined-four-pose-motion-proof.jpg", quality=96)

ys,xs = np.nonzero(refined_alpha)
report = {
 "canvas":[1254,1254],
 "component_threshold":48,
 "kept_component_area":int(stats[largest,cv2.CC_STAT_AREA]),
 "dilation_kernel":"7x7 ellipse",
 "alpha_pixels":int(np.count_nonzero(refined_alpha)),
 "detached_fragments_removed":int(np.count_nonzero(alpha)-np.count_nonzero(refined_alpha)),
 "bbox":None if len(xs)==0 else [int(xs.min()),int(ys.min()),int(xs.max()+1),int(ys.max()+1)],
 "warning":"Diagnostic refined candidate only; inspect backgrounds and motion proof before any production use."
}
(OUT/"metrics.json").write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
print(json.dumps(report,ensure_ascii=False,indent=2))

#!/usr/bin/env python3
"""Stage 8: validate the cloud body alone as the movable companion sprite.

The uncertain vapor trail is deliberately excluded from the alpha channel.
This is a diagnostic candidate, not an automatic production approval.
"""
from pathlib import Path
import json
import numpy as np
from PIL import Image, ImageDraw

SOURCE = Path("assets/银白龙姬与云灵伙伴(2).png")
CLOUD = Path("companion-experiment/companion-cloud-grabcut.full-canvas.png")
OUT = Path("companion-cloud-only-review")
OUT.mkdir(parents=True, exist_ok=True)

source = Image.open(SOURCE).convert("RGBA")
cloud = Image.open(CLOUD).convert("RGBA")
if source.size != (1254, 1254) or cloud.size != source.size:
    raise SystemExit("Expected source and cloud candidate on the 1254x1254 master canvas")

# Keep the cloud extraction exactly as produced by the reviewed GrabCut stage.
cloud.save(OUT / "companion-cloud-only.full-canvas.png")
alpha = np.asarray(cloud.getchannel("A"), dtype=np.uint8)
Image.fromarray(alpha, "L").save(OUT / "companion-cloud-only-mask.png")

box = (810, 95, 1005, 260)
crop = cloud.crop(box).resize((780, 660), Image.Resampling.LANCZOS)

def checker(size):
    bg = Image.new("RGB", size, (238, 238, 238))
    draw = ImageDraw.Draw(bg)
    step = 20
    for y in range(0, size[1], step):
        for x in range(0, size[0], step):
            if ((x // step) + (y // step)) % 2:
                draw.rectangle((x, y, x + step - 1, y + step - 1), fill=(205, 205, 205))
    return bg

for name, color in [("checker", None), ("white", (255, 255, 255)), ("charcoal", (42, 46, 56))]:
    bg = checker(crop.size) if color is None else Image.new("RGB", crop.size, color)
    bg.paste(crop, (0, 0), crop)
    bg.save(OUT / f"cloud-only-on-{name}.jpg", quality=95)

# Four small offsets; only the cloud body moves. The uncertain trail is not baked in.
poses = [(-8, 0), (0, -5), (8, 0), (0, 5)]
sheet = Image.new("RGB", (1240, 1056), (238, 238, 238))
for i, (dx, dy) in enumerate(poses):
    moved = Image.new("RGBA", cloud.size, (0, 0, 0, 0))
    moved.alpha_composite(cloud, (dx, dy))
    frame = moved.crop(box).resize((620, 528), Image.Resampling.LANCZOS)
    bg = checker(frame.size)
    bg.paste(frame, (0, 0), frame)
    sheet.paste(bg, ((i % 2) * 620, (i // 2) * 528))
sheet.save(OUT / "cloud-only-four-pose-motion-proof.jpg", quality=95)

ys, xs = np.nonzero(alpha)
report = {
    "canvas": [1254, 1254],
    "method": "reuse reviewed cloud GrabCut alpha; exclude uncertain vapor trail",
    "alpha_pixels": int(np.count_nonzero(alpha)),
    "soft_alpha_pixels": int(np.count_nonzero((alpha > 0) & (alpha < 255))),
    "bbox": None if len(xs) == 0 else [int(xs.min()), int(ys.min()), int(xs.max() + 1), int(ys.max() + 1)],
    "vapor_trail": "excluded from movable sprite; evaluate separately as a scene decoration",
    "warning": "Diagnostic cloud-only candidate. Inspect three backgrounds and motion proof; not production-approved."
}
(OUT / "metrics.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps(report, ensure_ascii=False, indent=2))

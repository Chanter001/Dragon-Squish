from pathlib import Path
from PIL import Image, ImageDraw
import math

SRC = Path("companion-cloud-upscale-review/cloud-2x-gentle-sharpen.png")
OUT = Path("companion-cloud-motion-display-review")
OUT.mkdir(parents=True, exist_ok=True)
if not SRC.exists():
    raise FileNotFoundError(f"Missing stage 11 candidate: {SRC}")

sprite = Image.open(SRC).convert("RGBA")
# Simulated gentle companion idle/touch response. These are diagnostic poses,
# not final animation timing or a production rig.
poses = [
    ("idle", 0.00, 1.00, 0.0),
    ("rise", -3.0, 1.025, -1.5),
    ("peak", -5.0, 1.04, 0.0),
    ("settle", -2.0, 1.015, 1.2),
    ("idle-return", 0.0, 1.00, 0.0),
]
sizes = [48, 64, 96, 128]
backgrounds = [
    ("light", (246, 246, 246, 255)),
    ("mid", (128, 132, 142, 255)),
    ("dark", (38, 40, 48, 255)),
]

# Each background gets a contact sheet: rows are display sizes, columns are poses.
for bg_name, bg in backgrounds:
    cell_w, cell_h = 150, 154
    sheet = Image.new("RGB", (len(poses) * cell_w, len(sizes) * cell_h), (225, 225, 225))
    draw = ImageDraw.Draw(sheet)
    for row, size in enumerate(sizes):
        for col, (name, dy, scale, angle) in enumerate(poses):
            x, y = col * cell_w, row * cell_h
            draw.text((x + 5, y + 4), f"{name} / {size}px", fill=(15, 15, 15))
            target = max(1, round(size * scale))
            frame = sprite.resize((target, target), Image.Resampling.LANCZOS)
            frame = frame.rotate(angle, resample=Image.Resampling.BICUBIC, expand=True)
            tile = Image.new("RGBA", (cell_w - 10, cell_h - 30), bg)
            px = (tile.width - frame.width) // 2
            py = (tile.height - frame.height) // 2 + round(dy * size / 96)
            tile.alpha_composite(frame, (px, py))
            sheet.paste(tile.convert("RGB"), (x + 5, y + 24))
    sheet.save(OUT / f"{bg_name}-motion-contact-sheet.jpg", quality=94)

# Create a simple five-frame transparent diagnostic strip at 128px display scale.
frames = []
for name, dy, scale, angle in poses:
    target = round(128 * scale)
    frame = sprite.resize((target, target), Image.Resampling.LANCZOS)
    frame = frame.rotate(angle, resample=Image.Resampling.BICUBIC, expand=True)
    canvas = Image.new("RGBA", (160, 160), (0, 0, 0, 0))
    canvas.alpha_composite(frame, ((160-frame.width)//2, (160-frame.height)//2 + round(dy)))
    frames.append(canvas)
strip = Image.new("RGBA", (160 * len(frames), 160), (0, 0, 0, 0))
for i, frame in enumerate(frames):
    strip.alpha_composite(frame, (i * 160, 0))
strip.save(OUT / "five-pose-transparent-strip.png")

print({
    "source": str(SRC),
    "source_size": sprite.size,
    "display_sizes": sizes,
    "pose_count": len(poses),
    "backgrounds": [x[0] for x in backgrounds],
    "note": "Diagnostic transforms only; not a production animation or rig."
})

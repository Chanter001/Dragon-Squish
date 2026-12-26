from pathlib import Path
from PIL import Image, ImageDraw
import math

SRC = Path("companion-cloud-upscale-review/cloud-2x-gentle-sharpen.png")
OUT = Path("companion-cloud-touch-response-review")
OUT.mkdir(parents=True, exist_ok=True)
if not SRC.exists():
    raise FileNotFoundError(f"Missing stage 11 candidate: {SRC}")

sprite = Image.open(SRC).convert("RGBA")
# A short, non-looping touch response followed by a return to idle.
# Each tuple is (label, horizontal scale, vertical scale, vertical offset, rotation).
poses = [
    ("idle", 1.00, 1.00, 0, 0.0),
    ("anticipate", 1.02, 0.98, 1, 0.0),
    ("squish", 1.10, 0.88, 3, 0.0),
    ("rebound", 0.94, 1.08, -4, -0.8),
    ("float", 1.02, 1.02, -3, 0.5),
    ("settle", 1.01, 0.99, -1, 0.2),
    ("idle-return", 1.00, 1.00, 0, 0.0),
]
display_sizes = [48, 64, 96, 128]
backgrounds = [
    ("light", (246, 246, 246, 255)),
    ("mid", (128, 132, 142, 255)),
    ("dark", (38, 40, 48, 255)),
]

for bg_name, bg in backgrounds:
    cell_w, cell_h = 132, 158
    sheet = Image.new("RGB", (len(poses) * cell_w, len(display_sizes) * cell_h), (230, 230, 230))
    draw = ImageDraw.Draw(sheet)
    for row, size in enumerate(display_sizes):
        for col, (label, sx, sy, dy, angle) in enumerate(poses):
            x, y = col * cell_w, row * cell_h
            draw.text((x + 4, y + 4), f"{label} / {size}px", fill=(15, 15, 15))
            w, h = max(1, round(size * sx)), max(1, round(size * sy))
            frame = sprite.resize((w, h), Image.Resampling.LANCZOS)
            frame = frame.rotate(angle, resample=Image.Resampling.BICUBIC, expand=True)
            tile = Image.new("RGBA", (cell_w - 8, cell_h - 30), bg)
            px = (tile.width - frame.width) // 2
            py = (tile.height - frame.height) // 2 + round(dy * size / 96)
            tile.alpha_composite(frame, (px, py))
            sheet.paste(tile.convert("RGB"), (x + 4, y + 24))
    sheet.save(OUT / f"{bg_name}-touch-response-contact-sheet.jpg", quality=94)

# Export transparent pose strip for visual review.
frame_size = 192
frames = []
for label, sx, sy, dy, angle in poses:
    frame = sprite.resize((round(frame_size * sx), round(frame_size * sy)), Image.Resampling.LANCZOS)
    frame = frame.rotate(angle, resample=Image.Resampling.BICUBIC, expand=True)
    canvas = Image.new("RGBA", (frame_size, frame_size), (0, 0, 0, 0))
    canvas.alpha_composite(frame, ((frame_size-frame.width)//2, (frame_size-frame.height)//2 + dy))
    frames.append(canvas)
strip = Image.new("RGBA", (frame_size * len(frames), frame_size), (0, 0, 0, 0))
for i, frame in enumerate(frames):
    strip.alpha_composite(frame, (i * frame_size, 0))
strip.save(OUT / "touch-response-pose-strip.png")

# Contact-sheet metadata and motion guardrails.
print({
    "pose_count": len(poses),
    "display_sizes": display_sizes,
    "backgrounds": [x[0] for x in backgrounds],
    "motion": "brief squash, rebound, settle",
    "note": "Whole-sprite transform mockup only; no bone deformation or production interaction code."
})

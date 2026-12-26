from pathlib import Path
from PIL import Image, ImageDraw
import math

SRC = Path("companion-cloud-upscale-review/cloud-2x-gentle-sharpen.png")
OUT = Path("companion-cloud-loop-review")
OUT.mkdir(parents=True, exist_ok=True)
if not SRC.exists():
    raise FileNotFoundError(f"Missing stage 11 candidate: {SRC}")

sprite = Image.open(SRC).convert("RGBA")
frames = []
count = 20
canvas_size = 192
for i in range(count):
    phase = 2 * math.pi * i / count
    # Gentle, seamless idle bob. Scale stays restrained; no fake bone movement.
    dy = -3.0 * (0.5 - 0.5 * math.cos(phase))
    scale = 1.0 + 0.018 * (0.5 - 0.5 * math.cos(phase))
    angle = 0.7 * math.sin(phase)
    w = max(1, round(sprite.width * scale))
    h = max(1, round(sprite.height * scale))
    frame = sprite.resize((w, h), Image.Resampling.LANCZOS)
    frame = frame.rotate(angle, resample=Image.Resampling.BICUBIC, expand=True)
    canvas = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
    x = (canvas_size - frame.width) // 2
    y = (canvas_size - frame.height) // 2 + round(dy)
    canvas.alpha_composite(frame, (x, y))
    frames.append(canvas)

# Transparent looping GIF for quick review.
frames[0].save(
    OUT / "companion-idle-loop.gif",
    save_all=True,
    append_images=frames[1:],
    duration=90,
    loop=0,
    disposal=2,
    transparency=0,
    optimize=False,
)

# A contact sheet makes frame-to-frame continuity easy to inspect without playback.
cols = 5
rows = (count + cols - 1) // cols
thumb_w = 128
sheet = Image.new("RGBA", (cols * thumb_w, rows * thumb_w), (242, 242, 242, 255))
for i, frame in enumerate(frames):
    thumb = frame.resize((thumb_w, thumb_w), Image.Resampling.LANCZOS)
    sheet.alpha_composite(thumb, ((i % cols) * thumb_w, (i // cols) * thumb_w))
sheet.convert("RGB").save(OUT / "idle-loop-contact-sheet.jpg", quality=94)

# Three background previews at a realistic 96 px display size.
for name, bg in [
    ("light", (246, 246, 246, 255)),
    ("mid", (128, 132, 142, 255)),
    ("dark", (38, 40, 48, 255)),
]:
    panel = Image.new("RGBA", (5 * 112, 4 * 112), bg)
    for i, frame in enumerate(frames):
        thumb = frame.resize((96, 96), Image.Resampling.LANCZOS)
        panel.alpha_composite(thumb, ((i % 5) * 112 + 8, (i // 5) * 112 + 8))
    panel.convert("RGB").save(OUT / f"{name}-loop-preview.jpg", quality=94)

print({
    "frames": count,
    "duration_ms": 90,
    "loop": "seamless idle bob",
    "canvas": [canvas_size, canvas_size],
    "source": str(SRC),
    "note": "Whole-sprite transform preview only; not skeletal animation."
})

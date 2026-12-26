from pathlib import Path
from PIL import Image, ImageDraw
import math

SRC = Path("companion-cloud-upscale-review/cloud-2x-gentle-sharpen.png")
OUT = Path("companion-cloud-combined-motion-review")
OUT.mkdir(parents=True, exist_ok=True)
if not SRC.exists():
    raise FileNotFoundError(f"Missing stage 11 candidate: {SRC}")

sprite = Image.open(SRC).convert("RGBA")
CANVAS = 192
BG = {
    "light": (246, 246, 246, 255),
    "mid": (128, 132, 142, 255),
    "dark": (38, 40, 48, 255),
}

def render(sx=1.0, sy=1.0, dy=0.0, angle=0.0):
    w, h = max(1, round(sprite.width * sx)), max(1, round(sprite.height * sy))
    frame = sprite.resize((w, h), Image.Resampling.LANCZOS)
    frame = frame.rotate(angle, resample=Image.Resampling.BICUBIC, expand=True)
    canvas = Image.new("RGBA", (CANVAS, CANVAS), (0, 0, 0, 0))
    canvas.alpha_composite(frame, ((CANVAS-frame.width)//2, (CANVAS-frame.height)//2 + round(dy)))
    return canvas

def lerp(a, b, t):
    return a + (b-a)*t

# First idle loop returns exactly to its initial transform.
frames = []
for i in range(20):
    phase = 2 * math.pi * i / 20
    bob = -2.0 * (0.5 - 0.5 * math.cos(phase))
    scale = 1.0 + 0.012 * (0.5 - 0.5 * math.cos(phase))
    angle = 0.45 * math.sin(phase)
    frames.append(render(scale, scale, bob, angle))

# Touch keyframes: idle -> anticipate -> squash -> rebound -> float -> settle -> idle.
keys = [
    (1.00, 1.00, 0, 0.0),
    (1.02, 0.98, 1, 0.0),
    (1.10, 0.88, 3, 0.0),
    (0.94, 1.08, -4, -0.8),
    (1.02, 1.02, -3, 0.5),
    (1.01, 0.99, -1, 0.2),
    (1.00, 1.00, 0, 0.0),
]
labels = ["idle", "anticipate", "squish", "rebound", "float", "settle", "idle-return"]
touch_start = len(frames)
for idx in range(len(keys)-1):
    a, b = keys[idx], keys[idx+1]
    for step in range(4):
        t = step / 4
        # Smoothstep avoids abrupt transform jumps at state boundaries.
        t = t*t*(3-2*t)
        values = [lerp(a[j], b[j], t) for j in range(4)]
        frames.append(render(*values))
frames.append(render(*keys[-1]))
touch_end = len(frames)-1

# Resume a small idle bob; the first and last frame remain the same resting pose.
for i in range(1, 13):
    phase = 2 * math.pi * i / 20
    bob = -2.0 * (0.5 - 0.5 * math.cos(phase))
    scale = 1.0 + 0.012 * (0.5 - 0.5 * math.cos(phase))
    angle = 0.45 * math.sin(phase)
    frames.append(render(scale, scale, bob, angle))

frames[0].save(
    OUT / "companion-idle-touch-idle.gif",
    save_all=True,
    append_images=frames[1:],
    duration=70,
    loop=0,
    disposal=2,
    optimize=False,
)

# Contact sheet sampled across the sequence.
sample_indices = sorted(set([0, 4, 8, 12, 16, 19] + list(range(touch_start, touch_end+1, 3)) + [len(frames)-1]))
thumb = 112
cols = 6
rows = math.ceil(len(sample_indices)/cols)
sheet = Image.new("RGB", (cols*thumb, rows*(thumb+22)), (232,232,232))
draw = ImageDraw.Draw(sheet)
for n, idx in enumerate(sample_indices):
    x, y = (n%cols)*thumb, (n//cols)*(thumb+22)
    tile = Image.new("RGBA", (thumb, thumb), BG["dark"])
    tile.alpha_composite(frames[idx].resize((thumb,thumb), Image.Resampling.LANCZOS))
    sheet.paste(tile.convert("RGB"), (x,y+18))
    label = "idle" if idx < touch_start else ("touch" if idx <= touch_end else "return")
    draw.text((x+3,y+2), f"{label} / f{idx}", fill=(10,10,10))
sheet.save(OUT / "combined-motion-contact-sheet.jpg", quality=94)

for name, bg in BG.items():
    panel = Image.new("RGBA", (6*112, 4*112), bg)
    for i, idx in enumerate(sample_indices[:24]):
        panel.alpha_composite(frames[idx].resize((96,96), Image.Resampling.LANCZOS), ((i%6)*112+8, (i//6)*112+8))
    panel.convert("RGB").save(OUT / f"{name}-combined-motion-preview.jpg", quality=94)

print({
    "frames": len(frames),
    "touch_keyframes": labels,
    "touch_frame_range": [touch_start, touch_end],
    "frame_duration_ms": 70,
    "sampled_frames": sample_indices,
    "note": "Combined whole-sprite transition proof only; not production integration or skeletal animation."
})

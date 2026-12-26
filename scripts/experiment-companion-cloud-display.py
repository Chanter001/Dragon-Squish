from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path("companion-cloud-upscale-review")
OUT = Path("companion-cloud-display-review")
OUT.mkdir(parents=True, exist_ok=True)

source_path = Path("companion-cloud-edge-review/companion-cloud-edge-clean.full-canvas.png")
upscaled_path = ROOT / "cloud-2x-gentle-sharpen.png"
if not source_path.exists() or not upscaled_path.exists():
    raise FileNotFoundError("Stage 10 source or Stage 11 2x sharpen candidate is missing")

source = Image.open(source_path).convert("RGBA")
# Use the exact cloud crop used by stage 11.
source = source.crop((810, 95, 1005, 260))
upscaled = Image.open(upscaled_path).convert("RGBA")

sizes = [48, 64, 96, 128]
backgrounds = [
    ("light", (246, 246, 246, 255)),
    ("mid", (128, 132, 142, 255)),
    ("dark", (38, 40, 48, 255)),
]
cell_w, cell_h, label_h, gap = 180, 174, 22, 10
sheet = Image.new("RGB", (len(sizes) * cell_w, len(backgrounds) * (cell_h + label_h + gap)), (224, 224, 224))
draw = ImageDraw.Draw(sheet)

for row, (bg_name, bg_color) in enumerate(backgrounds):
    for col, size in enumerate(sizes):
        x = col * cell_w
        y = row * (cell_h + label_h + gap)
        draw.text((x + 6, y + 4), f"{bg_name} background / {size}px", fill=(20, 20, 20))
        # Two equal-size previews: original-resolution path vs 2x candidate path.
        box_w = box_h = size
        original_render = source.resize((box_w, box_h), Image.Resampling.LANCZOS)
        candidate_render = upscaled.resize((box_w, box_h), Image.Resampling.LANCZOS)
        for offset, img in [(12, original_render), (92, candidate_render)]:
            tile = Image.new("RGBA", (72, 132), bg_color)
            # Center the sprite in a fixed tile to make edge behavior comparable.
            thumb = img.copy()
            thumb.thumbnail((68, 68), Image.Resampling.LANCZOS)
            tile.alpha_composite(thumb, ((72-thumb.width)//2, (72-thumb.height)//2 + 12))
            sheet.paste(tile.convert("RGB"), (x + offset, y + 30))
        draw.text((x + 12, y + 158), "original", fill=(20, 20, 20))
        draw.text((x + 92, y + 158), "2x sharpen", fill=(20, 20, 20))

sheet.save(OUT / "display-size-background-comparison.jpg", quality=94)

# Also emit clean individual comparison panels for easier zoom inspection.
for bg_name, bg_color in backgrounds:
    panel = Image.new("RGBA", (360, 180), (230, 230, 230, 255))
    for idx, (label, img) in enumerate([
        ("original", source.resize((256, 216), Image.Resampling.LANCZOS)),
        ("2x gentle sharpen", upscaled.resize((256, 216), Image.Resampling.LANCZOS)),
    ]):
        x = idx * 180
        tile = Image.new("RGBA", (176, 150), bg_color)
        thumb = img.copy()
        thumb.thumbnail((150, 128), Image.Resampling.LANCZOS)
        tile.alpha_composite(thumb, ((176-thumb.width)//2, (150-thumb.height)//2))
        panel.alpha_composite(tile, (x + 2, 22))
        ImageDraw.Draw(panel).text((x + 8, 4), label, fill=(20, 20, 20, 255))
    panel.convert("RGB").save(OUT / f"{bg_name}-background-detail.jpg", quality=94)

print("Stage 12 display-scale comparison completed.")
print(f"Source crop: {source.size}; 2x candidate: {upscaled.size}; sizes: {sizes}")

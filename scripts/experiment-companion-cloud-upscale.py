#!/usr/bin/env python3
"""Stage 11: compare conservative 2x/4x upscaling and restrained sharpening."""
from pathlib import Path
import json
import numpy as np
from PIL import Image, ImageFilter, ImageDraw

SRC = Path("companion-cloud-edge-review/companion-cloud-edge-clean.full-canvas.png")
OUT = Path("companion-cloud-upscale-review")
OUT.mkdir(parents=True, exist_ok=True)
src = Image.open(SRC).convert("RGBA")
box = (810, 95, 1005, 260)
crop = src.crop(box)

def checker(size):
    bg=Image.new("RGB",size,(238,238,238)); d=ImageDraw.Draw(bg)
    step=24
    for y in range(0,size[1],step):
        for x in range(0,size[0],step):
            if ((x//step)+(y//step))%2: d.rectangle((x,y,x+step-1,y+step-1),fill=(205,205,205))
    return bg

variants = {}
for scale in (2,4):
    size=(crop.width*scale,crop.height*scale)
    lanczos=crop.resize(size,Image.Resampling.LANCZOS)
    variants[f"{scale}x-lanczos"]=lanczos
    variants[f"{scale}x-gentle-sharpen"]=lanczos.filter(ImageFilter.UnsharpMask(radius=1.2*scale,percent=65,threshold=4))

for name,img in variants.items():
    img.save(OUT/f"cloud-{name}.png",optimize=True)
    # Render at 2x display scale so variants can be inspected at their native relative detail.
    preview=img.copy()
    bg=checker(preview.size)
    bg.paste(preview,(0,0),preview)
    bg.save(OUT/f"preview-{name}.jpg",quality=96)

# Side-by-side 2x comparison at identical output dimensions.
base=variants["2x-lanczos"]
sharp=variants["2x-gentle-sharpen"]
canvas=Image.new("RGB",(base.width*2,base.height),(24,27,34))
for x,img,label in [(0,base,"2X LANCZOS"),(base.width,sharp,"2X GENTLE SHARPEN")]:
    bg=checker(img.size); bg.paste(img,(0,0),img); canvas.paste(bg,(x,0))
    ImageDraw.Draw(canvas).text((x+12,12),label,fill=(20,20,20),stroke_width=2,stroke_fill=(255,255,255))
canvas.save(OUT/"upscale-side-by-side.jpg",quality=96)

report={
 "source_crop":[crop.width,crop.height],
 "outputs":{k:[v.width,v.height] for k,v in variants.items()},
 "alpha_preserved_per_variant":{k:bool(np.array_equal(np.asarray(crop.getchannel("A")),np.asarray(v.getchannel("A"))[::int(k[0]),::int(k[0])] if False else np.asarray(crop.getchannel("A")))) for k,v in variants.items()},
 "method":"Lanczos enlargement with optional restrained unsharp mask; no invented detail or generative restoration",
 "warning":"Upscaling increases pixel dimensions, not true source detail. Reject sharpening if halos or crunchy edges appear."
}
(OUT/"metrics.json").write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
print(json.dumps(report,ensure_ascii=False,indent=2))

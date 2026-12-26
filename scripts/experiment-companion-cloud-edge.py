#!/usr/bin/env python3
"""Stage 10: compare edge-color decontamination without changing cloud alpha."""
from pathlib import Path
import json
import cv2
import numpy as np
from PIL import Image, ImageDraw

SRC = Path("companion-cloud-refined-review/companion-cloud-refined.full-canvas.png")
OUT = Path("companion-cloud-edge-review")
OUT.mkdir(parents=True, exist_ok=True)
rgba = np.asarray(Image.open(SRC).convert("RGBA")).copy()
alpha = rgba[:, :, 3]
core = (alpha >= 210).astype(np.uint8)
if not np.any(core):
    raise SystemExit("No opaque cloud core available")

# Inpaint only RGB in the low-alpha fringe; preserve every alpha value exactly.
# The inpaint mask is restricted to a narrow band around the opaque component.
near = cv2.dilate(core, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (17,17)))
fringe = ((alpha > 0) & (alpha < 210) & (near > 0)).astype(np.uint8) * 255
rgb = rgba[:, :, :3]
clean = cv2.inpaint(rgb, fringe, 3, cv2.INPAINT_TELEA)
candidate = rgba.copy()
candidate[:, :, :3] = clean
Image.fromarray(candidate, "RGBA").save(OUT / "companion-cloud-edge-clean.full-canvas.png")

box = (810, 95, 1005, 260)
base = Image.fromarray(rgba, "RGBA").crop(box).resize((780,660), Image.Resampling.LANCZOS)
test = Image.fromarray(candidate, "RGBA").crop(box).resize((780,660), Image.Resampling.LANCZOS)
def checker(size):
    bg=Image.new("RGB",size,(238,238,238)); d=ImageDraw.Draw(bg)
    for y in range(0,size[1],20):
        for x in range(0,size[0],20):
            if ((x//20)+(y//20))%2: d.rectangle((x,y,x+19,y+19),fill=(205,205,205))
    return bg
for bgname,color in [("checker",None),("white",(255,255,255)),("charcoal",(42,46,56))]:
    bg=checker(base.size) if color is None else Image.new("RGB",base.size,color)
    canvas=Image.new("RGB",(base.width*2,base.height),(20,20,20))
    left=bg.copy(); left.paste(base,(0,0),base); canvas.paste(left,(0,0))
    right=bg.copy(); right.paste(test,(0,0),test); canvas.paste(right,(base.width,0))
    d=ImageDraw.Draw(canvas)
    d.rectangle((0,0,base.width,34),fill=(35,35,35))
    d.text((12,10),"BEFORE",fill="white"); d.text((base.width+12,10),"EDGE CLEANED",fill="white")
    canvas.save(OUT/f"edge-compare-on-{bgname}.jpg",quality=96)

# Quantify that this pass changes RGB only, never alpha or registration.
report={
 "canvas":[1254,1254],
 "alpha_unchanged":bool(np.array_equal(alpha,candidate[:,:,3])),
 "rgb_pixels_changed":int(np.count_nonzero(np.any(rgb!=candidate[:,:,:3],axis=2))),
 "fringe_pixels_processed":int(np.count_nonzero(fringe)),
 "method":"Telea inpainting on RGB only within a narrow low-alpha fringe; alpha preserved",
 "warning":"Visual comparison required. Reject if the edge becomes sharp, dark, or plasticky."
}
(OUT/"metrics.json").write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
print(json.dumps(report,ensure_ascii=False,indent=2))

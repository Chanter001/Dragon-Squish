#!/usr/bin/env python3
"""Stage 7: treat the cloud and visible wisp as one registered companion sprite.

This avoids splitting overlapping details into independently moving fragments.
"""
from pathlib import Path
import json
import numpy as np
from PIL import Image, ImageDraw

SOURCE=Path("assets/银白龙姬与云灵伙伴(2).png")
CLOUD_MASK=Path("companion-experiment/cloud-grabcut-mask.png")
VAPOR=Path("companion-vapor-alpha-experiment/vapor-alpha-aware.full-canvas.png")
OUT=Path("companion-unified-review")
OUT.mkdir(parents=True,exist_ok=True)

src=Image.open(SOURCE).convert("RGBA")
cloud=np.asarray(Image.open(CLOUD_MASK).convert("L"),dtype=np.uint8)
vapor=np.asarray(Image.open(VAPOR).convert("RGBA").getchannel("A"),dtype=np.uint8)
if src.size!=(1254,1254) or cloud.shape!=(1254,1254) or vapor.shape!=(1254,1254):
    raise SystemExit("Expected all inputs on the 1254x1254 master canvas")

# A union mask is intentional: cloud and visible vapor are one moving object.
# This avoids the false requirement that overlapping pieces be separated perfectly.
alpha=np.maximum(cloud,vapor)
rgba=np.asarray(src).copy()
rgba[:,:,3]=np.minimum(rgba[:,:,3],alpha)
sprite=Image.fromarray(rgba,"RGBA")
sprite.save(OUT/"companion-unified.full-canvas.png")
Image.fromarray(alpha,"L").save(OUT/"companion-unified-mask.png")

box=(810,105,980,255)
crop=sprite.crop(box).resize((850,750),Image.Resampling.LANCZOS)
def checker(size):
    bg=Image.new("RGB",size,(238,238,238)); d=ImageDraw.Draw(bg)
    for y in range(0,size[1],20):
        for x in range(0,size[0],20):
            if ((x//20)+(y//20))%2: d.rectangle((x,y,x+19,y+19),fill=(205,205,205))
    return bg
for name,bgcolor in [("checker",None),("white",(255,255,255)),("charcoal",(42,46,56))]:
    bg=checker(crop.size) if bgcolor is None else Image.new("RGB",crop.size,bgcolor)
    bg.paste(crop,(0,0),crop)
    bg.save(OUT/f"unified-on-{name}.jpg",quality=95)

# Move the complete sprite as one unit through four offsets.
poses=[(-8,0),(0,-5),(8,0),(0,5)]
sheet=Image.new("RGB",(1320,1200),(238,238,238))
for i,(dx,dy) in enumerate(poses):
    moved=Image.new("RGBA",sprite.size,(0,0,0,0))
    moved.alpha_composite(sprite,(dx,dy))
    frame=moved.crop(box).resize((660,600),Image.Resampling.LANCZOS)
    bg=checker(frame.size); bg.paste(frame,(0,0),frame)
    sheet.paste(bg,((i%2)*660,(i//2)*600))
sheet.save(OUT/"unified-four-pose-motion-proof.jpg",quality=95)

ys,xs=np.nonzero(alpha)
report={
 "canvas":[1254,1254],
 "composition":"cloud and visible vapor combined as one sprite; no independent vapor movement",
 "cloud_mask_pixels":int(np.count_nonzero(cloud)),
 "vapor_mask_pixels":int(np.count_nonzero(vapor)),
 "union_mask_pixels":int(np.count_nonzero(alpha)),
 "bbox":None if len(xs)==0 else [int(xs.min()),int(ys.min()),int(xs.max()+1),int(ys.max()+1)],
 "warning":"Diagnostic unified cutout only. Inspect all three backgrounds and motion proof; not production-approved."
}
(OUT/"metrics.json").write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
print(json.dumps(report,ensure_ascii=False,indent=2))

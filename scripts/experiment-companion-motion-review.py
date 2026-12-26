#!/usr/bin/env python3
"""Stage 6: motion/registration proof for isolated companion candidates (diagnostic only)."""
from pathlib import Path
import json
from PIL import Image, ImageDraw
import numpy as np

cloud_p=Path("companion-experiment/companion-cloud-grabcut.full-canvas.png")
vapor_p=Path("companion-vapor-alpha-experiment/vapor-alpha-aware.full-canvas.png")
out=Path("companion-motion-review"); out.mkdir(parents=True,exist_ok=True)
cloud=Image.open(cloud_p).convert("RGBA")
vapor=Image.open(vapor_p).convert("RGBA")
if cloud.size!=(1254,1254) or vapor.size!=cloud.size:
    raise SystemExit("Expected two 1254x1254 layers")
# Review crop around the companion, enlarged for edge inspection.
box=(815,110,980,260)
frames=[]
for dx,dy in [(-8,0),(0,-5),(8,0),(0,5)]:
    # Move the cloud independently; vapor follows with a smaller offset to mimic a soft tether.
    c=Image.new("RGBA",cloud.size,(0,0,0,0)); c.alpha_composite(cloud,(dx,dy))
    v=Image.new("RGBA",vapor.size,(0,0,0,0)); v.alpha_composite(vapor,(round(dx*.35),round(dy*.35)))
    merged=Image.new("RGBA",cloud.size,(0,0,0,0)); merged.alpha_composite(v); merged.alpha_composite(c)
    crop=merged.crop(box).resize((660,600),Image.Resampling.LANCZOS)
    frames.append(crop)
sheet=Image.new("RGB",(1320,1200),(238,238,238))
for i,frame in enumerate(frames):
    x=(i%2)*660; y=(i//2)*600
    checker=Image.new("RGB",frame.size,(238,238,238)); d=ImageDraw.Draw(checker)
    for yy in range(0,600,20):
        for xx in range(0,660,20):
            if ((xx//20)+(yy//20))%2: d.rectangle((xx,yy,xx+19,yy+19),fill=(205,205,205))
    checker.paste(frame,(0,0),frame)
    sheet.paste(checker,(x,y))
sheet.save(out/"companion-four-pose-motion-proof.jpg",quality=95)
# Quantify non-transparent pixels and candidate bounds per layer.
def stats(im):
    a=np.asarray(im.getchannel("A"))
    ys,xs=np.nonzero(a)
    return {"nonzero_alpha":int(np.count_nonzero(a)),"bbox":None if len(xs)==0 else [int(xs.min()),int(ys.min()),int(xs.max()+1),int(ys.max()+1)]}
report={"canvas":[1254,1254],"poses":[{"cloud_offset":[-8,0],"vapor_offset":[-3,0]},{"cloud_offset":[0,-5],"vapor_offset":[0,-2]},{"cloud_offset":[8,0],"vapor_offset":[3,0]},{"cloud_offset":[0,5],"vapor_offset":[0,2]}],"cloud":stats(cloud),"vapor":stats(vapor),"warning":"Motion proof uses provisional masks. It tests registration only and is not a production approval."}
(out/"metrics.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
print(json.dumps(report,indent=2))

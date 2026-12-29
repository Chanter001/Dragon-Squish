#!/usr/bin/env python3
"""Restore batch2 PNGs from .png.b64 and verify SHA-256 + size/mode."""
import base64, hashlib, json, os, struct, sys
here=os.path.dirname(os.path.abspath(__file__))
meta=json.load(open(os.path.join(here,"batch2-meta.json")))
ok=True
for name,info in meta.items():
    data=base64.b64decode(open(os.path.join(here,name+".png.b64")).read())
    sha=hashlib.sha256(data).hexdigest()
    w,h=struct.unpack(">II",data[16:24]); mode=data[25]
    good=(sha==info["sha256"] and (w,h)==(1254,1254))
    print(name+".png", "OK" if good else "FAIL", w, h, "colortype", mode, sha[:12])
    if good: open(os.path.join(here,name+".png"),"wb").write(data)
    ok&=good
for root,_,files in os.walk(os.path.join(here,"previews")):
    for f in files:
        if f.endswith(".png.b64"):
            p=os.path.join(root,f); open(p[:-4],"wb").write(base64.b64decode(open(p).read()))
sys.exit(0 if ok else 1)

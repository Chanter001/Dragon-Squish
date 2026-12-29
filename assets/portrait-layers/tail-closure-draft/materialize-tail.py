#!/usr/bin/env python3
"""Restore tail PNGs from .png.b64 and verify SHA-256/size/RGBA. Stdlib+Pillow optional."""
import base64, hashlib, json, struct, sys
from pathlib import Path
HERE=Path(__file__).resolve().parent
meta=json.loads((HERE/"tail-meta.json").read_text())
ok=True
for name,v in {**meta["layers"], **meta.get("occlusion_backfill",{})}.items():
    data=base64.b64decode((HERE/f"{name}.png.b64").read_text())
    (HERE/f"{name}.png").write_bytes(data)
    sha=hashlib.sha256(data).hexdigest()
    w,h=struct.unpack(">II",data[16:24]); bitdepth,colortype=data[24],data[25]
    good=(sha==v["sha256"] and (w,h)==(1254,1254) and colortype==6)
    ok&=good; print(name,w,h,"RGBA" if colortype==6 else colortype,"sha",sha[:12],"OK" if good else "FAIL")
print("ALL OK" if ok else "FAILED"); sys.exit(0 if ok else 1)

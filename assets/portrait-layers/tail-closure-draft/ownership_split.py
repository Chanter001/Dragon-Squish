#!/usr/bin/env python3
"""Proven-ownership component split of occlusion backfill (PR #43 draft).

Only components whose owner is proven by exact master pixels + visual
continuity + exclusive adjacency move; everything else stays put with
ownership unresolved. No bone is guessed for fabric/hem pixels: they go
to the static draft pool (provably NOT tail), still labelled unresolved.
- tailbase 16617px sleeve/ruffle fabric + 561px train edge -> static pool
- tailbase 252px dorsal spike tip (touches tail-base only) -> tail-base
- tailbase 1895px dorsal spikes + 264px underside (touch tail-mid only)
  -> tail-mid
- static 2325px tail-tip dorsal edge sliver (338px boundary with
  tail-tip) -> tail-tip
Specks (<=3px) and hem/lace fragments stay in their current pool.
Idempotent: after the split the named components no longer exist in the
source pools, so a re-run moves 0px. Run: python3 ownership_split.py
"""
import base64, hashlib, json
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage
HERE = Path(__file__).resolve().parent
# (source pool, component px, destination) destination None = static pool
MOVES = [("occlusion-backfill-tailbase", 16617, "occlusion-backfill-static"),
         ("occlusion-backfill-tailbase", 561, "occlusion-backfill-static"),
         ("occlusion-backfill-tailbase", 252, "tail-base"),
         ("occlusion-backfill-tailbase", 1895, "tail-mid"),
         ("occlusion-backfill-tailbase", 264, "tail-mid"),
         ("occlusion-backfill-static", 2325, "tail-tip")]
def load(n): return np.array(Image.open(HERE/f"{n}.png").convert("RGBA"))
def save(n, a):
    p = HERE/f"{n}.png"; Image.fromarray(a, "RGBA").save(p)
    d = p.read_bytes(); (HERE/f"{n}.png.b64").write_text(base64.b64encode(d).decode())
    return hashlib.sha256(d).hexdigest(), len(d)
imgs = {n: load(n) for n in ["tail-base","tail-mid","tail-tip",
        "occlusion-backfill-tailbase","occlusion-backfill-static"]}
moved = 0
for src, size, dst in MOVES:
    m = imgs[src][:, :, 3] > 10
    lab, n = ndimage.label(m, np.ones((3, 3)))
    hit = [i for i in range(1, n+1) if int((lab == i).sum()) == size]
    if not hit:
        print(f"{src} {size}px -> {dst}: not present (already split)"); continue
    cm = lab == hit[0]
    assert not (cm & (imgs[dst][:, :, 3] > 10)).any(), f"overlap {src}->{dst}"
    imgs[dst][cm] = imgs[src][cm]; imgs[src][cm] = 0; moved += size
    print(f"{src} {size}px -> {dst}")
meta = json.loads((HERE/"tail-meta.json").read_text())
for n, a in imgs.items():
    sha, nbytes = save(n, a); px = int((a[:, :, 3] > 10).sum())
    tgt = meta["layers"].get(n) or meta["occlusion_backfill"][n]
    tgt.update(visible_px=px, sha256=sha, bytes=nbytes)
    if n in meta["layers"]:
        ys, xs = np.where(a[:, :, 3] > 10)
        tgt["alpha_bbox"] = [int(xs.min()), int(ys.min()), int(xs.max())+1, int(ys.max())+1]
    print(n, px, sha[:12])
if moved:
    meta["ownership_split"] = {
        "method": "exact master px; visual continuity + exclusive adjacency; "
        "fabric/hem bone NOT guessed, static draft pool, unresolved",
        "moved_px": moved,
        "to_static_not_tail": 16617+561, "to_tail_base": 252,
        "to_tail_mid": 1895+264, "to_tail_tip": 2325}
(HERE/"tail-meta.json").write_text(json.dumps(meta, indent=1, ensure_ascii=False)+"\n")
print("moved", moved)

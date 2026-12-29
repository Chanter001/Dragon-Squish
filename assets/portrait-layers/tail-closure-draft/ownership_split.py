#!/usr/bin/env python3
"""Candidate-only ownership-split analysis (task 94626, PR #43 draft).

HYPOTHETICAL / UNAPPROVED. This script NEVER writes canonical draft
layers or tail-meta.json. It reads the canonical *.png.b64 files,
applies the proven-ownership component moves in memory, and writes
only into candidate-review-94625/:
  candidate-<layer>.png.b64, ownership-map.png.b64,
  component-crops.png.b64, candidate-manifest-94626.json
Canonical SHA-256 of the six canonical files is checked before and
after generation and must be identical, or the script fails.

Analysis (exact master pixels + exclusive adjacency, from 94625):
- tailbase 16617px sleeve/ruffle fabric + 561px train edge -> static pool
- tailbase 252px dorsal spike tip -> tail-base candidate
- tailbase 1895px dorsal spikes + 264px underside -> tail-mid candidate
- static 2325px tail-tip dorsal edge sliver -> tail-tip candidate
Fabric/hem bone ownership is NOT guessed: unresolved.
Run: python3 ownership_split.py
"""
import base64, hashlib, io, json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

HERE = Path(__file__).resolve().parent
OUT = HERE / "candidate-review-94625"
CANONICAL = ["tail-base.png.b64", "tail-mid.png.b64", "tail-tip.png.b64",
             "occlusion-backfill-tailbase.png.b64",
             "occlusion-backfill-static.png.b64", "tail-meta.json"]
LAYERS = ["tail-base", "tail-mid", "tail-tip",
          "occlusion-backfill-tailbase", "occlusion-backfill-static"]
MOVES = [("occlusion-backfill-tailbase", 16617, "occlusion-backfill-static"),
         ("occlusion-backfill-tailbase", 561, "occlusion-backfill-static"),
         ("occlusion-backfill-tailbase", 252, "tail-base"),
         ("occlusion-backfill-tailbase", 1895, "tail-mid"),
         ("occlusion-backfill-tailbase", 264, "tail-mid"),
         ("occlusion-backfill-static", 2325, "tail-tip")]


def canonical_hashes():
    return {f: hashlib.sha256((HERE / f).read_bytes()).hexdigest()
            for f in CANONICAL}


def load(n):
    raw = base64.b64decode((HERE / f"{n}.png.b64").read_text())
    return np.array(Image.open(io.BytesIO(raw)).convert("RGBA"))


def save_b64(name, arr):
    buf = io.BytesIO()
    Image.fromarray(arr, "RGBA").save(buf, format="PNG")
    data = buf.getvalue()
    (OUT / f"{name}.png.b64").write_text(base64.b64encode(data).decode())
    return hashlib.sha256(data).hexdigest(), len(data)


def main():
    OUT.mkdir(exist_ok=True)
    before = canonical_hashes()
    imgs = {n: load(n) for n in LAYERS}
    moved, records = 0, []
    for src, size, dst in MOVES:
        m = imgs[src][:, :, 3] > 10
        lab, n = ndimage.label(m, np.ones((3, 3)))
        hit = [i for i in range(1, n + 1) if int((lab == i).sum()) == size]
        if not hit:
            records.append({"src": src, "px": size, "dst_candidate": dst,
                            "status": "not present in canonical"})
            print(f"{src} {size}px -> {dst}: not present")
            continue
        cm = lab == hit[0]
        assert not (cm & (imgs[dst][:, :, 3] > 10)).any(), f"overlap {src}->{dst}"
        ys, xs = np.where(cm)
        records.append({"src": src, "px": size, "dst_candidate": dst,
                        "bbox": [int(xs.min()), int(ys.min()),
                                 int(xs.max()) + 1, int(ys.max()) + 1],
                        "status": "hypothetical/unapproved"})
        imgs[dst][cm] = imgs[src][cm]
        imgs[src][cm] = 0
        moved += size
        print(f"{src} {size}px -> candidate {dst}")
    manifest = {"task": "94626", "status": "hypothetical/unapproved",
                "canonical_sha256": before, "moves": records,
                "moved_px": moved, "candidate_layers": {}}
    for n, a in imgs.items():
        sha, nbytes = save_b64(f"candidate-{n}", a)
        manifest["candidate_layers"][n] = {
            "visible_px": int((a[:, :, 3] > 10).sum()),
            "sha256": sha, "bytes": nbytes}
        print("candidate", n, manifest["candidate_layers"][n]["visible_px"], sha[:12])
    # ownership map: one colour per candidate layer over checkerboard
    colours = [(255, 80, 80), (80, 200, 80), (80, 120, 255),
               (255, 190, 60), (200, 80, 255)]
    h, w = imgs[LAYERS[0]].shape[:2]
    canvas = np.zeros((h, w, 4), np.uint8)
    canvas[:, :, :3] = 40
    canvas[:, :, 3] = 255
    for (n, c) in zip(LAYERS, colours):
        m = imgs[n][:, :, 3] > 10
        canvas[m, :3] = c
    save_b64("ownership-map-94626", canvas)
    # component crops: tight crop per moved component, labelled
    crops = []
    orig = {n: load(n) for n in LAYERS}
    for r in records:
        if "bbox" not in r:
            continue
        x0, y0, x1, y1 = r["bbox"]
        pad = 12
        x0, y0 = max(0, x0 - pad), max(0, y0 - pad)
        crop = orig[r["src"]][y0:y1 + pad, x0:x1 + pad].copy()
        crops.append((f"{r['src']} {r['px']}px -> {r['dst_candidate']} (hypothetical)", crop))
    if crops:
        cw = max(c.shape[1] for _, c in crops)
        ch = sum(c.shape[0] + 22 for _, c in crops)
        sheet = Image.new("RGBA", (cw, ch), (40, 40, 40, 255))
        d = ImageDraw.Draw(sheet)
        y = 0
        for label, c in crops:
            d.text((4, y + 4), label, fill=(255, 255, 255, 255))
            sheet.paste(Image.fromarray(c, "RGBA"), (0, y + 22), Image.fromarray(c, "RGBA"))
            y += c.shape[0] + 22
        save_b64("component-crops-94626", np.array(sheet))
    (OUT / "candidate-manifest-94626.json").write_text(
        json.dumps(manifest, indent=1, ensure_ascii=False) + "\n")
    after = canonical_hashes()
    assert before == after, "canonical files changed during candidate generation!"
    print("canonical SHA-256 unchanged: OK")
    print("moved", moved)


if __name__ == "__main__":
    main()

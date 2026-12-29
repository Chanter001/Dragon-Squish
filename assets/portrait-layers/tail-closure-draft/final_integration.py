#!/usr/bin/env python3
"""Final visual integration pass for tail-closure draft (PR #43, draft-only).

Fixes, without touching production manifest/runtime/rewards/master:
1. Straight rectangular segment-cut edges: distal ends of the top segment at
   each joint (tail-base at joint1, tail-mid at joint2) and proximal underlap
   ends (tail-mid, tail-tip) get a curved, alpha-feathered tongue in
   centerline (s,u) coordinates: edges end earlier than the center and alpha
   ramps over ~60px, so bending shows a blended overlap, not a polygon cut.
   Applied as alpha=min(alpha,255*factor): idempotent, geometry only shrinks
   inside the existing joint overlap (connectivity preserved, verified by
   tail_harness.py 12-pose + negative control).
2. Mirror-fold texture repetition: inferred px are re-cloned blending two
   source-derived mappings (fold into arc [260,500] and a u-mirrored fold
   into [300,540]) with a smooth low-frequency weight, breaking the obvious
   periodic repetition. Texture remains source-derived from the approved
   master; geometry/anatomy remains inferred, not source-authentic.
3. Black triangular gap beside the skirt: root cause was NOT z-order or
   transform. The closure contamination removal deleted 24,889 master px
   (skirt/train fabric + occluded proximal tail) that no other layer owned,
   so the gap existed even at rest. Those exact master pixels are restored
   as two draft occlusion-backfill layers (ownership unresolved, needs art
   decision): x>=600 moves with tail-base (proximal tail/train beside
   skirt), x<600 static (skirt fabric at tip emergence). Rest composite
   coverage returns to 100% of master alpha.

Run: python3 final_integration.py --layers ../batch7-draft --tail-dir . \
       --master ../../../../assets/银白龙姬与云灵伙伴(2).png
Requires Pillow + numpy.
"""
import argparse, base64, hashlib, json
from pathlib import Path
from PIL import Image, ImageFilter
import numpy as np
from texture_repair import dense_centerline, su_of, point_at, fold, bilinear, dist_to

HERE = Path(__file__).resolve().parent
SEGMENTS = ["tail-base", "tail-mid", "tail-tip"]
# (proximal s start, distal s end) per segment from closure geometry;
# joint1 s=265.4, joint2 s=717.7 along centerline
TAPER = {  # name: (proximal_ramp_from, distal_tongue_end)
    "tail-base": (None, 265.4),
    "tail-mid": (170.2, 827.0),
    "tail-tip": (607.3, None),
}
RAMP = 35.0      # alpha feather length along s (px)
CURVE = 40.0     # edges of tongue end this much earlier than center (px)


def smoothstep(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--layers", default=str(HERE.parent / "batch7-draft"))
    ap.add_argument("--tail-dir", default=str(HERE))
    ap.add_argument("--master", default=str(HERE.parents[2] / "assets/银白龙姬与云灵伙伴(2).png"))
    a = ap.parse_args()
    layers, tail = Path(a.layers), Path(a.tail_dir)
    meta = json.loads((tail / "tail-meta.json").read_text())
    pts, s_arc, norm = dense_centerline(np.array(meta["centerline"], float))

    orig, closure, clean, inferred = {}, {}, {}, {}
    for n in SEGMENTS:
        orig[n] = np.array(Image.open(layers / f"{n}.png").convert("RGBA"))
        closure[n] = np.array(Image.open(tail / f"{n}.png").convert("RGBA"))
        ma, mb = orig[n][:, :, 3] > 10, closure[n][:, :, 3] > 10
        same = np.abs(orig[n][:, :, :3].astype(int)
                      - closure[n][:, :, :3].astype(int)).max(2) <= 2
        clean[n] = ma & mb & same
        inferred[n] = mb & ~clean[n]

    # --- 3. occlusion backfill from exact master pixels (before taper) ---
    master = np.array(Image.open(a.master).convert("RGBA"))
    b7meta = json.loads((layers / "batch7-meta.json").read_text())
    union = np.zeros((1254, 1254), bool)
    for k in b7meta:
        p = (tail / f"{k}.png") if k in SEGMENTS else (layers / f"{k}.png")
        union |= np.array(Image.open(p).convert("RGBA"))[:, :, 3] > 10
    for bf in ["occlusion-backfill-tailbase", "occlusion-backfill-static"]:
        p = tail / f"{bf}.png"
        if p.exists():
            union |= np.array(Image.open(p).convert("RGBA"))[:, :, 3] > 10
    missing = (master[:, :, 3] > 10) & ~union
    print(f"master px owned by no layer (black-gap root cause): {int(missing.sum())}")
    backfills = {}
    for bf, xmask in [("occlusion-backfill-tailbase", np.arange(1254)[None, :] >= 600),
                      ("occlusion-backfill-static", np.arange(1254)[None, :] < 600)]:
        m = missing & xmask
        img = np.zeros((1254, 1254, 4), np.uint8)
        img[m] = master[m]
        p = tail / f"{bf}.png"
        if p.exists():  # idempotent: keep previously restored px too
            old = np.array(Image.open(p).convert("RGBA"))
            keep = old[:, :, 3] > 10
            img[keep] = old[keep]
            m = m | keep
        Image.fromarray(img, "RGBA").save(p)
        data = p.read_bytes()
        (tail / f"{bf}.png.b64").write_text(base64.b64encode(data).decode())
        backfills[bf] = {"file": f"{bf}.png", "visible_px": int(m.sum()),
                         "sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data),
                         "source": "exact approved-master pixels deleted by closure "
                                   "contamination removal, owned by no layer",
                         "ownership": "unresolved/needs-art-decision (skirt/train vs "
                                      "proximal tail); draft only, not a bone layer",
                         "transform": "tail-base" if "tailbase" in bf else "static"}
        print(f"{bf}: {int(m.sum())} px restored sha {backfills[bf]['sha256'][:12]}")

    # --- source texture (clean original px only) ---
    src = np.zeros((1254, 1254, 3), np.float32)
    src_valid = np.zeros((1254, 1254), bool)
    for n in SEGMENTS:
        src[clean[n]] = closure[n][clean[n], :3]
        src_valid[clean[n]] = True
    src_valid &= src.mean(2) >= 115
    src_valid_img = src_valid.astype(np.float32)

    def clone(ss, uu, lo, hi, flip_u):
        s_src = fold(ss, lo, hi)
        color = np.zeros((len(ss), 3), np.float32)
        done = np.zeros(len(ss), bool)
        for ds in [0, 24, -24, 48, -48, 80, -80, 120, -120, 170, -170]:
            for us in [1.0, 0.85, 0.7, 0.5, 0.3, 0.0]:
                if done.all():
                    break
                cand = fold(s_src + ds, lo, hi)
                px, py = point_at(cand, uu * us * (-1 if flip_u else 1), pts, s_arc, norm)
                valid = bilinear(src_valid_img[:, :, None], px, py)[:, 0] > 0.98
                take = valid & ~done
                if take.any():
                    color[take] = bilinear(src, px[take], py[take])
                    done |= take
        assert done.all()
        return color

    for n in SEGMENTS:
        out = closure[n].astype(np.float32)
        ys, xs = np.where(closure[n][:, :, 3] > 10)
        ss, uu = su_of(xs, ys, pts, s_arc, norm)

        # --- 2. de-repetition texture blend on inferred px (mid/tip) ---
        if n in ("tail-mid", "tail-tip"):
            iy, ix = np.where(inferred[n])
            is_, iu = su_of(ix, iy, pts, s_arc, norm)
            c1 = clone(is_, iu, 260.0, 500.0, False)
            c2 = clone(is_, iu, 280.0, 480.0, True)
            w = 0.35 * (0.5 + 0.5 * np.sin(is_ / 85.0 + iu * 2.2))[:, None]
            color = c1 * (1 - w) + c2 * w
            out[iy, ix, :3] = color * 0.98
            d_clean = dist_to(clean[n])[iy, ix]
            wf = np.clip(d_clean / 26.0, 0, 1)[:, None]
            blurred = np.array(Image.fromarray(
                np.clip(out[:, :, :3], 0, 255).astype(np.uint8)).filter(
                ImageFilter.GaussianBlur(5)), np.float32)
            out[iy, ix, :3] = out[iy, ix, :3] * wf + blurred[iy, ix] * (1 - wf)
            print(f"{n}: de-repetition blend on {len(ix)} inferred px")

        # --- 1. curved alpha-feathered tongue at segment cuts ---
        prox, dist = TAPER[n]
        factor = np.ones(len(xs), np.float32)
        if dist is not None:
            end = dist - CURVE * np.abs(uu) ** 1.5
            factor = np.minimum(factor, smoothstep((end - ss) / RAMP))
        if prox is not None:
            start = prox + CURVE * np.abs(uu) ** 1.5
            factor = np.minimum(factor, smoothstep((ss - start) / RAMP))
        out[ys, xs, 3] = np.minimum(out[ys, xs, 3], 255.0 * factor)
        print(f"{n}: tongue taper applied, alpha<250 on {int((factor < 0.98).sum())} px")

        img = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGBA")
        img.save(tail / f"{n}.png")
        data = (tail / f"{n}.png").read_bytes()
        (tail / f"{n}.png.b64").write_text(base64.b64encode(data).decode())
        v = meta["layers"][n]
        v.update(sha256=hashlib.sha256(data).hexdigest(), bytes=len(data),
                 visible_px=int((np.array(img)[:, :, 3] > 10).sum()))
        v["final_integration"] = ("curved alpha-feathered segment tongue (35px ramp, "
                                  "40px edge curve) + dual-mapping source-derived texture "
                                  "blend; inferred geometry/texture labeled inferred")
        print(f"{n}: visible {v['visible_px']} sha {v['sha256'][:12]}")

    meta["occlusion_backfill"] = backfills
    meta["black_gap_root_cause"] = (
        "closure contamination removal deleted master px owned by no other layer; "
        "gap present at rest, not z-order/transform/compositing. Restored as draft "
        "occlusion-backfill layers; ownership needs art decision.")
    (tail / "tail-meta.json").write_text(json.dumps(meta, indent=1))
    print("done; pivots unchanged (base/tip blocked, mid tested, none reviewed)")


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Source-derived texture repair for tail-closure inferred regions.

Root cause of the grey grid: the hidden-span fill used a synthesized
crosshatch scale texture (large grey diamonds) unrelated to the original
fine purple scale pattern, with hard polygon edges at segment cuts.

Fix: keep the closure alpha geometry (connectivity unchanged) and recolor
only inferred pixels (closure pixels that differ from batch7) by cloning
original visible tail texture in centerline coordinates (arc length s,
normalized radial offset u). s is mirror-folded into each segment's visible
arc interval, so scale direction/size and cross-width lighting come from
the approved master artwork itself. Seams are feathered against the clean
original pixels and the inferred silhouette edge gets an outline-darkened
feather. Inferred regions remain inferred (not source-authentic anatomy);
only their texture is source-derived.

Run (after materializing batch7 + tail PNGs):
  python3 texture_repair.py --layers ../batch7-draft --tail-dir .
Requires Pillow + numpy. Idempotent: source texture is taken only from
pixels identical between batch7 and the closure layers, never from the
inferred fill itself. Updates tail PNGs, .png.b64 and tail-meta.json.
"""
import argparse, base64, hashlib, json
from pathlib import Path
from PIL import Image, ImageFilter
import numpy as np

HERE = Path(__file__).resolve().parent
SEGMENTS = ["tail-base", "tail-mid", "tail-tip"]
# visible clean arc intervals (px along centerline) used as clone source
# both segments share one mapping so their overlap textures agree exactly
# (no seam where mid ends over tip); tip's own visible arc contains skirt
# fabric/lace contamination and fin-stretched scales, so it is not a source
SOURCE_INTERVAL = {"tail-mid": (260.0, 500.0), "tail-tip": (260.0, 500.0)}


def dense_centerline(cl):
    pts = []
    for i in range(len(cl) - 1):
        p, q = cl[i], cl[i + 1]
        n = max(2, int(np.hypot(*(q[:2] - p[:2])) / 2))
        for t in np.linspace(0, 1, n, endpoint=False):
            pts.append(p + (q - p) * t)
    pts.append(cl[-1])
    pts = np.array(pts, float)
    seg = np.hypot(*np.diff(pts[:, :2], axis=0).T)
    s = np.r_[0, np.cumsum(seg)]
    tang = np.gradient(pts[:, :2], axis=0)
    tang /= np.linalg.norm(tang, axis=1, keepdims=True)
    norm = np.c_[-tang[:, 1], tang[:, 0]]
    return pts, s, norm


def su_of(xs, ys, pts, s, norm):
    """Nearest-centerline (arc length, normalized radial offset) per pixel."""
    ss = np.empty(len(xs)); uu = np.empty(len(xs))
    for i in range(0, len(xs), 4000):
        x, y = xs[i:i+4000], ys[i:i+4000]
        d = (x[:, None] - pts[None, :, 0])**2 + (y[:, None] - pts[None, :, 1])**2
        idx = d.argmin(1)
        ss[i:i+4000] = s[idx]
        uu[i:i+4000] = ((x - pts[idx, 0]) * norm[idx, 0]
                        + (y - pts[idx, 1]) * norm[idx, 1]) / pts[idx, 2]
    return ss, uu


def point_at(sv, uv, pts, s, norm):
    """Image xy for centerline coordinates (s, u), linear interp."""
    cx = np.interp(sv, s, pts[:, 0]); cy = np.interp(sv, s, pts[:, 1])
    r = np.interp(sv, s, pts[:, 2])
    nx = np.interp(sv, s, norm[:, 0]); ny = np.interp(sv, s, norm[:, 1])
    return cx + nx * uv * r, cy + ny * uv * r


def fold(sv, lo, hi):
    """Mirror-fold arc length into [lo, hi]; continuous at both edges."""
    w = hi - lo
    t = np.mod(sv - lo, 2 * w)
    return lo + np.where(t <= w, t, 2 * w - t)


def bilinear(img, xs, ys):
    h, w = img.shape[:2]
    x0 = np.clip(np.floor(xs).astype(int), 0, w - 2)
    y0 = np.clip(np.floor(ys).astype(int), 0, h - 2)
    fx = np.clip(xs - x0, 0, 1)[:, None]; fy = np.clip(ys - y0, 0, 1)[:, None]
    return (img[y0, x0] * (1 - fx) * (1 - fy) + img[y0, x0 + 1] * fx * (1 - fy)
            + img[y0 + 1, x0] * (1 - fx) * fy + img[y0 + 1, x0 + 1] * fx * fy)


def dilate(mask, iters):
    m = mask.copy()
    for _ in range(iters):
        d = m.copy()
        d[1:, :] |= m[:-1, :]; d[:-1, :] |= m[1:, :]
        d[:, 1:] |= m[:, :-1]; d[:, :-1] |= m[:, 1:]
        m = d
    return m


def dist_to(mask, cap=24):
    """Approx distance (px) to mask, capped; 0 inside mask."""
    dist = np.full(mask.shape, cap, np.float32)
    cur = mask.copy(); dist[cur] = 0
    for i in range(1, cap + 1):
        cur = dilate(cur, 1)
        dist[cur & (dist == cap)] = i
    return dist


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--layers", default=str(HERE.parent / "batch7-draft"))
    ap.add_argument("--tail-dir", default=str(HERE))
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
        clean[n] = ma & mb & same          # untouched original artwork
        inferred[n] = mb & ~clean[n]       # synthesized fill to re-texture

    # source image: clean original pixels only, top segment wins (z order)
    src = np.zeros((1254, 1254, 3), np.float32)
    src_valid = np.zeros((1254, 1254), bool)
    for n in SEGMENTS:  # tip, mid, base overwritten last = on top
        src[clean[n]] = closure[n][clean[n], :3]
        src_valid[clean[n]] = True
    # exclude dark skirt-lace contamination retained in clean tip/mid pixels
    # (lum<115); the tail outline is re-added separately at the silhouette
    src_valid &= src.mean(2) >= 115
    src_valid_img = src_valid.astype(np.float32)

    for n in ["tail-mid", "tail-tip"]:
        ys, xs = np.where(inferred[n])
        ss, uu = su_of(xs, ys, pts, s_arc, norm)
        lo, hi = SOURCE_INTERVAL[n]
        s_src = fold(ss, lo, hi)
        # clone with fallback search if the folded sample lands off-source
        color = np.zeros((len(xs), 3), np.float32)
        done = np.zeros(len(xs), bool)
        for ds in [0, 24, -24, 48, -48, 80, -80, 120, -120, 170, -170]:
            for us in [1.0, 0.85, 0.7, 0.5, 0.3, 0.0]:
                if done.all():
                    break
                cand = fold(s_src + ds, lo, hi)
                px, py = point_at(cand, uu * us, pts, s_arc, norm)
                valid = bilinear(src_valid_img[:, :, None], px, py)[:, 0] > 0.98
                take = valid & ~done
                if take.any():
                    color[take] = bilinear(src, px[take], py[take])
                    done |= take
        assert done.all(), f"{n}: {np.sum(~done)} px without source clone"
        out = closure[n].astype(np.float32)
        out[ys, xs, :3] = color * 0.98  # hidden span sits in skirt shadow

        # feather seam against clean original pixels of this segment
        d_clean = dist_to(clean[n])[ys, xs]
        w = np.clip(d_clean / 26.0, 0, 1)[:, None]
        blurred = np.array(Image.fromarray(
            np.clip(out[:, :, :3], 0, 255).astype(np.uint8)).filter(
            ImageFilter.GaussianBlur(5)), np.float32)
        out[ys, xs, :3] = out[ys, xs, :3] * w + blurred[ys, xs] * (1 - w)
        # feather mirror-fold lines (arc positions where the fold flips)
        fold_d = np.abs(np.mod(ss - lo, hi - lo))
        fold_d = np.minimum(fold_d, (hi - lo) - fold_d)
        wf = np.clip(fold_d / 14.0, 0, 1)[:, None]
        out[ys, xs, :3] = out[ys, xs, :3] * wf + blurred[ys, xs] * (1 - wf)

        # outline-darkened feather at the inferred silhouette edge
        alpha = closure[n][:, :, 3] > 10
        d_out = dist_to(~alpha)[ys, xs]  # 1 = outermost inferred px
        edge = d_out <= 3
        if edge.any():
            dark = np.array([74, 62, 104], np.float32)  # original outline tone
            f = np.where(d_out == 1, 0.55, np.where(d_out == 2, 0.3, 0.15))[:, None]
            out[ys[edge], xs[edge], :3] = (out[ys[edge], xs[edge], :3] * (1 - f[edge])
                                           + dark * f[edge])
            out[ys[edge], xs[edge], 3] = np.minimum(
                out[ys[edge], xs[edge], 3],
                np.where(d_out[edge] == 1, 200, 245))
        img = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGBA")
        img.save(tail / f"{n}.png")
        data = (tail / f"{n}.png").read_bytes()
        (tail / f"{n}.png.b64").write_text(base64.b64encode(data).decode())
        v = meta["layers"][n]
        v.update(sha256=hashlib.sha256(data).hexdigest(), bytes=len(data),
                 visible_px=int((np.array(img)[:, :, 3] > 10).sum()))
        v["inferred_regions"] = [{
            "region": "hidden joint overlap / occluded span tube fill",
            "method": ("source-derived clone: original visible tail texture "
                       f"mirror-folded in centerline (s,u) coords into arc "
                       f"[{lo:.0f},{hi:.0f}], seam-feathered, outline edge; "
                       "geometry inferred, texture from approved master, "
                       "not source-authentic anatomy"),
            "added_px": int(inferred[n].sum())}]
        v["texture_repair"] = "texture_repair.py (grey synthesized grid removed)"
        print(f"{n}: retextured {len(xs)} inferred px from source arc "
              f"[{lo:.0f},{hi:.0f}], sha {v['sha256'][:12]}")
    (tail / "tail-meta.json").write_text(json.dumps(meta, indent=1))
    print("done; pivots unchanged/blocked as recorded, geometry unchanged")


if __name__ == "__main__":
    main()

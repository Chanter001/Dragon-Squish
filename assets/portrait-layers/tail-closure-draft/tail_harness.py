#!/usr/bin/env python3
"""Tail pose QA harness (joint-local exact measurement).

Analysis renders: tail-only layers on a FULLY TRANSPARENT RGBA canvas;
connected components are measured on that alpha at full resolution.
Presentation renders (dark background, full character) are separate and
are never used for alpha analysis.

Joint measurement is LOCAL and pairwise: joint1 measures only
tail-base vs tail-mid, joint2 only tail-mid vs tail-tip, and gap /
overlap / connected components are all restricted to that joint's own
220x220px window around the joint pivot in pose space. Overlap or
connectivity elsewhere in the frame (including via the third segment)
cannot mask a break at the joint. The gap is exact at full resolution
(no sparse sampling): 0 iff the two segment masks overlap or touch
(8-neighbourhood) inside the window, else the exact Euclidean distance
between the closest pair of pixel squares in the window, computed over
all boundary pixels of both masks (the closest pair of two disjoint
sets is always attained at boundary pixels, so this is exact, not an
approximation). A joint passes only with local overlap > 0 px (mere
touching is reported as a failure: it is not bend-safe), local gap 0,
and a single connected component in the two-segment local union.
Synthetic self-tests (known gaps; overlap outside the window masking a
separation inside it) run on every invocation and must pass.

Run from a clean checkout (after materializing batch7 + tail PNGs):
  python3 assets/portrait-layers/tail-closure-draft/tail_harness.py
Requires Pillow + numpy. Does not modify production runtime/manifest.
Exit code is nonzero if any pose is disconnected, any joint gap check
fails, or the deliberately-disconnected negative control is NOT detected.
"""
import argparse, json, math, sys
from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np
HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
PARENT = {"root": None, "pelvis": "root", "spine": "pelvis", "chest": "spine", "neck": "chest", "head": "neck",
"ear-left": "head", "ear-right": "head", "horn-left": "head", "horn-right": "head", "hair-back": "head",
"hair-side-left": "head", "hair-side-right": "head", "hair-bang-left": "head", "hair-bang-right": "head",
"arm-left": "chest", "forearm-left": "arm-left", "hand-left": "forearm-left", "arm-right": "chest",
"forearm-right": "arm-right", "hand-right": "forearm-right", "leg-left": "pelvis", "shin-left": "leg-left",
"foot-left": "shin-left", "leg-right": "pelvis", "shin-right": "leg-right", "foot-right": "shin-right",
"tail-base": "pelvis", "tail-mid": "tail-base", "tail-tip": "tail-mid", "wing-left": "chest", "wing-right": "chest",
"skirt-left": "pelvis", "skirt-right": "pelvis", "companion": "root"}
POSES = {"01-rest": {},
"02-base+15": {"tail-base": 15}, "03-base-15": {"tail-base": -15},
"04-base+25": {"tail-base": 25}, "05-base-25": {"tail-base": -25},
"06-mid+15": {"tail-mid": 15}, "07-mid-15": {"tail-mid": -15},
"08-mid+25": {"tail-mid": 25}, "09-mid-25": {"tail-mid": -25},
"10-tip+15": {"tail-tip": 15}, "11-tip-15": {"tail-tip": -15},
"12-tip+25": {"tail-tip": 25}, "13-tip-25": {"tail-tip": -25},
"14-same-dir": {"tail-base": 12, "tail-mid": 18, "tail-tip": 22},
"15-alternating": {"tail-base": 15, "tail-mid": -20, "tail-tip": 25},
"16-combined-large": {"tail-base": 20, "tail-mid": 30, "tail-tip": 35},
"17-combined-alternating": {"tail-base": -15, "tail-mid": 25, "tail-tip": -25},
"18-pose09-regression": {"tail-base": 18, "tail-mid": 28, "tail-tip": 32},
"19-pose10-combined": {"head": 8, "arm-left": -40, "forearm-left": -35, "arm-right": 30, "forearm-right": 45,
"wing-left": -20, "wing-right": 20, "tail-base": 12, "tail-mid": 20, "tail-tip": 18,
"skirt-left": -8, "skirt-right": 8, "leg-left": -10, "shin-left": 14, "spine": 5, "chest": 4}}
TAIL = ["tail-base", "tail-mid", "tail-tip"]
CROP_POSES = ["01-rest", "04-base+25", "08-mid+25", "12-tip+25",
              "15-alternating", "16-combined-large",
              "18-pose09-regression", "19-pose10-combined"]

def compose(m2, m1):
    a2, b2, c2, d2, e2, f2 = m2; a1, b1, c1, d1, e1, f1 = m1
    return (a2*a1+b2*c1, a2*b1+b2*d1, c2*a1+d2*c1, c2*b1+d2*d1, a2*e1+b2*f1+e2, c2*e1+d2*f1+f2)
def rot(px, py, deg):
    t = math.radians(deg); c, s = math.cos(t), math.sin(t)
    return (c, -s, s, c, px-c*px+s*py, py-s*px-c*py)
def warp(img, m):
    a, b, c, d, e, f = m; det = a*d-b*c
    inv = (d/det, -b/det, -c/det, a/det, (b*f-d*e)/det, (c*e-a*f)/det)
    return img.transform(img.size, Image.AFFINE, (inv[0], inv[1], inv[4], inv[2], inv[3], inv[5]), resample=Image.BILINEAR)
def apply_pt(m, x, y):
    a, b, c, d, e, f = m; return (a*x+b*y+e, c*x+d*y+f)

def component_sizes(mask):
    """8-connected component sizes via run-length union-find, full resolution."""
    parent = []
    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]; i = parent[i]
        return i
    def union(i, j):
        ri, rj = find(i), find(j)
        if ri != rj: parent[rj] = ri
    runs = []  # (y, x0, x1, id)
    prev = []
    for y in range(mask.shape[0]):
        row = mask[y]
        cur = []
        x = 0; xs = np.flatnonzero(row)
        if len(xs):
            breaks = np.where(np.diff(xs) > 1)[0]
            starts = np.r_[xs[0], xs[breaks+1]]; ends = np.r_[xs[breaks], xs[-1]]
            for x0, x1 in zip(starts, ends):
                rid = len(parent); parent.append(rid)
                cur.append((int(x0), int(x1), rid)); runs.append((int(x1)-int(x0)+1, rid))
        i = j = 0
        while i < len(prev) and j < len(cur):
            px0, px1, pid = prev[i]; cx0, cx1, cid = cur[j]
            if px1 + 1 < cx0: i += 1
            elif cx1 + 1 < px0: j += 1
            else:
                union(pid, cid)
                if px1 < cx1: i += 1
                elif cx1 < px1: j += 1
                else: i += 1; j += 1
        prev = cur
    sizes = {}
    for n, rid in runs:
        r = find(rid); sizes[r] = sizes.get(r, 0) + n
    return sorted(sizes.values(), reverse=True)

def analyze(mask):
    sizes = component_sizes(mask)
    total = int(mask.sum())
    return {"alpha_px": total, "components": len(sizes),
            "largest_component_px": sizes[0] if sizes else 0,
            "largest_component_ratio": round(sizes[0]/total, 6) if total else 0.0,
            "component_sizes_top5": sizes[:5]}

def _boundary(mask):
    """Pixels of mask with at least one 8-neighbour outside mask (or frame edge)."""
    pad = np.pad(mask, 1)
    interior = np.ones_like(mask)
    for dy in range(3):
        for dx in range(3):
            interior &= pad[dy:dy+mask.shape[0], dx:dx+mask.shape[1]]
    return mask & ~interior

def exact_gap(mask_a, mask_b):
    """Exact full-resolution gap between two masks (already window-cropped).

    Returns (gap_px, min_center_dist_px): gap_px is 0.0 iff the masks
    overlap or touch (8-neighbourhood); otherwise it is the exact
    Euclidean distance between the closest pair of pixel squares.
    Computed over ALL boundary pixels of both masks (no sampling); the
    closest pair of two disjoint pixel sets is attained at boundary
    pixels, so the result is exact. (None, None) if either mask is empty.
    """
    if not mask_a.any() or not mask_b.any():
        return None, None
    if (mask_a & mask_b).any():
        return 0.0, 0.0
    ya, xa = np.where(_boundary(mask_a)); yb, xb = np.where(_boundary(mask_b))
    pa = np.c_[xa, ya].astype(float); pb = np.c_[xb, yb].astype(float)
    best_sq = None; best_center_sq = None
    for i in range(0, len(pa), 256):
        d = np.abs(pa[i:i+256, None, :] - pb[None, :, :])          # |dx|, |dy|
        sq = (np.maximum(d - 1.0, 0.0) ** 2).sum(-1)               # pixel-square distance^2
        center_sq = (d ** 2).sum(-1)
        m = float(sq.min()); mc = float(center_sq.min())
        best_sq = m if best_sq is None else min(best_sq, m)
        best_center_sq = mc if best_center_sq is None else min(best_center_sq, mc)
    return round(math.sqrt(best_sq), 4), round(math.sqrt(best_center_sq), 4)

def joint_measure(mask_a, mask_b, jx, jy, half=110):
    """Pairwise joint metrics restricted to the joint's local window.

    Only the two segments of THIS joint are inputs; every quantity
    (overlap, gap, components) is computed inside the window only, so
    overlap/connectivity elsewhere -- including via the third segment --
    cannot mask a local break.
    """
    H, W = mask_a.shape
    x0, x1 = max(0, int(round(jx)) - half), min(W, int(round(jx)) + half)
    y0, y1 = max(0, int(round(jy)) - half), min(H, int(round(jy)) + half)
    a = mask_a[y0:y1, x0:x1]; b = mask_b[y0:y1, x0:x1]
    gap, center = exact_gap(a, b)
    overlap = int((a & b).sum())
    local_union = analyze(a | b)
    return {"pose_xy": [round(jx, 1), round(jy, 1)],
            "window_xyxy": [x0, y0, x1, y1],
            "segments": "pairwise, this joint only",
            "local_overlap_px": overlap, "overlap_px": overlap,
            "local_gap_px": gap, "gap_px": gap,
            "min_center_dist_px": center,
            "segment_a_local": analyze(a), "segment_b_local": analyze(b),
            "local_union_220px": local_union, "local_220px": local_union,
            "pass": bool(overlap > 0 and gap == 0.0
                         and local_union["components"] == 1)}

def measurement_self_tests():
    """Synthetic controls for the measurement itself; must all pass."""
    checks = []
    # known exact gap: single pixels 6px apart in x -> square gap 5.0
    a = np.zeros((40, 40), bool); b = np.zeros((40, 40), bool)
    a[20, 10] = True; b[20, 16] = True
    g, c = exact_gap(a, b); checks.append(("known-gap-5px", g == 5.0 and c == 6.0))
    # diagonal touch -> gap 0; one empty diagonal step -> gap sqrt(2)
    b[:] = False; b[21, 11] = True
    g, _ = exact_gap(a, b); checks.append(("diagonal-touch-0", g == 0.0))
    b[:] = False; b[22, 12] = True
    g, _ = exact_gap(a, b); checks.append(("diagonal-gap-sqrt2", abs(g - math.sqrt(2)) < 1e-3))
    # small 1px separation a sparse sampler could miss: gap exactly 1.0
    a[:] = False; b[:] = False; a[10:30, 10] = True; b[10:30, 12] = True
    g, _ = exact_gap(a, b); checks.append(("one-px-separation", g == 1.0))
    # masking control: segments overlap OUTSIDE the window but are
    # separated INSIDE it -> local measurement must still report a gap
    a = np.zeros((400, 400), bool); b = np.zeros((400, 400), bool)
    a[180:220, 180:200] = True; b[180:220, 210:230] = True   # inside window, 10px apart
    a[10:60, 10:60] = True; b[10:60, 10:60] = True           # overlap far outside
    assert (a & b).any()  # global overlap exists
    m = joint_measure(a, b, 205, 200, half=110)
    checks.append(("outside-overlap-does-not-mask",
                   m["local_overlap_px"] == 0 and m["local_gap_px"] == 10.0
                   and not m["pass"]))
    # empty segment in window -> gap None, fail
    m = joint_measure(a, np.zeros_like(b), 205, 200, half=110)
    checks.append(("empty-segment-fails", m["local_gap_px"] is None and not m["pass"]))
    for name, ok in checks:
        print(f"self-test {name}: {'PASS' if ok else 'FAIL'}")
    return all(ok for _, ok in checks)

def checker(size, cell=16):
    yy, xx = np.mgrid[0:size[1], 0:size[0]]
    g = np.where(((xx//cell)+(yy//cell)) % 2, 205, 150).astype(np.uint8)
    return Image.fromarray(np.dstack([g, g, g, np.full_like(g, 255)]), "RGBA")

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--layers", default=str(REPO/"assets/portrait-layers/batch7-draft"))
    ap.add_argument("--tail-dir", default=str(HERE))
    ap.add_argument("--out", default=str(HERE/"previews"))
    ap.add_argument("--master", default=str(REPO/"assets/银白龙姬与云灵伙伴(2).png"))
    a = ap.parse_args(); layers_dir, tail_dir, out = Path(a.layers), Path(a.tail_dir), Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    meta = json.loads((layers_dir/"batch7-meta.json").read_text())
    tmeta = json.loads((tail_dir/"tail-meta.json").read_text())
    pivots = {k: tuple(v["pivot"]) for k, v in tmeta["layers"].items()}
    for k, v in pivots.items(): meta[k]["pivot_candidate"] = list(v)
    order = sorted(meta, key=lambda k: meta[k]["z_order"])
    imgs = {}
    for k in order:
        p = (tail_dir/f"{k}.png") if k in tmeta["layers"] else (layers_dir/f"{k}.png")
        imgs[k] = Image.open(p).convert("RGBA")
    old_imgs = {k: Image.open(layers_dir/f"{k}.png").convert("RGBA") for k in TAIL}
    # draft occlusion-backfill (master px deleted by closure cleanup, owned by
    # no bone layer; presentation only, never part of tail alpha analysis)
    backfills = {}
    for bf, bone in [("occlusion-backfill-tailbase", "tail-base"),
                     ("occlusion-backfill-static", None)]:
        p = tail_dir / f"{bf}.png"
        if p.exists():
            backfills[bf] = (Image.open(p).convert("RGBA"), bone)
    old_pivots = {k: tuple(tmeta["layers"][k]["old"]) for k in TAIL}

    def transforms(pose, pivot_map):
        W = {}
        def get(k):
            if k not in W:
                px, py = pivot_map.get(k, meta[k]["pivot_candidate"])
                local = rot(px, py, pose.get(k, 0)); p = PARENT[k]
                W[k] = local if p is None else compose(get(p), local)
            return W[k]
        for k in order: get(k)
        return W

    def tail_segments(pose, source, pivot_map):
        W = transforms(pose, pivot_map)
        return {k: warp(source[k], W[k]) for k in TAIL}, W

    def tail_analysis(pose, source=imgs, pivot_map=pivots, cut_joint=None, cut_r=0):
        segs, W = tail_segments(pose, source, pivot_map)
        if cut_r:  # negative control: erase a disc across the named joint, severing it
            parent, child = (("tail-base", "tail-mid") if cut_joint == "joint1"
                             else ("tail-mid", "tail-tip"))
            jx, jy = apply_pt(W[parent], *pivot_map[child])
            yy, xx = np.mgrid[0:1254, 0:1254]
            disc = (xx-jx)**2 + (yy-jy)**2 <= cut_r**2
            for k in TAIL:
                arr = np.array(segs[k]); arr[disc] = 0; segs[k] = Image.fromarray(arr, "RGBA")
        canvas = Image.new("RGBA", (1254, 1254), (0, 0, 0, 0))  # fully transparent
        masks = {}
        for k in TAIL:
            canvas.alpha_composite(segs[k])
            masks[k] = np.array(segs[k])[:, :, 3] > 10
        union = np.array(canvas)[:, :, 3] > 10
        res = analyze(union)
        j1 = apply_pt(W["tail-base"], *pivot_map["tail-mid"])   # base->mid joint in pose space
        j2 = apply_pt(W["tail-mid"], *pivot_map["tail-tip"])    # mid->tip joint in pose space
        # Joint-local pairwise measurement: joint1 = base vs mid only,
        # joint2 = mid vs tip only; all metrics inside each joint window.
        joints = {"joint1_base_mid": joint_measure(masks["tail-base"], masks["tail-mid"], *j1),
                  "joint2_mid_tip": joint_measure(masks["tail-mid"], masks["tail-tip"], *j2)}
        res["joints"] = joints
        return res, canvas, (j1, j2)

    if not measurement_self_tests():
        print("RESULT: FAIL measurement self-tests"); sys.exit(1)
    results, failures, thumbs = {}, [], []
    for name, pose in POSES.items():
        res, tail_rgba, _ = tail_analysis(pose)
        # presentation render: dark background, full character (NOT used for analysis)
        W = transforms(pose, pivots)
        pres = Image.new("RGBA", (1254, 1254), (32, 32, 44, 255))
        for k in order:
            if meta[k]["visible_px"] == 0: continue
            pres.alpha_composite(warp(imgs[k], W[k]))
            if k == "tail-base":
                for bf_img, bone in backfills.values():
                    pres.alpha_composite(warp(bf_img, W[bone]) if bone else bf_img)
        pres.convert("RGB").save(out/f"pose-{name}.jpg", quality=85)
        ok = (res["components"] == 1 and res["largest_component_ratio"] >= 0.999
              and all(j["pass"] for j in res["joints"].values()))
        res["pose"] = pose; res["pass"] = ok; results[name] = res
        if not ok: failures.append(name)
        t = pres.resize((418, 418)).convert("RGB"); d = ImageDraw.Draw(t)
        d.rectangle([0, 0, 330, 26], fill=(0, 0, 0))
        d.text((6, 6), f"{name} comp={res['components']} ratio={res['largest_component_ratio']}", fill=(255, 255, 255))
        thumbs.append(t)
        print(f"{name}: alpha_px={res['alpha_px']} components={res['components']} "
              f"largest_ratio={res['largest_component_ratio']} "
              f"j1_local_gap={res['joints']['joint1_base_mid']['local_gap_px']} j1_local_overlap={res['joints']['joint1_base_mid']['local_overlap_px']} j1_local_comp={res['joints']['joint1_base_mid']['local_union_220px']['components']} "
              f"j2_local_gap={res['joints']['joint2_mid_tip']['local_gap_px']} j2_local_overlap={res['joints']['joint2_mid_tip']['local_overlap_px']} j2_local_comp={res['joints']['joint2_mid_tip']['local_union_220px']['components']} "
              f"{'PASS' if ok else 'FAIL'}")
    cols = 5; rows = math.ceil(len(thumbs) / cols)
    sheet = Image.new("RGB", (418*cols, 418*rows), (255, 255, 255))
    for i, t in enumerate(thumbs): sheet.paste(t, ((i % cols)*418, (i//cols)*418))
    sheet.save(out/"contact-sheet-tail-poses.png")

    # full-character overlays + neutral composite over approved master
    def full_render(pose, bg_rgba):
        W = transforms(pose, pivots)
        pres = Image.new("RGBA", (1254, 1254), bg_rgba)
        for k in order:
            if meta[k]["visible_px"] == 0: continue
            pres.alpha_composite(warp(imgs[k], W[k]))
            if k == "tail-base":
                for bf_img, bone in backfills.values():
                    pres.alpha_composite(warp(bf_img, W[bone]) if bone else bf_img)
        return pres
    for name in ["15-alternating", "16-combined-large", "18-pose09-regression", "19-pose10-combined"]:
        full_render(POSES[name], (32, 32, 44, 255)).convert("RGB").save(
            out/f"overlay-{name}.jpg", quality=88)
    master_path = Path(a.master)
    if master_path.exists():
        master = Image.open(master_path).convert("RGBA")
        neutral = full_render({}, (0, 0, 0, 0))
        over = master.copy()
        ghost = neutral.copy(); ghost.putalpha(ghost.getchannel("A").point(lambda v: v // 2))
        over.alpha_composite(ghost)
        side = Image.new("RGB", (627 * 3, 627), (255, 255, 255))
        for i, im in enumerate([master, neutral, over]):
            cell = Image.new("RGBA", (1254, 1254), (32, 32, 44, 255))
            cell.alpha_composite(im)
            cell = cell.resize((627, 627)).convert("RGB")
            d = ImageDraw.Draw(cell); d.rectangle([0, 0, 420, 26], fill=(0, 0, 0))
            d.text((6, 6), ["approved master", "neutral 35-layer composite",
                            "composite 50% over master"][i], fill=(255, 255, 255))
            side.paste(cell, (i * 627, 0))
        side.save(out/"overlay-neutral-master.jpg", quality=88)
        print("overlay-neutral-master.jpg + overlay-{15,16,18,19}.jpg written")
    else:
        print(f"master not found at {master_path}; neutral overlay skipped")

    # joint close-ups: tail-only on checkerboard AND dark background
    for ji, jname in [(0, "joint1"), (1, "joint2")]:
      for bg_name, make_bg in [("", lambda: checker((1254, 1254))),
                               ("-dark", lambda: Image.new("RGBA", (1254, 1254), (32, 32, 44, 255)))]:
        cells = []
        for name in CROP_POSES:
            cres, tail_rgba, joints_xy = tail_analysis(POSES[name])
            jm = cres["joints"]["joint1_base_mid" if ji == 0 else "joint2_mid_tip"]
            bg = make_bg(); bg.alpha_composite(tail_rgba)
            jx, jy = joints_xy[ji]; half = 170
            crop = bg.crop((int(jx)-half, int(jy)-half, int(jx)+half, int(jy)+half)).convert("RGB")
            d = ImageDraw.Draw(crop)
            d.line([half-18, half, half+18, half], fill=(255, 0, 0), width=3)
            d.line([half, half-18, half, half+18], fill=(255, 0, 0), width=3)
            d.rectangle([0, 0, 340, 24], fill=(0, 0, 0))
            d.text((6, 5), f"{jname} {name} ({jx:.0f},{jy:.0f}) local_ov={jm['local_overlap_px']} gap={jm['local_gap_px']}", fill=(255, 255, 255))
            cells.append(crop)
        cs = Image.new("RGB", (340*4, 340*math.ceil(len(cells)/4)), (255, 255, 255))
        for i, c in enumerate(cells): cs.paste(c, ((i % 4)*340, (i//4)*340))
        cs.save(out/f"{jname}-closeups{bg_name}.png")
        print(f"{jname}-closeups{bg_name}.png poses={CROP_POSES}")

    # before/after: batch7 old tail+pivots vs closure tail, tail-only on checkerboard
    ba_cells = []
    for name in ["15-alternating", "16-combined-large"]:
        for label, source, pmap in [("BEFORE batch7", old_imgs, {**{k: meta[k]['pivot_candidate'] for k in meta}, **old_pivots}),
                                    ("AFTER closure", imgs, pivots)]:
            res, tail_rgba, _ = tail_analysis(POSES[name], source=source, pivot_map=pmap)
            bg = checker((1254, 1254)); bg.alpha_composite(tail_rgba)
            cell = bg.resize((627, 627)).convert("RGB"); d = ImageDraw.Draw(cell)
            d.rectangle([0, 0, 627, 26], fill=(0, 0, 0))
            d.text((6, 6), f"{label} {name} comp={res['components']} ratio={res['largest_component_ratio']}", fill=(255, 255, 255))
            ba_cells.append(cell)
            print(f"before-after {label} {name}: components={res['components']} ratio={res['largest_component_ratio']}")
    ba = Image.new("RGB", (627*2, 627*2), (255, 255, 255))
    for i, c in enumerate(ba_cells): ba.paste(c, ((i % 2)*627, (i//2)*627))
    ba.save(out/"before-after-tail-only.png")

    # negative controls: deliberately sever each joint in turn (erased
    # r=100 disc at the joint, 15-alternating). The severed joint's LOCAL
    # measurement must detect it (joint local pass = False and local
    # two-segment union components >= 2), and the OTHER joint must still
    # pass -- proving locality (no whole-frame masking either way).
    # (A mere tip translation is absorbed by the large hidden joint
    # overlap, so cut instead.)
    nc_all = {}
    nc_detected = {}
    for cut_joint, jkey, other_key in [
            ("joint1", "joint1_base_mid", "joint2_mid_tip"),
            ("joint2", "joint2_mid_tip", "joint1_base_mid")]:
        nc, nc_rgba, _ = tail_analysis(POSES["15-alternating"],
                                       cut_joint=cut_joint, cut_r=100)
        jm, om = nc["joints"][jkey], nc["joints"][other_key]
        # Detected = the severed joint FAILS its local pass AND its local
        # two-segment union is disconnected. (Overlap alone is not the
        # criterion: a cut can leave a few residual overlap px near the
        # window corner -- joint2 r=100 leaves 3px -- which the local
        # components check still catches.)
        detected = (not jm["pass"]
                    and jm["local_union_220px"]["components"] >= 2)
        nc_detected[cut_joint] = bool(detected and om["pass"])
        bg = checker((1254, 1254)); bg.alpha_composite(nc_rgba)
        cell = bg.resize((627, 627)).convert("RGB"); d = ImageDraw.Draw(cell)
        d.rectangle([0, 0, 627, 26], fill=(0, 0, 0))
        d.text((6, 6), f"NEGATIVE CONTROL {cut_joint} cut r=100 local_gap={jm['local_gap_px']} local_ov={jm['local_overlap_px']} local_comp={jm['local_union_220px']['components']} other_joint_pass={om['pass']} detected={detected}", fill=(255, 255, 255))
        cell.save(out/f"negative-control-{cut_joint}.png")
        if cut_joint == "joint2":
            cell.save(out/"negative-control.png")  # legacy filename
        print(f"negative-control-{cut_joint} (severed, erased r=100 disc): alpha_px={nc['alpha_px']} components={nc['components']} "
              f"largest_ratio={nc['largest_component_ratio']} sizes_top5={nc['component_sizes_top5']} "
              f"{cut_joint}_local_gap={jm['local_gap_px']} {cut_joint}_local_overlap={jm['local_overlap_px']} "
              f"{cut_joint}_local_comp={jm['local_union_220px']['components']} other_joint_pass={om['pass']} "
              f"detected={detected} {'PASS (break detected locally)' if nc_detected[cut_joint] else 'FAIL (metric blind or not local)'}")
        nc_all[cut_joint] = {**nc, "cut_joint": cut_joint, "cut_radius_px": 100,
                             "detected_locally": bool(detected),
                             "other_joint_still_passes": bool(om["pass"])}
    detected = all(nc_detected.values())
    results["_negative_controls"] = nc_all
    results["_negative_control"] = nc_all["joint2"]  # legacy key
    (out/"pose-results.json").write_text(json.dumps(results, indent=1))
    print(f"pivots: tail-base={pivots['tail-base']} blocked, tail-mid={pivots['tail-mid']} tested, "
          f"tail-tip={pivots['tail-tip']} blocked (none reviewed; inferred geometry, source-derived texture, "
          f"occlusion-backfill ownership unresolved; connectivity is not production acceptance)")
    if failures or not detected:
        print(f"RESULT: FAIL poses={failures} negative_controls_detected={nc_detected}"); sys.exit(1)
    print(f"RESULT: PASS all {len(POSES)} poses connected, joint-local gaps 0 with local overlap > 0, "
          f"both negative controls detected locally")

if __name__ == "__main__":
    main()

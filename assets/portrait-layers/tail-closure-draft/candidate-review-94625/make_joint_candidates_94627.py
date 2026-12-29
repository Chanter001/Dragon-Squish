#!/usr/bin/env python3
"""94627: joint1/joint2 candidate study on restored canonical baseline.

Candidate-only: writes ONLY into this directory. Canonical six files
(tail-*.png.b64, occlusion-backfill-*.png.b64, tail-meta.json in parent)
are read-only; SHA-256 asserted identical before/after. Canonical tail
layers are decoded from the committed .png.b64 (not local .png, which may
be a later split variant). All candidate texture/geometry is inferred
(source-derived clone / tone match / feather), NOT source-authentic.
No final scheme is chosen here. Pivots unchanged: root/tip blocked,
mid tested-only.
Run: python3 make_joint_candidates_94627.py [--layers ../../batch7-draft]
Requires Pillow + numpy + scipy.
"""
import argparse, base64, hashlib, io, json, math, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from texture_repair import dense_centerline, su_of, point_at, fold, bilinear  # noqa: E402

FONT = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"
def font(sz):
    try: return ImageFont.truetype(FONT, sz)
    except Exception: return ImageFont.load_default()

PARENT = {"root": None, "pelvis": "root", "spine": "pelvis", "chest": "spine", "neck": "chest", "head": "neck",
"ear-left": "head", "ear-right": "head", "horn-left": "head", "horn-right": "head", "hair-back": "head",
"hair-side-left": "head", "hair-side-right": "head", "hair-bang-left": "head", "hair-bang-right": "head",
"arm-left": "chest", "forearm-left": "arm-left", "hand-left": "forearm-left", "arm-right": "chest",
"forearm-right": "arm-right", "hand-right": "forearm-right", "leg-left": "pelvis", "shin-left": "leg-left",
"foot-left": "shin-left", "leg-right": "pelvis", "shin-right": "leg-right", "foot-right": "shin-right",
"tail-base": "pelvis", "tail-mid": "tail-base", "tail-tip": "tail-mid", "wing-left": "chest", "wing-right": "chest",
"skirt-left": "pelvis", "skirt-right": "pelvis", "companion": "root"}
TAIL = ["tail-base", "tail-mid", "tail-tip"]
CANON = ["tail-base.png.b64", "tail-mid.png.b64", "tail-tip.png.b64",
         "occlusion-backfill-tailbase.png.b64", "occlusion-backfill-static.png.b64",
         "tail-meta.json"]
POSES = {
 "neutral": {},
 "alternating": {"tail-base": 15, "tail-mid": -20, "tail-tip": 25},
 "large": {"tail-base": 20, "tail-mid": 30, "tail-tip": 35,
           "skirt-right": 12, "skirt-left": -12},
 "Pose09": {"tail-base": 18, "tail-mid": 28, "tail-tip": 32},
 "Pose10": {"head": 8, "arm-left": -40, "forearm-left": -35, "arm-right": 30,
            "forearm-right": 45, "wing-left": -20, "wing-right": 20,
            "tail-base": 12, "tail-mid": 20, "tail-tip": 18,
            "skirt-left": -8, "skirt-right": 8, "leg-left": -10,
            "shin-left": 14, "spine": 5, "chest": 4},
}
POSE_ORDER = list(POSES)

def compose(m2, m1):
    a2,b2,c2,d2,e2,f2 = m2; a1,b1,c1,d1,e1,f1 = m1
    return (a2*a1+b2*c1, a2*b1+b2*d1, c2*a1+d2*c1, c2*b1+d2*d1, a2*e1+b2*f1+e2, c2*e1+d2*f1+f2)
def rot(px, py, deg):
    t = math.radians(deg); c, s = math.cos(t), math.sin(t)
    return (c, -s, s, c, px-c*px+s*py, py-s*px-c*py)
def warp(img, m):
    a,b,c,d,e,f = m; det = a*d-b*c
    inv = (d/det, -b/det, -c/det, a/det, (b*f-d*e)/det, (c*e-a*f)/det)
    return img.transform(img.size, Image.AFFINE, (inv[0],inv[1],inv[4],inv[2],inv[3],inv[5]),
                         resample=Image.BILINEAR)
def apply_pt(m, x, y):
    a,b,c,d,e,f = m; return (a*x+b*y+e, c*x+d*y+f)
def checker(w, h, cell=14):
    yy, xx = np.mgrid[0:h, 0:w]
    g = np.where(((xx//cell)+(yy//cell)) % 2, 205, 150).astype(np.uint8)
    return Image.fromarray(np.dstack([g,g,g,np.full_like(g,255)]), "RGBA")
def label(img, text, xy=(6,6), sz=19):
    d = ImageDraw.Draw(img)
    tw = d.textlength(text, font=font(sz))
    d.rectangle([xy[0]-3, xy[1]-3, xy[0]+tw+6, xy[1]+sz+8], fill=(0,0,0))
    d.text(xy, text, fill=(255,255,255), font=font(sz))
    return img
def save_b64(img, name, quality=88):
    assert (HERE / name).resolve().parent == HERE.resolve()
    p = HERE / name
    img.convert("RGB").save(p, quality=quality)
    data = p.read_bytes()
    (HERE / (name + ".b64")).write_text(base64.b64encode(data).decode())
    print(name, img.size, len(data), hashlib.sha256(data).hexdigest()[:12])
    return {"file": name, "b64": name + ".b64", "size": list(img.size),
            "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--layers", default=str(HERE.parent.parent / "batch7-draft"))
    ap.add_argument("--tail-dir", default=str(HERE.parent))
    a = ap.parse_args()
    layers_dir, tail_dir = Path(a.layers), Path(a.tail_dir)
    def canon_sha():
        return {n: hashlib.sha256((tail_dir / n).read_bytes()).hexdigest() for n in CANON}
    sha_before = canon_sha()
    meta = json.loads((layers_dir / "batch7-meta.json").read_text())
    tmeta = json.loads((tail_dir / "tail-meta.json").read_text())
    for k, v in tmeta["layers"].items():
        meta[k]["pivot_candidate"] = list(v["pivot"])
    order = sorted(meta, key=lambda k: meta[k]["z_order"])
    def from_b64(name):
        raw = base64.b64decode((tail_dir / name).read_text())
        return Image.open(io.BytesIO(raw)).convert("RGBA")
    imgs = {}
    for k in order:
        imgs[k] = from_b64(f"{k}.png.b64") if k in TAIL else \
            Image.open(layers_dir / f"{k}.png").convert("RGBA")
    bf_static = from_b64("occlusion-backfill-static.png.b64")
    bf_tail = from_b64("occlusion-backfill-tailbase.png.b64")
    pts, s_arc, norm = dense_centerline(np.array(tmeta["centerline"], float))

    def transforms(pose):
        W = {}
        def get(k):
            if k not in W:
                px, py = meta[k]["pivot_candidate"]
                local = rot(px, py, pose.get(k, 0)); p = PARENT[k]
                W[k] = local if p is None else compose(get(p), local)
            return W[k]
        for k in order: get(k)
        return W
    def full_render(pose, tail_imgs=None):
        W = transforms(pose)
        pres = Image.new("RGBA", (1254,1254), (32,32,44,255))
        for k in order:
            if meta[k]["visible_px"] == 0: continue
            pres.alpha_composite(warp((tail_imgs or imgs)[k], W[k]))
            if k == "tail-base":
                pres.alpha_composite(warp(bf_tail, W["tail-base"]))
                pres.alpha_composite(bf_static)
        return pres, W

    # clean vs inferred (vs batch7 originals), source texture pool
    arr = {k: np.array(imgs[k]).astype(np.float32) for k in TAIL}
    clean, inferred = {}, {}
    for k in TAIL:
        orig = np.array(Image.open(layers_dir / f"{k}.png").convert("RGBA"))
        ma, mb = orig[:,:,3] > 10, arr[k][:,:,3] > 10
        same = np.abs(orig[:,:,:3].astype(int) - arr[k][:,:,:3].astype(int)).max(2) <= 2
        clean[k] = ma & mb & same; inferred[k] = mb & ~clean[k]
    src = np.zeros((1254,1254,3), np.float32); src_valid = np.zeros((1254,1254), bool)
    for k in TAIL:
        src[clean[k]] = arr[k][clean[k], :3]; src_valid[clean[k]] = True
    src_valid &= src.mean(2) >= 115
    src_valid_img = src_valid.astype(np.float32)
    def clone(ss, uu, lo, hi, flip_u, phase=0.0):
        s_src = fold(ss + phase, lo, hi)
        color = np.zeros((len(ss),3), np.float32); done = np.zeros(len(ss), bool)
        for ds in [0,24,-24,48,-48,80,-80,120,-120,170,-170]:
            for us in [1.0,0.85,0.7,0.5,0.3,0.0]:
                if done.all(): break
                cand = fold(s_src + ds, lo, hi)
                px, py = point_at(cand, uu*us*(-1 if flip_u else 1), pts, s_arc, norm)
                valid = bilinear(src_valid_img[:,:,None], px, py)[:,0] > 0.98
                take = valid & ~done
                if take.any():
                    color[take] = bilinear(src, px[take], py[take]); done |= take
        return color, done
    def su(mask):
        ys, xs = np.where(mask)
        ss, uu = su_of(xs, ys, pts, s_arc, norm)
        return ys, xs, ss, uu
    def smooth(t): t = np.clip(t,0,1); return t*t*(3-2*t)
    def to_imgs(d): return {k: Image.fromarray(np.clip(v,0,255).astype(np.uint8), "RGBA") for k,v in d.items()}
    def copy_arr(): return {k: v.copy() for k,v in arr.items()}

    def joint1_a():  # tone match + 70px feather (inferred)
        d = copy_arr()
        ys,xs,ss,uu = su(arr["tail-mid"][:,:,3] > 10)
        band = (ss >= 180) & (ss <= 340)
        bys,bxs,bss,buu = su(arr["tail-base"][:,:,3] > 10)
        last = None
        for lo in range(180, 340, 20):
            bm = (bss >= lo) & (bss < lo+20); mm = band & (ss >= lo) & (ss < lo+20)
            if bm.sum() > 50: last = arr["tail-base"][bys[bm], bxs[bm], :3].mean(0)
            if last is not None and mm.sum() > 50:
                target = last - max(0, lo-240) * 0.12
                cur = d["tail-mid"][ys[mm], xs[mm], :3].mean(0)
                w = smooth((ss[mm]-180)/40) * smooth((340-ss[mm])/40)
                d["tail-mid"][ys[mm], xs[mm], :3] += (target-cur) * w[:,None] * 0.85
        ys,xs,ss,uu = su(arr["tail-base"][:,:,3] > 10)
        end = 265.4 - 40*np.abs(uu)**1.5
        d["tail-base"][ys,xs,3] = np.minimum(d["tail-base"][ys,xs,3], 255*smooth((end-ss)/70.0))
        return d
    def joint1_b():  # clone continuation + 50px feather (inferred)
        d = copy_arr()
        ys,xs,ss,uu = su(arr["tail-mid"][:,:,3] > 10)
        band = (ss >= 195) & (ss <= 345)
        color, done = clone(ss[band]-110, uu[band]*0.8, 120.0, 300.0, False)
        w = (0.85 * smooth((ss[band]-195)/35) * smooth((345-ss[band])/35)
             * smooth((1.02-np.abs(uu[band]))/0.28) * done)[:,None]
        d["tail-mid"][ys[band], xs[band], :3] = d["tail-mid"][ys[band], xs[band], :3]*(1-w) + color*0.92*w
        ys,xs,ss,uu = su(arr["tail-base"][:,:,3] > 10)
        end = 265.4 - 40*np.abs(uu)**1.5
        d["tail-base"][ys,xs,3] = np.minimum(d["tail-base"][ys,xs,3], 255*smooth((end-ss)/50.0))
        return d
    def joint2_a():  # brightness match inferred span (inferred)
        d = copy_arr()
        target = arr["tail-tip"][clean["tail-tip"]][:,:3].mean(0)
        for k in ["tail-mid","tail-tip"]:
            ys,xs,ss,uu = su(inferred[k]); sel = ss >= 480
            cur = d[k][ys[sel], xs[sel], :3].mean(0)
            gain = 1 + (np.clip(target/np.maximum(cur,1), 0.92, 1.14)-1) * 0.7
            w = smooth((ss[sel]-480)/90)[:,None]
            d[k][ys[sel], xs[sel], :3] *= (1 + (gain-1)*w)
        return d
    def joint2_b():  # de-mirror re-clone (inferred)
        d = copy_arr()
        for k in ["tail-mid","tail-tip"]:
            ys,xs,ss,uu = su(inferred[k]); sel = ss >= 470
            color, done = clone(ss[sel], uu[sel]*0.85, 300.0, 470.0, True, phase=37.0)
            w = (0.45 * smooth((ss[sel]-470)/70) * smooth((1.02-np.abs(uu[sel]))/0.28) * done)[:,None]
            d[k][ys[sel], xs[sel], :3] = d[k][ys[sel], xs[sel], :3]*(1-w) + color*0.99*w
        return d
    def joint2_c():  # kink feather softening (inferred geometry)
        d = copy_arr()
        ys,xs,ss,uu = su(arr["tail-mid"][:,:,3] > 10)
        end = 827.0 - 40*np.abs(uu)**1.5
        d["tail-mid"][ys,xs,3] = np.minimum(d["tail-mid"][ys,xs,3], 255*smooth((end-ss)/70.0))
        ys,xs,ss,uu = su(arr["tail-tip"][:,:,3] > 10)
        start = 607.3 + 40*np.abs(uu)**1.5
        d["tail-tip"][ys,xs,3] = np.minimum(d["tail-tip"][ys,xs,3], 255*smooth((ss-start)/70.0))
        return d

    def seam_metric(d):
        comp = Image.new("RGBA", (1254,1254), (0,0,0,0))
        for k in ["tail-tip","tail-mid","tail-base"]: comp.alpha_composite(to_imgs(d)[k])
        ca = np.array(comp).astype(np.float32); m = ca[:,:,3] > 200
        ys,xs,ss,uu = su(m); lum = ca[ys,xs,:3].mean(1); prof = {}
        for lo in range(200, 331, 10):
            sel = (ss >= lo) & (ss < lo+10) & (np.abs(uu) < 0.7)
            prof[lo] = round(float(lum[sel].mean()),1) if sel.sum() > 30 else None
        vals = [v for v in prof.values() if v is not None]
        step = max(abs(vals[i+1]-vals[i]) for i in range(len(vals)-1))
        return {"lum_profile_s200_330": prof, "max_adjacent_10px_step": round(step,2)}
    def span_metric(d):
        out = {}
        for name, mask in [("inferred_mid_tip", inferred["tail-mid"] | inferred["tail-tip"]),
                           ("visible_tip_clean", clean["tail-tip"])]:
            cols = [d[k][mask & (arr[k][:,:,3] > 10)][:,:3] for k in TAIL
                    if (mask & (arr[k][:,:,3] > 10)).any()]
            c = np.vstack(cols)
            out[name] = {"mean_rgb": [round(float(v),1) for v in c.mean(0)],
                         "mean_lum": round(float(c.mean()),1), "px": int(len(c))}
        return out
    def overlap_px(d):
        return {jn: int(((d[ka][:,:,3] > 10) & (d[kb][:,:,3] > 10)).sum())
                for jn,(ka,kb) in [("joint1",("tail-base","tail-mid")),("joint2",("tail-mid","tail-tip"))]}

    CANDS = {
     "joint1": [("current 现状", copy_arr(), "canonical对照;35px feather;矩形硬切/seam"),
                ("J1-A tone+70px", joint1_a(), "inferred:色调匹配+70px羽化;风险偏离master梯度"),
                ("J1-B clone+50px", joint1_b(), "inferred:克隆s-110鳞片;风险鳞行错位/重复")],
     "joint2": [("current 现状", copy_arr(), "canonical对照;偏暗/镜像重复/kink"),
                ("J2-A brightness", joint2_a(), "inferred:亮度匹配尾尖;风险洗白"),
                ("J2-B de-mirror", joint2_b(), "inferred:换fold+u镜像45%;风险新接缝"),
                ("J2-C kink-feather", joint2_c(), "inferred几何:70px长舌;风险halo/重影")],
    }
    JOINT_XY = {"joint1": (968,855), "joint2": (630,1028)}
    JOINT_PARENT = {"joint1": "tail-base", "joint2": "tail-mid"}
    manifest = {"task": "94627 joint candidate study (canonical baseline, candidate-only)",
                "baseline_head": "33863748dc6504f5a946a9430f9ca4247fb8b371",
                "canonical_sha256_before": sha_before,
                "formal_layers_modified": False, "pivots": "root blocked / mid tested-only / tip blocked",
                "poses": POSES, "sheets": [], "joint_candidates": {}, "candidate_layers": []}

    # candidate layer files (changed layers only) with sha/size/alpha coverage
    CHANGED = {"J1-A tone+70px": ["tail-base","tail-mid"], "J1-B clone+50px": ["tail-base","tail-mid"],
               "J2-A brightness": ["tail-mid","tail-tip"], "J2-B de-mirror": ["tail-mid","tail-tip"],
               "J2-C kink-feather": ["tail-mid","tail-tip"]}
    for jname, cands in CANDS.items():
        manifest["joint_candidates"][jname] = []
        for name, cand, note in cands:
            entry = {"name": name, "note": note, "neutral_overlap_px": overlap_px(cand)}
            entry.update(seam_metric(cand) if jname == "joint1" else span_metric(cand))
            manifest["joint_candidates"][jname].append(entry)
            for k in CHANGED.get(name, []):
                im = to_imgs(cand)[k]
                buf = io.BytesIO(); im.save(buf, "PNG"); data = buf.getvalue()
                fname = f"cand94627-{name.split()[0].lower()}-{k}.png.b64"
                (HERE / fname).write_text(base64.b64encode(data).decode())
                manifest["candidate_layers"].append(
                    {"file": fname, "candidate": name, "layer": k, "size": list(im.size),
                     "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest(),
                     "alpha_px_gt10": int((np.array(im)[:,:,3] > 10).sum()),
                     "status": "hypothetical/unapproved/inferred"})

    # close-up sheets: original-size 380px crops, checker + dark rows per candidate
    for jname, cands in CANDS.items():
        cell = 380
        rows = [(n, c, bg) for n, c, _ in cands for bg in ("checker", "dark")]
        sheet = Image.new("RGB", (cell*len(POSE_ORDER), 70 + cell*len(rows)), (24,24,32))
        d = ImageDraw.Draw(sheet)
        d.text((10,6), f"{jname} 候选原尺寸特写(canonical基线) 列=neutral/alternating/large/Pose09/Pose10",
               fill=(255,255,0), font=font(24))
        d.text((10,38), "每候选两行:棋盘/暗底;红十字=关节pivot;全部inferred未改正式层;Pose10全身错位非尾巴缺陷",
               fill=(200,200,200), font=font(18))
        for r, (name, cand, bg) in enumerate(rows):
            timgs = to_imgs(cand)
            for ci, pname in enumerate(POSE_ORDER):
                pose = {k: v for k, v in POSES[pname].items() if k in TAIL}
                W = transforms(pose)
                canvas = checker(1254,1254) if bg == "checker" else \
                    Image.new("RGBA", (1254,1254), (32,32,44,255))
                for k in ["tail-tip","tail-mid","tail-base"]:
                    canvas.alpha_composite(warp(timgs[k], W[k]))
                jx, jy = apply_pt(W[JOINT_PARENT[jname]], *JOINT_XY[jname])
                half = cell//2
                box = (int(max(0,jx-half)), int(max(0,jy-half)),
                       int(min(1254,jx+half)), int(min(1254,jy+half)))
                crop = Image.new("RGBA", (cell,cell), (32,32,44,255))
                crop.paste(canvas.crop(box), (box[0]-int(jx-half), box[1]-int(jy-half)))
                crop = crop.convert("RGB"); dd = ImageDraw.Draw(crop)
                dd.line([half-16,half,half+16,half], fill=(255,0,0), width=3)
                dd.line([half,half-16,half,half+16], fill=(255,0,0), width=3)
                label(crop, f"{name} {bg} | {pname}", (6,6), 18)
                sheet.paste(crop, (ci*cell, 70 + r*cell))
        manifest["sheets"].append(save_b64(sheet, f"04-{jname}-candidates-94627.jpg"))

    # full-body sheet: current + each candidate alone, 5 poses
    full_rows = [("current", copy_arr())] + \
        [(n, c) for j in CANDS.values() for n, c, _ in j[1:]]
    cell = 418
    sheet = Image.new("RGB", (cell*len(POSE_ORDER), 70 + cell*len(full_rows)), (24,24,32))
    d = ImageDraw.Draw(sheet)
    d.text((10,6), "全身对照:现状+各候选单独应用 列=neutral/alternating/large/Pose09/Pose10",
           fill=(255,255,0), font=font(24))
    d.text((10,38), "large含skirt诊断角R+12/L-12;Pose10全身非尾巴错位只记录不修尾巴;候选未组合未选定",
           fill=(200,200,200), font=font(18))
    for r, (name, cand) in enumerate(full_rows):
        timgs = {**imgs, **to_imgs(cand)}
        for ci, pname in enumerate(POSE_ORDER):
            im, _ = full_render(POSES[pname], tail_imgs=timgs)
            thumb = im.resize((cell,cell)).convert("RGB")
            label(thumb, f"{name} | {pname}", (6,6), 19)
            sheet.paste(thumb, (ci*cell, 70 + r*cell))
    manifest["sheets"].append(save_b64(sheet, "05-fullbody-candidates-94627.jpg"))

    # large-bend left skirt gap root-cause diagnostic
    pose = POSES["large"]; W = transforms(pose)
    neutral_alpha = np.zeros((1254,1254), bool)
    for k in order:
        if meta[k]["visible_px"]: neutral_alpha |= np.array(imgs[k])[:,:,3] > 10
    neutral_alpha |= (np.array(bf_tail)[:,:,3] > 10) | (np.array(bf_static)[:,:,3] > 10)
    posed_alpha = np.zeros((1254,1254), bool)
    posed_by = {}
    for k in order:
        if not meta[k]["visible_px"]: continue
        m = np.array(warp(imgs[k], W[k]))[:,:,3] > 10
        posed_by[k] = m; posed_alpha |= m
    posed_alpha |= (np.array(warp(bf_tail, W["tail-base"]))[:,:,3] > 10) | \
                   (np.array(bf_static)[:,:,3] > 10)
    # enclosed transparent holes inside posed silhouette (visible gaps),
    # NOT vacated neutral area (everything that moved would count there)
    hole = ndimage.binary_fill_holes(posed_alpha) & ~posed_alpha
    # left-skirt region of interest
    roi = np.zeros_like(hole); roi[650:1150, 150:650] = True
    lab, n = ndimage.label(hole & roi, np.ones((3,3)))
    comps = sorted(({"px": int((lab==i).sum()),
                     "bbox": [int(np.where(lab==i)[1].min()), int(np.where(lab==i)[0].min()),
                              int(np.where(lab==i)[1].max())+1, int(np.where(lab==i)[0].max())+1]}
                    for i in range(1, n+1)), key=lambda c: -c["px"])[:6]
    # who owned neutral pixels inside the largest hole?
    owners = {}
    if comps:
        big = lab == (1 + int(np.argmax([(lab==i).sum() for i in range(1, n+1)])))
        for k in order:
            v = int((big & (np.array(imgs[k])[:,:,3] > 10)).sum())
            if v: owners[k] = v
        for nm, bf in [("backfill-tailbase", bf_tail), ("backfill-static", bf_static)]:
            v = int((big & (np.array(bf)[:,:,3] > 10)).sum())
            if v: owners[nm] = v
    manifest["large_left_skirt_gap"] = {
        "pose": pose, "hole_px_in_roi": int((hole & roi).sum()),
        "top_components": comps, "neutral_owners_of_largest_hole": owners,
        "diagnosis": "见README:封闭空洞为裙摆旋转后与静态backfill/腿部之间的所有权-transform缺口,非尾巴关节问题;vacated面积另见owners"}
    im, _ = full_render(pose)
    diag = im.convert("RGB"); dd = ImageDraw.Draw(diag)
    ys, xs = np.where(hole & roi)
    arrd = np.array(diag); arrd[ys, xs] = (255, 40, 40)
    diag = Image.fromarray(arrd); dd = ImageDraw.Draw(diag)
    dd.rectangle([150,650,650,1150], outline=(255,255,0), width=3)
    label(diag, "large 红=posed轮廓内封闭透明空洞(左裙ROI)", (10,10), 22)
    manifest["sheets"].append(save_b64(diag, "06-large-skirt-gap-diagnostic.jpg"))

    sha_after = canon_sha()
    assert sha_before == sha_after, "canonical files changed!"
    manifest["canonical_sha256_after"] = sha_after
    manifest["canonical_unchanged"] = True
    (HERE / "candidate-manifest-94627.json").write_text(
        json.dumps(manifest, indent=1, ensure_ascii=False) + "\n")
    print("canonical SHA-256 unchanged: OK")
    print("manifest-94627 written")

if __name__ == "__main__":
    main()

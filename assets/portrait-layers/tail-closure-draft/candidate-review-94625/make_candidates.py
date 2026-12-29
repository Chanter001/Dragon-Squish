#!/usr/bin/env python3
"""94625 A: tail candidate-review previews ONLY (PR #43 draft).

Generates, into this directory, candidate previews for human/GPT decision:
 1) backfill component crop sheets (both pools, every component)
 2) five transform-hypothesis previews (no bone is chosen)
 3) Joint1 (2) and Joint2 (3) source-derived repair candidates
Formal draft layers / tail-meta.json / pivots are READ ONLY here; nothing
outside this directory is written. All candidate texture/geometry is
inferred (source-derived clone / tone match), not source-authentic.
Run: python3 make_candidates.py [--layers ../batch7-draft] [--tail-dir ..]
Requires Pillow + numpy + scipy (same as ownership_split.py).
"""
import argparse, base64, datetime, hashlib, io, json, math, platform, re, shlex, sys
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
# diagnostic poses: tail angles from tail_harness POSES 01/15/16/18/19;
# forearm/skirt angles are ADDED stress assumptions (labelled in-sheet),
# except Pose10 which keeps its harness full-body angles.
POSES = {
 "neutral": {},
 "alternating": {"tail-base": 15, "tail-mid": -20, "tail-tip": 25,
                 "forearm-right": 30, "skirt-right": -10, "skirt-left": 10},
 "large": {"tail-base": 20, "tail-mid": 30, "tail-tip": 35,
           "forearm-right": -25, "skirt-right": 12, "skirt-left": -12},
 "Pose09": {"tail-base": 18, "tail-mid": 28, "tail-tip": 32,
            "forearm-right": 35, "skirt-right": -8, "skirt-left": 8},
 "Pose10": {"head": 8, "arm-left": -40, "forearm-left": -35, "arm-right": 30,
            "forearm-right": 45, "wing-left": -20, "wing-right": 20,
            "tail-base": 12, "tail-mid": 20, "tail-tip": 18,
            "skirt-left": -8, "skirt-right": 8, "leg-left": -10,
            "shin-left": 14, "spine": 5, "chest": 4},
}
POSE_ORDER = list(POSES)
COLORS = [(230,60,60),(60,180,80),(60,110,240),(240,160,30),(180,70,220),(30,190,200),(240,90,160)]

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
def label(img, text, xy=(6,6), sz=20, fg=(255,255,255)):
    d = ImageDraw.Draw(img)
    tw = d.textlength(text, font=font(sz))
    d.rectangle([xy[0]-3, xy[1]-3, xy[0]+tw+6, xy[1]+sz+8], fill=(0,0,0))
    d.text(xy, text, fill=fg, font=font(sz))
    return img
OUT_DIR = HERE
def sha256_file(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()
CANONICAL = ["tail-base.png.b64","tail-mid.png.b64","tail-tip.png.b64",
 "occlusion-backfill-tailbase.png.b64","occlusion-backfill-static.png.b64","tail-meta.json"]
def canonical_hashes(tail_dir):
    # Fail closed (73524): all six canonical files must exist and be
    # readable before generation and again after; never let two
    # "unknown" values compare equal as canonical_unchanged=True.
    out = {}
    for n in CANONICAL:
        fp = tail_dir / n
        if not fp.is_file():
            raise SystemExit(f"FAIL: required canonical file missing: {fp}")
        try:
            out[n] = sha256_file(fp)
        except OSError as e:
            raise SystemExit(f"FAIL: required canonical file unreadable: {fp}: {e}")
    return out
SHA256_RE = re.compile(r"^[0-9a-f]{64}$")
def validate_input_schema(consumed, fallbacks):
    # 73527: actual consumed inputs and optional missing fallbacks are
    # separate records. A missing optional file must never appear in the
    # consumed hash map (previously as "unknown"), and every fallback
    # entry must name the file that was actually used instead, with the
    # same real SHA-256 as its consumed_inputs entry. Fail closed.
    if not isinstance(consumed, dict) or not consumed:
        raise SystemExit("FAIL: input schema: consumed_inputs missing/empty")
    for path, digest in consumed.items():
        if not isinstance(digest, str) or not SHA256_RE.match(digest):
            raise SystemExit(f"FAIL: input schema: consumed input without real SHA-256: {path}={digest!r}")
    if not isinstance(fallbacks, list):
        raise SystemExit("FAIL: input schema: optional_missing_fallbacks is not a list")
    seen = set()
    for entry in fallbacks:
        if not isinstance(entry, dict):
            raise SystemExit(f"FAIL: input schema: fallback entry not an object: {entry!r}")
        attempted = entry.get("attempted_path")
        fallback = entry.get("fallback_path")
        if entry.get("status") != "missing" or not attempted or not fallback:
            raise SystemExit(f"FAIL: input schema: fallback entry lacks missing status/paths: {entry!r}")
        if attempted in seen:
            raise SystemExit(f"FAIL: input schema: duplicate fallback entry: {attempted}")
        seen.add(attempted)
        if attempted in consumed:
            raise SystemExit(f"FAIL: input schema: missing file also listed as consumed: {attempted}")
        if fallback not in consumed:
            raise SystemExit(f"FAIL: input schema: fallback file not in consumed_inputs: {fallback}")
        if entry.get("fallback_sha256") != consumed[fallback]:
            raise SystemExit(f"FAIL: input schema: fallback SHA-256 mismatch: {fallback}")
    return {"consumed_inputs": len(consumed),
            "optional_missing_fallbacks": len(fallbacks), "unknown": 0}
def validate_manifest_file(path):
    manifest = json.loads(Path(path).read_text())
    if "input_sha256" in manifest:
        bad = [p for p, d in manifest["input_sha256"].items()
               if not isinstance(d, str) or not SHA256_RE.match(d)]
        raise SystemExit("FAIL: input schema: legacy input_sha256 present"
                         + (f" with non-SHA-256 entries: {bad}" if bad else ""))
    counts = validate_input_schema(manifest.get("consumed_inputs"),
                                   manifest.get("optional_missing_fallbacks"))
    print(f"input schema validation: PASS consumed_inputs={counts['consumed_inputs']} "
          f"optional_missing_fallbacks={counts['optional_missing_fallbacks']} unknown=0")
    return counts
def environment_info():
    import PIL, numpy, scipy
    font_path = Path(FONT)
    font_ok = font_path.is_file()
    return {"python_version": platform.python_version(),
            "python_full_version": sys.version,
            "os": platform.system() or "unknown",
            "os_release": platform.release() or "unknown",
            "platform": platform.platform() or "unknown",
            "machine": platform.machine() or "unknown",
            "python_executable": sys.executable,
            "pillow_version": PIL.__version__,
            "numpy_version": numpy.__version__,
            "scipy_version": scipy.__version__,
            "font": {"path": FONT, "available": font_ok,
                     "sha256": sha256_file(font_path) if font_ok else None,
                     "fallback": None if font_ok else "PIL ImageFont.load_default()"}}

def save_b64(img, name, quality=88):
    p = OUT_DIR / name
    img.convert("RGB").save(p, quality=quality)
    data = p.read_bytes()
    b64_bytes = base64.b64encode(data)
    (OUT_DIR / (name + ".b64")).write_bytes(b64_bytes)
    print(name, img.size, len(data), hashlib.sha256(data).hexdigest()[:12],
          name + ".b64", len(b64_bytes), hashlib.sha256(b64_bytes).hexdigest()[:12])
    return {"file": name, "b64": name + ".b64",
            "sha256_decoded_jpeg_bytes": hashlib.sha256(data).hexdigest(),
            "decoded_jpeg_bytes": len(data),
            "hash_scope_decoded": "decoded JPEG bytes",
            "sha256_b64_text_bytes": hashlib.sha256(b64_bytes).hexdigest(),
            "b64_text_bytes": len(b64_bytes),
            "hash_scope_b64": "Base64 text file bytes (.b64 as committed)",
            # back-compat alias = decoded JPEG hash
            "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--layers", default=str(HERE.parent.parent / "batch7-draft"))
    ap.add_argument("--tail-dir", default=str(HERE.parent))
    ap.add_argument("--source-commit", default="unknown",
        help="actual commit the input files came from; 'unknown' if unconfirmed (never guessed)")
    ap.add_argument("--historical-baseline", default="unknown",
        help="historical baseline for reference only, distinct from source_commit")
    ap.add_argument("--run-id", default=None, help="independent run id; default UTC timestamp")
    ap.add_argument("--out-dir", default=None,
        help="output dir inside candidate-review; default runs/<run-id> (never overwrites historical records)")
    ap.add_argument("--validate-manifest", default=None,
        help="only validate a manifest's consumed_inputs/optional_missing_fallbacks schema, then exit")
    a = ap.parse_args()
    if a.validate_manifest:
        validate_manifest_file(a.validate_manifest)
        return
    layers_dir, tail_dir = Path(a.layers), Path(a.tail_dir)
    run_id = a.run_id or datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    global OUT_DIR
    OUT_DIR = Path(a.out_dir) if a.out_dir else HERE / "runs" / run_id
    if HERE not in OUT_DIR.resolve().parents and OUT_DIR.resolve() != HERE:
        raise SystemExit(f"out-dir must be inside candidate-review dir: {OUT_DIR}")
    canonical_before = canonical_hashes(tail_dir)  # fail before creating output
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    consumed_inputs = {}
    optional_missing_fallbacks = []
    def record_consumed(path):
        # Only files actually read and used in generation belong here,
        # always with a real SHA-256; a missing required input fails.
        path = Path(path)
        if not path.is_file():
            raise SystemExit(f"FAIL: required input missing: {path}")
        consumed_inputs[str(path)] = sha256_file(path)
    def record_optional_missing(attempted, fallback):
        # Attempted-but-absent optional file: record the missing status
        # and the actual fallback file used instead (never "unknown").
        attempted, fallback = Path(attempted), Path(fallback)
        if any(e["attempted_path"] == str(attempted) for e in optional_missing_fallbacks):
            return
        optional_missing_fallbacks.append({
            "attempted_path": str(attempted), "status": "missing",
            "fallback_path": str(fallback),
            "fallback_sha256": sha256_file(fallback)})
    record_consumed(layers_dir / "batch7-meta.json"); record_consumed(tail_dir / "tail-meta.json")
    record_consumed(HERE.parent / "texture_repair.py")
    record_consumed(Path(__file__).resolve())
    meta = json.loads((layers_dir / "batch7-meta.json").read_text())
    tmeta = json.loads((tail_dir / "tail-meta.json").read_text())
    pivots = {k: tuple(v["pivot"]) for k, v in tmeta["layers"].items()}
    for k, v in pivots.items(): meta[k]["pivot_candidate"] = list(v)
    order = sorted(meta, key=lambda k: meta[k]["z_order"])
    def load_layer(directory, name, probe_optional_png=False):
        # 73525: committed .png.b64 is the canonical source; a stray local
        # .png may be a different (post-split) version and must not win.
        # 73527: the file actually decoded is a consumed input; an absent
        # optional .png (probed for the batch7 tail originals) or an
        # absent .png.b64 is an optional_missing_fallbacks entry naming
        # the fallback actually used. Neither present fails closed.
        b64 = directory / f"{name}.png.b64"
        p = directory / f"{name}.png"
        if b64.is_file():
            record_consumed(b64)
            if probe_optional_png and not p.is_file():
                record_optional_missing(p, b64)
            return Image.open(io.BytesIO(base64.b64decode(b64.read_bytes()))).convert("RGBA")
        if p.is_file():
            record_consumed(p)
            record_optional_missing(b64, p)
            return Image.open(p).convert("RGBA")
        raise SystemExit(f"FAIL: required layer missing (neither .png.b64 nor .png): {b64} / {p}")
    imgs = {}
    for k in order:
        imgs[k] = load_layer(tail_dir if k in TAIL else layers_dir, k)
    bf_static = load_layer(tail_dir, "occlusion-backfill-static")
    bf_tail = load_layer(tail_dir, "occlusion-backfill-tailbase")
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

    # ---------- components ----------
    def components(img, prefix):
        arr = np.array(img); m = arr[:, :, 3] > 10
        lab, n = ndimage.label(m, np.ones((3,3)))
        comps = []
        for i in range(1, n+1):
            cm = lab == i; ys, xs = np.where(cm)
            comps.append({"mask": cm, "px": int(cm.sum()),
                          "bbox": [int(xs.min()), int(ys.min()), int(xs.max())+1, int(ys.max())+1]})
        comps.sort(key=lambda c: -c["px"])
        for j, c in enumerate(comps):
            c["id"] = f"{prefix}{j+1}"
            dil = ndimage.binary_dilation(c["mask"], np.ones((3,3))) & ~c["mask"]
            adj = []
            for k in order:
                v = int((dil & LAYER_MASKS[k]).sum())
                if v: adj.append([k, v])
            c["adjacent"] = sorted(adj, key=lambda t: -t[1])[:5]
            c["mean_rgb"] = [round(float(v),1) for v in arr[c["mask"]][:, :3].mean(0)]
        return comps
    LAYER_MASKS = {k: np.array(imgs[k])[:, :, 3] > 10 for k in order}
    S = components(bf_static, "S"); T = components(bf_tail, "T")
    INTERP = {
     "S1": "布料垂坠(已证非尾巴);候选:袖子/荷叶边(forearm-right) 或 裙身垂片(skirt-right),未选",
     "S2": "裙摆下缘块;候选:skirt-left 裙摆 或 尾尖上方布料/阴影,未选",
     "S3": "裙拖上缘条;候选:skirt-right 裙拖 或 tail-mid 下缘邻接布料,未选",
     "S4": "蕾丝条;候选:skirt-left 蕾丝 或 尾尖背缘邻接,未选",
     "S5": "蕾丝/裙摆碎片;候选:skirt-left 或 尾尖邻接,未选",
     "S6": "深色裙摆碎片;候选:skirt-left 裙摆阴影 或 尾鳍阴影,未选",
    }
    for c in T:
        INTERP[c["id"]] = "≤3px 碎点;候选:抗锯齿残留(可删) 或 相邻段边缘,未选"
    manifest = {"task": "94625-A candidate review only", "run_id": run_id,
                "generated_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
                "source_commit": a.source_commit or "unknown",
                "historical_baseline": a.historical_baseline or "unknown",
                "generator": {"path": str(Path(__file__).resolve()),
                              "sha256": sha256_file(Path(__file__).resolve())},
                "command": shlex.join([sys.executable] + sys.argv),
                "environment": environment_info(),
                "parameters": vars(a),
                "consumed_inputs": consumed_inputs,
                "optional_missing_fallbacks": optional_missing_fallbacks,
                "canonical_sha256_before": canonical_before,
                "formal_layers_modified": False, "pivots_modified": False,
                "poses_diagnostic_assumptions": POSES, "components": {}, "sheets": []}
    for pool, comps in [("occlusion-backfill-static", S), ("occlusion-backfill-tailbase", T)]:
        manifest["components"][pool] = [
            {"id": c["id"], "px": c["px"], "bbox": c["bbox"], "mean_rgb": c["mean_rgb"],
             "adjacent_layers_boundary_px": c["adjacent"], "candidate_interpretation": INTERP[c["id"]]}
            for c in comps]

    # neutral composite for context crops
    def full_render(pose, tail_imgs=None, bf_assign=None):
        """bf_assign: list of (component_img, bone_or_None) drawn after tail-base."""
        W = transforms(pose)
        pres = Image.new("RGBA", (1254,1254), (32,32,44,255))
        for k in order:
            if meta[k]["visible_px"] == 0: continue
            src = (tail_imgs or imgs)[k]
            pres.alpha_composite(warp(src, W[k]))
            if k == "tail-base" and bf_assign is not None:
                for cimg, bone in bf_assign:
                    pres.alpha_composite(warp(cimg, W[bone]) if bone else cimg)
        return pres, W
    def comp_img(pool_img, c):
        arr = np.zeros((1254,1254,4), np.uint8)
        arr[c["mask"]] = np.array(pool_img)[c["mask"]]
        return Image.fromarray(arr, "RGBA")
    current_assign = [(bf_tail, "tail-base"), (bf_static, None)]
    neutral, _ = full_render({}, bf_assign=current_assign)

    # ---------- 1) component crop sheets ----------
    for pool_name, pool_img, comps, fname in [
            ("static池", bf_static, S, "01-backfill-components-static.jpg"),
            ("tailbase池(碎点)", bf_tail, T, "01-backfill-components-tailbase.jpg")]:
        cell, head = 360, 64
        sheet = Image.new("RGB", (cell*3, head + cell*len(comps)), (24,24,32))
        d = ImageDraw.Draw(sheet)
        d.text((10,8), f"backfill {pool_name} 连通域三视图:原图上下文(红框) | 透明棋盘隔离 | ownership(本域彩色/他域灰)",
               fill=(255,255,0), font=font(22))
        d.text((10,36), "候选解释不选骨骼;像素为exact master px;ID按像素降序(本表新ID)", fill=(200,200,200), font=font(18))
        for r, c in enumerate(comps):
            x0,y0,x1,y1 = c["bbox"]; cx, cy = (x0+x1)//2, (y0+y1)//2
            half = max(90, (max(x1-x0, y1-y0)//2) + 45)
            box = (max(0,cx-half), max(0,cy-half), min(1254,cx+half), min(1254,cy+half))
            ctx = neutral.crop(box).resize((cell,cell)).convert("RGB")
            dd = ImageDraw.Draw(ctx); sc = cell/(box[2]-box[0])
            dd.rectangle([(x0-box[0])*sc,(y0-box[1])*sc,(x1-box[0])*sc,(y1-box[1])*sc], outline=(255,40,40), width=3)
            iso_bg = checker(cell, cell)
            iso = comp_img(pool_img, c).crop(box).resize((cell,cell), Image.NEAREST if c["px"]<=3 else Image.BILINEAR)
            iso_bg.alpha_composite(iso); iso = iso_bg.convert("RGB")
            own = Image.new("RGBA", (1254,1254), (32,32,44,255))
            own_arr = np.array(own)
            for j, oc in enumerate(comps):
                own_arr[oc["mask"]] = (*COLORS[j % len(COLORS)], 255) if oc is c else (110,110,110,255)
            own = Image.fromarray(own_arr).crop(box).resize((cell,cell), Image.NEAREST).convert("RGB")
            if c["px"] <= 3:  # marker so 1-3px specks are findable
                for im in (iso, own):
                    dd = ImageDraw.Draw(im)
                    dd.ellipse([cell//2-26, cell//2-26, cell//2+26, cell//2+26], outline=(255,40,40), width=3)
            for ci, im in enumerate([ctx, iso, own]):
                sheet.paste(im, (ci*cell, head + r*cell))
            label(sheet, f"{c['id']} {c['px']}px bbox{c['bbox']}", (8, head + r*cell + 6), 20)
            label(sheet, INTERP[c["id"]], (8, head + r*cell + cell - 34), 17)
        manifest["sheets"].append(save_b64(sheet, fname))

    # ---------- 2) five transform hypotheses ----------
    s_img = {c["id"]: comp_img(bf_static, c) for c in S}
    def pick(ids, bone):  # canonical pools may lack historical component ids
        return [(s_img[i], bone) for i in ids if i in s_img]
    t_all = bf_tail
    HYPO = [
     ("H1 布料静态(现状)", "全部static池不动;碎点跟tail-base",
      lambda: [(t_all,"tail-base")] + [(s_img[c["id"]], None) for c in S]),
     ("H2 跟sleeve/forearm", "S1跟forearm-right;其余static;碎点tail-base",
      lambda: [(t_all,"tail-base")] + pick(["S1"],"forearm-right") +
              [(s_img[c["id"]], None) for c in S if c["id"] != "S1"]),
     ("H3 跟skirt", "S1/S3跟skirt-right;S2/S4/S5/S6跟skirt-left;碎点tail-base",
      lambda: [(t_all,"tail-base")] + pick(["S1","S3"],"skirt-right") + pick(["S2","S4","S5","S6"],"skirt-left")),
     ("H4 尾尖跟tail-tip", "S2/S4/S5/S6跟tail-tip;S1/S3 static;碎点tail-base",
      lambda: [(t_all,"tail-base")] + pick(["S1","S3"],None) + pick(["S2","S4","S5","S6"],"tail-tip")),
     ("H5 混合拆独立对象", "每域独立对象:S1=forearm,S3=skirt-R,左裙摆=skirt-L,碎点独立static",
      lambda: [(t_all,None)] + pick(["S1"],"forearm-right") + pick(["S3"],"skirt-right") + pick(["S2","S4","S5","S6"],"skirt-left")),
    ]
    cell = 418
    sheet = Image.new("RGB", (cell*len(POSE_ORDER), 70 + cell*len(HYPO)), (24,24,32))
    d = ImageDraw.Draw(sheet)
    d.text((10,6), "五种transform假设纯预览(不选骨骼) 列=neutral/alternating/large/Pose09/Pose10", fill=(255,255,0), font=font(24))
    d.text((10,38), "诊断假设角:alternating forearm+30 skirtR-10/L+10;large forearm-25 skirtR+12/L-12;Pose09 forearm+35 skirtR-8/L+8;Pose10用harness原角",
           fill=(200,200,200), font=font(18))
    hypo_metrics = {}
    orig_mask = np.array(bf_static)[:,:,3] > 10
    for r, (name, desc, mk) in enumerate(HYPO):
        hypo_metrics[name] = {}
        for ci, pname in enumerate(POSE_ORDER):
            pose = POSES[pname]; assign = mk()
            im, W = full_render(pose, bf_assign=assign)
            thumb = im.resize((cell,cell)).convert("RGB")
            label(thumb, f"{name} | {pname}", (6,6), 19)
            if ci == 0: label(thumb, desc, (6, cell-36), 17)
            sheet.paste(thumb, (ci*cell, 70 + r*cell))
            # vacated px: original static-pool px no longer covered by moved pool
            moved = Image.new("RGBA", (1254,1254), (0,0,0,0))
            for cimg, bone in assign:
                moved.alpha_composite(warp(cimg, W[bone]) if bone else cimg)
            mm = np.array(moved)[:,:,3] > 10
            hypo_metrics[name][pname] = {"vacated_original_px": int((orig_mask & ~mm).sum()),
                                         "pool_px": int(mm.sum())}
    manifest["transform_hypotheses"] = {"descriptions": {n: dsc for n, dsc, _ in HYPO},
                                        "vacated_px_note": "原static池位置被腾空的像素数(越大=与原位偏离越大,非好坏判据)",
                                        "metrics": hypo_metrics}
    manifest["sheets"].append(save_b64(sheet, "02-transform-hypotheses.jpg"))

    # ---------- candidate tail layers (preview copies only) ----------
    arr = {k: np.array(imgs[k]).astype(np.float32) for k in TAIL}
    clean, inferred = {}, {}
    for k in TAIL:
        # batch7 original, b64-first; the optional batch7 tail .png is
        # absent in a clean checkout, so it is recorded as a missing
        # fallback (actual source: the .png.b64), not as a consumed hash.
        orig = np.array(load_layer(layers_dir, k, probe_optional_png=True))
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

    # Joint1-A: tone-matched mid underlap + wider base feather (70px)
    def joint1_a():
        d = copy_arr()
        ys,xs,ss,uu = su(arr["tail-mid"][:,:,3] > 10)
        band = (ss >= 180) & (ss <= 340)
        # per-s-bin mean color of base (source) vs mid; shift mid toward base
        bys,bxs,bss,buu = su(arr["tail-base"][:,:,3] > 10)
        last_target = None
        for lo in range(180, 340, 20):
            bm = (bss >= lo) & (bss < lo+20); mm = band & (ss >= lo) & (ss < lo+20)
            if bm.sum() > 50:
                last_target = arr["tail-base"][bys[bm], bxs[bm], :3].mean(0)
            if last_target is not None and mm.sum() > 50:
                # beyond tongue end (s>~260) extrapolate base tone with a
                # gentle master-like gradient decay (inferred, labelled)
                target = last_target - max(0, lo-240) * 0.12
                cur = d["tail-mid"][ys[mm], xs[mm], :3].mean(0)
                w = smooth((ss[mm]-180)/40) * smooth((340-ss[mm])/40)
                d["tail-mid"][ys[mm], xs[mm], :3] += (target-cur) * w[:,None] * 0.85
        ys,xs,ss,uu = su(arr["tail-base"][:,:,3] > 10)
        end = 265.4 - 40*np.abs(uu)**1.5
        factor = smooth((end-ss)/70.0)
        d["tail-base"][ys,xs,3] = np.minimum(d["tail-base"][ys,xs,3], 255*factor)
        return d
    # Joint1-B: clone-continuation band in mid (source s-110) + 50px feather
    def joint1_b():
        d = copy_arr()
        ys,xs,ss,uu = su(arr["tail-mid"][:,:,3] > 10)
        band = (ss >= 195) & (ss <= 345)
        color, done = clone(ss[band]-110, uu[band]*0.8, 120.0, 300.0, False)
        color = color * 0.92
        w = (0.85 * smooth((ss[band]-195)/35) * smooth((345-ss[band])/35)
             * smooth((1.02-np.abs(uu[band]))/0.28) * done)[:,None]
        d["tail-mid"][ys[band], xs[band], :3] = d["tail-mid"][ys[band], xs[band], :3]*(1-w) + color*w
        ys,xs,ss,uu = su(arr["tail-base"][:,:,3] > 10)
        end = 265.4 - 40*np.abs(uu)**1.5
        d["tail-base"][ys,xs,3] = np.minimum(d["tail-base"][ys,xs,3], 255*smooth((end-ss)/50.0))
        return d
    # Joint2-A: brightness/tone match of inferred span toward visible tip
    def joint2_a():
        d = copy_arr()
        tip_clean = clean["tail-tip"]
        target = arr["tail-tip"][tip_clean][:,:3].mean(0)
        for k in ["tail-mid","tail-tip"]:
            ys,xs,ss,uu = su(inferred[k])
            sel = ss >= 480
            cur = d[k][ys[sel], xs[sel], :3].mean(0)
            gain = 1 + (np.clip(target/np.maximum(cur,1), 0.92, 1.14)-1) * 0.7
            w = smooth((ss[sel]-480)/90)[:,None]
            d[k][ys[sel], xs[sel], :3] *= (1 + (gain-1)*w)
        return d
    # Joint2-B: de-mirror re-clone (different fold + u-flip + phase), 50% blend
    def joint2_b():
        d = copy_arr()
        for k in ["tail-mid","tail-tip"]:
            ys,xs,ss,uu = su(inferred[k])
            sel = ss >= 470
            color, done = clone(ss[sel], uu[sel]*0.85, 300.0, 470.0, True, phase=37.0)
            w = (0.45 * smooth((ss[sel]-470)/70)
                 * smooth((1.02-np.abs(uu[sel]))/0.28) * done)[:,None]
            d[k][ys[sel], xs[sel], :3] = d[k][ys[sel], xs[sel], :3]*(1-w) + color*0.99*w
        return d
    # Joint2-C: kink softening - longer tongues both sides of joint2 (70px)
    def joint2_c():
        d = copy_arr()
        ys,xs,ss,uu = su(arr["tail-mid"][:,:,3] > 10)   # mid distal end 827
        end = 827.0 - 40*np.abs(uu)**1.5
        d["tail-mid"][ys,xs,3] = np.minimum(d["tail-mid"][ys,xs,3], 255*smooth((end-ss)/70.0))
        ys,xs,ss,uu = su(arr["tail-tip"][:,:,3] > 10)   # tip proximal start 607.3
        start = 607.3 + 40*np.abs(uu)**1.5
        d["tail-tip"][ys,xs,3] = np.minimum(d["tail-tip"][ys,xs,3], 255*smooth((ss-start)/70.0))
        return d

    def seam_metric(d):
        """Neutral composite luminance profile vs s near joint1; max 10px-bin step."""
        comp = Image.new("RGBA", (1254,1254), (0,0,0,0))
        for k in ["tail-tip","tail-mid","tail-base"]:
            comp.alpha_composite(to_imgs(d)[k])
        ca = np.array(comp).astype(np.float32); m = ca[:,:,3] > 200
        ys,xs,ss,uu = su(m)
        lum = ca[ys,xs,:3].mean(1)
        prof = {}
        for lo in range(200, 331, 10):
            sel = (ss >= lo) & (ss < lo+10) & (np.abs(uu) < 0.7)
            prof[lo] = round(float(lum[sel].mean()),1) if sel.sum() > 30 else None
        vals = [v for v in prof.values() if v is not None]
        step = max(abs(vals[i+1]-vals[i]) for i in range(len(vals)-1)) if len(vals) > 1 else None
        return {"lum_profile_s200_330": prof, "max_adjacent_10px_step": round(step,2) if step else None}
    def span_metric(d):
        out = {}
        for name, mask in [("inferred_mid_tip", inferred["tail-mid"] | inferred["tail-tip"]),
                           ("visible_tip_clean", clean["tail-tip"])]:
            cols = []
            for k in TAIL:
                mm = mask & (arr[k][:,:,3] > 10)
                if mm.any(): cols.append(d[k][mm][:,:3])
            c = np.vstack(cols)
            out[name] = {"mean_rgb": [round(float(v),1) for v in c.mean(0)],
                         "mean_lum": round(float(c.mean()),1), "px": int(len(c))}
        return out
    def overlap_px(d):
        res = {}
        for jn, (ka, kb) in [("joint1", ("tail-base","tail-mid")), ("joint2", ("tail-mid","tail-tip"))]:
            res[jn] = int(((d[ka][:,:,3] > 10) & (d[kb][:,:,3] > 10)).sum())
        return res

    CANDS = {
     "joint1": [("现状 current", copy_arr(), "35px feather;斜向色调阶梯seam"),
                ("J1-A 色调匹配+70px羽化", joint1_a(), "inferred:mid重叠带按s分箱向base源色调匹配;风险:偏离master色调梯度"),
                ("J1-B 克隆延续+50px羽化", joint1_b(), "inferred:mid带克隆s-110源鳞片;风险:鳞片行可能错位/重复")],
     "joint2": [("现状 current", copy_arr(), "隐藏段偏暗/镜像重复/alternating kink"),
                ("J2-A 亮度色调匹配", joint2_a(), "inferred:推断段增益向可见尾尖均色(上限1.14);风险:洗白/偏离master"),
                ("J2-B 去镜像重克隆", joint2_b(), "inferred:换fold[300,470]+u镜像+相位37,45%混合;风险:新接缝/鳞向"),
                ("J2-C kink羽化软化", joint2_c(), "inferred几何:joint2两侧70px长舌羽化;风险:光晕/重影鳞片")],
    }
    JOINT_XY = {"joint1": (968,855), "joint2": (630,1028)}
    JOINT_PARENT = {"joint1": "tail-base", "joint2": "tail-mid"}
    manifest["joint_candidates"] = {}
    for jname, cands in CANDS.items():
        cell = 380
        sheet = Image.new("RGB", (cell*len(POSE_ORDER), 70 + cell*len(cands)), (24,24,32))
        d = ImageDraw.Draw(sheet)
        d.text((10,6), f"{jname} 候选对照(尾巴隔离棋盘,红十字=关节pivot) 列=neutral/alternating/large/Pose09/Pose10",
               fill=(255,255,0), font=font(24))
        d.text((10,38), "全部候选为inferred(source-derived),未改正式图层/meta/pivot;Pose10尾角为harness原角",
               fill=(200,200,200), font=font(18))
        manifest["joint_candidates"][jname] = []
        for r, (name, cand, note) in enumerate(cands):
            timgs = to_imgs(cand)
            entry = {"name": name, "note": note, "neutral_overlap_px": overlap_px(cand)}
            entry.update(seam_metric(cand) if jname == "joint1" else span_metric(cand))
            manifest["joint_candidates"][jname].append(entry)
            for ci, pname in enumerate(POSE_ORDER):
                pose = {k: v for k, v in POSES[pname].items() if k in TAIL or k in ("spine","chest","pelvis")}
                W = transforms(pose)
                canvas = checker(1254,1254)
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
                label(crop, f"{name} | {pname}", (6,6), 19)
                if ci == 0: label(crop, note, (6, cell-36), 16)
                sheet.paste(crop, (ci*cell, 70 + r*cell))
        manifest["sheets"].append(save_b64(sheet, f"03-{jname}-candidates.jpg"))

    canonical_after = canonical_hashes(tail_dir)
    manifest["canonical_sha256_after"] = canonical_after
    manifest["canonical_unchanged"] = canonical_after == canonical_before
    manifest["output_sha256"] = {sh["file"]: {
        "sha256_decoded_jpeg_bytes": sh["sha256_decoded_jpeg_bytes"],
        "decoded_jpeg_bytes": sh["decoded_jpeg_bytes"],
        "b64_file": sh["b64"],
        "sha256_b64_text_bytes": sh["sha256_b64_text_bytes"],
        "b64_text_bytes": sh["b64_text_bytes"]} for sh in manifest["sheets"]}
    counts = validate_input_schema(manifest["consumed_inputs"],
                                   manifest["optional_missing_fallbacks"])
    mpath = OUT_DIR / f"candidate-manifest-{run_id}.json"
    if mpath.exists():
        raise SystemExit(f"refusing to overwrite existing manifest: {mpath}")
    mpath.write_text(json.dumps(manifest, indent=1, ensure_ascii=False) + "\n")
    print(f"input schema validation: PASS consumed_inputs={counts['consumed_inputs']} "
          f"optional_missing_fallbacks={counts['optional_missing_fallbacks']} unknown=0")
    print(f"manifest written: {mpath}")
    print("canonical unchanged:", manifest["canonical_unchanged"])
    if not manifest["canonical_unchanged"]:
        raise SystemExit("FAIL: canonical files changed during candidate generation")

if __name__ == "__main__":
    main()

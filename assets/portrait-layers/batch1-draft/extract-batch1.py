#!/usr/bin/env python3
"""Reproducible Batch 1 layer extraction (draft, acceptance-fix pass).

Reads the approved master from the repository (no uncommitted master.png):
    assets/银白龙姬与云灵伙伴(2).png
Writes five 1254x1254 RGBA draft layers next to this script plus previews/.
Method: hand-placed polygons (screen-direction left/right) intersected with
master alpha and colour guards, enclosed-hole filling for near-white
highlight pinholes, diffusion inpainting for face hidden under the fringe.
Companion is the isolated alpha connected component. Requires Pillow+numpy.
"""
import os
from collections import deque
import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
MASTER = os.path.normpath(os.path.join(HERE, "..", "..", "银白龙姬与云灵伙伴(2).png"))
im = Image.open(MASTER).convert("RGBA")
W, H = im.size
assert (W, H) == (1254, 1254), (W, H)
a = np.array(im).astype(int)
alpha = a[:, :, 3] > 10
R, G, B = a[:, :, 0], a[:, :, 1], a[:, :, 2]
skin = alpha & (R - B > 8) & (R > 150)

def poly(points):
    m = Image.new("L", (W, H), 0)
    ImageDraw.Draw(m).polygon(points, fill=255)
    return np.array(m) > 0

def box(x0, y0, x1, y1):
    m = np.zeros((H, W), bool); m[y0:y1, x0:x1] = True; return m

def fill_enclosed_holes(mask):
    ys, xs = np.where(mask)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    sub = mask[y0:y1, x0:x1]; seen = np.zeros_like(sub); out = mask.copy()
    for sy in range(sub.shape[0]):
        for sx in range(sub.shape[1]):
            if seen[sy, sx] or sub[sy, sx]:
                continue
            q = deque([(sx, sy)]); seen[sy, sx] = True; comp = []; touches = False
            while q:
                x, y = q.popleft(); comp.append((x, y))
                if x == 0 or y == 0 or x == sub.shape[1] - 1 or y == sub.shape[0] - 1:
                    touches = True
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < sub.shape[1] and 0 <= ny < sub.shape[0] and not seen[ny, nx] and not sub[ny, nx]:
                        seen[ny, nx] = True; q.append((nx, ny))
            if not touches:
                for x, y in comp:
                    out[y0 + y, x0 + x] = True
    return out

def drop_small(mask, min_px=60):
    keep = np.zeros_like(mask)
    ys, xs = np.where(mask)
    pts = set(zip(xs.tolist(), ys.tolist()))
    while pts:
        seed = pts.pop(); q = deque([seed]); comp = [seed]
        while q:
            x, y = q.popleft()
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                n = (x + dx, y + dy)
                if n in pts:
                    pts.discard(n); q.append(n); comp.append(n)
        if len(comp) >= min_px:
            for x, y in comp:
                keep[y, x] = True
    return keep

def inpaint(mask, known, source=None):
    if source is None:
        source = known
    out = np.array(im).astype(float)
    fill = mask & ~known
    if fill.any():
        for c in range(3):
            out[:, :, c] = np.where(source & mask, out[:, :, c], 0)
        w = (source & mask).astype(float)
        ys, xs = np.where(mask)
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        sub = out[y0:y1, x0:x1]; subw = w[y0:y1, x0:x1]; subfill = fill[y0:y1, x0:x1].copy()
        for _ in range(600):
            if not subfill.any():
                break
            acc = np.zeros_like(sub[:, :, :3]); wacc = np.zeros_like(subw)
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                acc += np.roll(sub[:, :, :3] * subw[:, :, None], (dy, dx), (0, 1))
                wacc += np.roll(subw, (dy, dx), (0, 1))
            upd = subfill & (wacc > 0)
            if not upd.any():
                break
            sub[:, :, :3] = np.where(upd[:, :, None], acc / np.maximum(wacc, 1e-6)[:, :, None], sub[:, :, :3])
            subw = np.where(upd, 1.0, subw); subfill = subfill & ~upd
        out[y0:y1, x0:x1] = sub
    # Smooth diffusion stripes in repainted area, keep known pixels verbatim.
    med = np.median(out[source & mask][:, :3], axis=0) if (source & mask).any() else np.array([255, 255, 255])
    padded = out.copy(); padded[~mask, :3] = med
    img = Image.fromarray(np.clip(padded, 0, 255).astype("uint8"))
    from PIL import ImageFilter
    blurred = np.array(img.filter(ImageFilter.GaussianBlur(6))).astype(float)
    repaint = mask & ~known
    out = np.where(repaint[:, :, None], blurred, out)
    if source is not known:  # head repaint: lift toward lit forehead skin
        lit = np.array([252.0, 232.0, 226.0])
        out[:, :, :3] = np.where(repaint[:, :, None],
                                  0.45 * out[:, :, :3] + 0.55 * lit, out[:, :, :3])
    out[:, :, 3] = np.where(mask, 255, 0)
    return out

def save_layer(name, mask, known, source=None):
    rgba = inpaint(mask, known, source)
    rgba = np.where((known & alpha)[:, :, None], np.array(im).astype(float), rgba)
    rgba[~mask] = 0
    img = Image.fromarray(np.clip(rgba, 0, 255).astype("uint8"))
    img.save(os.path.join(HERE, name + ".png"))
    ys, xs = np.where(mask)
    print(name, "px", int(mask.sum()), "bbox", int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max()))
    return img

# companion: isolated alpha component
companion = np.zeros((H, W), bool); q = deque([(900, 170)]); companion[170, 900] = True
while q:
    x, y = q.popleft()
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        nx, ny = x + dx, y + dy
        if 0 <= nx < W and 0 <= ny < H and not companion[ny, nx] and alpha[ny, nx]:
            companion[ny, nx] = True; q.append((nx, ny))

# head: complete face, fringe-hidden forehead/cheeks repainted
face = poly([(530, 132), (560, 116), (618, 116), (652, 138), (660, 182),
             (638, 210), (602, 224), (562, 218), (534, 198), (520, 166)])
eye_boxes = box(530, 148, 572, 190) | box(598, 142, 652, 188)
mouth = box(575, 192, 605, 212)
sat = np.maximum(np.maximum(R, G), B) - np.minimum(np.minimum(R, G), B)
feature = alpha & (eye_boxes | mouth) & (((B - R > 35) & (R < 200)) | (R < 120))
head_known = face & (skin | feature)

horn_l = poly([(492, 28), (540, 34), (556, 138), (518, 152), (492, 108)])
horn_r = poly([(636, 6), (690, 20), (714, 118), (674, 144), (640, 98)])
ear_r = poly([(660, 158), (750, 160), (750, 192), (662, 192)])

left_region = poly([(505, 85), (548, 90), (552, 160), (545, 240), (540, 300),
                    (520, 305), (512, 240), (500, 180), (498, 120)])
left = drop_small(fill_enclosed_holes(left_region & alpha & ~skin & ~box(525, 150, 572, 190)))

right_region = poly([(625, 100), (665, 105), (678, 170), (668, 250),
                     (655, 304), (638, 300), (636, 230), (626, 170)])
ornament = poly([(654, 104), (722, 108), (730, 156), (690, 170), (654, 150)])
right = drop_small(fill_enclosed_holes((right_region | ornament) & alpha & ~skin & ~ear_r & ~eye_boxes))

scalp = poly([(485, 80), (560, 48), (650, 58), (686, 106), (640, 92), (545, 88), (495, 114)])
back_l = poly([(470, 180), (520, 220), (505, 310), (455, 370), (400, 402), (385, 345), (435, 285), (455, 225)])
back_l_low = poly([(382, 382), (452, 360), (474, 432), (424, 502), (352, 542), (330, 472), (358, 420)])
back_r = poly([(674, 158), (742, 198), (806, 262), (828, 312), (778, 322), (720, 298), (682, 242)])
back_c = poly([(634, 314), (700, 330), (716, 432), (660, 452), (634, 390)])
# back_l_low excluded: recheck shows that mass is wing membrane, not hair.
back = (scalp | back_l | back_r | back_c) & alpha
back = drop_small(fill_enclosed_holes(back & ~left & ~right & ~face & ~horn_l & ~horn_r & ~ear_r & ~skin))

layers = {"head": (face, head_known), "hair-back": (back, back & alpha),
          "hair-side-left": (left, left & alpha), "hair-side-right": (right, right & alpha),
          "companion": (companion, companion & alpha)}
imgs = {k: save_layer(k, m, kn, face & skin if k == "head" else None) for k, (m, kn) in layers.items()}

os.makedirs(os.path.join(HERE, "previews"), exist_ok=True)
def checker(w, h, s=16):
    c = Image.new("RGB", (w, h), (255, 255, 255)); d = ImageDraw.Draw(c)
    for y in range(0, h, s):
        for x in range(0, w, s):
            if (x // s + y // s) % 2:
                d.rectangle([x, y, x + s, y + s], fill=(198, 198, 198))
    return c

order = ["hair-back", "head", "hair-side-left", "hair-side-right", "companion"]
comp = checker(W, H, 32)
for k in order:
    comp.paste(imgs[k], (0, 0), imgs[k])
comp.save(os.path.join(HERE, "previews", "composite-5layer.png"))
for k in order:
    p = checker(W, H, 32); p.paste(imgs[k], (0, 0), imgs[k])
    p.save(os.path.join(HERE, "previews", k + "-transparent-preview.png"))
print("done")

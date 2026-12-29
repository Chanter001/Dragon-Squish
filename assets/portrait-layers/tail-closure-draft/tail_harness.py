#!/usr/bin/env python3
"""Tail pose QA harness. Repo-relative defaults; override with CLI args.
Run from a clean checkout: python3 assets/portrait-layers/tail-closure-draft/tail_harness.py
Requires Pillow + numpy. Does not modify production runtime/manifest."""
import argparse, json, math
from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np
HERE=Path(__file__).resolve().parent
REPO=HERE.parents[2]  # assets/portrait-layers/tail-closure-draft -> repo root
PARENT={"root":None,"pelvis":"root","spine":"pelvis","chest":"spine","neck":"chest","head":"neck",
"ear-left":"head","ear-right":"head","horn-left":"head","horn-right":"head","hair-back":"head",
"hair-side-left":"head","hair-side-right":"head","hair-bang-left":"head","hair-bang-right":"head",
"arm-left":"chest","forearm-left":"arm-left","hand-left":"forearm-left","arm-right":"chest",
"forearm-right":"arm-right","hand-right":"forearm-right","leg-left":"pelvis","shin-left":"leg-left",
"foot-left":"shin-left","leg-right":"pelvis","shin-right":"leg-right","foot-right":"shin-right",
"tail-base":"pelvis","tail-mid":"tail-base","tail-tip":"tail-mid","wing-left":"chest","wing-right":"chest",
"skirt-left":"pelvis","skirt-right":"pelvis","companion":"root"}
POSES={"01-rest":{},
"02-base+15":{"tail-base":15},"03-base-15":{"tail-base":-15},
"04-mid+20":{"tail-mid":20},"05-mid-20":{"tail-mid":-20},
"06-tip+25":{"tail-tip":25},"07-tip-25":{"tail-tip":-25},
"08-same-dir":{"tail-base":12,"tail-mid":18,"tail-tip":22},
"09-alternating":{"tail-base":15,"tail-mid":-20,"tail-tip":25},
"10-large-bend":{"tail-base":20,"tail-mid":30,"tail-tip":35},
"11-pose09-regression":{"tail-base":18,"tail-mid":28,"tail-tip":32},
"12-pose10-combined":{"head":8,"arm-left":-40,"forearm-left":-35,"arm-right":30,"forearm-right":45,
"wing-left":-20,"wing-right":20,"tail-base":12,"tail-mid":20,"tail-tip":18,
"skirt-left":-8,"skirt-right":8,"leg-left":-10,"shin-left":14,"spine":5,"chest":4}}
def compose(m2,m1):
    a2,b2,c2,d2,e2,f2=m2; a1,b1,c1,d1,e1,f1=m1
    return (a2*a1+b2*c1,a2*b1+b2*d1,c2*a1+d2*c1,c2*b1+d2*d1,a2*e1+b2*f1+e2,c2*e1+d2*f1+f2)
def rot(px,py,deg):
    t=math.radians(deg); c,s=math.cos(t),math.sin(t)
    return (c,-s,s,c,px-c*px+s*py,py-s*px-c*py)
def warp(img,m):
    a,b,c,d,e,f=m; det=a*d-b*c
    inv=(d/det,-b/det,-c/det,a/det,(b*f-d*e)/det,(c*e-a*f)/det)
    return img.transform(img.size,Image.AFFINE,(inv[0],inv[1],inv[4],inv[2],inv[3],inv[5]),resample=Image.BILINEAR)
def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--layers",default=str(REPO/"assets/portrait-layers/batch7-draft"))
    ap.add_argument("--tail-dir",default=str(HERE))
    ap.add_argument("--out",default=str(HERE/"previews"))
    a=ap.parse_args(); layers_dir,tail_dir,out=Path(a.layers),Path(a.tail_dir),Path(a.out)
    out.mkdir(parents=True,exist_ok=True)
    meta=json.loads((layers_dir/"batch7-meta.json").read_text())
    tmeta=json.loads((tail_dir/"tail-meta.json").read_text())
    for k,v in tmeta["layers"].items(): meta[k]["pivot_candidate"]=v["pivot"]
    order=sorted(meta,key=lambda k:meta[k]["z_order"])
    imgs={}
    for k in order:
        p=(tail_dir/f"{k}.png") if k in tmeta["layers"] else (layers_dir/f"{k}.png")
        imgs[k]=Image.open(p).convert("RGBA")
    def transforms(pose):
        W={}
        def get(k):
            if k not in W:
                px,py=meta[k]["pivot_candidate"]
                local=rot(px,py,pose.get(k,0)); p=PARENT[k]
                W[k]=local if p is None else compose(get(p),local)
            return W[k]
        for k in order: get(k)
        return W
    def render(pose,tail_only=False):
        W=transforms(pose)
        canvas=Image.new("RGBA",(1254,1254),(32,32,44,255))
        for k in order:
            if tail_only and not k.startswith("tail-"): continue
            if meta[k]["visible_px"]==0: continue
            canvas.alpha_composite(warp(imgs[k],W[k]))
        return canvas
    results={}
    thumbs=[]
    for name,pose in POSES.items():
        img=render(pose); img.convert("RGB").save(out/f"pose-{name}.jpg",quality=85)
        tail=render(pose,tail_only=True)
        alpha=np.array(tail)[:,:,3]>10
        # connectivity: flood fill largest component ratio (downsample x2)
        from collections import deque
        small=alpha[::2,::2]; seen=np.zeros_like(small); best=0; total=int(small.sum())
        ys,xs=np.where(small)
        for y0,x0 in zip(ys,xs):
            if seen[y0,x0]: continue
            q=deque([(y0,x0)]); seen[y0,x0]=True; n=0
            while q:
                y,x=q.popleft(); n+=1
                for dy,dx in((1,0),(-1,0),(0,1),(0,-1)):
                    ny,nx=y+dy,x+dx
                    if 0<=ny<small.shape[0] and 0<=nx<small.shape[1] and small[ny,nx] and not seen[ny,nx]:
                        seen[ny,nx]=True; q.append((ny,nx))
            best=max(best,n)
        ratio=round(best/max(total,1),4)
        results[name]={"pose":pose,"tail_union_px":int(alpha.sum()),"largest_component_ratio":ratio}
        t=img.resize((418,418)).convert("RGB"); d=ImageDraw.Draw(t)
        d.rectangle([0,0,250,26],fill=(0,0,0)); d.text((6,6),f"{name} conn={ratio}",fill=(255,255,255))
        thumbs.append(t); print(name,"conn",ratio)
    sheet=Image.new("RGB",(418*4,418*3),(255,255,255))
    for i,t in enumerate(thumbs): sheet.paste(t,((i%4)*418,(i//4)*418))
    sheet.save(out/"contact-sheet-tail-poses.png")
    (out/"pose-results.json").write_text(json.dumps(results,indent=1))
if __name__=="__main__": main()

import json, math, os
from PIL import Image, ImageDraw
import argparse
from pathlib import Path
_HERE=Path(__file__).resolve().parent; _REPO=_HERE.parents[2]
_ap=argparse.ArgumentParser(); _ap.add_argument("--layers",default=str(_REPO/"assets/portrait-layers/batch7-draft"))
_ap.add_argument("--out",default=str(_HERE/"previews")); _a=_ap.parse_args()
SRC=_a.layers; OUT=str(Path(_a.out).parent)
meta=json.load(open(f"{SRC}/batch7-meta.json"))
parent={"root":None,"pelvis":"root","spine":"pelvis","chest":"spine","neck":"chest","head":"neck",
"ear-left":"head","ear-right":"head","horn-left":"head","horn-right":"head","hair-back":"head",
"hair-side-left":"head","hair-side-right":"head","hair-bang-left":"head","hair-bang-right":"head",
"arm-left":"chest","forearm-left":"arm-left","hand-left":"forearm-left","arm-right":"chest",
"forearm-right":"arm-right","hand-right":"forearm-right","leg-left":"pelvis","shin-left":"leg-left",
"foot-left":"shin-left","leg-right":"pelvis","shin-right":"leg-right","foot-right":"shin-right",
"tail-base":"pelvis","tail-mid":"tail-base","tail-tip":"tail-mid","wing-left":"chest","wing-right":"chest",
"skirt-left":"pelvis","skirt-right":"pelvis","companion":"root"}
order=sorted(meta,key=lambda k:meta[k]['z_order'])
layers={k:Image.open(f"{SRC}/{k}.png").convert("RGBA") for k in order}
# affine as (a,b,c,d,e,f): x'=a x+b y+e ; y'=c x+d y+f
def compose(m2,m1):
    a2,b2,c2,d2,e2,f2=m2; a1,b1,c1,d1,e1,f1=m1
    return (a2*a1+b2*c1, a2*b1+b2*d1, c2*a1+d2*c1, c2*b1+d2*d1, a2*e1+b2*f1+e2, c2*e1+d2*f1+f2)
def rot_about(px,py,deg):
    t=math.radians(deg); co,si=math.cos(t),math.sin(t)
    return (co,-si,si,co, px-co*px+si*py, py-si*px-co*py)
def world_transforms(pose):
    W={}
    def get(k):
        if k in W: return W[k]
        px,py=meta[k]['pivot_candidate']
        local=rot_about(px,py,pose.get(k,0))
        p=parent[k]
        W[k]=local if p is None else compose(get(p),local)
        return W[k]
    for k in order: get(k)
    return W
def warp(img,m):
    a,b,c,d,e,f=m; det=a*d-b*c
    inv=(d/det,-b/det,-c/det,a/det,(b*f-d*e)/det,(c*e-a*f)/det)
    # PIL AFFINE data maps output->input: x_in = A x_out + B y_out + C
    return img.transform(img.size,Image.AFFINE,(inv[0],inv[1],inv[4],inv[2],inv[3],inv[5]),resample=Image.BILINEAR)
def render(pose):
    W=world_transforms(pose)
    canvas=Image.new("RGBA",(1254,1254),(245,245,248,255))
    for k in order:
        if meta[k]['visible_px']==0: continue
        canvas.alpha_composite(warp(layers[k],W[k]))
    return canvas
poses={
 "01-rest":{},
 "02-head-tilt":{"head":10,"hair-back":4,"hair-side-left":6,"hair-side-right":-3},
 "03-head-turn-sim":{"head":-12,"ear-right":8,"horn-left":-5,"horn-right":5,"hair-bang-left":6,"hair-bang-right":6},
 "04-arms-raised":{"arm-left":-55,"forearm-left":-20,"arm-right":55,"forearm-right":20},
 "05-arms-bent":{"arm-left":25,"forearm-left":-70,"hand-left":-20,"arm-right":-25,"forearm-right":70,"hand-right":20},
 "06-wings-spread":{"wing-left":-28,"wing-right":28},
 "07-wings-independent":{"wing-left":18,"wing-right":-35},
 "08-skirt-legs":{"skirt-left":-14,"skirt-right":14,"leg-left":-18,"shin-left":22,"leg-right":16,"shin-right":-18},
 "09-tail-bend":{"tail-base":18,"tail-mid":28,"tail-tip":32},
 "10-combined":{"head":8,"arm-left":-40,"forearm-left":-35,"arm-right":30,"forearm-right":45,"wing-left":-20,"wing-right":20,"tail-base":12,"tail-mid":20,"tail-tip":18,"skirt-left":-8,"skirt-right":8,"leg-left":-10,"shin-left":14,"spine":5,"chest":4},
}
thumbs=[]
for name,pose in poses.items():
    img=render(pose); img.save(f"{OUT}/previews/{name}.png")
    t=img.resize((418,418)); d=ImageDraw.Draw(t); d.rectangle([0,0,220,26],fill=(0,0,0)); d.text((6,6),name,fill=(255,255,255))
    thumbs.append(t); print(name,"ok")
sheet=Image.new("RGB",(418*5,418*2),(255,255,255))
for i,t in enumerate(thumbs): sheet.paste(t,((i%5)*418,(i//5)*418))
sheet.save(f"{OUT}/previews/contact-sheet-10poses.png")
json.dump(poses,open(f"{OUT}/poses.json","w"),indent=1)
print("sheet",sheet.size)

import argparse,base64,hashlib,io,json,math,os,sys,datetime
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw,ImageFont
_ap=argparse.ArgumentParser(description="94628/73523 candidate generator (candidate-only)")
_ap.add_argument("--candidate-dir",type=Path,default=Path(__file__).resolve().parent)
_ap.add_argument("--tail-dir",type=Path,default=None)
_ap.add_argument("--batch7-dir",type=Path,default=None)
_ap.add_argument("--source-commit",default="unknown")
ARGS=_ap.parse_args()
HERE=ARGS.candidate_dir.resolve(); TAILDIR=(ARGS.tail_dir or HERE.parent).resolve()
LAYERS=(ARGS.batch7_dir or TAILDIR.parent/"batch7-draft").resolve()
INPUTS=[]
def _track(path):
 path=Path(path); INPUTS.append({"path":str(path.relative_to(TAILDIR.parent)) if path.is_relative_to(TAILDIR.parent) else path.name,"sha256":hashlib.sha256(path.read_bytes()).hexdigest(),"bytes":path.stat().st_size}); return path
def _layer_img(k):
 png=LAYERS/f"{k}.png"
 if png.exists(): return Image.open(_track(png)).convert("RGBA")
 return Image.open(io.BytesIO(base64.b64decode(_track(LAYERS/f"{k}.png.b64").read_text()))).convert("RGBA")
sys.path.insert(0,str(TAILDIR))
from texture_repair import dense_centerline,su_of,point_at,fold,bilinear
CANON=["tail-base.png.b64","tail-mid.png.b64","tail-tip.png.b64","occlusion-backfill-tailbase.png.b64","occlusion-backfill-static.png.b64","tail-meta.json"]
sha=lambda:{n:hashlib.sha256((TAILDIR/n).read_bytes()).hexdigest() for n in CANON}
for _n in CANON:_track(TAILDIR/_n)
_track(TAILDIR/"texture_repair.py")
before=sha()
meta=json.loads(_track(LAYERS/"batch7-meta.json").read_text()); tmeta=json.loads(_track(TAILDIR/"tail-meta.json").read_text())
for k,v in tmeta["layers"].items(): meta[k]["pivot_candidate"]=list(v["pivot"])
order=sorted(meta,key=lambda k:meta[k]["z_order"])
PARENT={"root":None,"pelvis":"root","spine":"pelvis","chest":"spine","neck":"chest","head":"neck","ear-left":"head","ear-right":"head","horn-left":"head","horn-right":"head","hair-back":"head","hair-side-left":"head","hair-side-right":"head","hair-bang-left":"head","hair-bang-right":"head","arm-left":"chest","forearm-left":"arm-left","hand-left":"forearm-left","arm-right":"chest","forearm-right":"arm-right","hand-right":"forearm-right","leg-left":"pelvis","shin-left":"leg-left","foot-left":"shin-left","leg-right":"pelvis","shin-right":"leg-right","foot-right":"shin-right","tail-base":"pelvis","tail-mid":"tail-base","tail-tip":"tail-mid","wing-left":"chest","wing-right":"chest","skirt-left":"pelvis","skirt-right":"pelvis","companion":"root"}
TAIL=["tail-base","tail-mid","tail-tip"]
def fb(n): return Image.open(io.BytesIO(base64.b64decode(_track(TAILDIR/n).read_text()))).convert("RGBA")
imgs={k:(fb(f"{k}.png.b64") if k in TAIL else _layer_img(k)) for k in order}
bf_t,bf_s=fb("occlusion-backfill-tailbase.png.b64"),fb("occlusion-backfill-static.png.b64")
pts,s_arc,norm=dense_centerline(np.array(tmeta["centerline"],float))
arr={k:np.array(imgs[k]).astype(np.float32) for k in TAIL}
def su(mask):
 ys,xs=np.where(mask); ss,uu=su_of(xs,ys,pts,s_arc,norm); return ys,xs,ss,uu
def smooth(t): t=np.clip(t,0,1); return t*t*(3-2*t)
# clean source pool
clean={}
for k in TAIL:
 o=np.array(_layer_img(k)); ma,mb=o[:,:,3]>10,arr[k][:,:,3]>10
 clean[k]=ma&mb&(np.abs(o[:,:,:3].astype(int)-arr[k][:,:,:3].astype(int)).max(2)<=2)
src=np.zeros((1254,1254,3),np.float32); valid=np.zeros((1254,1254),bool)
for k in TAIL: src[clean[k]]=arr[k][clean[k],:3]; valid[clean[k]]=True
valid&=src.mean(2)>=115
def clone_at(ss,uu):
 px,py=point_at(ss,uu,pts,s_arc,norm)
 ok=bilinear(valid.astype(np.float32)[:,:,None],px,py)[:,0]>0.98
 return bilinear(src,px,py),ok
def copy(): return {k:v.copy() for k,v in arr.items()}
def j1c(): # narrow 24px band per-10px-bin color transfer, alpha untouched
 d=copy(); ys,xs,ss,uu=su(arr["tail-mid"][:,:,3]>10)
 bys,bxs,bss,buu=su(arr["tail-base"][:,:,3]>10)
 for lo in range(220,290,10):
  bm=(bss>=lo-30)&(bss<lo); mm=(ss>=lo)&(ss<lo+10)
  if bm.sum()>30 and mm.sum()>30:
   delta=arr["tail-base"][bys[bm],bxs[bm],:3].mean(0)-d["tail-mid"][ys[mm],xs[mm],:3].mean(0)
   w=(smooth((ss[mm]-220)/24)*smooth((290-ss[mm])/24))[:,None]
   d["tail-mid"][ys[mm],xs[mm],:3]+=delta*w*0.9
 return d
def j1d(): # tangent texture continuation s-18 (one scale period), narrow band
 d=copy(); ys,xs,ss,uu=su(arr["tail-mid"][:,:,3]>10); sel=(ss>=210)&(ss<=320)
 col,ok=clone_at(ss[sel]-18,uu[sel]*0.9)
 w=(0.7*smooth((ss[sel]-210)/20)*smooth((320-ss[sel])/20)*ok)[:,None]
 d["tail-mid"][ys[sel],xs[sel],:3]=d["tail-mid"][ys[sel],xs[sel],:3]*(1-w)+col*w
 return d
def j2d(): # per-bin chroma+lum match to clean tip, alpha untouched
 d=copy(); target=arr["tail-tip"][clean["tail-tip"]][:,:3].mean(0)
 for k in ["tail-mid","tail-tip"]:
  ys,xs,ss,uu=su(arr[k][:,:,3]>10)
  for lo in range(500,760,40):
   mm=(ss>=lo)&(ss<lo+40)
   if mm.sum()>50:
    cur=d[k][ys[mm],xs[mm],:3].mean(0); delta=(target-cur)*0.55
    w=(smooth((ss[mm]-500)/40))[:,None]
    d[k][ys[mm],xs[mm],:3]+=delta*w
 return d
def j2e(): # tangent shift s+18 in kink zone to align scale rows
 d=copy()
 for k in ["tail-mid","tail-tip"]:
  ys,xs,ss,uu=su(arr[k][:,:,3]>10); sel=(ss>=560)&(ss<=720)
  col,ok=clone_at(ss[sel]+18,uu[sel]*0.9)
  w=(0.6*smooth((ss[sel]-560)/30)*smooth((720-ss[sel])/30)*ok)[:,None]
  d[k][ys[sel],xs[sel],:3]=d[k][ys[sel],xs[sel],:3]*(1-w)+col*w
 return d
CANDS={"joint1":[("current",copy()),("J1-C narrow-transfer",j1c()),("J1-D tangent-18",j1d())],
"joint2":[("current",copy()),("J2-D bin-chroma",j2d()),("J2-E tangent+18",j2e())]}
# render helpers
def compose(m2,m1):
 a2,b2,c2,d2,e2,f2=m2; a1,b1,c1,d1,e1,f1=m1
 return (a2*a1+b2*c1,a2*b1+b2*d1,c2*a1+d2*c1,c2*b1+d2*d1,a2*e1+b2*f1+e2,c2*e1+d2*f1+f2)
def rot(px,py,deg):
 t=math.radians(deg);c,s=math.cos(t),math.sin(t);return(c,-s,s,c,px-c*px+s*py,py-s*px-c*py)
def warp(img,m):
 a,b,c,d,e,f=m;det=a*d-b*c;inv=(d/det,-b/det,-c/det,a/det,(b*f-d*e)/det,(c*e-a*f)/det)
 return img.transform(img.size,Image.AFFINE,(inv[0],inv[1],inv[4],inv[2],inv[3],inv[5]),resample=Image.BILINEAR)
POSES={"neutral":{},"alternating":{"tail-base":15,"tail-mid":-20,"tail-tip":25},"large":{"tail-base":20,"tail-mid":30,"tail-tip":35,"skirt-right":12,"skirt-left":-12},"Pose09":{"tail-base":18,"tail-mid":28,"tail-tip":32},"Pose10":{"head":8,"arm-left":-40,"forearm-left":-35,"arm-right":30,"forearm-right":45,"wing-left":-20,"wing-right":20,"tail-base":12,"tail-mid":20,"tail-tip":18,"skirt-left":-8,"skirt-right":8,"leg-left":-10,"shin-left":14,"spine":5,"chest":4}}
def transforms(pose):
 W={}
 def get(k):
  if k not in W:
   px,py=meta[k]["pivot_candidate"];local=rot(px,py,pose.get(k,0));p=PARENT[k]
   W[k]=local if p is None else compose(get(p),local)
  return W[k]
 for k in order:get(k)
 return W
FONT="/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"
def font(sz):
 try:return ImageFont.truetype(FONT,sz)
 except:return ImageFont.load_default()
def label(img,text):
 d=ImageDraw.Draw(img);tw=d.textlength(text,font=font(18));d.rectangle([3,3,tw+12,30],fill=(0,0,0));d.text((6,6),text,fill=(255,255,255),font=font(18));return img
def checker(w,h):
 yy,xx=np.mgrid[0:h,0:w];g=np.where(((xx//14)+(yy//14))%2,205,150).astype(np.uint8)
 return Image.fromarray(np.dstack([g,g,g,np.full_like(g,255)]),"RGBA")
def to_imgs(d):return{k:Image.fromarray(np.clip(v,0,255).astype(np.uint8),"RGBA") for k,v in d.items()}
def save(img,name):
 p=HERE/name;img.convert("RGB").save(p,quality=88);data=p.read_bytes()
 (HERE/(name+".b64")).write_text(base64.b64encode(data).decode())
 print(name,img.size,len(data),hashlib.sha256(data).hexdigest()[:12])
 return{"file":name+".b64","size":list(img.size),"decoded_bytes":len(data),
 "sha256_decoded_image_bytes":hashlib.sha256(data).hexdigest(),
 "sha256_b64_text_file_bytes":hashlib.sha256((HERE/(name+".b64")).read_bytes()).hexdigest(),
 "hash_objects":"sha256_decoded_image_bytes=raw image; sha256_b64_text_file_bytes=base64 text file"}
manifest={"task":"73523 generator portability + hash spec + pose delta (94628 candidates, candidate-only)","generated_at":datetime.datetime.now(datetime.timezone.utc).isoformat(),"source_commit":ARGS.source_commit,"generator":{"path":Path(__file__).name,"sha256":hashlib.sha256(Path(__file__).read_bytes()).hexdigest()},"argv":sys.argv,"command":" ".join(sys.argv),"cwd":os.getcwd(),"dirs":{"candidate_dir":HERE.name,"tail_dir":TAILDIR.name,"batch7_dir":LAYERS.name},"hash_spec":"Every output records BOTH sha256_decoded_image_bytes (raw JPG/PNG) and sha256_b64_text_file_bytes (the .b64 text file). 73520 evidence-index used b64-text hashes; old 94628 manifest used decoded hashes - that was the discrepancy.","inputs":INPUTS,"canonical_source":"a6393fc00e279b00958b6da09ad9766451f3d540 (restored in 3386374)","historical_94625_source":"bbc56468f6d0ba905b2ef54cd49b1a18023b29db post-split - historical research only, NOT current canonical","canonical_sha256_before":before,"sheets":[],"candidate_layers":[],"joint_candidates":{}}
# seam metric
def seam(d):
 comp=Image.new("RGBA",(1254,1254),(0,0,0,0))
 for k in ["tail-tip","tail-mid","tail-base"]:comp.alpha_composite(to_imgs(d)[k])
 ca=np.array(comp).astype(np.float32);ys,xs,ss,uu=su(ca[:,:,3]>200);lum=ca[ys,xs,:3].mean(1);prof=[]
 for lo in range(200,331,10):
  sel=(ss>=lo)&(ss<lo+10)&(np.abs(uu)<0.7);prof.append(round(float(lum[sel].mean()),1) if sel.sum()>30 else None)
 vals=[v for v in prof if v];return{"lum_profile":prof,"max_step":round(max(abs(vals[i+1]-vals[i]) for i in range(len(vals)-1)),2)}
CHANGED={"J1-C narrow-transfer":["tail-mid"],"J1-D tangent-18":["tail-mid"],"J2-D bin-chroma":["tail-mid","tail-tip"],"J2-E tangent+18":["tail-mid","tail-tip"]}
for jn,cands in CANDS.items():
 manifest["joint_candidates"][jn]=[]
 for name,cand in cands:
  manifest["joint_candidates"][jn].append({"name":name,"status":"hypothetical/unapproved/inferred" if name!="current" else "canonical baseline",**seam(cand)})
  for k in CHANGED.get(name,[]):
   im=to_imgs(cand)[k];buf=io.BytesIO();im.save(buf,"PNG");data=buf.getvalue()
   fn=f"cand94628-{name.split()[0].lower()}-{k}.png.b64";(HERE/fn).write_text(base64.b64encode(data).decode())
   manifest["candidate_layers"].append({"file":fn,"candidate":name,"layer":k,"size":list(im.size),"decoded_bytes":len(data),"sha256_decoded_image_bytes":hashlib.sha256(data).hexdigest(),"sha256_b64_text_file_bytes":hashlib.sha256((HERE/fn).read_bytes()).hexdigest(),"hash_objects":"decoded=raw PNG; b64_text=base64 text file","alpha_px_gt10":int((np.array(im)[:,:,3]>10).sum()),"source":"canonical a6393fc .png.b64 decode","status":"hypothetical/unapproved/inferred"})
 # closeup sheet
 cell=380;rows=[(n,c,bg) for n,c in cands for bg in("checker","dark")]
 sheet=Image.new("RGB",(cell*5,70+cell*len(rows)),(24,24,32));d=ImageDraw.Draw(sheet)
 d.text((10,6),f"{jn} 94628候选(窄带/切向,非大羽化镜像) 列=neutral/alternating/large/Pose09/Pose10",fill=(255,255,0),font=font(22))
 d.text((10,38),"棋盘/暗底;inferred未选定;连通≠视觉通过;Pose10全身错位非尾巴缺陷",fill=(200,200,200),font=font(18))
 jxy=(968,855) if jn=="joint1" else (630,1028);jpar="tail-base" if jn=="joint1" else "tail-mid"
 for r,(name,cand,bg) in enumerate(rows):
  timgs=to_imgs(cand)
  for ci,pn in enumerate(POSES):
   pose={k:v for k,v in POSES[pn].items() if k in TAIL};W=transforms(pose)
   canvas=checker(1254,1254) if bg=="checker" else Image.new("RGBA",(1254,1254),(32,32,44,255))
   for k in["tail-tip","tail-mid","tail-base"]:canvas.alpha_composite(warp(timgs[k],W[k]))
   a,b,c,dd,e,f=W[jpar];jx,jy=a*jxy[0]+b*jxy[1]+e,c*jxy[0]+dd*jxy[1]+f;half=cell//2
   box=(int(max(0,jx-half)),int(max(0,jy-half)),int(min(1254,jx+half)),int(min(1254,jy+half)))
   crop=Image.new("RGBA",(cell,cell),(32,32,44,255));crop.paste(canvas.crop(box),(box[0]-int(jx-half),box[1]-int(jy-half)))
   crop=crop.convert("RGB");label(crop,f"{name} {bg}|{pn}");sheet.paste(crop,(ci*cell,70+r*cell))
 manifest["sheets"].append(save(sheet,f"07-{jn}-candidates-94628.jpg"))
# fullbody + cloth occlusion-order diagnosis (z-order only, no pixel invention)
def full(pose,tail=None,bf_order="canonical"):
 W=transforms(pose);pres=Image.new("RGBA",(1254,1254),(32,32,44,255))
 for k in order:
  if meta[k]["visible_px"]==0:continue
  pres.alpha_composite(warp((tail or imgs)[k],W[k]))
  if k=="tail-base" and bf_order=="canonical":
   pres.alpha_composite(warp(bf_t,W["tail-base"]));pres.alpha_composite(bf_s)
 if bf_order=="backfill-under-skirt": # diagnostic: draw backfill before skirt already done? draw early variant approximated by re-render flag handled below
  pass
 return pres
rows=[("current",copy())]+[(n,c) for j in CANDS.values() for n,c in j[1:]]
cell=418;sheet=Image.new("RGB",(cell*5,70+cell*len(rows)),(24,24,32));d=ImageDraw.Draw(sheet)
d.text((10,6),"94628全身对照 列=neutral/alternating/large/Pose09/Pose10",fill=(255,255,0),font=font(24))
d.text((10,38),"候选单独应用未组合;H2-H5黑洞为失败证据保留(02图);布料归属unresolved",fill=(200,200,200),font=font(18))
for r,(name,cand) in enumerate(rows):
 timgs={**imgs,**to_imgs(cand)}
 for ci,pn in enumerate(POSES):
  thumb=full(POSES[pn],timgs).resize((cell,cell)).convert("RGB");label(thumb,f"{name}|{pn}");sheet.paste(thumb,(ci*cell,70+r*cell))
manifest["sheets"].append(save(sheet,"08-fullbody-candidates-94628.jpg"))
# silhouette/hole check per pose current
from scipy import ndimage
def _silhouette(pose,tail_imgs):
 W=transforms(pose);alpha=np.zeros((1254,1254),bool)
 for k in order:
  if meta[k]["visible_px"]:alpha|=np.array(warp(tail_imgs[k],W[k]))[:,:,3]>10
 alpha|=(np.array(warp(bf_t,W["tail-base"]))[:,:,3]>10)|(np.array(bf_s)[:,:,3]>10)
 hole=ndimage.binary_fill_holes(alpha)&~alpha
 lab,n=ndimage.label(hole); sizes=sorted((int((lab==i).sum()) for i in range(1,n+1)),reverse=True)
 perim=int((alpha&~ndimage.binary_erosion(alpha)).sum())
 lab2,n2=ndimage.label(alpha)
 return {"alpha_px":int(alpha.sum()),"enclosed_hole_px":int(hole.sum()),"enclosed_hole_components":int(n),
  "enclosed_hole_sizes_px":sizes,"boundary_perimeter_px":perim,"silhouette_components":int(n2)}
holes={}; delta={}
_cands=[(n,c) for j in CANDS.values() for n,c in j[1:]]
for pn,pose in POSES.items():
 cur=_silhouette(pose,imgs); holes[pn]=cur; delta[pn]={}
 for name,cand in _cands:
  cm=_silhouette(pose,{**imgs,**to_imgs(cand)})
  delta[pn][name]={"before_current":cur,"after_candidate":cm,
   "delta":{k:(cm[k]-cur[k]) for k in ("alpha_px","enclosed_hole_px","enclosed_hole_components","boundary_perimeter_px","silhouette_components")}}
manifest["pose_silhouette_holes_current"]=holes
manifest["pose_delta_current_vs_candidate"]=delta
manifest["pose_delta_note"]="Enclosed holes only (binary_fill_holes); natural transparent gaps outside silhouette are NOT holes. Candidates change RGB only, alpha untouched, so zero delta is expected and does NOT prove visual fusion."
# pose delta table
_lines=["# 73523 pose delta (current vs candidate)","",
"Enclosed silhouette holes only; natural transparent gaps are not counted. Alpha/components do not prove visual fusion.","",
"| pose | candidate | hole_px before | after | delta | hole_comp delta | perimeter delta | alpha delta |","|---|---|---:|---:|---:|---:|---:|---:|"]
for pn in POSES:
 for name in delta[pn]:
  d=delta[pn][name]; _lines.append(f"| {pn} | {name} | {d['before_current']['enclosed_hole_px']} | {d['after_candidate']['enclosed_hole_px']} | {d['delta']['enclosed_hole_px']} | {d['delta']['enclosed_hole_components']} | {d['delta']['boundary_perimeter_px']} | {d['delta']['alpha_px']} |")
(HERE/"pose-delta-73523.md").write_text("\n".join(_lines)+"\n")
manifest["cloth"]={"S1_assignment":"unresolved - not assigned to forearm/skirt","H2_H5":"black holes retained as failure evidence in 02-transform-hypotheses.jpg.b64 (historical bbc5646 source)","diagnosis":"occlusion-order only; no skirt/tail pixels invented"}
after=sha();assert before==after
manifest["canonical_sha256_after"]=after;manifest["canonical_unchanged"]=True
(HERE/"candidate-manifest-94628.json").write_text(json.dumps(manifest,indent=1,ensure_ascii=False)+"\n")
print("canonical unchanged OK",holes)
print(json.dumps(manifest["joint_candidates"],ensure_ascii=False))

from PIL import Image, ImageDraw, ImageFilter
import numpy as np, os, json
from collections import deque
base=os.path.dirname(os.path.abspath(__file__))
im=Image.open(os.path.join(base,'master.png')).convert('RGBA')
W,H=im.size; a=np.array(im).astype(int)
alpha=a[:,:,3]>10
R,G,B=a[:,:,0],a[:,:,1],a[:,:,2]
# hair: lavender/silver, B>=R-5, not skin; exclude very white dress? hair more saturated blue-purple
hair = alpha & (B>=R-8) & (B>120)
hairish = alpha & (((B-R)>12) | ((np.maximum(np.maximum(R,G),B)<170)&(B>=R-20)))
skin = alpha & (R>200) & (R-B>25) & (G>150)
def poly_mask(points):
    m=Image.new('L',(W,H),0); ImageDraw.Draw(m).polygon(points,fill=255)
    return np.array(m)>0

def fill_holes(mask, region):
    # fill complement components inside region not touching region boundary
    ys,xs=np.where(region); y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1
    sub_m=mask[y0:y1,x0:x1]; sub_r=region[y0:y1,x0:x1]
    seen=np.zeros_like(sub_r); out=mask.copy()
    from collections import deque as dq
    for sy in range(sub_r.shape[0]):
        for sx in range(sub_r.shape[1]):
            if seen[sy,sx] or sub_m[sy,sx] or not sub_r[sy,sx]: continue
            q=dq([(sx,sy)]); seen[sy,sx]=True; comp=[]; touches=False
            while q:
                x,y=q.popleft(); comp.append((x,y))
                if x==0 or y==0 or x==sub_r.shape[1]-1 or y==sub_r.shape[0]-1: touches=True
                for dx,dy in ((1,0),(-1,0),(0,1),(0,-1)):
                    nx,ny=x+dx,y+dy
                    if 0<=nx<sub_r.shape[1] and 0<=ny<sub_r.shape[0] and not seen[ny,nx] and sub_r[ny,nx] and not sub_m[ny,nx]:
                        # boundary of region counts as outside
                        seen[ny,nx]=True; q.append((nx,ny))
                    elif 0<=nx<sub_r.shape[1] and 0<=ny<sub_r.shape[0] and not sub_r[ny,nx]:
                        touches=True
            if not touches:
                for x,y in comp: out[y0+y,x0+x]=True
    return out & alpha
def save(name,mask):
    out=np.array(im).copy(); out[~mask]=0
    # feather edge 1px: blur alpha only where mask
    img=Image.fromarray(out.astype('uint8'))
    img.save(os.path.join(base,'assets/portrait-layers',name+'.png'))
    ys,xs=np.where(mask&alpha)
    print(name,'px',int((mask&alpha).sum()),'bbox',int(xs.min()),int(ys.min()),int(xs.max()),int(ys.max()))
    return img
# companion: connected alpha component containing seed
seed=(900,170); seen=np.zeros((H,W),bool); dq=deque([seed]); seen[seed[1],seed[0]]=True
while dq:
    x,y=dq.popleft()
    for dx,dy in ((1,0),(-1,0),(0,1),(0,-1)):
        nx,ny=x+dx,y+dy
        if 0<=nx<W and 0<=ny<H and not seen[ny,nx] and alpha[ny,nx]:
            seen[ny,nx]=True; dq.append((nx,ny))
companion=seen
# head: face polygon, keep skin + eyes/mouth (non-hair) inside; exclude hair-colored bangs
face=poly_mask([(505,125),(600,105),(650,135),(645,195),(600,222),(560,225),(520,205),(500,165)])
eyes=poly_mask([(512,150),(570,150),(570,190),(512,190)])|poly_mask([(585,140),(645,140),(645,180),(585,180)])
head=face & alpha & (~hair | (eyes & (B>140) & (R<190)))
hornL=poly_mask([(495,25),(545,35),(560,140),(520,155),(495,110)])
hornR=poly_mask([(635,5),(690,20),(715,120),(675,145),(640,100)])
skinmask=skin
left_region=poly_mask([(460,75),(545,85),(540,170),(525,250),(545,320),(520,335),(495,270),(475,330),(455,300),(470,210),(450,150)])
left=fill_holes(left_region & hairish & ~skinmask, left_region) & ~skinmask
right_region=poly_mask([(615,80),(685,95),(705,180),(690,280),(705,360),(675,365),(650,280),(630,340),(620,240),(635,160)])
right=fill_holes(right_region & hairish & ~skinmask & ~hornR, right_region) & ~skinmask & ~hornR
orn=poly_mask([(665,100),(720,105),(725,165),(680,180),(660,140)]) & alpha
right=right|orn
# back: scalp top + left flowing mass + right flowing mass + center dark fall, minus side/head/horns/skin
scalp=poly_mask([(470,70),(560,45),(650,60),(685,110),(620,95),(540,90),(480,115)]) & alpha
backL=poly_mask([(450,140),(500,180),(480,260),(420,300),(350,340),(330,300),(400,260),(430,200)]) & alpha
backL2=np.zeros_like(alpha)
backR=poly_mask([(680,150),(760,220),(850,320),(860,380),(780,370),(710,300),(680,230)]) & alpha
backC=poly_mask([(630,310),(690,330),(695,460),(650,470),(630,400)]) & alpha & (B<200)
back_region=scalp|backL|backR
back=fill_holes(back_region&hairish,back_region)|backC
back=back & ~left & ~right & ~head & ~hornL & ~hornR & ~skinmask
layers={'head':head,'hair-back':back,'hair-side-left':left,'hair-side-right':right,'companion':companion}
imgs={k:save(k,v) for k,v in layers.items()}
# preview: checker + each layer thumb + composite of 5
def checker(w,h,s=16):
    c=Image.new('RGB',(w,h),(255,255,255)); d=ImageDraw.Draw(c)
    for y in range(0,h,s):
        for x in range(0,w,s):
            if (x//s+y//s)%2: d.rectangle([x,y,x+s,y+s],fill=(200,200,200))
    return c
thumb=420
prev=Image.new('RGB',(thumb*3,thumb*2),(255,255,255))
order=['hair-back','head','hair-side-left','hair-side-right','companion']
comp=checker(W,H,32)
for k in order: comp.paste(imgs[k],(0,0),imgs[k])
comp.save(os.path.join(base,'preview/composite-5.png'))
for i,k in enumerate(order+['composite']):
    t=checker(thumb,thumb)
    src=comp if k=='composite' else imgs[k]
    tt=src.resize((thumb,thumb))
    if tt.mode=='RGBA': t.paste(tt,(0,0),tt)
    else: t=tt
    ImageDraw.Draw(t).text((8,8),k,fill=(255,0,0))
    prev.paste(t,((i%3)*thumb,(i//3)*thumb))
prev.save(os.path.join(base,'preview/batch1-preview.png'))
print('done')

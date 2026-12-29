#!/usr/bin/env python3
"""Restore Batch7 35 layers from .png.b64 and verify SHA-256/size/RGBA."""
import base64,hashlib,json,os,struct,sys
HERE=os.path.dirname(os.path.abspath(__file__))
meta=json.load(open(os.path.join(HERE,'batch7-meta.json')))
ok=True
for name,v in meta.items():
 data=base64.b64decode(open(os.path.join(HERE,name+'.png.b64')).read())
 open(os.path.join(HERE,name+'.png'),'wb').write(data)
 sha=hashlib.sha256(data).hexdigest()
 w,h=struct.unpack('>II',data[16:24]); mode=data[25]
 good=sha==v['sha256'] and (w,h)==(1254,1254) and mode==6 and len(data)==v['bytes']
 print(name,'OK' if good else 'FAIL',w,h,'colortype',mode,'visible_px',v['visible_px'])
 ok&=good
print('ALL OK' if ok else 'FAILURES'); sys.exit(0 if ok else 1)

#!/usr/bin/env python3
import base64, hashlib, os, struct
HERE=os.path.dirname(os.path.abspath(__file__))
FILES={'spine.png': 'db0e3c4ad7ad16c8c4ef7e91684f7985611282140163ea9e8a2df0a573a6d9d4', 'pelvis.png': 'e64250abb96892afc3aa53eebf0b40b548d67ac501769e9ad962d9e0ed91480a', 'leg-right.png': 'ee109a5738b32bf223f65be4a09cb7f1420c0fdb6f1436e5ff64952a67f18fbf', 'shin-right.png': '8190401709597fd1b80955ea25b147ff0edb28d2667368c1ec184c3cd8f81e47', 'foot-left.png': '3f9700a99c82a544ce24b0ff6ba08425e41b45f048319355eaba93ff0a4b90eb'}
for name,sha in FILES.items():
    data=base64.b64decode(open(os.path.join(HERE,name+".b64"),"rb").read())
    assert hashlib.sha256(data).hexdigest()==sha, name
    assert data[:8]==b"\x89PNG\r\n\x1a\n"
    w,h=struct.unpack(">II",data[16:24]); assert (w,h)==(1254,1254),(name,w,h)
    open(os.path.join(HERE,name),"wb").write(data); print(name,"OK",w,h)

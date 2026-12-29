#!/usr/bin/env python3
import base64, hashlib, os, struct
HERE=os.path.dirname(os.path.abspath(__file__))
FILES={'arm-right.png': '947d4fd53b33faf0c00e3d63fe485f8aa8614a162d167dae5b5970b0d64cd8d1', 'forearm-right.png': 'ec2d8cc64f2cef175f37276e3fd515b7a995bcf4d01cb78582f9938650519f98', 'hand-right.png': 'd15bfa238c52435f658fcfdb9d44dc1b0234b4d44059b5985c8516d865c36b2d', 'leg-left.png': '8633fadb2ef9b51396259e4ab35d3f3a15a74834b00f9386a6edfb45a598f5e7', 'shin-left.png': '8724b68bba8c7ed0e62d207151a415359c7844f5a1e95f17f2ec3d7277694886'}
for name,sha in FILES.items():
    data=base64.b64decode(open(os.path.join(HERE,name+".b64"),"rb").read())
    assert hashlib.sha256(data).hexdigest()==sha, name
    assert data[:8]==b"\x89PNG\r\n\x1a\n"
    w,h=struct.unpack(">II",data[16:24]); assert (w,h)==(1254,1254),(name,w,h)
    open(os.path.join(HERE,name),"wb").write(data); print(name,"OK",w,h)

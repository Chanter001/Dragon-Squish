#!/usr/bin/env python3
import base64, hashlib, os, struct, sys
HERE=os.path.dirname(os.path.abspath(__file__))
FILES={'hand-left.png': '1fa16890081dcf57c2ee74eec81c84ddb642cdd0570095a474f9ce7660038626', 'forearm-left.png': 'f9193945a97a93f7cfdd59f2174d40e10f0d8ca9882be08a08932b36e14aae6a', 'arm-left.png': '1c9c92bb5a9482e01f9459aed0dd53b6742d38d76814ea14b6a49e62b84ab17d', 'chest.png': '2097fbe970483aef071a589734fdb228e58bd2618cad5d6a86a1d8b9a3dc494f', 'neck.png': 'fb870d10736db19c8d9824580319fd793056196fdffad588eabc81fc35e27128'}
for name,sha in FILES.items():
    data=base64.b64decode(open(os.path.join(HERE,name+".b64"),"rb").read())
    assert hashlib.sha256(data).hexdigest()==sha, name
    assert data[:8]==b"\x89PNG\r\n\x1a\n"
    w,h=struct.unpack(">II",data[16:24]); assert (w,h)==(1254,1254),(name,w,h)
    open(os.path.join(HERE,name),"wb").write(data); print(name,"OK",w,h)

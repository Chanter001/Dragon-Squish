#!/usr/bin/env python3
import base64, hashlib, os, struct
HERE=os.path.dirname(os.path.abspath(__file__))
FILES={'hair-bang-right.png': 'b6341419335a94001815ac2ae26462386b7347b1116d3e53461bb8412b88851d', 'foot-right.png': '68cdd564fb0b879be5973c609c2126361a903a98dc0eec6d041f468f8e5d45ce', 'tail-base.png': 'f0a5906e8703c70185e4530c36dbbbcf1172b46b55f77218b36b7b1a21efff33', 'tail-mid.png': '1e28a0848accd2eb319da27e2c99f036dd5e6e35dd0c85daa4baae697f859188', 'tail-tip.png': '171b047e3404dedb653e55f500134659eb8be7e35486275319c0d9ce2c876049', 'wing-left.png': 'd960cd6c1cf4f0992ed44e68776939e0ccfe076fc9564ac1afdcf23c11fa37c2', 'wing-right.png': 'bf39ca78a117ac599abb451d992bf0940e854109efb2f105e7926b68a2b81267', 'skirt-left.png': 'edb0e2caac96658841d596b186e112c944da8178dd388e281e7c37898ab5016c', 'skirt-right.png': 'bf05ea727c8db4f34da7d917c2fd4aed38b1c0b13730f913bc469a1d3699f910'}
for name,sha in FILES.items():
    data=base64.b64decode(open(os.path.join(HERE,name+".b64"),"rb").read())
    assert hashlib.sha256(data).hexdigest()==sha, name
    assert data[:8]==b"\x89PNG\r\n\x1a\n"
    w,h=struct.unpack(">II",data[16:24]); assert (w,h)==(1254,1254),(name,w,h)
    open(os.path.join(HERE,name),"wb").write(data); print(name,"OK",w,h)

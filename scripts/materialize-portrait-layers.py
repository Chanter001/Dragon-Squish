#!/usr/bin/env python3
"""Materialize v1 portrait layer PNGs from their .png.b64 transport files.

The GitHub connector used to open the v1 production PR can only push UTF-8
text, so the 35 Batch 7 layers ship as assets/portrait-layers/{bone}.png.b64
and the runtime loader decodes them. Run this script before/without that
transport to write the exact assets/portrait-layers/{bone}.png files:

    python3 scripts/materialize-portrait-layers.py [--check]

--check verifies hashes/dimensions without writing. Every decoded PNG is
verified against the sha256 recorded in assets/portrait-layers.json.
"""
import base64
import hashlib
import json
import os
import struct
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def main() -> int:
    check_only = "--check" in sys.argv[1:]
    manifest = json.load(open(os.path.join(ROOT, "assets", "portrait-layers.json")))
    ok = True
    for layer in manifest["layers"]:
        bone = layer["bone"]
        src = os.path.join(ROOT, layer["src"].removeprefix("./"))
        if src.endswith(".png.b64"):
            data = base64.b64decode(open(src).read())
        else:
            data = open(src, "rb").read()
        sha = hashlib.sha256(data).hexdigest()
        width, height = struct.unpack(">II", data[16:24])
        good = (
            sha == layer["sha256"]
            and (width, height) == (layer["width"], layer["height"])
            and data[:8] == b"\x89PNG\r\n\x1a\n"
        )
        print(bone, "OK" if good else "FAIL", width, height, sha[:12])
        ok = ok and good
        if good and not check_only:
            out = os.path.join(ROOT, "assets", "portrait-layers", bone + ".png")
            with open(out, "wb") as fh:
                fh.write(data)
    print("ALL OK" if ok else "FAILURES", f"({len(manifest['layers'])} layers)")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())

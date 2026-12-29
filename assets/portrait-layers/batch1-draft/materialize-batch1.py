#!/usr/bin/env python3
"""Restore Batch 1 draft PNGs from committed .png.b64 (stdlib only).

The GitHub connector cannot push binary files, so exact PNG bytes are
committed as base64 text. This is the single recovery path; it verifies
sha256 and PNG signature/dimensions for every restored file.
"""
import base64, hashlib, os, struct, sys
HERE = os.path.dirname(os.path.abspath(__file__))
EXPECTED = {
    "head": "8652a3494bdf47972b518bcd44785670447baeec5437299e6042f40a32179a5b",
    "hair-back": "58faefb03d6984deb344c5bec368d3aed07b9e4b6215e953efa7ce033217292e",
    "hair-side-left": "802cdcd67d5182de015fcde1efd7cf851d9819e93a3a9616e42515229483ae68",
    "hair-side-right": "c525163accb43ef002da585f996d728603fb1df9a36ce91ed7eec0a0ef7cef6a",
    "companion": "c0dedf6be1815a3ffd8e8b3dbd0a385b8c3891ffb49cad73e410e7fe9afe6158",
    "head-transparent-preview": "9fc71cbe918000ff08132e14be6e44154439a4dc2b3f99626b1076a1c252db0e",
    "hair-back-transparent-preview": "68c549aa73c289bcc2955b7ef11aed5f8f26a8043e9f8ed2aef8473140e88669",
    "hair-side-left-transparent-preview": "2edf590c932e688afa0025b61210fcb0617f24f1c4ec8fcc816941c34d6f327e",
    "hair-side-right-transparent-preview": "c6a88e580c14cec399224773eefbc10fe380daa03a22ed872e7b4f3131852d11",
    "companion-transparent-preview": "a2eea624df9a6cd80d15667c9162a83382b49d7efe1159766aee03a6bd3d11e7",
    "composite-5layer": "248cbd4a97b185084f708bf0de69f2efdfebef9dd6d6905ad6bcca7e61595e85",
    "before-after-composite": "75fc40255c1d81dcf05fbdc3b3db478647d6587c7ded4f51cb888baa94e3e1e4",
    "preview-grid": "5eb7b11056ef37bfe39be86da810dd82f2ed750686d16bfad2fdd9fe6187bde8"
}
def main():
    ok = True
    for name, sha in EXPECTED.items():
        sub = "previews" if name.endswith("preview") or name in ("composite-5layer", "before-after-composite", "preview-grid") else ""
        src = os.path.join(HERE, sub, name + ".png.b64")
        dst = os.path.join(HERE, sub, name + ".png")
        data = base64.b64decode(open(src).read())
        got = hashlib.sha256(data).hexdigest()
        sig = data[:8] == b"\x89PNG\r\n\x1a\n"
        w, h = struct.unpack(">II", data[16:24]) if sig else (0, 0)
        status = "OK" if got == sha and sig else "FAIL"
        if status == "FAIL":
            ok = False
        print(name, status, w, h, len(data), got)
        if status == "OK":
            open(dst, "wb").write(data)
    sys.exit(0 if ok else 1)
if __name__ == "__main__":
    main()

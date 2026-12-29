#!/usr/bin/env python3
"""Decode batch1 *.png.b64 text payloads back to real PNG files.

The GitHub connector available to Muse only pushes UTF-8 snapshots, so the
five 1254x1254 RGBA layer PNGs and previews are committed as base64 text.
Running this script restores the exact PNG bytes and verifies sha256 against
workbench-progress.json. Stdlib only.
"""
import base64, hashlib, json, pathlib, sys
HERE = pathlib.Path(__file__).resolve().parent
progress = json.loads((HERE / "workbench-progress.json").read_text(encoding="utf-8"))
ok = True
for rel, info in progress["files"].items():
    payload = HERE / (rel + ".b64")
    data = base64.b64decode("".join(payload.read_text().split()))
    digest = hashlib.sha256(data).hexdigest()
    status = "OK" if digest == info["sha256"] and len(data) == info["bytes"] else "MISMATCH"
    if status != "OK":
        ok = False
    (HERE / rel).write_bytes(data)
    print(f"{status} {rel} {len(data)} bytes sha256={digest}")
sys.exit(0 if ok else 1)

# 73525 environment fingerprint + negative control + clean reproduction

## Key finding / fix
Generator previously read local `.png` files; local tail PNGs are post-split versions
differing from canonical `.png.b64` (all 5 differ). Now `load_layer()` decodes the
committed `.png.b64` first (canonical source), PNG only as fallback. Component
hypotheses tolerate missing historical ids (canonical static pool has no S6).
Canonical check now runs before output dir creation.

## A. Environment fingerprint (in runs/73525 manifest)
```json
{
 "python_version": "3.12.3",
 "python_full_version": "3.12.3 (main, Aug 31 2026, 10:18:26) [GCC 13.3.0]",
 "os": "Linux",
 "os_release": "7.0.0-58-generic",
 "platform": "Linux-7.0.0-58-generic-x86_64-with-glibc2.39",
 "machine": "x86_64",
 "python_executable": "/usr/bin/python3",
 "pillow_version": "10.2.0",
 "numpy_version": "1.26.4",
 "scipy_version": "1.11.4",
 "font": {
  "path": "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
  "available": true,
  "sha256": "b76b0433203017ca80401b2ee0dd69350349871c4b19d504c34dbdd80541690a",
  "fallback": null
 }
}
```

## B. Negative control (temp copy only, real repo untouched)
```
$ mv tail-mid.png.b64 /tmp/ && python3 make_candidates.py --run-id 73525-neg --source-commit unknown
FAIL: required canonical file missing: /tmp/73525-neg/assets/portrait-layers/tail-closure-draft/tail-mid.png.b64
exit=1
no runs dir: no candidate output, no canonical_unchanged claim
temp copy restored
```

## C. Clean reproduction (only committed-type inputs: .b64 + meta + scripts, no PNGs)
```
$ /usr/bin/python3 make_candidates.py --run-id 73525 --source-commit 53451ad383bff9910ef6dc03af93a716c3e822cd --historical-baseline bbc56468f6d0ba905b2ef54cd49b1a18023b29db  (cwd=/tmp/73525-clean/assets/portrait-layers/tail-closure-draft/candidate-review-94625)
01-backfill-components-static.jpg (1080, 1864) 339256 da2587d2450d 01-backfill-components-static.jpg.b64 452344 67ea94368b77
01-backfill-components-tailbase.jpg (1080, 4384) 722736 112bfdc26fbb 01-backfill-components-tailbase.jpg.b64 963648 92910bbad60f
02-transform-hypotheses.jpg (2090, 2160) 1040075 72d43428c159 02-transform-hypotheses.jpg.b64 1386768 0ef8c8632e5c
03-joint1-candidates.jpg (1900, 1210) 618263 3d5b8376aedb 03-joint1-candidates.jpg.b64 824352 a971ad3087e1
03-joint2-candidates.jpg (1900, 1590) 768738 e722cbdbe847 03-joint2-candidates.jpg.b64 1024984 72e64c3200ee
manifest written: /tmp/73525-clean/assets/portrait-layers/tail-closure-draft/candidate-review-94625/runs/73525/candidate-manifest-73525.json
canonical unchanged: True
exit=0
```
Independent recompute: all 5 sheets decoded-JPEG and .b64-text SHA-256 match manifest.
canonical_unchanged: True (six canonical files, before/after).

## Notes
- runs/73524 is historical (pre-b64-first generator); retained, not rewritten.
- No new J1/J2 candidates approved; fabric/hem unresolved; root/tip pivot blocked, mid tested-only.
- Draft only; no canonical/pivot/production/runtime/rewards changes.

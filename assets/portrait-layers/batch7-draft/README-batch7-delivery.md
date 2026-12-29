# Batch 7 draft delivery — 35-layer closure pass (not production, not art-accepted)

All 35 rig bones (root transparent anchor + 34 drawable; ear-left transparent, see blockers)
as independent 1254x1254 RGBA PNGs at original master coordinates, in `batch7-draft/`
(`<bone>.png.b64` + `materialize-batch7.py` restores and verifies SHA-256/size/RGBA).
`batch7-meta.json`: per-layer bytes, SHA-256, visible_px, alpha_bbox, pivot_candidate,
`pivot_reviewed:false` for every layer. Previews: `previews/composite-35layer.png.b64`,
`overlay-on-master`, `ownership-map` (+colors json), `contact-checker/transparent/overlay`
(per-layer checkerboard, transparent-bg and master-overlay contact sheets),
`pivot-candidates`, `before-after`, `composite-before`.

## Fixed this round (evidence in previews/before-after)
- Master-coverage completion: 96,795 master pixels owned by no Batch1-6 layer (face/neck/
  pelvis/tail-gap/train holes in the Batch6 composite) assigned to the nearest existing
  layer owner with original master pixels. Composite now covers 100% of master alpha
  (missing-after = 0), no transparent holes vs master.
- Tiny cross-layer fragments (<80px components) removed: wing-right 135px, skirt-right
  172px, forearm-right 296px, shin-left 236px, hand-right 66px, hair-side-left 60px, etc.
- hair-bang-left/right eye-fragment zone below y=170 in face x-range removed (12px / 277px).
- head: face rectangle restored from master pixels (left eye was covered by Batch1 skin
  fill); brow arcs repainted under bangs as CANDIDATE.
- horn-left/right roots extended 22px below visible base as CANDIDATE.
- z-order: legs/feet below skirt so skirt occludes thighs correctly.

## Still unresolved / blockers (NOT fixed, needs human art review)
- ear-left: fully occluded in master; layer transparent. `ear-left-mirror-candidate.png.b64`
  is a mirror candidate only, not the formal layer.
- Nearest-owner completion is an ownership approximation: boundaries where completion
  pixels landed (hair-back vs wing/skirt y~445, forearm-right sleeve vs wing/skirt,
  tail-base vs skirt, skirt waist/inner seam, hand-right/arm-right completion) need
  per-layer visual review; ownership-map shows current topmost owner per pixel.
- Hidden repaint NOT done: arm-left upper arm (still elbow fragment only), leg-left/right
  thighs under skirt, foot hidden shoe/ankle parts, tail hidden joints, hairline under
  bangs (brow arcs are candidate strokes only). Rotation will expose these.
- All pivots are candidates (pivot-candidates preview), none reviewed.
- No production manifest, no runtime, no rewards change. Draft only.

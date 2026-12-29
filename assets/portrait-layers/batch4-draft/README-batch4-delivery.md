# Batch 4 draft extraction (not production)

1254x1254 RGBA original coordinates. Pivots unreviewed candidates. Not in manifest/runtime/rewards. File export is not art acceptance.

| Layer | Bytes | Visible px | Alpha bbox | SHA-256 | Pivot candidate |
|---|---:|---:|---|---|---|
| arm-right.png | 12340 | 2511 | [666, 233, 719, 325] | `947d4fd53b33faf0c00e3d63fe485f8aa8614a162d167dae5b5970b0d64cd8d1` | [700, 250] unreviewed |
| forearm-right.png | 54346 | 17109 | [680, 300, 792, 561] | `ec2d8cc64f2cef175f37276e3fd515b7a995bcf4d01cb78582f9938650519f98` | [730, 350] unreviewed |
| hand-right.png | 11765 | 1588 | [800, 262, 902, 329] | `d15bfa238c52435f658fcfdb9d44dc1b0234b4d44059b5985c8516d865c36b2d` | [810, 300] unreviewed |
| leg-left.png | 17329 | 6052 | [535, 640, 591, 836] | `8633fadb2ef9b51396259e4ab35d3f3a15a74834b00f9386a6edfb45a598f5e7` | [560, 680] unreviewed |
| shin-left.png | 17770 | 4615 | [553, 827, 600, 1046] | `8724b68bba8c7ed0e62d207151a415359c7844f5a1e95f17f2ec3d7277694886` | [570, 850] unreviewed |

## Ownership / unresolved
- arm-right: screen-right shoulder/upper-arm skin, real pose (not mirrored). Sleeve cuff belongs to forearm-right; shoulder hidden under hair not repainted.
- forearm-right: forearm skin + hanging sleeve drape + cuff per approved rule; drape vs wing/dress boundary below y~500 unresolved.
- hand-right: pointing hand/fingers; wrist under cuff approximate.
- leg-left: screen-left/back thigh visible segment; mostly hidden by dress/front leg, hidden part NOT repainted - blocker. Front/back leg overlap boundary unresolved for GPT.
- shin-left: back shin visible strip; ankle/foot belongs to foot-left (not in batch), knee junction approximate.
- Prior blockers remain: Batch1 head brow/hairline, hair-back y445 boundary, pivots; Batch2 ear-left, horn roots, bang seam; Batch3 arm-left upper arm.

Restore: `python3 assets/portrait-layers/batch4-draft/materialize-batch4.py`

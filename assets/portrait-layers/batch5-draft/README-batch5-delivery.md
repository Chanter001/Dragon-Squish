# Batch 5 draft extraction (not production)

1254x1254 RGBA original coordinates. Pivots unreviewed candidates (pivot_reviewed: false). Not in manifest/runtime/rewards. File export is not art acceptance.

| Layer | Bytes | Visible px | Alpha bbox | SHA-256 | Pivot candidate |
|---|---:|---:|---|---|---|
| spine.png | 47391 | 16086 | [535, 385, 666, 526] | `db0e3c4ad7ad16c8c4ef7e91684f7985611282140163ea9e8a2df0a573a6d9d4` | [600, 500] unreviewed |
| pelvis.png | 63932 | 22986 | [515, 480, 756, 611] | `e64250abb96892afc3aa53eebf0b40b548d67ac501769e9ad962d9e0ed91480a` | [625, 530] unreviewed |
| leg-right.png | 35257 | 11057 | [640, 495, 747, 699] | `ee109a5738b32bf223f65be4a09cb7f1420c0fdb6f1436e5ff64952a67f18fbf` | [690, 540] unreviewed |
| shin-right.png | 23202 | 9469 | [558, 823, 643, 1052] | `8190401709597fd1b80955ea25b147ff0edb28d2667368c1ec184c3cd8f81e47` | [580, 845] unreviewed |
| foot-left.png | 23658 | 6750 | [505, 1040, 581, 1173] | `3f9700a99c82a544ce24b0ff6ba08425e41b45f048319355eaba93ff0a4b90eb` | [550, 1060] unreviewed |

## Ownership / unresolved
- spine: waist torso dress segment between chest (Batch3) and pelvis; dress folds vs spine boundary approximate, hidden back not repainted.
- pelvis: hips + waist chain + rose garter top per approved rule (waist chain -> pelvis); skirt/train below excluded, boundary vs dress unresolved.
- leg-right: screen-right front thigh skin + garter rose; hidden thigh under dress NOT repainted - blocker. Front/back leg overlap: front leg occludes back leg.
- shin-right: front shin skin (skin-filtered); knee/ankle junctions approximate, hidden part behind dress not repainted.
- foot-left: back shoe + ankle strap; toes/heel hidden part not repainted.
- Prior blockers remain unresolved (not fixed this round): Batch1 head brow/hairline, hair-back y445 wing/dress boundary, pivots; Batch2 ear-left (mirror candidate only), horn roots, bang seam; Batch3 arm-left upper arm; Batch4 leg-left hidden thigh, forearm-right sleeve boundary.

Restore: `python3 assets/portrait-layers/batch5-draft/materialize-batch5.py`

# Batch 7 Closure Pass — 35-layer candidate (draft, not production, not art-accepted)

Base PR #43 head before closure: 1d41583. All 35 bones 1254x1254 RGBA, original coordinates,
root transparent anchor, ear-left transparent BLOCKED (fully occluded; mirror candidate separate,
not formal layer). `.png.b64` + `materialize-batch7.py` restores/verifies SHA-256/size/RGBA.
Previews: composite-35layer, composite-transparent, overlay-on-master, ownership-map (+colors),
alpha-coverage, pivot-candidates (green=reviewed, red=blocked), contact-checker/transparent/overlay.
Alpha coverage vs master: master 662679px, missing 0, extra outside master 770px
(pre-existing brow/horn candidate strokes).

## 12 closure items
1. hair-back vs wing/train: checked y>445 covered zone — 0 contaminated px found (hair-back bbox ends y=453); boundary ownership as in ownership-map, final art call BLOCKED.
2. sleeve/forearm vs wing: checked overlap zones — 0 px to prune; joint overlap dilation added (inferred, in meta).
3. tail-base vs skirt: checked skirt-covered left edge — 0 px pruned; tail overlap dilation added.
4. skirt seams: center-seam overlap dilation skirt-left +329px, skirt-right +293px (inferred).
5. wing-right vs sleeve ruffle: checked — 0 px pruned; wing-root overlap dilation added.
6. bang-right eye fragments: removed 67px in face zone y>168; bang-left 0px there.
7. arm-left hidden upper arm: inferred capsule shoulder(538,282)->elbow(502,428) +5373px, marked inferred, NOT master detail; shoulder pivot BLOCKED.
8. thighs under skirt: leg-left inferred capsule +6226px, leg-right +4265px, marked inferred; hip pivots BLOCKED.
9. feet hidden ankle: foot-left/right inferred capsules +1443/+1530px, marked inferred.
10. tail joints: overlap dilation tail-base +5683 / tail-mid +4271 / tail-tip +2834 (restricted to master alpha), inferred; joint pivots BLOCKED.
11. hairline/brow: brow arcs remain CANDIDATE from Batch7, hairline under bangs BLOCKED (no reliable repaint).
12. ear-left: transparent placeholder + separate mirror candidate; BLOCKED, not completed.

All inferred pixels are restricted to master alpha (hidden under occluders, composite unchanged)
and recorded per-layer in batch7-meta.json `inferred_regions`. They are conservative
overlap/capsule repaint, not recovered master detail. Rotation quality still needs human art review.

## 35-layer status & pivot review (individual)
| z | bone | status | visible_px | pivot | pivot_status | basis |
|---|---|---|---:|---|---|---|
| 0 | root | technical-anchor | 0 | [627, 627] | reviewed | canvas center technical anchor |
| 1 | tail-tip | candidate-inferred | 21762 | [340, 980] | blocked | tail segment joint inferred |
| 2 | wing-left | candidate-inferred | 50124 | [500, 400] | blocked | wing root behind back/hair |
| 3 | wing-right | candidate-inferred | 44497 | [760, 400] | blocked | wing root behind sleeve/back |
| 4 | hair-back | candidate | 27613 | [585, 95] | blocked | scalp crown root |
| 5 | tail-mid | candidate-inferred | 33706 | [980, 850] | blocked | tail segment joint inferred |
| 6 | tail-base | candidate-inferred | 48004 | [850, 620] | blocked | tail root hidden behind skirt |
| 7 | leg-left | candidate-inferred | 14576 | [565, 565] | blocked | hip hidden under skirt |
| 8 | shin-left | candidate-inferred | 7440 | [575, 840] | reviewed | knee joint |
| 9 | foot-left | candidate-inferred | 11705 | [550, 1045] | reviewed | ankle joint |
| 10 | leg-right | candidate-inferred | 17872 | [688, 468] | blocked | hip hidden under skirt |
| 11 | shin-right | candidate-inferred | 14218 | [600, 840] | reviewed | knee joint |
| 12 | foot-right | candidate-inferred | 14516 | [660, 1045] | reviewed | ankle joint |
| 13 | skirt-left | candidate-inferred | 132525 | [540, 540] | blocked | waist attachment |
| 14 | skirt-right | candidate-inferred | 156540 | [650, 540] | blocked | waist attachment; pivot 63px from layer alpha, blocked |
| 15 | pelvis | candidate-inferred | 26211 | [625, 530] | blocked | hip center under waist chain |
| 16 | spine | candidate-inferred | 18665 | [600, 500] | blocked | waist center |
| 17 | chest | candidate-inferred | 19589 | [590, 300] | reviewed | upper torso center below neck |
| 18 | arm-left | candidate-inferred | 6988 | [538, 282] | blocked | shoulder hidden behind hair/chest |
| 19 | forearm-left | candidate-inferred | 5464 | [505, 400] | reviewed | elbow joint visible fragment |
| 20 | hand-left | candidate-inferred | 3913 | [520, 315] | reviewed | wrist at forearm end |
| 21 | arm-right | candidate-inferred | 4140 | [700, 250] | reviewed | shoulder joint visible |
| 22 | forearm-right | candidate-inferred | 23265 | [730, 350] | blocked | elbow under sleeve |
| 23 | hand-right | candidate-inferred | 4774 | [815, 320] | reviewed | wrist visible |
| 24 | neck | candidate-inferred | 2766 | [618, 235] | reviewed | base of neck between head/chest |
| 25 | ear-left | blocked | 0 | [500, 160] | blocked | fully occluded in master |
| 26 | ear-right | candidate | 2861 | [680, 160] | reviewed | ear base at head side |
| 27 | horn-left | candidate-inferred | 4180 | [530, 120] | blocked | horn base in hair |
| 28 | horn-right | candidate-inferred | 9393 | [660, 120] | blocked | horn base in hair |
| 29 | head | candidate | 16036 | [585, 230] | reviewed | neck joint at jaw bottom center |
| 30 | hair-side-left | candidate-inferred | 6572 | [500, 100] | reviewed | side hair root at temple |
| 31 | hair-side-right | candidate-inferred | 10258 | [660, 105] | reviewed | side hair root at temple |
| 32 | hair-bang-left | candidate-inferred | 6051 | [560, 80] | blocked | bang root at hairline |
| 33 | hair-bang-right | candidate-inferred | 11419 | [620, 80] | blocked | bang root at hairline |
| 34 | companion | candidate | 6947 | [909, 172] | reviewed | cloud body center, visible |

Reviewed pivots are visible joints checked against layer alpha/bbox; blocked pivots are hidden/
inferred joints — not batch-approved. No production manifest, no runtime, no rewards change.

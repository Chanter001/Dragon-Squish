# Pose QA draft (Batch7 candidate, NOT production)

Harness: `pose_harness.py` (Pillow) loads batch7-draft 35 layers in original 1254 canvas,
applies rig hierarchy (src/rig.js parents) rotating each layer about its meta pivot_candidate,
children inherit parent transform. Entry: `python3 pose_harness.py` after pointing SRC at batch7-draft.
Poses: `poses.json` — 10 poses (rest, head tilt, head-turn sim, arms raised, arms bent,
wings spread, wings independent, skirt+legs, tail bend, combined).
Previews: contact sheet + 3 defect poses as .jpg.b64 (decode base64 to view).

## Defects (screenshot = contact sheet cell)
| bone | pose | defect | proposed correction |
|---|---|---|---|
| tail-mid/tail-tip | 09 | segments visibly disconnect, notch at joints | re-measure joint pivots on tail centerline; enlarge inferred overlap; art decision |
| arm-left | 04/05 | sleeve fragments detach when raised; inferred upper arm wrong shape | redraw hidden upper arm/sleeve as separate inferred art |
| forearm-right | 04/10 | draped sleeve rigid chunk clips wing/skirt | split sleeve from forearm or limit rotation; art decision |
| leg-left/right + foot | 08 | thigh rotates out, gap under skirt, foot fragment | redraw hidden thigh; check shin pivot chain |
| skirt-left/right | 08 | waist seam slides, inner seam opens | move pivot to waist center (needs art decision, not guessed here) |
| wing-right | 07 | minor sleeve-ruffle seam at extreme | acceptable / small overlap paint |
| pelvis/spine | 10 | belt seam shift on lean | boundary decision |
| ear-left | all | transparent, blocked | source reconstruction only; mirror candidate not used |

Clean: head tilt/turn-sim, horns, bangs, hair-back, neck, wings spread, companion.
No pivot marked reviewed from this pass; see pivot-qa-status.json
(tested = pose evidence ok, still-blocked / needs-art-decision otherwise).
Files: [('contact-sheet-10poses.jpg', 313287, '996d21a85f657bba1a536e25e2c33c72b4e39b1a58ca21b0040103edb43acc20'), ('04-arms-raised.jpg', 62179, '935f71e433339a4606f715957b2b90fd4a544bb500b53b3a03e003fb3ea96ebd'), ('08-skirt-legs.jpg', 56412, '3975412278e5de9d9bda861f18a0c3699a1efae0535db3ef1888bfae2251c27c'), ('09-tail-bend.jpg', 59966, 'd7da68b690519cf7249b59187f5b67f58c6b17eb23f59c1f6a4e5590438300f4')]

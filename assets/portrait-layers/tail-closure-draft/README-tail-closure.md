# Tail Closure Draft (PR #43, not production)

Root cause: the tail's mid span passes behind the skirt train; batch7 tail-mid ended at the
right curve and tail-tip only contained the left emergence, so the occluded span (~450px arc)
did not exist in any layer and bending detached the tip. Pivots were also off-center.

Fix:
- Re-measured centerline root(905,600) -> joint1(968,855) -> joint2 hidden(630,1028) -> tip end.
- New pivots: tail-base (905,600) blocked (root hidden), tail-mid (968,855) tested,
  tail-tip (630,1028) blocked (joint hidden behind skirt). None marked reviewed.
- Removed skirt/sleeve fabric contamination from base/tip (see tail-meta.json removed px).
- Inferred hidden-span tube fill with synthesized scale texture, split mid/tip with joint
  overlap; all inferred px recorded in tail-meta.json. Not source-authentic detail.
- Overlap fill placed in the lower-z segment so visible original pixels stay on top.

Validation: tail_harness.py (repo-relative paths + CLI) 12 poses: rest, base/mid/tip each
+/- , same-direction, alternating, large bend, Pose09 regression, Pose10 combined.
Tail union largest-component ratio = 1.0 in all 12 (previews/pose-results.json).
materialize-tail.py restores PNGs from .b64 and verifies SHA-256/1254x1254/RGBA.

Remaining blockers: root and joint2 pivots hidden (blocked, not reviewed); hidden span is
inferred texture, needs art approval; dorsal spikes in hidden span not reconstructed.
No production manifest/runtime/rewards touched. Not production-ready.

## Metric correction (supersedes earlier connectivity claim)
The previous ratio=1.0 was INVALID: tail-only analysis rendered onto an opaque
dark canvas, so alpha covered the whole frame. tail_harness.py now renders
tail-only layers on a fully transparent RGBA canvas (dark full-character
renders are presentation-only), measures full-resolution 8-connected
components + largest-component ratio, and checks both joints locally
(220px window components, segment overlap px, gap px).
Corrected metric immediately found a detached 130px stray fragment in
tail-base (bbox x914-926 y563-579); removed, meta/b64/hash updated.

Exact command:
  python3 tail_harness.py --layers ../batch7-draft --tail-dir . --out previews
Actual output: all 12 poses components=1, largest_ratio=1.0, j1/j2 gap=0.0,
overlaps 7902-14862px, PASS. Before (batch7 tail+pivots, same metric):
09-alternating components=3 ratio=0.775083; 10-large-bend components=3
ratio=0.773386. After: components=1 ratio=1.0 both.
Negative control: joint2 severed by erased r=100 disc in 09-alternating ->
components=2, largest_ratio=0.702446, sizes [60992,25836], detected=True PASS.
(A mere +170px tip translation was absorbed by the large hidden overlap and
stayed connected, so the control cuts instead.)
Evidence: previews/joint1-closeups.png, joint2-closeups.png (rest, mid/tip
bends, alternating, large, Pose09, Pose10; red cross = joint pivot in pose
space), before-after-tail-only.png, negative-control.png, pose-results.json.
Pivots unchanged: tail-base (905,600) blocked, tail-mid (968,855) tested,
tail-tip (630,1028) blocked; none reviewed. Hidden-span texture remains
inferred/synthesized, not source-authentic.

## Texture fusion pass (source-derived clone)
Root cause of grey grid/crosshatch: hidden-span fill used a synthesized
large-diamond grey texture, not the original fine purple scales; segment
cut edges were hard polygons. texture_repair.py keeps closure alpha
geometry and recolors only inferred px (mid 26641, tip 26902) by cloning
original visible tail texture in centerline (s,u) coordinates, mirror-folded
into visible arc [260,500] (shared mapping for mid+tip so overlap agrees;
tip's own arc holds skirt fabric/lace + fin-stretched scales, excluded as
source; dark lace lum<115 excluded). Seams and mirror-fold lines feathered
26/14px, silhouette edge outline-darkened + alpha-feathered. Geometry and
inferred anatomy remain inferred, not source-authentic; texture is
source-derived from the approved master. Idempotent/reproducible:
  python3 texture_repair.py --layers ../batch7-draft --tail-dir .
  python3 tail_harness.py --layers ../batch7-draft --tail-dir . --out previews
Actual: 12/12 poses components=1 ratio=1.0 j1/j2 gap=0 PASS; negative
control joint2 cut r=100 components=2 ratio=0.702541 detected=True PASS;
materialize-tail.py ALL OK (mid sha 1f6b4c7eb27c, tip b24190de2c7d).
Evidence: previews/overlay-neutral-master.jpg, overlay-09-alternating.jpg,
overlay-10-large-bend.jpg, overlay-11-pose09-regression.jpg,
overlay-12-pose10-combined.jpg, joint1/2-closeups.png (checkerboard),
joint1/2-closeups-dark.png, before-after-texture.jpg (before = ccf66fa),
before-after-tail-only.png, pose-results.json.
Remaining blockers (not production-ready): root/joint2 pivots blocked,
mid pivot tested only, none reviewed; mirror-fold scale repetition is
visible on close inspection; straight segment-cut edges show when bent
far; skirt-fabric patches retained inside clean mid/tip pixels (pre-existing,
mostly skirt-covered in full character); dorsal spikes in hidden span not
reconstructed; ear-left and other batch blockers unchanged.

## Final visual integration pass
1. Segment-cut edges: distal tongue of top segment at each joint (base@joint1,
   mid@joint2) + proximal underlap ends (mid, tip) now curved in centerline
   (s,u) coords (edges end 40px earlier) with 35px alpha feather
   (final_integration.py). No oversized patches; silhouette/scale direction kept.
2. Texture repetition: inferred px re-cloned blending two source-derived
   mappings (fold arc [260,500] + u-mirrored fold [280,480], smooth weight
   <=0.35). Still inferred geometry, source-derived texture, not source-authentic;
   no dorsal spikes fabricated. Faint joint1 seam line remains visible close-up.
3. Black triangular gap beside skirt (overlay-09): root cause = closure
   contamination removal deleted 24,889 approved-master px (skirt/train fabric
   + occluded proximal tail) owned by NO other layer; gap existed even at rest.
   Not z-order, transform, or compositing. Exact master px restored as draft
   occlusion-backfill-tailbase.png.b64 (19,601px, moves with tail-base) +
   occlusion-backfill-static.png.b64 (5,288px, static); ownership unresolved,
   needs art decision (assign to skirt-right vs tail-base in production).
   Harness composites backfill for presentation only; tail alpha analysis
   unchanged (3 segments, transparent canvas, same thresholds).
Validation: final_integration.py + materialize-tail.py ALL OK (base 0ff7dc23256b,
mid 6e13bda69bae, tip 36b723623410, backfill c0f7a174ae09/3b0863408217);
tail_harness.py 12/12 components=1 ratio=1.0 j1/j2 gap=0 PASS; negative control
joint2 cut r=100 components=3 ratio=0.702349 detected=True PASS.
Evidence: previews/overlay-{neutral-master,09-alternating,10-large-bend,
11-pose09-regression,12-pose10-combined}.jpg, joint1/2-closeups{,-dark}.png,
before-after-final-integration.jpg (before=c3d65c0), pose-results.json.
Blockers unchanged: root (905,600) + joint2 (630,1028) pivots blocked, mid
(968,855) tested only, none reviewed; backfill ownership; faint joint1 seam;
inferred hidden span needs art approval. Draft-only, not production-ready.

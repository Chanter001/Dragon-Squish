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

## Closing revalidation (2026-12-29, head 3d43f29, no pixel change)

PR #43 head verified = 3d43f29b52d63ce8698e39c65aad55e9ecb46ee1 (Draft,
base gpt/portrait-layer-production-brief); local tail-closure-draft blob
SHAs match the PR (e.g. this README 46abcda0 before this section).
Re-ran, actual output:
  python3 materialize-tail.py            -> ALL OK, exit 0
    (base 0ff7dc23256b, mid 6e13bda69bae, tip 36b723623410,
     backfill c0f7a174ae09 / 3b0863408217; all 1254x1254 RGBA)
  python3 tail_harness.py --layers ../batch7-draft --tail-dir . \
      --out previews --master <approved master>   -> exit 0
    12/12 poses components=1, largest_ratio=1.0, j1/j2 gap=0.0,
    j1 overlap 5235-5909px, j2 overlap 7393-12223px, all PASS.
    Negative control (joint2 severed, erased r=100 disc):
    components=3, largest_ratio=0.702349, sizes [59798,25293,49],
    detected=True PASS. pose-results.json and overlay-neutral-master.jpg
    regenerated byte-identical (deterministic).

Joint1 faint seam, visually re-inspected (joint1/2-closeups{,-dark}.png,
overlay-neutral/09/10/11/12): seam is a tone step at the base tongue edge,
clear in close-up, barely visible at full-character scale; joint2 bent
poses show a soft feather halo on the inner bend. Low-risk fixes were
tested off-tree and REJECTED: lengthening the base alpha feather
35->60/90px makes a darker band (reveals darker mid underlap, mean lum
~213 vs base ~227 at s 240-265) in both rest and mid+20. Brightening the
mid inferred px would deviate from the master-authentic tone gradient the
neutral overlay currently matches. No reliable low-risk improvement, so
pixels are unchanged and the seam stays a documented blocker for art/GPT
review rather than being masked by a bigger patch.

### Status table (draft only, not production-ready)
| Item | Status |
|---|---|
| 35-layer set | draft batches only; no production manifest/runtime/rewards |
| tail-base pivot (905,600) | blocked (root hidden), not reviewed |
| tail-mid pivot (968,855) | tested (12 poses), not reviewed |
| tail-tip pivot (630,1028) | blocked (joint2 hidden), not reviewed |
| Hidden-span texture | inferred geometry, source-derived clone texture |
| occlusion-backfill-tailbase (19601px) | draft, ownership unresolved |
| occlusion-backfill-static (5288px) | draft, ownership unresolved |
| Joint1 faint seam / joint2 halo | known blocker, needs art decision |
Evidence: previews/overlay-{neutral-master,09-alternating,10-large-bend,
11-pose09-regression,12-pose10-combined}.jpg, joint1/2-closeups{,-dark}.png,
before-after-final-integration.jpg, before-after-tail-only.png,
negative-control.png, pose-results.json (committed as .b64 where binary).

## Joint-local QA precision fix (2026-12-29, no pixel change)

Measurement defects fixed in tail_harness.py (GPT review B1/B2):
- Old min_gap() sampled every 7th pixel over the WHOLE frame, overlap_px
  was whole-frame, and the local window unioned all three segments -- a
  break at one joint could be masked by overlap/connectivity elsewhere
  (including via the third segment), and sparse sampling could miss a
  small gap.
- Now joint1 measures ONLY tail-base vs tail-mid and joint2 ONLY
  tail-mid vs tail-tip; gap, overlap and connected components are all
  restricted to that joint's own 220x220px window around the joint pivot
  in pose space. Gap is exact at full resolution (no sampling): 0 iff
  the two masks overlap/touch (8-neighbourhood) in the window, else the
  exact Euclidean distance between the closest pair of pixel squares,
  computed over all boundary pixels of both masks (closest pair of two
  disjoint sets is attained at boundary pixels, so this is exact).
  A joint passes only with local overlap > 0 (mere touching fails),
  local gap 0, and one component in the two-segment local union.
- Synthetic measurement self-tests run every invocation: known 5px gap,
  diagonal touch/gap, 1px separation, overlap-outside-window does not
  mask separation-inside-window, empty segment fails. All PASS.
- Pose matrix expanded 12 -> 19: rest; base/mid/tip each +/-15 and
  +/-25; same-direction; alternating; combined-large (20/30/35);
  combined-alternating (-15/25/-25); Pose09 regression (18/28/32);
  Pose10 combined (full body). Transparent-canvas analysis retained.
- Negative controls now sever EACH joint in turn (erased r=100 disc,
  15-alternating): the severed joint must fail locally (local union
  components >= 2) while the other joint still passes locally.

Actual run (head d38f984 baseline, exit 0):
  python3 materialize-tail.py -> ALL OK (base 0ff7dc23256b,
    mid 6e13bda69bae, tip 36b723623410, backfill c0f7a174ae09/3b0863408217)
  python3 tail_harness.py --layers ../batch7-draft --tail-dir . \
      --out previews --master <approved master>
  6/6 measurement self-tests PASS. 19/19 poses components=1,
  largest_ratio=1.0, joint-local gap=0.0 both joints, local overlap
  joint1 5235-5909px, joint2 7393-12232px, local union components=1.
  Negative control joint1 cut: local_gap=159.6152, local_overlap=0,
  local_comp=2, other joint passes, detected PASS.
  Negative control joint2 cut: local_gap=0.0, local_overlap=3px
  (residual sliver near window corner), local_comp=3, other joint
  passes, detected PASS -- overlap alone would have missed this;
  the local components check catches it.
  Before (batch7 tail+pivots, same poses): 15-alternating comp=3
  ratio=0.775083; 16-combined-large comp=3 ratio=0.773386. After: 1/1.0.
Evidence: previews/pose-results.json (joint-local fields incl. window,
per-segment local stats), joint1/2-closeups{,-dark}.png (8 poses, labels
carry local overlap/gap), contact-sheet-tail-poses.png (19 poses),
overlay-{15-alternating,16-combined-large,18-pose09-regression,
19-pose10-combined}.jpg, negative-control{,-joint1,-joint2}.png
(committed as .b64 where binary; superseded overlay-09..12 .b64 from
the old pose numbering remain in tree, snapshot push cannot delete).

Boundaries unchanged, NOT production acceptance: root pivot (905,600)
blocked, tail-mid (968,855) tested only, tail-tip (630,1028) blocked,
none reviewed; inferred geometry / source-derived texture / unresolved
occlusion-backfill ownership as above; no hidden dorsal spikes
fabricated; joint1 faint seam + joint2 feather halo remain known
blockers. Connectivity passing does not make these production assets.

## Visual + pixel-ownership review (2026-12-29, baseline 5145be9, no layer-pixel change)

Full per-image findings: REVIEW-tail-visual-ownership.md. Summary: joint1
diagonal tone-step seam in all closeup poses + outer feather halo when bent;
joint2 hidden span darker/blurred/mirror-repeated with retained skirt-fabric
wedge and inner-bend halo; alternating/large/Pose09 overlays show black notch
beside ruffle and left-hem voids/fragments despite connectivity PASS.
Backfill ownership proven MIXED, still unresolved: tailbase file is ~85%
sleeve/ruffle fabric (16,617px comp, not tail) + dorsal spike tips + train
edge; static file mixes tail-tip edge sliver + skirt-hem chunk. Neither
current transform is correct for all its pixels; owner bone for fabric/hem
parts cannot be proven from pixels, so no split/reassign was guessed.
previews/tail-neutral.png is stale (grey-grid era); superseded by
previews/tail-neutral-current.png.b64. Ownership maps:
previews/ownership-map-{tailbase,static}.png.b64.
Pivots unchanged: root (905,600) blocked, mid (968,855) tested only,
tip (630,1028) blocked, none reviewed; no dorsal spikes fabricated.
No safe master-pixel-only fix exists for seam/fabric/backfill defects
(see report B4); blockers need art/GPT decision. Draft only, not production.

## Proven-ownership component split (2026-12-29, baseline a6393fc)

ownership_split.py moves ONLY components proven by exact master pixels +
visual continuity + exclusive adjacency; no fabric/hem bone is guessed:
- 16,617px sleeve/ruffle fabric + 561px train edge: provably NOT tail ->
  static draft pool (ownership still unresolved, needs art/GPT bone call).
  This removes the alternating/large/Pose09 black notch beside the ruffle.
- 252px dorsal spike tip -> tail-base; 1,895px dorsal spikes + 264px
  underside (touch tail-mid only) -> tail-mid; 2,325px tail-tip dorsal
  edge sliver (338px boundary with tail-tip) -> tail-tip.
- Specks (12px) stay in occlusion-backfill-tailbase; hem/lace fragments
  (2,963px) stay static, unresolved. Total px conserved (139,788);
  neutral composite unchanged (23 jpg-noise px >8 diff).
New sha: base 1575c80e8291, mid af7b2eb7bb97, tip 4c7a3cae47d4,
backfill-tailbase 0fc541687208 (12px), backfill-static 9ff9b160e497
(20,141px). materialize-tail.py ALL OK; ownership_split.py re-run moves 0.
tail_harness.py 19/19 components=1 ratio=1.0, joint-local gap=0 both
joints, j1 overlap 5241-5909, j2 overlap 7393-12232, PASS. Negative
controls: joint1 cut local_gap=140.1749 overlap=0 comp=3 detected PASS;
joint2 cut overlap=3 comp=3 detected PASS.
Evidence: previews/before-after-ownership-split.jpg.b64 (neutral /
alternating / large / Pose09 / Pose10, before a6393fc vs after),
overlay-{15,16,18,19}.jpg.jpg.b64, joint1/2-closeups{,-dark}.png.jpg.b64,
contact-sheet, negative-control-joint{1,2}, pose-results.json.
Still blockers, NOT production: root (905,600) + tip (630,1028) pivots
blocked, mid (968,855) tested only, none reviewed; joint1 diagonal seam +
outer halo, joint2 dark/repeated inferred texture + inner halo + skirt
wedge; fabric/hem bone unresolved; left-hem voids remain in large poses;
no dorsal spikes fabricated in hidden span.

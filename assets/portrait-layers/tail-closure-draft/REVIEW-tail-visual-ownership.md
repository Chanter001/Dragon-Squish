# Tail visual + pixel-ownership review (PR #43, baseline 5145be9)

Draft only. No production manifest/runtime/rewards touched, no merge/deploy.
Method: every image below opened at original resolution and inspected visually;
pixel counts/overlaps are supporting evidence only, not the verdict.
Local tail-closure-draft blobs verified identical to 5145be9 before review.

## B1 Per-image visual findings

| File / pose / joint | What is actually visible | Class |
|---|---|---|
| previews/overlay-neutral-master.jpg (rest, full) | Composite matches master closely; no black hole at rest (backfill present). Faint diagonal tone step on right tail at joint1 height; small grey rectangular patch on left skirt hem. | texture, ownership |
| previews/pose-01-rest.jpg | Same grey hem patch (static-backfill edge) left of skirt; joint1 seam faint but present. | ownership, texture |
| previews/joint1-closeups.png + joint1-closeups-dark.png (01 rest, 04 base+25, 08 mid+25, 12 tip+25, 15 alternating, 16 combined-large, 18 Pose09, 19 Pose10) | In ALL 8 panels a diagonal tone-step seam crosses the full tail width above the pivot; scale rows are cut/misaligned at the seam. Bent panels (15/16/18/19) add a white feather halo on the outer edge and dark fringe on the inner edge. Bottom-left corner of 04/08/16/19 shows a white skirt-fabric flap riding with the segment. Dark version confirms seam is a luminance step, not checkerboard artifact. | texture (seam), geometry (halo/fringe), ownership (fabric flap) |
| previews/joint2-closeups.png + joint2-closeups-dark.png (same 8 poses) | Hidden-span tube is visibly darker/more saturated purple than the visible tip curl and than joint1; scales blurred, stretched and mirror-repeated. White skirt-fabric wedge at bottom-right in 04/08/16/18/19. Soft white halo on inner bend in 12/15/16/18. Panel 15 shows an angle kink at the pivot (direction discontinuity). No dorsal spikes in hidden span (not fabricated — correct, but anatomy incomplete). | texture, ownership, geometry |
| previews/overlay-15-alternating.jpg | Black triangular notch beside the right ruffle + diagonal white seam line (backfill fabric moved with tail-base, see B2); left hem black chunk and tip-curl fragments; joint1 halo visible at full scale. | ownership, geometry |
| previews/overlay-16-combined-large.jpg | Larger black void at left hem, tip mostly reduced to fragments, ruffle displaced, joint1 outer halo. Connectivity metrics pass; visually not clean. | ownership, geometry |
| previews/overlay-18-pose09-regression.jpg | Scaled tail segment visible behind left shoulder/hair where master occludes it (proximal tail exposed by base rotation; z-order/ownership, not connectivity); black hem void remains. | ownership, geometry |
| previews/overlay-19-pose10-combined.jpg | Full-body pose breaks many non-tail layers too (black bars, displaced sleeves/legs) — not all attributable to tail. Tail-specific: black notch at ruffle, tip fragment at left hem, displaced fabric. Pose10 cannot validate tail in isolation. | ownership (tail part); rest out of scope |
| tail-base.png (dark composite) | Only upper segment; hard vertical cut on left edge (x~878), white fabric sliver retained top-left, feathered tongue at bottom. 100% exact master RGB where opaque. | geometry (hard edge), ownership (sliver) |
| tail-mid.png (dark composite) | White skirt-fabric flap retained at bottom centre (~x800,y1030) with hard angular cut; inferred span tone darker than visible arc. | ownership, texture |
| tail-tip.png (dark composite) | White skirt lace/fabric patch retained (~x330-430,y970-1010), hard vertical cut where curl meets inferred tube, black notch under patch. | ownership, geometry |
| previews/tail-neutral.png | STALE evidence: shows old grey-grid synthesized texture + hard segment cuts (predates texture repair; file older than current closeups). Superseded by previews/tail-neutral-current.png regenerated from current layers (presentation only, no layer pixel change). Current version still shows fabric flap, lace patch, hard curl cut, base/mid tone step. | evidence defect |

## B2 Backfill ownership (ownership maps in previews/)

Both backfills are 100% exact approved-master RGB where opaque (verified per-pixel).
Neither overlaps skirt-left/skirt-right/wing-right/forearm layers at all (0px);
every backfill pixel sits inside the OLD batch7 tail layers — i.e. they are
exactly the contamination the closure pass removed, restored wholesale.
Each file mixes multiple semantic owners, so neither current transform is correct:

occlusion-backfill-tailbase.png (19,601px, 12 components; map: ownership-map-tailbase.png)
- comp1 16,617px, bbox x795-902 y557-844 (red): sleeve/ruffle FABRIC drape —
  fold lines continuous with the sleeve above, straight vertical cut edge.
  Provably NOT tail. Moving it with tail-base causes the alternating-pose
  black notch + diagonal seam. Which bone owns it (forearm-right sleeve vs
  skirt-right) cannot be proven from pixels: UNRESOLVED, do not guess.
- comp2 1,895px x993-1049 y820-986 (green) + comp5 252px x1030-1043 y784-817:
  dorsal spike tips — genuinely tail-base/mid anatomy.
- comp3 561px x935-980 y1039-1056 (blue): skirt-train top edge fragment.
- comp4 264px x854-881 y949-971: tail underside edge fragment.
- 7 remaining components <=3px each: specks, owner indeterminate.
Conclusion: mixed ownership (fabric + tail spikes + train edge). Single
tail-base transform is wrong for ~85% of its pixels. Ownership UNRESOLVED
pending art/GPT decision; splitting by component is possible mechanically
but assigning transforms would be guessing, so not done.

occlusion-backfill-static.png (5,288px, 5 components; map: ownership-map-static.png)
- comp1 2,325px x192-323 y925-1104: tail-tip dorsal edge sliver + tip point —
  genuinely tail-tip; static transform is wrong for it when tip rotates
  (contributes to left-hem fragments in alternating/large poses).
- comp2 2,199px x304-380 y996-1050: skirt-hem underside chunk — fabric, not tail.
- comp3 351px / comp4 222px / comp5 191px: lace/hem fragments near curl.
Conclusion: mixed ownership (tail edge + skirt hem). Static transform wrong
for the tail part; ownership UNRESOLVED pending art/GPT decision.

## B3 Pivots (unchanged, no upgrade)
- tail-base (905,600): blocked (root hidden), not reviewed.
- tail-mid (968,855): tested only (19 poses), not reviewed.
- tail-tip (630,1028): blocked (joint2 hidden behind skirt), not reviewed.
- Inferred hidden span stays inferred; no dorsal spikes fabricated.

## B4 Fix decision: precise blocker, no layer-pixel change
No defect above can be fixed safely with master pixels alone:
- Joint1 seam: feather-lengthening already tested and rejected (darker band);
  brightening mid deviates from master tone gradient. Needs art repaint/approval.
- Fabric flap (mid), lace patch (tip), fabric sliver (base): deleting them
  opens holes whose fill would be invented/inferred texture — not master pixels.
- Backfill split/reassign: component split is mechanical, but owner bone and
  transform for the fabric/hem parts cannot be proven (B2) — assigning would
  be guessing ownership.
- Joint2 tone/blur/repetition: inherent to inferred clone texture; needs art.
Safe change made instead (evidence only): regenerated
previews/tail-neutral-current.png(.b64) from current layers, added
previews/ownership-map-{tailbase,static}.png(.b64), this report, README note.
Layer PNGs, meta, pivots, manifest/runtime/rewards untouched. Not production-ready.

Blockers for GPT/art: (1) assign backfill fabric/hem components to a bone or
approve component split with named transforms; (2) joint1 seam repaint decision;
(3) approve/repaint inferred hidden-span texture + missing dorsal spikes;
(4) root/joint2 pivots remain blocked until source-visible evidence exists.

## Addendum: proven-ownership split applied (baseline a6393fc)
B4's "no safe fix" is superseded for the components whose owner IS proven
(see README section + ownership_split.py): fabric/train (17,178px, not
tail) to static pool, spike/underside/tip-edge (4,736px) merged into the
segment they exclusively touch. Fabric/hem bone remains UNRESOLVED (static
is a draft pool, not a bone claim); joint seam/halo, inferred texture,
root/tip pivots remain blockers as above. Before/after:
previews/before-after-ownership-split.jpg.b64.

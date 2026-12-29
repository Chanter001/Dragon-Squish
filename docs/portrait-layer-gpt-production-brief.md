# GPT Production Brief — 35-layer Portrait Export

Status: production guidance / review aid. This document does **not** certify or create any artwork.
Date: 2026-12-29.

## Authority and scope

The approved source of truth is `assets/银白龙姬与云灵伙伴(2).png` (1254 × 1254 RGBA), together with:
- `docs/portrait-layer-export-spec.md`
- `docs/portrait-layer-plan.md`
- `assets/portrait-layers/ARTWORK_SPEC.md` (if/when present in the active branch)

The older `docs/CHARACTER_ART_SPEC.md` describes a different pink-haired, purple-horned, 1024 × 1536 design. It must not be used as an art reference for this export. Update it separately to mark it superseded and point to the approved silver-white specification; retain history rather than silently deleting it.

This brief is deliberately additive. It does not overwrite Muse's active task or alter runtime code.

## Coordinate and naming decisions

1. All left/right suffixes mean **screen-left / screen-right in the approved master image**. The rig's negative X is screen-left in its current convention. Do not reinterpret suffixes as the character's anatomical left/right.
2. Keep every layer on the exact 1254 × 1254 master canvas, same origin, no trim, no rescale, no per-layer repositioning.
3. Filenames and manifest `bone` values must match the 35 rig names exactly, including hyphens.
4. `root.png` is a fully transparent anchor layer. It must not contain a flattened portrait or duplicate artwork. The asset validator explicitly exempts only `root` from the visible-pixel requirement; all 34 drawable layers must contain both transparent and visible pixels.
5. Pivots in the manifest are integer pixel coordinates in the full master canvas. Never copy the rig's illustrative local offsets into the manifest. Measure each pivot from the approved artwork and confirm it against the renderer's coordinate convention.

## Ownership decisions

| Detail | Owning layer |
|---|---|
| Hanging sleeve / draped cuff | Matching `forearm-left` or `forearm-right` |
| Rose hair ornament | `hair-side-right` |
| Waist chain and waist rose detail | `pelvis` |
| Thigh garter / leg ring visible on the front leg | `leg-right` |
| Face features (eyes, brows, blush, mouth) | `head` as one stable piece |
| Blue cloud companion | `companion` |

Do not mirror one arm or hand to create the other. Their poses are visibly different.

## Per-layer extraction and pivot checklist

The pivot landmark below is a **measurement target**, not a supplied coordinate. The artist must record the actual integer `pivotX/pivotY` after inspecting the source and verify it in the rig editor.

| # | Bone | Extract / retain | Hidden continuation and pivot landmark |
|---:|---|---|---|
| 1 | root | Transparent anchor only | Pivot = agreed character/root origin; no visible pixels |
| 2 | pelvis | Waist/hip foundation, waist chain, waist rose | Extend under torso and skirt; pivot at pelvis/hip centre |
| 3 | spine | Lower torso / abdomen foundation | Continue beneath pelvis and chest; pivot at torso bend |
| 4 | chest | Upper torso, shoulder base, neckline ornament | Extend beneath neck and both upper arms; pivot at upper-torso bend |
| 5 | neck | Neck and neck ornament | Extend under head and into chest; pivot at neck base |
| 6 | head | Complete head base and all facial features | Complete scalp/forehead beneath fringe; pivot at head/neck joint |
| 7 | ear-left | Screen-left pointed ear | Reconstruct concealed ear only to match the established ear design; root tucked under hair; pivot at ear root |
| 8 | ear-right | Screen-right pointed ear and earring | Preserve complete earring; root tucked under hair; pivot at ear root |
| 9 | horn-left | Screen-left white curved horn with segment marks | Root continues beneath hairline; pivot at horn root |
| 10 | horn-right | Screen-right white curved horn | Root continues beneath hairline; pivot at horn root |
| 11 | hair-back | Rear hair mass to calf level | Fill behind head/neck and under side hair; pivot at rear scalp attachment |
| 12 | hair-side-left | Screen-left side lock(s) | Extend beneath fringe and into rear hair; pivot at temple/root |
| 13 | hair-side-right | Screen-right side lock(s), rose ornament | Extend beneath fringe and into rear hair; pivot at temple/root |
| 14 | hair-bang-left | Screen-left fringe section | Extend under the opposing fringe at centre seam; pivot at fringe root |
| 15 | hair-bang-right | Screen-right fringe section | Extend under the opposing fringe at centre seam; pivot at fringe root |
| 16 | arm-left | Screen-left bent upper arm | Shoulder cap extends under chest; elbow extends beneath forearm; pivot at shoulder |
| 17 | forearm-left | Screen-left forearm, draped sleeve/cuff, arm ring | Extend beneath upper arm and hand; complete sleeve where it overlaps wing/skirt; pivot at elbow |
| 18 | hand-left | Screen-left curled/closed hand at chest | Wrist extends beneath sleeve; pivot at wrist |
| 19 | arm-right | Screen-right pointing upper arm | Shoulder cap extends under chest; elbow extends beneath forearm; do not mirror arm-left; pivot at shoulder |
| 20 | forearm-right | Screen-right forearm, draped sleeve/cuff, arm ring | Extend beneath upper arm and hand; complete sleeve where it overlaps wing/skirt; pivot at elbow |
| 21 | hand-right | Screen-right pointing hand and full pointing finger | Wrist extends beneath sleeve; pivot at wrist |
| 22 | leg-left | Screen-left rear/mostly occluded thigh | Reconstruct hidden thigh only as needed for movement; extend beneath pelvis/skirt and into shin; pivot at hip |
| 23 | shin-left | Screen-left rear lower leg | Extend beneath thigh and foot; pivot at knee |
| 24 | foot-left | Screen-left rear foot, shoe and ankle detail | Ankle extends beneath shin; pivot at ankle |
| 25 | leg-right | Screen-right forward exposed thigh and garter | Preserve visible slit/garter design; extend beneath pelvis/skirt and into shin; pivot at hip |
| 26 | shin-right | Screen-right forward lower leg | Extend beneath thigh and foot; pivot at knee |
| 27 | foot-right | Screen-right forward foot, shoe and ankle detail | Ankle extends beneath shin; pivot at ankle |
| 28 | tail-base | Tail root emerging behind pelvis | Broad hidden root under pelvis/skirt; maintain scale pattern; pivot at tail attachment |
| 29 | tail-mid | Middle tail arc, including screen-right lower curve | Extend beneath adjacent tail segments; reconstruct hidden continuity under skirt/wing; pivot at first segment joint |
| 30 | tail-tip | Tail tip ending toward screen-left lower area | Extend under tail-mid; complete tip silhouette; pivot at segment joint |
| 31 | wing-left | Screen-left wing membrane and bones | Root extends beneath chest/hair; preserve membrane edge; pivot at wing root |
| 32 | wing-right | Screen-right wing membrane and bones | Root extends beneath chest/hair; preserve membrane edge; pivot at wing root |
| 33 | skirt-left | Screen-left skirt/train panel | Waist edge overlaps pelvis; inner seam overlaps opposite panel; preserve motifs; pivot at waist attachment |
| 34 | skirt-right | Screen-right skirt/train panel extending right | Waist edge overlaps pelvis; inner seam overlaps opposite panel; preserve motifs; pivot at waist attachment |
| 35 | companion | Separate blue cloud companion | Independent silhouette; pivot at its visual centre |

## Occlusion order — how to finalize it safely

Do not assign zIndex by table order or by skeleton parentage. A single global z-order must be derived from actual pixel overlaps in the master. Record a short overlap note for every adjacent pair in the final order.

Use these as **candidate relationships to inspect**, not unconditional rules:
- Rear hair is behind the head and side/fringe hair.
- Wing roots are behind the torso; exposed wing membranes may sit behind hair, sleeves, skirt or tail depending on the exact crossing.
- Tail segments overlap one another at their joints; visible tail portions may pass behind the skirt and/or wings. Do not force the entire tail into one depth plane if the source crossing contradicts it.
- Rear skirt panel and rear leg sit behind the forward skirt/leg where the master shows that overlap.
- Pelvis/spine/chest form the body foundation; limbs and garment panels layer over them according to visible edges.
- Forearms/sleeves overlap upper arms at elbows; hands overlap cuffs at wrists.
- Neck is behind head; ears/horns have roots concealed by hair. Side hair and fringe must preserve the visible source silhouette.
- Companion is visually separate and appears in the upper-right; confirm whether it is topmost from the source pixels rather than assuming.

If one continuous object crosses in front of and behind another (especially tail, wings, hair and skirt), this 35-bone model may not express the source depth with one image per bone. Do not fake it with a wrong zIndex. Flag the conflict for review; propose a split/extra occlusion mask only if the approved 35-bone contract is explicitly revised.

## Unknown artwork: strict boundary

The master does not visibly prove the complete shape of every hidden region. In particular, screen-left ear, rear thigh, concealed tail path, wing roots, and rear-hair/skirt boundary require reconstruction. Reconstruct only the minimum concealed continuation needed to prevent holes during the approved movement range. Preserve established line weight, palette, material, anatomy and silhouette. Do not invent new costume pieces, markings, anatomy, accessories or alternate character design.

For any region whose shape cannot be inferred safely, mark it `BLOCKED — needs art direction`; do not export a guessed final layer.

## Production and acceptance gates

For each bone, track: `not-started / extracting / hidden-fill / pivot-measure / preview-review / accepted`. Also record artist, source revision, notes and file path.

Before calling a layer accepted:
- PNG is exactly 1254 × 1254 with real transparency. The 34 drawable layers must contain visible pixels; `root.png` must be fully transparent.
- Each drawable layer contains only its assigned part plus required hidden continuation.
- It is not a full-image duplicate, opaque flattened crop, or resized image.
- Neutral-pose composite aligns with the master without seams, halos or double-painted edges.
- Solo/toggle review confirms only the intended part disappears.
- Joint review at 100% and at extreme supported poses shows no holes or detached fragments.
- Pivot is measured, recorded as a full-canvas integer, and verified in the rig editor.
- zIndex is unique and justified by actual overlap evidence.

Do not create or enable `assets/portrait-layers.json` with guessed production pivots or z-order. Do not switch runtime rendering away from the master portrait until all 35 PNGs, manifest, neutral composite, pose checks, asset validation and full test suite pass.

## Current implementation observations

The current `src/rig.js` defines 35 bones and uses negative X for screen-left. Its local offsets are rig-space values, not full-canvas pixel pivots. The export manifest requires full-canvas pivot coordinates; the relationship between those coordinates and renderer anchor transforms must be checked in the editor before entering production values.

This document is a production review aid only. It makes no claim that any of the 35 art assets have been exported.

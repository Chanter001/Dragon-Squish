# Dragon Girl — 35-Layer Portrait Artwork Specification

Status: **authoring specification only**. No production layer PNGs are approved by this document.

## Visual source of truth

Use the approved master portrait at `assets/银白龙姬与云灵伙伴(2).png` as the appearance reference. Preserve its character design, palette, face, costume, proportions, and companion. Do not substitute an older character design or redraw the character into a different style.

## Export contract

- One genuinely independent RGBA PNG per skeleton bone (35 files total).
- Every PNG uses the same 1254 × 1254 canvas and the same character registration.
- Transparent pixels remain transparent; do not crop individual files to tight bounds.
- Each part contains the complete drawable shape, including hidden overlap/hinge extensions needed when adjacent parts rotate.
- Do not duplicate the flattened master image across bone files.
- Each layer gets a measured integer pivot in full-canvas coordinates and a unique integer z-index.
- The manifest path is `assets/portrait-layers.json`; image paths are `./assets/portrait-layers/<bone-name>.png`.
- Keep the approved flattened portrait visible until all 35 images decode, dimensions match, the rig mounts atomically, and visual QA passes.

## Layer production order and drawing notes

The order below is an authoring checklist, not an instruction to invent pivot coordinates. Measure pivots from the approved art after the actual joint/hinge is painted.

| Bone | Art responsibility | Hidden overlap / pivot guidance |
|---|---|---|
| root | Character registration anchor; transparent if no independent artwork | Shared character origin; no visible duplicate of the master |
| pelvis | Waist/hip and pelvis garment foundation | Extend torso and upper-leg coverage beneath overlaps |
| spine | Lower torso segment | Paint overlap under pelvis and chest |
| chest | Upper torso and shoulder foundation | Extend beneath neck and both upper arms |
| neck | Neck segment | Hide its upper edge under head and lower edge under chest |
| head | Face, ears' attachment area, and head base | Full head silhouette; hair/ornaments remain separate |
| ear-left | Left ear | Root tucked beneath hair/head |
| ear-right | Right ear | Root tucked beneath hair/head |
| horn-left | Left horn | Root extends beneath hairline |
| horn-right | Right horn | Root extends beneath hairline |
| hair-back | Rear hair mass | Must cover rear head/neck gaps during head turns |
| hair-side-left | Left side lock | Extend under head and behind shoulder |
| hair-side-right | Right side lock | Extend under head and behind shoulder |
| hair-bang-left | Left fringe section | Extend above forehead; avoid gaps at center seam |
| hair-bang-right | Right fringe section | Extend above forehead; avoid gaps at center seam |
| arm-left | Left upper arm | Shoulder cap overlaps chest; elbow end overlaps forearm |
| forearm-left | Left forearm | Upper end overlaps arm; wrist overlaps hand |
| hand-left | Left hand | Wrist connection hidden under forearm |
| arm-right | Right upper arm | Shoulder cap overlaps chest; elbow end overlaps forearm |
| forearm-right | Right forearm | Upper end overlaps arm; wrist overlaps hand |
| hand-right | Right hand | Wrist connection hidden under forearm |
| leg-left | Left upper leg | Hip end overlaps pelvis/skirt; knee end overlaps shin |
| shin-left | Left lower leg | Knee overlaps upper leg; ankle overlaps foot |
| foot-left | Left foot | Ankle connection hidden under shin |
| leg-right | Right upper leg | Hip end overlaps pelvis/skirt; knee end overlaps shin |
| shin-right | Right lower leg | Knee overlaps upper leg; ankle overlaps foot |
| foot-right | Right foot | Ankle connection hidden under shin |
| tail-base | Tail root | Broad attachment hidden beneath pelvis; preserve tail silhouette |
| tail-mid | Tail middle | Both ends extend under neighboring segments |
| tail-tip | Tail tip | Base overlaps middle segment; retain complete tip contour |
| wing-left | Left wing | Root extends beneath chest; preserve membrane silhouette |
| wing-right | Right wing | Root extends beneath chest; preserve membrane silhouette |
| skirt-left | Left skirt panel | Waist edge overlaps pelvis; inner seam overlaps opposite panel |
| skirt-right | Right skirt panel | Waist edge overlaps pelvis; inner seam overlaps opposite panel |
| companion | Cloud spirit companion | Independent silhouette and anchor; preserve approved design |

## Editor diagnostics

The editor provides both selected-layer pixel inspection and a batch scan of every currently imported layer. Batch QA reports empty canvases, fully opaque canvases, partial-alpha pixels, transparent/opaque pixel totals, and non-transparent bounds. It decodes one layer at a time and closes each temporary bitmap. If a layer is removed or replaced during the scan, the entire report is discarded rather than publishing a mixed snapshot. These diagnostics do not establish artwork correctness, hidden overlap completeness, or measured pivots.

## Acceptance gates

1. **File integrity:** all 35 files exist, are valid PNGs, and are 1254 × 1254.
2. **Manifest integrity:** exactly one entry per skeleton bone, unique z-indexes, valid pivots, local paths only.
3. **Silhouette reconstruction:** composite the 35 layers in z-order over transparency and compare against the approved master. No obvious missing regions, doubled contours, or unintended color shifts.
4. **Joint stress test:** inspect head turn, fringe movement, both arm bends, leg bends, tail wave, wing flap, and skirt movement at the extremes of the intended range.
5. **Fallback safety:** any missing/invalid layer leaves the approved flattened portrait visible; never display a partially assembled rig.

## Current production status

- Skeleton definitions and manifest validator exist in source.
- PNG byte/header and declared-dimension validation exists in `scripts/validate-portrait-assets.js`.
- The 35 production PNGs and their measured pivots have **not** been created or approved.
- Do not mark the layered portrait milestone complete until every acceptance gate passes.


## Batch pixel QA regression (Stage 48)

- A complete batch report must include every imported layer and classify opaque and partial-alpha fixtures correctly.
- If any scanned layer is removed or replaced while an asynchronous decode is pending, the scan must cancel without replacing the previous complete report.
- Temporary ImageBitmaps must be closed on cancellation.


## Production blocker audit — 2026-12-28

Repository inspection confirms that the approved master portrait exists, but the production export is still absent: there is no `assets/portrait-layers.json` and no 35 per-bone PNG set. The editor, rig, manifest validator, and PNG audit are tooling only; they do not separate the flattened master image or invent concealed joint pixels. Do not create placeholder copies of the master image to satisfy the manifest.

**Next production action:** create genuinely independent artwork layers from the approved master using a layered source document or careful manual/assisted masking, then paint hidden overlap regions and measure each joint pivot. Import and inspect these exports in the portrait editor before generating the production manifest. The master portrait remains the only enabled in-game character image until the composite and motion gates pass.

## Approved decisions (2026-12-29, GPT)

- Left/right are defined by **screen direction**: `*-left` is screen-left, `*-right` is screen-right.
- Master is the 1254×1254 silver-white version only; the earlier pink-haired / 1024×1536 specification is deprecated and must not be used.
- Accessory ownership: hanging sleeves → `forearm-left/right`; rose hair ornament → `hair-side-right`; waist chain → `pelvis`; leg ring → `leg-right`.
- Production status, repaint list and acceptance flow: `docs/portrait-layer-production-status.md`.

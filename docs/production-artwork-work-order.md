# Production Artwork Work Order — Silver Dragon 35-Layer Portrait

Owner: GPT (final art direction, integration decisions, acceptance).
Production collaborator: Muse (layer extraction, editor workflow, manifest preparation).
Reference branch: `experiment/muse-stage7-integration-rehearsal`.

## Source of truth

Use only `assets/银白龙姬与云灵伙伴(2).png` as the approved master. It is a 1254×1254 transparent PNG. Preserve the silver-white hair, lavender eyes, curved white horns, white wings, pale scaled tail, white dress, original silhouette, and blue cloud companion. Do not substitute another concept, recolor, redesign, or invent unseen details.

## Hard export contract

- Exactly 35 independently movable transparent PNGs, one per bone in `docs/portrait-layer-export-spec.md`.
- Every file remains 1254×1254, same origin and pixel alignment as the master; never trim to visible bounds.
- One unique source image per bone. Never reuse the full master for multiple bones.
- Record integer zIndex and measured integer pivotX/pivotY in full-canvas coordinates.
- Repaint concealed overlap only where needed to prevent holes during the intended movement. If a hidden detail cannot be reconstructed faithfully from the approved art, flag it for GPT review rather than guessing.
- Keep an editable layered source (PSD/Krita/ORA or equivalent) where practical.
- Keep the existing master portrait fallback active until all 35 layers and validation are accepted.

## Bone inventory

| # | Bone | Parent | Extraction responsibility |
|---:|---|---|---|
| 1 | root | — | Character anchor; do not duplicate the whole character as a visible bone image |
| 2 | pelvis | root | Lower torso/body foundation |
| 3 | spine | pelvis | Central torso |
| 4 | chest | spine | Upper torso and shoulders |
| 5 | neck | chest | Neck/collar transition |
| 6 | head | neck | Head and face as one stable carrier |
| 7 | ear-left | head | Left ear only if supported by visible source; do not invent a hidden ear |
| 8 | ear-right | head | Visible pointed ear and original ornament overlap |
| 9 | horn-left | head | Left curved white horn |
| 10 | horn-right | head | Right curved white horn |
| 11 | hair-back | head | Rear hair mass |
| 12 | hair-side-left | head | Left side locks |
| 13 | hair-side-right | head | Right side locks |
| 14 | hair-bang-left | head | Left fringe strands |
| 15 | hair-bang-right | head | Right fringe strands |
| 16 | arm-left | chest | Upper arm |
| 17 | forearm-left | arm-left | Forearm |
| 18 | hand-left | forearm-left | Hand |
| 19 | arm-right | chest | Upper arm |
| 20 | forearm-right | arm-right | Forearm |
| 21 | hand-right | forearm-right | Hand |
| 22 | leg-left | pelvis | Upper leg |
| 23 | shin-left | leg-left | Lower leg |
| 24 | foot-left | shin-left | Foot |
| 25 | leg-right | pelvis | Upper leg |
| 26 | shin-right | leg-right | Lower leg |
| 27 | foot-right | shin-right | Foot |
| 28 | tail-base | pelvis | Tail root segment |
| 29 | tail-mid | tail-base | Middle tail segment |
| 30 | tail-tip | tail-mid | Tail tip |
| 31 | wing-left | chest | Left wing |
| 32 | wing-right | chest | Right wing |
| 33 | skirt-left | pelvis | Left skirt panel |
| 34 | skirt-right | pelvis | Right skirt panel |
| 35 | companion | root | Blue cloud companion |

## Extraction order

Work back-to-front to preserve overlap: rear hair and wing/tail silhouettes; body foundation; neck/head/ears/horns; side hair and bangs; arms and hands; legs and feet; skirt panels; companion. Left/right are screen direction (approved 2026-12-29); accessory ownership and status table are in `docs/portrait-layer-production-status.md`. Do not infer z-order from the table number; derive it from actual occlusion.

## Head-specific caution

`docs/head-layer-extraction-map.md` contains approximate visual work regions, not masks or final pivots. Hair, face, horns, ear, and neck overlap heavily. Do not auto-crop those rectangles. Reconstruct hidden hair/face/neck pixels only where intended movement exposes them, retaining the original eye shape, lavender color, expression, horn curvature, and hair ornament placement.

## Deliverables

1. 35 PNGs in the project's agreed portrait-layer asset directory.
2. `assets/portrait-layers.json` with all 35 bones, paths, dimensions, zIndex and measured pivots.
3. Editable layered source project.
4. Neutral-pose composite preview aligned to the master.
5. Per-layer toggle/visibility review and joint-motion screenshots or recording.
6. Explicit list of any pixels/details that require GPT art-direction or user-supplied source material.
7. Validation output from `npm run validate:portrait` and, before enabling the layered portrait, the project's required tests.

## Acceptance and ownership

Muse prepares layers and reports blockers with evidence. GPT owns final visual decisions, resolves disagreements, reviews the composite and manifest, and is accountable for final integration. No placeholder layer set may be described as production-complete. Do not merge PRs, alter main, change workflows/secrets/Pages, or deploy without separate user authorization.

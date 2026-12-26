# Dragon Girl Character Artwork Specification

Status: production artwork not yet integrated. The current on-screen character is a CSS prototype.

## Visual direction

- Character: cute, expressive dragon girl; pink hair, paired purple dragon horns, soft dragon ears and a visible segmented tail.
- Palette: warm pink hair, violet horn accents, dark plum outfit, soft blush and bright eyes.
- Keep the silhouette readable at mobile game scale. Face and hands must remain clear during the 30-second tapping loop.
- The design should feel polished and playful, not like a generic placeholder or a collection of disconnected shapes.

## Master canvas and export

- Master canvas: 1024 × 1536 px, transparent background, character centered.
- Keep the complete silhouette, including horn tips, hands, feet and tail, inside the canvas with at least 48 px safe margin.
- Export each independently animated layer as transparent PNG or WebP at the same canvas dimensions. Do not trim individual layers; consistent canvas alignment is required.
- Use sRGB. Avoid baked-in shadows that should move with another layer.
- Keep a layered source file (for example, PSD, Krita, or OpenRaster) alongside exports when available.

## Required layer names

The names below map to the existing skeleton in `src/rig.js`. A layer may contain multiple painted details, but it must be exported separately when it needs independent motion.

| Export name | Skeleton bone | Contents |
|---|---|---|
| `tail-base` | `tail-base` | Tail root, overlapping body connection |
| `tail-mid` | `tail-mid` | Middle tail segment |
| `tail-tip` | `tail-tip` | Tail tip and accent |
| `leg-left`, `leg-right` | matching leg bones | Upper legs |
| `shin-left`, `shin-right` | matching shin bones | Lower legs |
| `foot-left`, `foot-right` | matching foot bones | Feet and shoes |
| `torso` | `spine` | Main outfit and waist silhouette |
| `chest` | `chest` | Upper outfit details |
| `arm-left`, `arm-right` | matching arm bones | Upper arms |
| `forearm-left`, `forearm-right` | matching forearm bones | Forearms and sleeves |
| `hand-left`, `hand-right` | matching hand bones | Hands |
| `neck` | `neck` | Neck |
| `ear-left`, `ear-right` | matching ear bones | Dragon ears |
| `horn-left`, `horn-right` | matching horn bones | Purple horns |
| `hair-back` | `hair-back` | Rear hair mass |
| `face` | `head` | Face, eyes, brows, blush and mouth |
| `hair-bang-left`, `hair-bang-right` | matching hair-bang bones | Front hair locks |

## Art and rigging rules

1. Preserve the master-canvas origin across every export. Do not center-crop individual layers.
2. Paint hidden overlap beneath joints: shoulders under sleeves, upper arms under forearms, legs under clothing, and tail beneath the body.
3. Keep joints visually connected at the full range of the existing tap and win poses.
4. Place each layer's visual pivot at its corresponding bone origin. Record any offset in a separate anchor manifest rather than changing canvas alignment.
5. Keep facial expression elements readable. If eyes or mouth need animation later, split them into separate layers without changing the base face alignment.
6. Provide a neutral bind-pose composite before animation variants are approved.

## Reward artwork

The reward artwork is separate from the in-game rig exports:

- `reward-500-encourage`: a complete, clearly finished encouragement illustration/card.
- `reward-1000-standard`: the standard dragon-girl reward illustration.
- `reward-1500-special`: the special fuller-figure dragon-girl reward illustration, consistent with the same character identity and art direction.

Each reward must be a real finished image, not a blurred preview, empty frame, or text-only placeholder. The reward UI must continue to identify artwork as pending until its actual asset is committed.

## Integration checklist

- [ ] Approve the neutral full-character design.
- [ ] Export every required layer at the master canvas size.
- [ ] Add an anchor manifest and verify every bone-to-layer mapping.
- [ ] Replace CSS prototype layers with image layers.
- [ ] Test idle, tap, and win poses on narrow mobile screens.
- [ ] Add all three finished reward illustrations and verify each unlock opens the correct image.
- [ ] Keep a fallback and reduced-motion behavior.

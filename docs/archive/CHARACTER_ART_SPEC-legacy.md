# Dragon Girl Character Artwork Specification

> **SUPERSEDED — DO NOT USE FOR CURRENT PRODUCTION.**
>
> This is a historical specification for an earlier pink-haired character concept (1024 × 1536). It conflicts with the currently approved silver-white dragon girl portrait and its 35-layer export contract.
>
> Current production authority:
> - `docs/portrait-layer-export-spec.md`
> - `docs/portrait-layer-plan.md`
> - `docs/portrait-layer-gpt-production-brief.md`
> - Approved master: `assets/银白龙姬与云灵伙伴(2).png` (1254 × 1254)
>
> The historical specification is preserved below for traceability only. Do not use its palette, anatomy, dimensions, layer names, or reward art direction for current assets.

---

## Historical visual direction

- Character: cute, expressive dragon girl; pink hair, paired purple dragon horns, soft dragon ears and a visible segmented tail.
- Palette: warm pink hair, violet horn accents, dark plum outfit, soft blush and bright eyes.
- Keep the silhouette readable at mobile game scale. Face and hands must remain clear during the 30-second tapping loop.
- The design should feel polished and playful, not like a generic placeholder or a collection of disconnected shapes.

## Historical master canvas and export

- Master canvas: 1024 × 1536 px, transparent background, character centered.
- Keep the complete silhouette, including horn tips, hands, feet and tail, inside the canvas with at least 48 px safe margin.
- Export each independently animated layer as transparent PNG or WebP at the same canvas dimensions. Do not trim individual layers; consistent canvas alignment is required.
- Use sRGB. Avoid baked-in shadows that should move with another layer.
- Keep a layered source file (for example, PSD, Krita, or OpenRaster) alongside exports when available.

## Historical required layer names

The names below mapped to an earlier skeleton and are not the current 35-bone export contract.

| Export name | Skeleton bone | Contents |
|---|---|---|
| tail-base, tail-mid, tail-tip | matching tail bones | Segmented tail |
| leg-left, leg-right | matching leg bones | Upper legs |
| shin-left, shin-right | matching shin bones | Lower legs |
| foot-left, foot-right | matching foot bones | Feet and shoes |
| torso | spine | Main outfit and waist silhouette |
| chest | chest | Upper outfit details |
| arm-left, arm-right | matching arm bones | Upper arms |
| forearm-left, forearm-right | matching forearm bones | Forearms and sleeves |
| hand-left, hand-right | matching hand bones | Hands |
| neck | neck | Neck |
| ear-left, ear-right | matching ear bones | Dragon ears |
| horn-left, horn-right | matching horn bones | Purple horns |
| hair-back | hair-back | Rear hair mass |
| face | head | Face and facial features |
| hair-bang-left, hair-bang-right | matching fringe bones | Front hair locks |

## Historical art and rigging rules

1. Preserve the master-canvas origin across every export.
2. Paint hidden overlap beneath joints.
3. Keep joints visually connected at the full range of the earlier tap and win poses.
4. Record pivots and anchor offsets separately.
5. Keep facial expression elements readable.
6. Provide a neutral bind-pose composite before animation variants are approved.

## Historical reward artwork

The earlier concept specified separate reward illustrations:
- reward-500-encourage
- reward-1000-standard
- reward-1500-special

These descriptions are retained as historical notes only. Current reward requirements must be taken from the active reward art direction document.

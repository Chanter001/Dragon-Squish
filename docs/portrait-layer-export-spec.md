# Dragon Girl Portrait Layer Export Specification

Production contract for the approved silver-haired dragon girl portrait. Keep the approved master image as the single visual source of truth.

## Export contract
- Export exactly 35 independent transparent PNG layers, one for every bone below.
- Every PNG must use the same full-canvas dimensions and origin as the master image (currently 1254 x 1254).
- Keep all layers pixel-aligned. Do not crop parts to their own bounds.
- Paint concealed areas that become visible during movement; do not leave holes at joints.
- Each layer needs a unique integer zIndex based on actual occlusion order and measured integer pivotX/pivotY in full-canvas coordinates.
- Every bone needs its own PNG path. The master portrait cannot be reused as a bone layer.
- The manifest is assets/portrait-layers.json and must pass `npm run validate:portrait`.

## Required bones and parents

| # | Bone | Parent | Part |
|---:|---|---|---|
| 1 | root | — | Whole-character anchor |
| 2 | pelvis | root | Lower torso anchor |
| 3 | spine | pelvis | Torso bend |
| 4 | chest | spine | Upper torso / shoulders |
| 5 | neck | chest | Neck |
| 6 | head | neck | Head and face |
| 7 | ear-left | head | Left ear detail |
| 8 | ear-right | head | Right ear detail |
| 9 | horn-left | head | Left horn |
| 10 | horn-right | head | Right horn |
| 11 | hair-back | head | Rear hair |
| 12 | hair-side-left | head | Left side hair |
| 13 | hair-side-right | head | Right side hair |
| 14 | hair-bang-left | head | Left fringe |
| 15 | hair-bang-right | head | Right fringe |
| 16 | arm-left | chest | Left upper arm |
| 17 | forearm-left | arm-left | Left forearm |
| 18 | hand-left | forearm-left | Left hand |
| 19 | arm-right | chest | Right upper arm |
| 20 | forearm-right | arm-right | Right forearm |
| 21 | hand-right | forearm-right | Right hand |
| 22 | leg-left | pelvis | Left upper leg |
| 23 | shin-left | leg-left | Left lower leg |
| 24 | foot-left | shin-left | Left foot |
| 25 | leg-right | pelvis | Right upper leg |
| 26 | shin-right | leg-right | Right lower leg |
| 27 | foot-right | shin-right | Right foot |
| 28 | tail-base | pelvis | Tail root |
| 29 | tail-mid | tail-base | Tail middle |
| 30 | tail-tip | tail-mid | Tail tip |
| 31 | wing-left | chest | Left wing |
| 32 | wing-right | chest | Right wing |
| 33 | skirt-left | pelvis | Left skirt panel |
| 34 | skirt-right | pelvis | Right skirt panel |
| 35 | companion | root | Blue cloud-shaped companion |

## Manifest entry shape

Values below are illustrative only; measure pivots and choose zIndex from the actual artwork.

```json
{
  "bone": "head",
  "src": "./assets/portrait-layers/head.png",
  "width": 1254,
  "height": 1254,
  "zIndex": 20,
  "pivotX": 627,
  "pivotY": 260
}
```

## Acceptance checks
1. Composite all layers in zIndex order and compare against the approved master.
2. Toggle each layer individually; only its intended part should disappear.
3. Inspect joints and hidden regions at 100% zoom while moving limbs, hair, wings, tail and skirt.
4. Verify face elements can express feedback without distorting the entire portrait.
5. Preserve the approved silver hair, lavender eyes, white horns/wings, white dress, tail and blue cloud companion.
6. Run the asset audit and full test suite before enabling the layered portrait.

## Implementation status
The 35-bone rig, manifest validation, safe loader and asset audit are code infrastructure. The 35 exported PNGs, measured pivots and production manifest are not yet present. Until all assets validate, the game must keep showing the approved master portrait.

## Approved decisions (2026-12-29, GPT)

- Left/right are defined by **screen direction**: `*-left` is screen-left, `*-right` is screen-right.
- Master is the 1254×1254 silver-white version only; the earlier pink-haired / 1024×1536 specification is deprecated and must not be used.
- Accessory ownership: hanging sleeves → `forearm-left/right`; rose hair ornament → `hair-side-right`; waist chain → `pelvis`; leg ring → `leg-right`.
- Production status, repaint list and acceptance flow: `docs/portrait-layer-production-status.md`.

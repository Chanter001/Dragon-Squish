# Dragon Girl Character Artwork Specification

Status: production artwork is not yet integrated. The approved visual source is `assets/银白龙姬与云灵伙伴(2).png`; the current game presentation must retain its existing safe fallback until production layers are accepted.

## Approved character identity

Preserve the approved silver-white-haired dragon heroine and blue cloud companion:
- Silver-white hair and lavender eyes.
- Curved white dragon horns, white feathered wings, and pale scaled dragon tail.
- Elegant white dress and the original character silhouette.
- Blue cloud-shaped companion.
- Do not substitute the earlier pink-haired / purple-costume concept. Do not redesign, recolor, or invent details that are not present in the approved master.

## Master canvas and export

- Master image: `assets/银白龙姬与云灵伙伴(2).png`.
- Current master canvas: 1254 × 1254 px.
- Export exactly 35 independent transparent PNG layers, one for every bone listed below.
- Every layer must retain the full 1254 × 1254 canvas and the master's origin. Never crop individual parts to their visible bounds.
- Preserve alpha transparency and pixel alignment. Paint concealed overlap beneath joints so movement cannot expose holes.
- Use explicit integer z-order and measured integer pivot coordinates in full-canvas coordinates.
- Keep a layered source project (PSD, Krita, OpenRaster, or equivalent) when available.
- Keep the face as one stable head layer unless separately approved expression artwork is supplied.

## Required layer-to-bone mapping

| # | Export name | Parent | Contents |
|---:|---|---|---|
| 1 | `root` | — | Whole-character anchor |
| 2 | `pelvis` | root | Lower torso anchor |
| 3 | `spine` | pelvis | Torso bend |
| 4 | `chest` | spine | Upper torso / shoulders |
| 5 | `neck` | chest | Neck |
| 6 | `head` | neck | Head and face |
| 7 | `ear-left` | head | Left ear detail |
| 8 | `ear-right` | head | Right ear detail |
| 9 | `horn-left` | head | Left horn |
| 10 | `horn-right` | head | Right horn |
| 11 | `hair-back` | head | Rear hair |
| 12 | `hair-side-left` | head | Left side hair |
| 13 | `hair-side-right` | head | Right side hair |
| 14 | `hair-bang-left` | head | Left fringe |
| 15 | `hair-bang-right` | head | Right fringe |
| 16 | `arm-left` | chest | Left upper arm |
| 17 | `forearm-left` | arm-left | Left forearm |
| 18 | `hand-left` | forearm-left | Left hand |
| 19 | `arm-right` | chest | Right upper arm |
| 20 | `forearm-right` | arm-right | Right forearm |
| 21 | `hand-right` | forearm-right | Right hand |
| 22 | `leg-left` | pelvis | Left upper leg |
| 23 | `shin-left` | leg-left | Left lower leg |
| 24 | `foot-left` | shin-left | Left foot |
| 25 | `leg-right` | pelvis | Right upper leg |
| 26 | `shin-right` | leg-right | Right lower leg |
| 27 | `foot-right` | shin-right | Right foot |
| 28 | `tail-base` | pelvis | Tail root |
| 29 | `tail-mid` | tail-base | Tail middle |
| 30 | `tail-tip` | tail-mid | Tail tip |
| 31 | `wing-left` | chest | Left wing |
| 32 | `wing-right` | chest | Right wing |
| 33 | `skirt-left` | pelvis | Left skirt panel |
| 34 | `skirt-right` | pelvis | Right skirt panel |
| 35 | `companion` | root | Blue cloud companion |

## Art and rigging acceptance

1. Each required bone has exactly one corresponding independent image layer, explicit z-order, and measured pivot.
2. The neutral-pose composite is pixel-aligned with the approved master and has no visible seams or missing concealed regions.
3. Toggling an individual layer hides only its intended part.
4. Tap and win poses move intended parts independently; returning to idle restores exact neutral alignment.
5. Inspect joints at 100% zoom through the full intended motion range.
6. Verify mobile layout, offline precache, and reduced-motion behavior.
7. Run `npm test` and `npm run validate:portrait` before enabling the layered portrait.

## Reward artwork

Reward artwork is separate from the 35 rig layers:
- `reward-1000-standard`: a finished, lighter and more ethereal illustration of the same approved heroine.
- `reward-1500-special`: a separate, fuller and more luxurious illustration, preserving the same identity and white-dress direction.
- The 500-point encouragement reward remains text-based and does not require a third illustration.

The existing legacy reward images are not approved production art. Keep reward assets disconnected from the live reward UI until replacement artwork has been visually reviewed and committed. Never present placeholders as finished art.

## Current boundary

The rig, loader, editor, and validation infrastructure are engineering tools, not proof that production artwork exists. The 35 transparent PNGs, measured pivots, production manifest, and two approved reward illustrations remain outstanding. Until the production asset audit passes, retain the approved master portrait fallback.

## Approved decisions (2026-12-29, GPT)

- Left/right are defined by **screen direction**: `*-left` is screen-left, `*-right` is screen-right.
- Master is the 1254×1254 silver-white version only; the earlier pink-haired / 1024×1536 specification is deprecated and must not be used.
- Accessory ownership: hanging sleeves → `forearm-left/right`; rose hair ornament → `hair-side-right`; waist chain → `pelvis`; leg ring → `leg-right`.
- Production status, repaint list and acceptance flow: `docs/portrait-layer-production-status.md`.

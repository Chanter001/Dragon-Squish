# Batch 2 draft extraction (not production)

1254x1254 RGBA, original master coordinates, no crop/scale. Draft only;
not in any manifest/runtime/reward system. Pivots unreviewed candidates:
ear-right 675,160; horn-left 535,140; horn-right 660,145; hair-bang-left 565,75.

| Layer | Size | Bytes | Visible px | Alpha bbox | SHA-256 |
|---|---|---:|---:|---|---|
| ear-left.png | 1254x1254 RGBA | 6175 | 0 | None | `71b4809e58bfa617b24c9132a4eb9dd00da3e88b1c323ef5ba63d8feae82e473` |
| ear-right.png | 1254x1254 RGBA | 12631 | 1888 | [656, 146, 738, 176] | `a9104234ca7cce4f9bfbfc83fc90cc5c320c627c1b719127be917aaae6450517` |
| horn-left.png | 1254x1254 RGBA | 17843 | 3213 | [507, 20, 550, 145] | `0dd17135d713a0a9456bf07e90288e04372c8b8958712755394c66bdf9d27e52` |
| horn-right.png | 1254x1254 RGBA | 25002 | 6064 | [630, 17, 695, 150] | `a94244e640f2f98a432808a857c1aceb1b4750a8382c7761348918e8138a565b` |
| hair-bang-left.png | 1254x1254 RGBA | 21464 | 4946 | [530, 57, 594, 176] | `ac97469126e9f628f9f306ba8f81ed82b8de71f6e085aaa71b2e5c843233bb12` |

## Ownership / hidden regions
- ear-left: NO visible pixels in master - fully hidden behind hair-side-left.
  File is fully transparent on purpose; needs artist/GPT repaint decision
  (e.g. mirror ear-right design). Not fabricated.
- ear-right: pointed ear only; rose ornament stays hair-side-right, dangling
  chain excluded (accessory, owner TBD).
- horn-left/right: segmented horns; bases hidden behind fringe/side hair,
  hidden base not repainted. Boundary with hair is approximate polygon.
- hair-bang-left: screen-left fringe only, skin excluded; centre/right fringe
  belongs to hair-bang-right (later batch); roots under horns approximate.

Restore: `python3 assets/portrait-layers/batch2-draft/materialize-batch2.py`
(decodes .png.b64, verifies SHA-256 + PNG size/mode).

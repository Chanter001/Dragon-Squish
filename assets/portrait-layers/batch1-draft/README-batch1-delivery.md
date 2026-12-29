# Batch 1 five-layer delivery (draft)

Real independent transparent layers extracted from the approved master at
original 1254x1254 coordinates: `head`, `hair-back`, `hair-side-left`,
`hair-side-right` (incl. rose ornament), `companion`. Not a copied master,
not production layers, not 35 layers.

## Why .png.b64?

Muse's GitHub connector rejects binary snapshot files
(`snapshot file ... is not UTF-8`, verified 2026-12-29) and exposes no blob
API. The exact PNG bytes are therefore committed as base64 text next to a
stdlib decoder. Restore the real PNGs with:

```bash
python3 assets/portrait-layers/batch1-draft/materialize-batch1.py
```

It writes the five layer PNGs plus previews and verifies every sha256.
SVG previews in `previews/` render directly on GitHub (checkerboard =
transparency; `composite-5layer.svg` is the 5-layer composite at original
coordinates, order hair-back → head → hair-side-left → hair-side-right →
companion). `workbench-progress.json` records pivots, extraction/repaint
scope and unresolved items for continued workbench editing.

| Layer | Visible px | Alpha bbox | sha256 |
|---|---:|---|---|
| head.png | 5140 | [509, 122, 650, 224] | 783a84b56c77babd… |
| hair-back.png | 18621 | [439, 48, 861, 468] | 5f437d30891a7945… |
| hair-side-left.png | 5671 | [455, 82, 546, 336] | ef1caee5d1e4a01b… |
| hair-side-right.png | 9967 | [620, 82, 726, 366] | ac298a281dd7474e… |
| companion.png | 6191 | [863, 129, 955, 215] | c0dedf6be1815a3f… |

## Per-layer scope / unresolved

- head: face/skin, bangs removed by colour mask; forehead/cheek holes need
  repaint before hair sway exposes them.
- hair-back: rear mass; right sleeve fragment remains, left mass below
  y~340 excluded (wing overlap), centre edge needs cleanup.
- hair-side-left: screen-left side hair; highlight pinholes possible.
- hair-side-right: screen-right side hair + rose ornament; includes part of
  ear-right and an eye fragment — boundary decision needed.
- companion: isolated component, outline complete, no repaint known.
- No hidden-region repaint yet; do not promote to production or claim
  35 layers.

# Portrait v1 — accepted draft and v2 backlog

V1 accepts the current Batch 7 35-layer draft as the playable rig
(PR #43 comment 8186964701). Art iteration stops here; the items below are
v2 backlog and must not block the playable build.

## What v1 ships

- Production manifest `assets/portrait-layers.json` consumed by the existing
  `loadPortraitLayers()` runtime: 35 bones, Batch 7 z-order and pivot
  candidates. Pivots whose `pivotStatus` is not `reviewed` carry
  `provisionalPivot: true` — provisional v1 values, not art-approved.
- Layer artwork as `assets/portrait-layers/{bone}.png.b64` text transport
  (the GitHub connector cannot push binary PNGs; the loader decodes the
  transport to PNG data URLs and any failure keeps the fallback master
  portrait). `python3 scripts/materialize-portrait-layers.py` writes the
  exact `assets/portrait-layers/{bone}.png` files, verified against the
  manifest `sha256` values, for a future binary-asset commit.
- Explicit intentional v1 placeholders, declared with `placeholder: true`:
  - `root` — transparent technical anchor.
  - `ear-left` — transparent placeholder; no ear-left artwork yet.
  The asset validator allows only these two declared placeholders to be
  fully transparent (and to share the empty alpha silhouette); ordinary
  layers still require visible + transparent pixels.

## V2 backlog (not v1 blockers)

- Tail joint seams: repaint/close tail-base/mid/tip joints so bent poses do
  not show a hard seam or pale cap; then re-review tail pivots.
- Ear-left artwork: draw/separate the real ear-left layer and remove its
  placeholder declaration.
- Pivot refinement: review every `provisionalPivot` bone (blocked/inferred
  candidates from Batch 7) against animated poses; promote to reviewed
  pivots only after art review.
- Binary assets: commit materialized `{bone}.png` files and switch manifest
  `src` values from `.png.b64` transport to plain `.png` if/when binary
  pushes are available; loader and validator already accept both forms.

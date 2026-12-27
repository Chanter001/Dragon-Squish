# Portrait mask workbench — stage 16

## Scope

This stage extends the manual mask editor with per-bone editing history and a navigable canvas viewport. It remains an experiment-only authoring tool; no production deployment or final art approval is implied.

## Added controls

- Undo and redo are maintained independently for each selected bone.
- Each completed pointer stroke captures a before-state. Undo/redo restore full-canvas pixel snapshots.
- History is capped at 20 strokes per bone to bound memory use.
- Zoom controls step by 25%, clamp from 100% to 400%, and reset pan offsets at 100%.
- Pan mode routes pointer drags to viewport translation instead of painting. Middle-button drag is also supported.
- The existing eraser and source-pixel restore brush remain unchanged.

## Validation

The mobile Chromium smoke test now checks:
- eraser stroke, undo, and redo;
- restore-brush stroke, undo, and redo;
- zoom increment and reset;
- pan-mode activation;
- existing 35-bone import, invalid dimensions, visibility, z-order, pivot input, PNG composite, ZIP, and manifest export.

The history test assertions were corrected after reviewing the intended pixel-alpha transitions. The workflow run that began before that correction must not be treated as validating the corrected smoke script; a subsequent run is required.

## Known limitations

- Draft masks and their history are in-memory only. Closing or refreshing the page discards unsaved work.
- Saving a mask replaces the current in-editor layer; users must export the ZIP to preserve the PNG outside the current browser session.
- Zoom and pan are viewport navigation only; they do not change pixel coordinates or the exported image.
- Pan uses a dedicated toggle; pinch-to-zoom and wheel zoom are not implemented.
- Undo snapshots are full-resolution ImageData buffers, so the 20-step cap is a deliberate memory bound.
- The restore brush can only copy pixels from the master portrait; it cannot reconstruct body regions hidden behind other anatomy or clothing.
- The 35 independently separated, corrected PNG assets and measured pivots remain outstanding.

## Next gate

Run the corrected mobile Chromium workflow to completion. Then use the workbench on a genuinely separable, low-occlusion region and visually review its edge quality before treating any exported layer as production-ready.

# Portrait Layer Workshop Guide

Open `portrait-editor.html` from the experiment branch (or use the **素材工坊** link on the game home page).

## Importing source layers

1. Export each part from your drawing application as a transparent RGBA PNG.
2. Keep every part on the exact same 1254 × 1254 canvas. Do not crop to the visible bounds.
3. Name each file with its exact bone identifier, such as `head.png`, `hair-back.png`, or `tail-tip.png`.
4. Select all available PNGs with **导入 PNG 图层**. The editor rejects unknown names, invalid PNG signatures, decode failures, and dimensions other than 1254 × 1254.
5. Use the layer list to toggle visibility and select a bone. The settings panel supports opacity, z-order, and pivot coordinate edits.

## Preview and exports

- **合成 PNG** renders visible layers at full 1254 × 1254 resolution. The master portrait reference is never included.
- **图层 ZIP** stores each imported source PNG byte-for-byte under `assets/portrait-layers/<bone>.png` and includes a draft manifest.
- **35 层清单** is enabled only when all 35 bone images are present. It exports a manifest with the selected z-order and pivot values.

The editor keeps smaller decoded preview bitmaps in memory to reduce mobile-device memory pressure. Original imported PNG blobs are retained for ZIP export and are decoded at full size one at a time for composite export.

## Important acceptance notes

- The default pivot (627, 627) is only a temporary center value. It is not a measured joint position.
- A complete 35-file import does not mean the art is approved. Each pivot must be calibrated, hidden joint overlaps must be painted, and the composite must be compared against the approved master portrait.
- The editor does not automatically separate a flattened image, invent hidden pixels, or repair gaps.
- Keep the production game on the approved flattened portrait until all 35 independent layers pass visual and rig stress tests.


## Concurrent save and removal behavior

The editor versions each bone's in-flight manual save. If a layer is removed or replaced before its save finishes, the stale operation is discarded and its decoded preview bitmap is closed. Removing a layer also invalidates the bone's pending local-draft generation before clearing its IndexedDB record. These protections are covered by the Stage 35 automated smoke test.


## Re-importing the same bone

If multiple PNG files for the same bone are imported in quick succession, the latest import request wins. Earlier asynchronous reads or image decodes are discarded if a newer request for that bone has started; any stale decoded bitmap is closed instead of being installed. This prevents a slower older file from unexpectedly replacing the newer artwork.


## ZIP restore versus PNG imports

ZIP restoration and standalone PNG imports share a batch generation. A newer import request cancels any older ZIP restore before it can replace the current layer set; the staged ZIP resources are released. Starting a ZIP also invalidates any in-flight single-bone PNG imports so an older decode cannot mutate the restored session. A mobile Chromium regression test covers this interleaving and verifies that a later full ZIP roundtrip still succeeds.


## ZIP export snapshot behavior

When ZIP export starts, the editor immediately captures a consistent snapshot of layer order, PNG Blob references, pivots, visibility, opacity, availability, and completeness status. The archive is built only from that snapshot. Editing metadata or importing a replacement PNG while the ZIP is being encoded does not mix later state into the in-progress archive. Stage 38 mobile Chromium coverage delays the first PNG read, performs both kinds of edits, and verifies the downloaded archive still contains the original click-time bytes and metadata.


## Mask draft invalidation after layer replacement

Replacing a bone's PNG clears that bone's in-memory mask draft, undo/redo history, pending mask load, and saved local IndexedDB draft. A successful full ZIP restore clears prior mask editor state for all bones after the new session has rendered. Reload the mask source after importing a replacement before continuing to erase/restore or save. This prevents stale mask pixels from overwriting newly imported artwork.


## Import validation and concurrent files

A PNG import is not allowed to supersede an in-progress valid import until its file header, PNG signature, and full-canvas dimensions (1254×1254) have passed validation. A rejected same-bone file therefore cannot silently cancel a valid file that is still decoding. When multiple valid imports target the same bone, the newest valid request wins.


## Master reference resource lifecycle

The master portrait reference is loaded through one shared in-flight request. Repeated mask-source clicks or enabling the master preview while loading reuse the same bitmap rather than starting duplicate decodes. Switching the selected bone still cancels stale UI updates without discarding the shared master reference. The bitmap is released when the editor page is closed.


## Composite PNG export snapshot

The composite export captures the current layer order, visible layers, original PNG Blob references, and opacity values synchronously when the export button is clicked. Subsequent imports or edits do not alter an export already in progress. Full-resolution decode bitmaps are closed immediately after each layer is drawn. Stage 42 includes a delayed-decode regression that hides the selected red root layer and changes its opacity from 100% to 0% mid-export, then checks the downloaded composite retains the click-time pixels and opacity.


## Composite export failure handling

If any visible layer fails to decode during composite PNG export, the operation aborts and reports an error instead of downloading a partial image. Temporary full-resolution ImageBitmaps created for earlier layers are closed in their `finally` blocks. Stage 43 mobile Chromium coverage injects a second-layer decode failure and verifies cleanup and the absence of a partial download.


## Composite export z-order snapshot

The composite PNG uses the layer stacking order captured at click time. Moving layers while decoding is in progress affects the editor after the export, not the image already being assembled. Stage 44 verifies this with overlapping solid-color root and pelvis layers while deliberately reversing their live order during a delayed decode.


## Pixel-QA inspection lifecycle

The pixel inspector captures the exact selected layer and its epoch before asynchronous image decoding. If that layer is removed or replaced while decoding is pending, the stale result is discarded; the temporary decode bitmap is still closed. This prevents old inspection results from appearing after the editor's source layer has changed.


Stage 45 regression verification: [GitHub Actions Run 52227161392](https://github.com/Chanter001/Dragon-Squish/actions/runs/52227161392) — completed / success. The delayed QA decode for a removed layer is discarded, and its temporary bitmap is closed.


Pixel-QA results are also discarded if the selected bone changes while decoding is pending. The inspector will not overwrite the shared QA panel with a result for a bone the user has already left. The stale decode bitmap is still closed.


Stage 46 verification: [GitHub Actions Run 52227442393](https://github.com/Chanter001/Dragon-Squish/actions/runs/52227442393) — completed / success. The QA panel ignores stale results after selection changes and releases the temporary bitmap.


## Master reference teardown safety

Closing the editor aborts an in-flight master-reference fetch. If image decoding has already started and completes after teardown, the resulting bitmap is closed instead of being retained by the closing page. The shared loading promise is also cleared so it cannot leave a stale in-flight state behind.


Stage 47 verification: [GitHub Actions Run 52228127775](https://github.com/Chanter001/Dragon-Squish/actions/runs/52228127775) — completed / success. The in-flight master-reference bitmap is closed if decoding finishes after editor teardown.

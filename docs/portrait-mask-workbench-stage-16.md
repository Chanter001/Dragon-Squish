# Portrait mask workbench — stage 16 and 17

## Stage 16 — editing history and viewport

- Undo and redo are maintained independently for each selected bone.
- Each completed pointer stroke captures a before-state; history is capped at 20 strokes per bone.
- Zoom steps from 100% to 400% in 25% increments; pan mode and middle-button drag move the viewport only.
- Mobile Chromium smoke covers eraser/restore undo and redo, zoom, pan, and drag translation.

## Stage 17 — local draft recovery

- Mask drafts are stored as PNG Blobs in IndexedDB, keyed by bone name.
- Completed brush strokes and undo/redo changes automatically persist the current bone's draft.
- On selecting and loading a bone, the editor restores its saved local draft before falling back to an imported layer or the master portrait.
- Removing a layer also clears its local draft record.
- Draft persistence is local to the current browser profile and device; it is not cloud sync or a backup. Export the ZIP regularly for portable backup.
- Undo/redo history remains in memory only; after reload, the latest draft is recovered but its previous stroke history is not.

## Validation gate

The mobile Chromium smoke test reloads the editor after a brush change, reopens the same bone, and verifies that the saved pixel alpha is restored from IndexedDB. The full workflow must pass before considering this stage validated.

## Remaining limitations

- The 35 independently separated and visually corrected production PNGs and measured pivots remain outstanding.
- The restore brush can only copy source pixels from the master portrait and cannot reconstruct occluded anatomy.
- Local browser storage may be cleared by the user or browser; ZIP export remains the portable backup.
- This workbench remains isolated to the experiment branch and is not a production deployment.

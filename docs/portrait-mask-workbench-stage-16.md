# Portrait mask workbench — stages 16 to 22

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

## Stage 18 — independent bone PNG export

- The selected imported/saved bone can be downloaded as `<bone>.png` without recompression or resizing; the original PNG Blob is passed directly to download.
- Mobile Chromium smoke verifies the selected filename, PNG signature, 1254 × 1254 dimensions, and non-empty image bytes.
- Verified by GitHub Actions run 52148473999 (commit 61d7702b54bdcf8e66eef46b9772529efd2c5fe9), completed / success; all editor/game smoke and companion/cloud diagnostic steps passed.

Stage 18 validation gate: **passed**.

## Stage 19 — per-layer alpha diagnostics

- Adds an explicit selected-layer pixel inspection for transparent, partially transparent, and fully opaque pixel counts plus the non-transparent bounding box.
- Reports empty and fully opaque canvases as diagnostic warnings, without automatically approving any artwork.
- This is a technical alpha check only; it does not assess anatomy, edge quality, occlusion repair, or pivot placement.
- Verified by GitHub Actions run 52150339526 (commit fab3a2d25b7ba33d6d11de03b96c8522abef696f), completed / success.

Stage 19 validation gate: **passed**.

## Stage 20 — non-destructive alpha-edge preview

- Adds checkerboard, light, and dark background choices behind the mask canvas to make transparent edges easier to inspect.
- Background changes are CSS-only and do not paint into the mask canvas or alter the original PNG Blob.
- Mobile Chromium smoke checks all three modes and verifies the canvas pixel data remains unchanged.
- Verified by GitHub Actions run 52150846321 (commit 37712a1ed1a59884409d8f97df4a177ada6fcbb0), completed / success.

Stage 20 validation gate: **passed**.

## Stage 21 — byte-exact single-layer export

- Mobile Chromium smoke compares the downloaded selected-layer PNG byte-for-byte with the original imported fixture.
- This verifies that the export path does not recompress, resize, or otherwise mutate source PNG bytes.
- Verified by GitHub Actions run 52151104556 (commit 6510c54b48aafb35c45db6b723ffdce2d3fd3148), completed / success.

Stage 21 validation gate: **passed**.

## Stage 22 — byte-exact ZIP layer packaging

- Parses the ZIP local file records and verifies all 35 exported PNG entries are present and byte-for-byte identical to their imported source fixture.
- Verified by GitHub Actions run 52151326620 (commit a5c5ed99b0442c18e90824b8736c258ae526180a), completed / success; the isolate-candidate job passed.

Stage 22 validation gate: **passed**.

## Stage 23 — ZIP directory, CRC, and manifest round-trip validation

- Extends the mobile Chromium smoke to locate and validate the ZIP end-of-central-directory record and all 36 central-directory entries.
- Verifies unique entry names, local/central header agreement, stored sizes, and CRC-32 for every packaged entry.
- Parses the embedded `portrait-layers.draft.json` and checks the 35-bone order, asset paths, 1254 × 1254 canvas dimensions, z-index sequence, availability flags, and explicitly unverified pivot status.
- Verified by GitHub Actions run 52151656879 (commit fa7cd7fdfea7d16a7dc0da5d9557d5e1d6f3c304), completed / success; the complete isolate-candidate job passed.

## Stage 24 — ZIP backup restore

- Adds a ZIP backup import control to the portrait editor.
- Validates the end-of-central-directory record, single-disk layout, central/local headers, stored entry sizes, unique names, and CRC-32 before changing editor state.
- Requires the complete 35-bone manifest and all 35 full-size PNG assets; validates bone order, asset paths, dimensions, availability, and finite pivot values.
- Decodes all layers into a staging map before replacing the current editor state, so a malformed archive cannot partially overwrite the current session.
- Restores bone order and pivot coordinates; visibility and opacity return to safe defaults because the portable draft manifest does not currently store those settings.
- Mobile Chromium smoke exports a backup, deliberately removes a layer, imports the ZIP, and checks that all 35 layers and a non-default pivot are restored.
- Verified by GitHub Actions run 52152262763 (commit af04679939f8af96ba502271793f28c8a68454cf), completed / success; the complete isolate-candidate job passed, including mobile Chromium game/editor smoke and the ZIP restore round-trip.

Stage 23 validation gate: **passed**.

Stage 24 validation gate: **passed**.

Stage 25 validation gate: **passed**.\n\n## Stage 26 — ZIP resource and structural boundary hardening\n\n- Rejects ZIP inputs larger than 256 MiB before reading them into memory.\n- Caps each PNG entry at 16 MiB and the embedded manifest at 1 MiB.\n- Requires the EOCD per-disk entry count to match the total count and validates central-directory entry bounds before decoding names.\n- Validates local header/name/extra/data bounds and rejects overlapping local-file record ranges.\n- Requires pivot coordinates to be numeric, finite, and inside the 1254 × 1254 canvas (null retains the documented temporary center default).\n- Mobile Chromium smoke corrupts the EOCD per-disk count and verifies rejection preserves all 35 layers and the non-default root pivot.\n\n- Verified by GitHub Actions run 52153260757 (commit 6e75d71fa77e2520daac67bd31e46549fda025b0), completed / success; the complete isolate-candidate job passed, including mobile Chromium ZIP entry-count rejection and atomic-state preservation.\n\nStage 26 validation gate: **passed**.

## Stage 25 — corrupted ZIP rejection and atomic restore

- Extends the mobile Chromium smoke with a deliberately corrupted central-directory CRC.
- Verifies the import is rejected with a clear local/central mismatch error.
- Confirms the existing 35-layer session and non-default root pivot coordinates remain unchanged after rejection.
- Verified by GitHub Actions run 52152792517 (commit 0a4675d8d6ffc0dab8ab28f2932226b215bbfd7b), completed / success; the complete isolate-candidate job passed, including the corrupted-ZIP rejection and state-preservation assertions.

## Validation gate

The mobile Chromium smoke test waits for the exact final save revision to complete before reading IndexedDB and reloading the editor. It then reopens the same bone and verifies that the saved pixel alpha is restored.

- Verified by GitHub Actions run 52147881910 (commit 854c491d59a998bf0f2e867290d85734b3dd581c), completed / success.
- The complete mobile Chromium editor smoke, game smoke, companion animation tests, and cloud/vapor diagnostic pipeline all passed.
- The smoke test now checks the completed save revision rather than relying on a transient notice or an arbitrary earlier IndexedDB record.

Stage 17 validation gate: **passed**.

## Remaining limitations

- The 35 independently separated and visually corrected production PNGs and measured pivots remain outstanding.
- The restore brush can only copy source pixels from the master portrait and cannot reconstruct occluded anatomy.
- Local browser storage may be cleared by the user or browser; ZIP export remains the portable backup.
- This workbench remains isolated to the experiment branch and is not a production deployment.


## Stage 27 — strict manifest semantic validation

- Parses the embedded manifest as fatal UTF-8 JSON and requires an object with the exact canvas dimensions and expected complete status.
- Preflights the exact 36-file allowlist before decoding any PNG; unexpected, missing, or renamed archive entries are rejected.
- Requires manifest layers to match the canonical 35-bone order, exact asset path, dimensions, z-index, and availability flags.
- Validates nullable pivots as numeric finite coordinates inside the canvas before image decoding or state replacement.
- Mobile Chromium smoke mutates the root pivot to an out-of-canvas value, recomputes both ZIP CRC fields, and verifies rejection preserves the existing 35 layers and pivot values.

- Verified by GitHub Actions run 52153739078 (commit 23369470c00f1b40c61611d8b6695408e28213f2), completed / success; the complete isolate-candidate job passed, including mobile Chromium semantic-manifest rejection and atomic-state preservation.\n\nStage 27 validation gate: **passed**.


## Stage 28 — restored-session ownership and UI consistency

Stage 28 validation gate: **passed**.

- Keeps the previous layer map, order, selected bone, object URLs, and decoded bitmaps alive until the staged ZIP session has rendered successfully.
- If rendering the staged session throws, restores the previous in-memory session and attempts to redraw it; staged object URLs and bitmaps are then released by the failure cleanup path.
- Transfers resource ownership only after successful rendering, then releases the previous session's object URLs and decoded bitmaps.
- Mobile Chromium smoke verifies that ZIP restore immediately selects the first canonical bone and that the selected-name display, layer-list selection, and restored pivot controls agree before any manual reselection.
- Also retains the full-size composite PNG, 35-layer manifest, selected-layer byte-exact export, and malformed-ZIP atomic-preservation checks.
- Verified by GitHub Actions run 52154290021 (commit 9d7b053874770d5dd0e1437132ccca4894c14f5a), completed / success; the complete isolate-candidate job passed, including the mobile Chromium editor smoke, game smoke, animation tests, and companion/cloud diagnostics.


## Stage 29 — portable visibility and opacity state

Stage 29 validation gate: **passed**.

- Extends the ZIP draft manifest with each layer's visibility boolean and opacity value (0–1).
- ZIP import validates optional state fields strictly and restores them; older backups without these fields remain compatible with visible/100% defaults.
- Mobile Chromium smoke exports a hidden root layer and a pelvis layer at 35% opacity, inspects the manifest values, restores the ZIP, and verifies the visibility checkbox and opacity control/label match.
- Verified by GitHub Actions run 52154986431 (commit 909ef8a2262fd0db71b3acfb326fc0a2eecb7867), completed / success; the complete isolate-candidate job passed, including mobile Chromium ZIP visibility/opacity round-trip checks, game smoke, animation tests, and companion/cloud diagnostics.


## Stage 30 — legacy backup compatibility and invalid layer-state rejection

- Builds structurally valid stored ZIP fixtures with freshly calculated CRC-32 values so the tests exercise manifest semantics rather than ZIP corruption handling.
- Removes the optional visibility and opacity fields from every layer in a legacy manifest and verifies import defaults to visible and 100% opacity.
- Injects a non-boolean visibility value and an opacity value above 1 in separate valid archives; both imports must be rejected with field-specific errors.
- Verifies rejected archives preserve the current 35-layer session, hidden root visibility, and pelvis opacity at 35%.
- Verified by GitHub Actions run 52155515323 (commit 71dfd606b58e178e3b6289a685a2747c75945f90), completed / success; the complete isolate-candidate job passed, including game/editor mobile Chromium smoke, animation tests, and companion/cloud diagnostics.

Stage 30 validation gate: **passed**.

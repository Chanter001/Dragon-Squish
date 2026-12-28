# Approved portrait layer plan

The approved character is currently a single transparent PNG:
`assets/银白龙姬与云灵伙伴(2).png`.

It must remain the visible master portrait until a real layered export is ready. Do not attach multiple bone nodes to the same PNG: that would duplicate the character and would not create independent movement.

## Export requirements

- Preserve the original face, silver-white hair, pale violet eyes, curved white horns, white wings, white dress, tail, and blue cloud companion.
- Keep the original canvas size and transparent background for every layer.
- Export each movable part as a transparent PNG on the same canvas, aligned to the master image. Do not crop individual pieces tightly; shared canvas coordinates preserve pivots.
- Keep front/back overlap order explicit. Hidden attachment seams should extend beneath neighboring parts to avoid gaps while moving.
- Keep the face as one stable layer unless separate eye/mouth expression artwork is supplied. Do not synthesize facial expressions by moving the whole portrait.
- Do not redraw, recolor, or redesign the approved character while separating layers.

## Required layer groups

| Group | Skeleton nodes | Notes |
|---|---|---|
| Body foundation | root, pelvis, spine, chest, neck | Stable torso and body silhouette |
| Face and horns | head, ear-left, ear-right, horn-left, horn-right | Preserve the approved face and horn silhouette |
| Hair | hair-back, hair-side-left, hair-side-right, hair-bang-left, hair-bang-right | Separate strands with overlap at roots |
| Arms | arm-left, forearm-left, hand-left, arm-right, forearm-right, hand-right | Separate at shoulder, elbow, and wrist |
| Legs | leg-left, shin-left, foot-left, leg-right, shin-right, foot-right | Keep dress overlap above legs |
| Tail | tail-base, tail-mid, tail-tip | Three overlapping segments, with hidden joints |
| Wings | wing-left, wing-right | Separate from torso and hair |
| Dress | skirt-left, skirt-right | Preserve the continuous white dress silhouette |
| Companion | companion | Keep blue cloud companion separate |

## Integration gate

A layered export is accepted only when:
1. Every required node has a corresponding image layer, explicit z-order, and a verified pivot coordinate.
2. The assembled neutral pose visually matches the master portrait without visible seams.
3. Tap and win poses move the intended parts independently.
4. Returning to idle restores the exact neutral alignment.
5. Mobile layout, offline precache, and reduced-motion behavior pass automated tests.\n6. A neutral-pose overlay comparison confirms that all layer pixels align with the approved master portrait before animation is enabled.

Until then, the single master portrait remains the only displayed character artwork.


## Engineering progress — Stage 35

- Stage 33 verified that asynchronous mask loading and saving remain attached to the originally selected bone when selection changes.
- Stage 34 verified that removing a layer invalidates queued local-draft writes and clears the corresponding IndexedDB record.
- Stage 35 adds per-bone layer epochs and save versions. A manual save that is still encoding or decoding when its layer is removed or replaced is discarded instead of recreating the removed layer. The save also captures the draft epoch before PNG encoding so it cannot enqueue a new IndexedDB write after removal has invalidated that draft.
- The Stage 35 mobile Chromium regression test starts a manual save and immediately removes the same layer, then verifies that neither the imported layer nor its persisted draft reappears.
- Latest verified experiment-branch run: [52160260756](https://github.com/Chanter001/Dragon-Squish/actions/runs/52160260756) — completed successfully. This is editor-engineering validation only; it does not approve or complete the 35 production art layers.


- Stage 36 adds per-bone import request generations. When multiple PNG imports target the same bone, only the most recently requested import may commit after asynchronous file reading and image decoding. Stale decoded bitmaps are closed and discarded. The mobile Chromium smoke test deliberately delays the first decode, completes the second import first, and verifies that the newer image remains active.
- Latest verified Stage 36 run: [52160646728](https://github.com/Chanter001/Dragon-Squish/actions/runs/52160646728) — completed successfully.


- Stage 37 adds a shared batch generation across ZIP restore and standalone PNG imports. Starting a newer import invalidates a ZIP that is still parsing or decoding; the stale ZIP closes staged resources and cannot replace the active session. Starting a ZIP invalidates pending per-bone PNG imports. The regression test delays the first ZIP image decode, imports a newer PNG, then verifies the newer layer survives and a subsequent full ZIP roundtrip still restores successfully.
- Latest verified Stage 37 run: [52161408571](https://github.com/Chanter001/Dragon-Squish/actions/runs/52161408571) — completed successfully.


- Stage 38 freezes the ZIP export snapshot synchronously before the first asynchronous PNG Blob read. The snapshot captures the ordered bone list, Blob references, pivots, visibility, opacity, availability, and completeness status. Later imports or editor metadata changes cannot mix a newer state into the in-progress archive.
- Regression coverage delays the first PNG read, changes root Pivot and replaces the root PNG while export is paused, then checks the downloaded ZIP still contains the original click-time PNG bytes and Pivot metadata.
- Latest verified Stage 38 run: [52162028244](https://github.com/Chanter001/Dragon-Squish/actions/runs/52162028244) — completed successfully.


- Stage 39 invalidates a bone's in-memory mask draft, undo/redo history, pending mask loads, and persisted IndexedDB draft whenever a standalone PNG replaces that bone. A successful ZIP restore invalidates the prior mask editor state for all bones after the restored session renders successfully. This prevents an old mask canvas from being saved over a newly imported layer.
- Regression coverage loads a blue root mask draft, replaces the root layer with a red PNG, verifies stale save/undo/redo controls are disabled, reloads the mask from the new layer, saves it, and checks the exported pixel remains red. Existing ZIP restore and export checks also pass.
- Latest verified Stage 39 run: [52162425900](https://github.com/Chanter001/Dragon-Squish/actions/runs/52162425900) — completed successfully.


- Stage 40 hardens concurrent per-bone PNG imports: a file only supersedes an in-flight import after its PNG signature and 1254×1254 dimensions have been validated. Rejected files (including malformed headers, unreadable files, and wrong dimensions) no longer invalidate a valid decode already in progress. A monotonically increasing request token still ensures the newest valid same-bone import wins.
- Regression test gates a valid blue root PNG during bitmap decoding, submits a rejected 16×16 root PNG, then releases the valid decode and verifies the blue layer is committed. The baseline fixture is restored before subsequent tests.
- Verified Stage 40 Actions run: [52163186830](https://github.com/Chanter001/Dragon-Squish/actions/runs/52163186830) — completed / success.


- Stage 41 deduplicates concurrent loads of the master portrait reference bitmap through a shared in-flight promise. Rapid repeated mask-source requests and the master-preview toggle now reuse one fetch/decode and one owned ImageBitmap rather than racing to assign separate bitmaps and leaking the losing allocation. Existing stale-selection checks still prevent an older mask request from committing UI state.
- Regression coverage gates the master portrait fetch, issues two mask-source requests, verifies exactly one underlying fetch, releases it, and confirms the selected mask editor becomes available. Verified run: [52163508764](https://github.com/Chanter001/Dragon-Squish/actions/runs/52163508764) — completed / success.


- Stage 42 freezes the composite PNG export's ordered visible-layer list, original Blob references, and opacity values synchronously at click time before the first bitmap decode. Async decoding no longer rereads mutable editor state, so a concurrent import, visibility change, opacity edit, or z-order change cannot produce a mixed-time composite. Each full-size temporary bitmap is still closed in a `finally` block.
- Regression coverage pauses the first composite decode, hides the selected red root layer and changes its opacity from 100% to 0%, then verifies the downloaded PNG still contains the click-time red pixels at full opacity.
- Stage 42 Actions verification: [Run 52222570708](https://github.com/Chanter001/Dragon-Squish/actions/runs/52222570708) — completed / success.


- Stage 43 adds a failure-path regression for composite PNG export. The test lets the first visible layer decode and draw, injects a failure on the next decode, and verifies the already-created temporary ImageBitmap is closed, no partial PNG is downloaded, and the editor reports the export error.
- Stage 43 Actions verification: [Run 52222832158](https://github.com/Chanter001/Dragon-Squish/actions/runs/52222832158) — completed / success.


- Stage 44 verifies that composite PNG export freezes z-order as well as the visible-layer list and opacity values. The regression leaves only root (red) and pelvis (blue) visible, places pelvis above root, pauses the first decode, reverses their live order, and verifies the downloaded composite still renders pelvis on top according to the click-time order.
- Stage 44 Actions verification: [Run 52223121975](https://github.com/Chanter001/Dragon-Squish/actions/runs/52223121975) — completed / success.


- Stage 45 protects the layer pixel-QA inspector against stale asynchronous decodes. It captures the selected bone, layer object, and layer epoch before decoding; if that layer is removed or replaced before decode completes, it publishes no stale result and still closes the temporary bitmap.
- Regression coverage gates a head-layer QA decode, removes the layer, releases the decode, and verifies the prior QA report remains unchanged and the decoded bitmap is closed.
- Stage 45 Actions verification: pending.


- Stage 45 protects pixel-QA inspection from stale asynchronous decodes. The inspector captures the selected bone, layer object, and layer epoch before decoding. If the source layer is removed or replaced before decode completes, the result is discarded and the temporary bitmap is closed. Regression coverage pauses a head-layer inspection, removes that layer, releases decoding, and verifies the previous QA report is unchanged and the bitmap is closed. Verified run: [52227161392](https://github.com/Chanter001/Dragon-Squish/actions/runs/52227161392) — completed / success.


- Stage 46 extends stale pixel-QA protection to selection changes. If the user selects another bone while an inspection decode is pending, the old result is discarded rather than replacing the single QA panel with information for a no-longer-selected layer; its temporary bitmap is still closed. Regression coverage gates a chest inspection, selects companion, then verifies the previous QA report remains unchanged and the bitmap is closed.
- Stage 46 Actions verification: [Run 52227442393](https://github.com/Chanter001/Dragon-Squish/actions/runs/52227442393) — completed / success.


- Stage 47 closes the in-flight master-reference loading race during editor teardown. The page marks itself as closing and aborts the pending fetch; if image decoding has already started, the decoded bitmap is immediately closed instead of being installed after the unload handler has run. Regression coverage gates the master portrait decode, dispatches `beforeunload`, releases decoding, and verifies the late bitmap is closed and no editor state is revived.
- Stage 47 Actions verification: [Run 52228127775](https://github.com/Chanter001/Dragon-Squish/actions/runs/52228127775) — completed / success.

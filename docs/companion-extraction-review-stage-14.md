# Companion Extraction Review — Stage 14

## Run evidence

- Workflow: Experimental companion cloud processing
- Run: 80
- Run ID: 52144254876
- Commit: a2db5014ac1ad7341bf2edab0ee20e1fee84bc5a
- Status: completed / success
- Artifact: companion-cloud-and-vapor-experiment

## Automated verification

- Companion animation unit tests passed.
- Mobile Chromium game smoke test passed.
- Mobile Chromium portrait-editor smoke test passed, including 35-layer import, invalid-dimension rejection, visibility toggle, z-order changes, pivot editing, PNG export, ZIP packaging, and manifest export.
- All cloud/vapor extraction, review, display-size, idle-loop, touch-response, and combined-transition scripts completed.

## Visual review of the run 80 artifact

- The isolated cloud companion is recognizable and has a clean rounded silhouette on checkerboard, white, and charcoal review backgrounds.
- The source crop is only 195 x 165 pixels. The 2x and 4x outputs increase pixel dimensions but do not add source detail; the result remains visibly soft at enlarged inspection.
- The edge-cleaning pass changed RGB values in 990 fringe pixels while preserving the alpha channel exactly. This is a diagnostic candidate, not proof that all color contamination is gone.
- The combined idle-touch-idle preview contains 20 idle frames, a smooth touch sequence, and a return-to-idle section. It demonstrates whole-sprite transform timing only; it is not skeletal animation or final game integration.
- The vapor trail remains a separate uncertain candidate. Do not combine it with the cloud until its boundary and visual role are approved.

## Decision

Keep the companion candidate in the experiment lane. Do not copy it into production runtime assets yet. The editor workflow is now verified; the remaining blocker is art quality and source fidelity, not the browser editor.

## Next gates

1. Obtain or create a clean, higher-resolution transparent companion illustration that preserves the approved character design.
2. Compare the new source against the approved master at 48, 64, 96, and 128 CSS-pixel display sizes on light, mid-tone, and dark backgrounds.
3. Keep the cloud body and vapor trail separate until each is visually accepted.
4. Only after source-quality review, integrate the companion as a small runtime sprite and test idle/touch interaction on mobile.
5. Continue the 35-layer dragon-girl extraction as a separate workstream; the companion sprite does not satisfy any of the dragon rig's 35 layer requirements.

Run 80 is a successful pipeline and tooling milestone, not a production-art approval.

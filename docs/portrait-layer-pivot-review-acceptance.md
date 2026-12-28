# Stage 7 — Pivot review operator and acceptance guide

This guide describes the manual acceptance procedure for the portrait editor's per-bone Pivot review marker. The marker records that a human inspected a bone's Pivot; it is **not** proof that the Pivot is anatomically correct, that hidden seams are complete, or that the artwork has passed visual approval.

## Before reviewing

- Use the approved master portrait as the visual reference.
- Import only genuine, independently authored transparent PNG layers.
- Confirm each imported layer is 1254 × 1254 and aligned to the shared full-canvas origin.
- Do not duplicate the flattened master into multiple bone files.
- Treat the initial Pivot (627, 627) as a temporary default, not a measured joint location.

## Per-bone review procedure

For each of the 35 bones:

1. Select the bone and confirm its intended artwork is present.
2. Inspect the Pivot X/Y position against the actual joint or attachment point in the artwork.
3. Adjust the coordinates if needed.
4. Inspect the result in the composite preview and compare with the master portrait.
5. Only after the visual check, enable that bone's **Pivot manually reviewed** marker.
6. If the PNG is replaced or either Pivot coordinate changes later, review that bone again and re-enable its marker only after reinspection.

A review marker belongs to one bone. Selecting another bone must show that bone's own state; it must not copy the previous bone's checkbox state.

## Export and compatibility checks

- A draft ZIP must preserve each original PNG and the per-bone boolean `pivotReviewed` value.
- A legacy ZIP without `pivotReviewed` metadata must import with every bone defaulting to `false`.
- If the field is present, it must be a strict boolean. Strings such as `"true"`, numbers, and `null` are invalid.
- A manifest may use `all-images-present-pivots-reviewed` only when all 35 image layers are present and every one of the 35 review flags is `true`.
- An archive that claims all pivots are reviewed while any layer is unreviewed must be rejected without replacing the current editor session.
- The standalone JSON manifest and ZIP draft must report the same review state.

## Final human acceptance

The checkbox count reaching 35/35 is only a workflow checkpoint. Before production use, separately verify:

- all 35 files are distinct and correspond to their named bones;
- z-order and parent relationships match the intended rig;
- the neutral composite matches the approved master with no doubled contours or missing regions;
- hidden overlap at joints survives the full intended movement range;
- tap, win, and idle poses animate correctly and idle returns to exact alignment;
- mobile layout, offline behavior, reduced-motion behavior, and fallback to the flattened master remain correct.

Do not promote the layered portrait to production until those independent artwork and runtime gates pass. The flattened master remains the safe display fallback.

## Reviewer evidence checklist

Record the tested commit SHA, browser/device, exact commands, exit codes, and any skipped checks. At minimum include the Node test suite, the portrait editor browser smoke test, `git diff --check`, JavaScript syntax validation, and the production asset validator result. A missing production PNG set is a real blocker, not a reason to create placeholder artwork.

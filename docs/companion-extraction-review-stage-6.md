# Companion extraction review — stage 6

Date: 2026-12-27

## Result

The stage-6 GitHub Actions workflow completed successfully, and its four-pose motion proof was inspected.

- Cloud candidate: visually stable across the four diagnostic offsets.
- Vapor candidate: **not approved**.
- The alpha-aware polygon includes part of the cloud's lower-left silhouette. The enlarged preview shows a cloud-colored lobe in the extracted vapor layer.
- The remaining pale wisp is faint and does not form a convincing, continuous attachment to the cloud in the composite.
- Moving the two provisional layers independently makes the separation visible; the test validates registration mechanics only, not asset quality.

## Why the current extraction is blocked

The source is a flattened RGBA illustration, not an authored layered file. The cloud and wisp overlap in the source. A polygon multiplied by source alpha preserves existing transparency, but it cannot recover pixels hidden behind the cloud or infer the correct boundary where the two shapes merge.

Changing opacity or feather radius will not correct a boundary that includes cloud pixels.

## Production decision

Do not copy either provisional companion layer into production assets. Do not create or publish a 35-layer portrait manifest from these candidates.

## Next acceptable routes

1. Obtain an authored layered source / separate companion-wisp artwork with transparent background and matching canvas registration; or
2. Create a manually reviewed replacement wisp layer that is visibly continuous with the cloud, then repeat checkerboard, light/dark background, and independent-motion reviews.

Acceptance requires no duplicated cloud edge, no cyan/gray contamination, no detached vapor fragment, and stable visual attachment through motion.

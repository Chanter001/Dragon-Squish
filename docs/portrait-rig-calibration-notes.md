# Portrait Rig Calibration Notes

This document is the gate between the current 35-bone rig prototype and production portrait extraction.

## Current verified state

- The approved master portrait is a single 1254 x 1254 RGBA image.
- The rig defines 35 bones and parent relationships.
- The layer workbench can author full-canvas masks, pivots, z-order, and transparent PNG exports.
- The loader rejects incomplete manifests and keeps the master portrait visible until all layers mount successfully.
- No production set of 35 independently painted PNG layers or measured pivots exists yet.

## Important transform limitation found during review

The current `SkeletonRig.getWorld()` composes transforms as position + rotation + independent X/Y scales. This is sufficient for translation, rotation, and uniform-scale hierarchies, but it is not a complete affine transform composition when a non-uniformly scaled parent has a rotated child. The mathematically correct result can contain shear, which cannot be represented by the current four-value world rotation/scale representation.

This matters because some current poses apply non-uniform scale to torso anchors while also rotating child limbs, wings, hair, or skirt parts. The current result may therefore distort joint placement or shape when production layers are introduced.

**Production gate:** before enabling independently animated portrait layers, upgrade rig composition/rendering to use 2D affine matrices (including inverse bind matrices), or constrain the pose system so non-uniform parent scale is never combined with rotated descendants. The preferred route is affine matrices because it preserves the intended expressive poses.

## Calibration order

1. Keep the approved flattened portrait visible as the reference.
2. Extract the head, neck, torso, and rear-hair masks first; do not split small accessories before their parent silhouette is stable.
3. For every layer, preserve the 1254 x 1254 canvas and original pixel origin. Do not crop to the visible bounds.
4. Measure each pivot in master-image pixel coordinates at the actual joint/hinge, not at the visual center of the part.
5. Paint concealed regions that become visible during motion. A mask cannot recover pixels hidden in the flattened source.
6. Export and inspect each layer alone, then inspect the z-ordered composite against the master at 100% zoom.
7. Test each bone at conservative rotations before increasing animation amplitude. Check for holes, double edges, detached joints, and silhouette jumps.
8. Only after the affine-transform gate and visual review pass should the production manifest be added to the game.

## Required acceptance evidence

- All 35 PNGs decode and have exactly 1254 x 1254 dimensions.
- Every bone has a unique z-index and an in-canvas measured pivot.
- The neutral composite visually matches the approved master, with documented intentional repairs.
- Hidden areas remain covered throughout the intended motion range.
- Parent rotations and non-uniform scale combinations are verified using affine-matrix tests.
- The expression overlay follows the head transform without drift.
- The game still falls back to the master portrait if any asset or registration check fails.

Until these checks pass, the flattened master remains the production display. A successful manifest or pixel-coverage check alone is not visual approval.

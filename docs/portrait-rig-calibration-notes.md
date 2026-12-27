# Portrait Rig Calibration Notes

This document is the gate between the 35-bone rig prototype and production portrait extraction.

## Current verified state

- The approved master portrait is a single 1254 x 1254 RGBA image.
- The rig defines 35 bones and parent relationships.
- The layer workbench can author full-canvas masks, pivots, z-order, and transparent PNG exports.
- The loader rejects incomplete manifests and keeps the master portrait visible until all layers mount successfully.
- The runtime composes world transforms as full 2D affine matrices (a, b, c, d, x, y), preserving shear from rotated descendants under non-uniformly scaled ancestors.
- The renderer applies each layer's world delta relative to its registered bind transform using an affine CSS matrix. The facial expression overlay follows the same head delta.
- Automated rig tests cover shear preservation, nested translation, matrix finiteness, and expression-overlay alignment.
- No production set of 35 independently painted PNG layers or measured pivots exists yet.

## Transform implementation status

The former transform limitation is resolved in code: SkeletonRig.getWorld() composes full affine matrices rather than reducing every world transform to independent rotation and X/Y scale values. This preserves the shear that can arise when a rotated child is nested under a non-uniformly scaled parent.

The renderer uses the exact affine delta from each registered layer's bind transform to its current world transform. Do not reintroduce decomposed rotation/scale rendering for production layers; the legacy decomposed fields are approximate compatibility values only.

**Remaining production gate:** verify the affine renderer visually with real extracted layers and measured pivots. Unit tests establish matrix math, but they do not establish that the art masks, hidden overlap repairs, z-order, or pivot coordinates are correct.

## Calibration order

1. Keep the approved flattened portrait visible as the reference.
2. Extract the head, neck, torso, and rear-hair masks first; do not split small accessories before their parent silhouette is stable.
3. For every layer, preserve the 1254 x 1254 canvas and original pixel origin. Do not crop to the visible bounds.
4. Measure each pivot in master-image pixel coordinates at the actual joint/hinge, not at the visual center of the part.
5. Paint concealed areas that become visible during motion; a mask cannot recover pixels hidden in the flattened source.
6. Export and inspect each layer alone, then inspect the z-ordered composite against the master at 100% zoom.
7. Test each bone at conservative rotations. Check for holes, double edges, detached joints, and silhouette jumps.
8. Verify rotated descendants under non-uniformly scaled ancestors in the browser renderer before increasing animation amplitude.
9. Only after the visual and asset acceptance checks pass should the production manifest be added to the game.

## Required acceptance evidence

- All 35 PNGs decode and have exactly 1254 x 1254 dimensions.
- Every bone has a unique z-index and an in-canvas measured pivot.
- The neutral composite visually matches the approved master, with documented intentional repairs.
- Hidden areas remain covered throughout the intended motion range.
- Affine-matrix tests pass, including shear-preserving parent/child combinations.
- The expression overlay follows the head transform without drift.
- The game still falls back to the master portrait if any asset or registration check fails.

Until these checks pass, the flattened master remains the production display.

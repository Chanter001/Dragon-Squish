# Approved Master Portrait — Visual Review Notes

Date: 2026-12-29  
Source inspected: `assets/银白龙姬与云灵伙伴(2).png`  
Canvas contract: 1254 × 1254 px.

These notes are based on direct inspection of the committed master image. They describe visible evidence only; they do not replace artist pixel inspection or authorize new design.

## Confirmed visible composition

- The artwork is a transparent-background full-body portrait. The black field shown by some viewers is the transparency preview, not part of the character.
- The dragon girl is centred, with long silver-white hair, two tall curved white horns, pointed ears, pale violet eyes and a white/lavender outfit.
- The face is a coherent expression unit. Keep it stable as the `head` layer unless separately approved expression artwork is supplied.
- The screen-right side hair carries a prominent white knot/rose ornament and a long dangling earring. Keep the rose with `hair-side-right`; preserve the earring with the visible ear/head ownership agreed by the artist rather than accidentally cutting it in half.
- The screen-left hand is curled close to the upper chest. The screen-right arm extends outward into a pointing gesture. These are distinct poses; do not mirror one arm to make the other.
- The two large white wing membranes extend outward from behind the character. They are visually distinct from the scaled tail and from the long white dress/train. Their roots are concealed by the torso/hair and need overlap fill.
- The scaled dragon tail is a separate, thick, curved form. It appears behind the character and garment in multiple visible regions around the lower silhouette. A single global depth plane may not reproduce every crossing; inspect the intersections before assigning final zIndex.
- The dress has long, asymmetric flowing panels/train with knot motifs and hanging chain ornaments. Preserve the exact panel silhouettes and motifs; do not mistake them for wing or tail pixels.
- The blue cloud-shaped companion is a separate small object in the upper screen-right area.

## High-risk boundaries to verify during extraction

1. **Wing vs. train:** The broad membrane-like surfaces and the long cloth train are separate materials and shapes. Trace their actual contours at 100% zoom; do not classify all broad white regions as dress.
2. **Tail vs. cloth:** The tail's scale pattern is the reliable visible cue. Preserve the scale texture only on tail layers; do not let the train absorb tail pixels.
3. **Tail depth:** Visible tail portions are interrupted/occluded by the dress and body. The three tail segments may need an overlap strategy that is not expressible as one simple monotonic z-order. Flag any impossible crossing instead of hiding it with a guessed order.
4. **Hand ownership:** Keep the curled screen-left hand and pointing screen-right hand separate, with wrist overlap beneath their cuffs.
5. **Jewellery ownership:** Keep chain, tassel and knot motifs attached to the garment/body region they visibly decorate. Do not move a dangling ornament to a hair layer simply because it is near hair.
6. **Leg accessory check:** Before cutting the thigh/leg accessory, compare its actual screen position to the rig's screen-left/screen-right naming. The written ownership decision in the current task says `leg-right`; verify this against the approved image and rig preview before committing the cut. If the visual evidence conflicts, pause and resolve it rather than silently swapping sides.
7. **Companion:** Keep the cloud and its full soft edge separate from any nearby hair/wing pixels.

## What the master cannot tell us

The single flattened image does not reveal the true hidden contour behind hair, sleeves, wing roots, skirt folds, pelvis or tail joints. Those areas must be reconstructed conservatively under adjacent visible pixels. The master also cannot prove the exact pivots or z-order values. Those must be measured and tested in the editor.

## Required artist evidence before sign-off

For each ambiguous boundary, provide:
- a 100% crop of the master with the proposed cut boundary;
- the isolated layer on transparency;
- a colour composite over the master;
- a solo/toggle comparison;
- a pose test at the joint's supported movement extremes.

No numeric bounding boxes or pivot coordinates are prescribed here because they must be measured from the actual image and renderer, not estimated from a scaled preview.

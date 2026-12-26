# Head and Hair Extraction Map

Status: production-planning reference only. These coordinates are measured visually against the approved 1254 x 1254 master portrait and are approximate working regions, not approved alpha masks or final pivots.

## Coordinate system

- Master canvas: 1254 x 1254 pixels.
- Origin: top-left.
- All exported layers must remain 1254 x 1254 with transparent pixels outside the authored part.
- Do not crop individual exports to their visible bounds.
- Do not use these rectangles as automatic masks. Hair, face, horns, ear and neck overlap heavily.

## Approximate visible working regions

| Part | Approximate region (x1,y1)-(x2,y2) | Notes |
|---|---|---|
| Head / face visible area | (475,125)-(690,250) | Face is partly covered by bangs and side locks; preserve original facial features and expression. |
| Left horn | (365,15)-(465,190) | Horn edge meets hair silhouette; mask must preserve fine white rim and shadow. |
| Right horn | (625,0)-(735,165) | Upper tip touches canvas edge; retain full-canvas origin. |
| Visible right ear | (675,135)-(735,195) | Partly hidden by hair and ornament. Do not invent a visible left ear from this reference. |
| Left fringe / bangs | (440,75)-(585,230) | Several fine strands cross the left eye and cheek. |
| Right fringe / bangs | (545,85)-(675,235) | Crosses the right eye and temple; must sit above face. |
| Left side hair | (340,95)-(535,330) | Blends into long hair and shoulder-level locks. |
| Right side hair | (625,100)-(805,365) | Interleaves with ear, ornament, shoulder and sleeve. |
| Hair ornament | (675,105)-(735,170) | Separate decorative detail only if it can be extracted cleanly; otherwise keep attached to its original hair layer. |
| Neck / collar transition | (515,225)-(660,300) | Hair overlaps neck and high collar; requires underpainting before head movement. |

## Required draw order (back to front)

1. hair-back
2. neck
3. ear-left / ear-right (only where visibly present)
4. head / face
5. hair-side-left / hair-side-right
6. horn-left / horn-right
7. hair-bang-left / hair-bang-right
8. original hair ornament and small accessories, attached to the appropriate hair layer unless a clean independent extraction is available

The runtime skeleton currently has no separate face bone; the existing `head` bone is the head/face carrier. Any additional decorative image must not be silently substituted for one of the required 35 skeleton nodes.

## Occlusion and repaint requirements

- Reconstruct hair hidden behind the face, ears, horns and shoulders before exporting independently movable layers.
- Reconstruct face pixels hidden under bangs only if a hair-sway animation would expose them; preserve the approved eye shape, eye color, mouth and blush.
- Preserve the exact horn curvature, white material and placement. Do not replace horns with generic triangles.
- Keep the ear pointed and retain its ornament overlap.
- Neck/collar and shoulder locks require deliberate z-order review; do not erase clothing to make a hair mask easier.
- Inspect every layer over a contrasting checkerboard and over the master composite at 100% and 200%.
- Confirm no bright fringe, blue/purple halo, holes, or duplicated pixels at boundaries.

## Pivot guidance

Candidate pivot areas, to be finalized from the cleaned masks:
- head: center of neck connection, approximately (585,230)
- hair-back: upper rear scalp, approximately (585,95)
- side hair: root near temple/scalp, not the visible strand tip
- bangs: root along forehead/scalp
- horns: base where each horn emerges from the hairline
- ears: root at the temple

These are only initial inspection landmarks. The final manifest pivot must be authored against the actual cleaned layer and validated in a live rig test.

## Acceptance gate

No head layer enters `assets/portrait-layers/` until it:
- has a clean transparent silhouette and full-canvas dimensions;
- contains all hidden-region repaint needed for its planned motion;
- preserves the approved character identity;
- has a documented pivot and zIndex;
- passes a visual composite review at idle, tap and win poses.

Until then, keep the approved master portrait visible.
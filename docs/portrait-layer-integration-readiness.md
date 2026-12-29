# Portrait Layer Integration Readiness

Status checked: 2026-12-29

## Current technical foundation

- `src/rig.js` defines the 35-bone Dragon Girl hierarchy and composes world transforms as full 2D affine matrices (`a,b,c,d,x,y`). Rendering must preserve this matrix path; decomposed rotation/scale fields are compatibility values only.
- `src/portrait-layers.js` validates a complete 35-bone manifest, unique sources and z-indices, full 1254x1254 canvas dimensions, local per-bone PNG paths, and in-canvas integer pivots.
- `src/portrait-layer-loader.js` preloads and dimension-checks all layers, mounts them hidden, registers the full rig, and only then hides the approved master portrait. Failed loads/registration roll back to the master.
- Existing rig and affine-rendering tests cover matrix composition and expression-overlay alignment. These establish math behavior, not visual correctness of extracted art.

## Latest artwork handoff

Muse's PR #43 now contains Batch 1–7 draft material and a 35-slot candidate set. The latest Batch 7 note reports full master-alpha coverage, but explicitly leaves unresolved ownership boundaries, hidden-area repaint, the transparent ear-left slot, and all pivot reviews. The materializer's reported success is Muse's local result; it has not been independently executed in this integration environment.

PR #43 remains Draft. No production manifest or runtime/reward wiring is present, and the candidate layers must not be promoted solely because their composite covers the master alpha.

## Integration gate

Do not add `assets/portrait-layers.json` or enable layered rendering until all of the following are true:

1. All 35 bone slots have a real, reviewed asset or an explicitly accepted documented reconstruction; no transparent placeholder is silently accepted.
2. The neutral composite is visually checked against the approved master at 100% scale, including ownership seams and overlap order.
3. Hidden regions exposed by the intended motion range are painted and checked; inferred areas are clearly identified.
4. Every pivot has visual review evidence and coordinates in master-canvas space.
5. The 35 PNGs decode at exactly 1254x1254, hashes match the delivery metadata, and z-order/pivot metadata agree with the rig.
6. A browser rehearsal verifies conservative head, hair, limb, wing, tail, skirt, and companion motion with no holes, doubled edges, detached joints, or expression drift.
7. Failure at any point continues to show the approved master portrait.

## Next integration action

After Muse's Batch 7 closure pass is reviewed and accepted, independently materialize the delivered PNGs, compare the neutral and motion previews, then prepare the production manifest on a separate integration branch. Keep PR #43 draft-only until the art gate is met.

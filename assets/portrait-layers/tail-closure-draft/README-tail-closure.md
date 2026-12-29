# Tail Closure Draft (PR #43, not production)

Root cause: the tail's mid span passes behind the skirt train; batch7 tail-mid ended at the
right curve and tail-tip only contained the left emergence, so the occluded span (~450px arc)
did not exist in any layer and bending detached the tip. Pivots were also off-center.

Fix:
- Re-measured centerline root(905,600) -> joint1(968,855) -> joint2 hidden(630,1028) -> tip end.
- New pivots: tail-base (905,600) blocked (root hidden), tail-mid (968,855) tested,
  tail-tip (630,1028) blocked (joint hidden behind skirt). None marked reviewed.
- Removed skirt/sleeve fabric contamination from base/tip (see tail-meta.json removed px).
- Inferred hidden-span tube fill with synthesized scale texture, split mid/tip with joint
  overlap; all inferred px recorded in tail-meta.json. Not source-authentic detail.
- Overlap fill placed in the lower-z segment so visible original pixels stay on top.

Validation: tail_harness.py (repo-relative paths + CLI) 12 poses: rest, base/mid/tip each
+/- , same-direction, alternating, large bend, Pose09 regression, Pose10 combined.
Tail union largest-component ratio = 1.0 in all 12 (previews/pose-results.json).
materialize-tail.py restores PNGs from .b64 and verifies SHA-256/1254x1254/RGBA.

Remaining blockers: root and joint2 pivots hidden (blocked, not reviewed); hidden span is
inferred texture, needs art approval; dorsal spikes in hidden span not reconstructed.
No production manifest/runtime/rewards touched. Not production-ready.

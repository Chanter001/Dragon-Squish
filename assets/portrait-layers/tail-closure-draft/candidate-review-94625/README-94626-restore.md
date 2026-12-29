# 94626 — canonical restore + candidate isolation (hypothetical/unapproved)

Canonical draft layers restored byte-for-byte to parent commit
`a6393fc00e279b00958b6da09ad9766451f3d540` (94625 was candidate-only;
the ownership split in bbc5646 must not modify canonical layers).

| file | SHA-256 (== a6393fc) | git blob |
|---|---|---|
| tail-base.png.b64 | ad17b9f1c33f475b479389da09eea9516741efaeada99e9dc8baf6c48eabb0ba | 06e0da10f76de89ad686c79e4199677bd8f12f09 |
| tail-mid.png.b64 | d0adedc8543bfbf84a22c1054c654e2ccd8074958cb886192d28d65d8f3e239f | f5b6e00137ee4d4569f41c04183be882f280f36b |
| tail-tip.png.b64 | ad90e9f12153643307afec6bea8ec7cd9c8a8f653936b1bd36329fb54c47d611 | d03ecc86f9640d805f36d9008f85cc65bd297fe7 |
| occlusion-backfill-tailbase.png.b64 | 084899775d1bc2f4e3ecc9625adaf1f8ea5ae4953abe709b1716f0058c0e0101 | 1c0740cd1aded47a8a30f7b6013f1929abae59af |
| occlusion-backfill-static.png.b64 | c878b7ddb5f873597f13acb46dbb9181e37850c75911124bda63d02eaae1a37e | 05b16d518c8b7a87ff7cd9d43324578e289c8200 |
| tail-meta.json | 74ed288b90bccdc12ea88e6c5bbc88dd739da89a14ce8b2760b077adcdb4aabf | 264a689a670dea83cbdee1641a69a3ba0bf1a38f |

`ownership_split.py` refactored candidate-only: reads canonical
*.png.b64, writes only candidate-review-94625/ (candidate-*.png.b64,
ownership-map-94626.png.b64, component-crops-94626.png.b64,
candidate-manifest-94626.json), asserts canonical SHA-256 identical
before/after. Run output: 6 moves, moved 21914px,
"canonical SHA-256 unchanged: OK".

Blockers unchanged: joint1 rectangular hard cut, joint2 angular
overlap/seam, large-bend left skirt gap, Pose10 full-body non-tail
misalignment (not a tail-joint issue); root pivot (905,600) blocked,
mid (968,855) tested-only, tip (630,1028) blocked; fabric/hem bone
ownership unresolved. No geometry-mask cover-ups. Draft only.

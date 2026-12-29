# Batch 1 layer extraction (draft, for GPT review)

Status: first real extraction pass, NOT production layers. Files live in
`assets/portrait-layers/batch1-draft/` until GPT accepts them; they are not
referenced by any manifest and the master portrait remains the fallback.

Method: polygon regions from `docs/head-layer-extraction-map.md` intersected
with hair/skin colour masks on the approved 1254x1254 master; companion is
the isolated alpha connected component. Script:
`assets/portrait-layers/batch1-draft/extract-batch1.py`. Every PNG is
1254x1254 RGBA, original coordinates, no tight crop, transparent elsewhere.

| Layer | Visible px | Alpha bbox | Pivot candidate |
|---|---:|---|---|
| head | 5140 | 509,122-650,224 | 585,230 (neck joint) |
| hair-back | 18621 | 439,48-861,468 | 585,95 (rear scalp) |
| hair-side-left | 5671 | 455,82-546,336 | 500,100 (temple root) |
| hair-side-right | 9967 | 620,82-726,366 | 660,105 (temple root, incl. rose ornament) |
| companion | 6191 | 863,129-955,215 | 909,172 (centre) |

Preview: `assets/portrait-layers/batch1-draft/preview.png` (each layer plus
5-layer composite; forehead gap is expected — bangs/horns/ears are later
layers).

## Known defects / occlusion questions for GPT

1. head: bangs strands removed by colour mask leave holes in forehead/cheek;
   face hidden under bangs needs repaint before hair sway exposes it.
2. hair-side-right: includes part of ear-right and an eye fragment at the
   inner edge; ear separation needs a cleaner boundary decision.
3. hair-back: right flowing mass still contains a sleeve fragment; centre
   dark fall borders the dress and needs manual edge cleanup; left flowing
   mass below y~340 was excluded (wing overlap) — confirm ownership.
4. Hair highlights (near-white) can drop out of the colour mask, leaving
   pinholes; final pass needs hole filling against the silhouette.
5. No hidden-region repaint yet (hair behind face/shoulders, face under
   bangs). Do not promote to `assets/portrait-layers/` until repaint and
   composite review at idle/tap/win poses.

## Validation

- PR #41 branch head b93882b: `npm test` exit 0, 144/144 (root-transparent
  validator + corrected audit fixture verified).
- Workbench `tools/portrait-layer-workbench.html` supports per-bone PNG
  export and ZIP export of drawn layers at 1254x1254 (layerCanvas +
  destination-in mask); extraction here was scripted for reproducibility.
- Each draft PNG verified 1254x1254 RGBA with transparent surround and
  distinct alpha silhouettes (no duplicated master image).

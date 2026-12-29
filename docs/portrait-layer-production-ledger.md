# 35-Layer Production Ledger

This ledger is a tracking aid, not evidence that artwork exists. All rows begin unstarted until an actual PNG is committed and reviewed.

## Status definitions

- **Not started** — no production work claimed.
- **Extracting** — artist is separating visible pixels from the approved master.
- **Hidden fill** — concealed continuations are being painted.
- **Pivot measurement** — pivot is measured in full-canvas coordinates and checked in the editor.
- **Review** — PNG and neutral composite are available for inspection.
- **Accepted** — all technical and visual gates pass.

## Required record per layer

Record status, pivot (X/Y), assigned artist, PNG path, and review evidence. A row cannot be marked accepted solely because a file exists or a manifest entry validates.

| # | Bone | Status | Pivot X/Y | Artist | PNG path | Review evidence |
|---:|---|---|---|---|---|---|
| 1 | `root` | Not started | Not measured | Not assigned | — | — |
| 2 | `pelvis` | Not started | Not measured | Not assigned | — | — |
| 3 | `spine` | Not started | Not measured | Not assigned | — | — |
| 4 | `chest` | Not started | Not measured | Not assigned | — | — |
| 5 | `neck` | Not started | Not measured | Not assigned | — | — |
| 6 | `head` | Not started | Not measured | Not assigned | — | — |
| 7 | `ear-left` | Not started | Not measured | Not assigned | — | — |
| 8 | `ear-right` | Not started | Not measured | Not assigned | — | — |
| 9 | `horn-left` | Not started | Not measured | Not assigned | — | — |
| 10 | `horn-right` | Not started | Not measured | Not assigned | — | — |
| 11 | `hair-back` | Not started | Not measured | Not assigned | — | — |
| 12 | `hair-side-left` | Not started | Not measured | Not assigned | — | — |
| 13 | `hair-side-right` | Not started | Not measured | Not assigned | — | — |
| 14 | `hair-bang-left` | Not started | Not measured | Not assigned | — | — |
| 15 | `hair-bang-right` | Not started | Not measured | Not assigned | — | — |
| 16 | `arm-left` | Not started | Not measured | Not assigned | — | — |
| 17 | `forearm-left` | Not started | Not measured | Not assigned | — | — |
| 18 | `hand-left` | Not started | Not measured | Not assigned | — | — |
| 19 | `arm-right` | Not started | Not measured | Not assigned | — | — |
| 20 | `forearm-right` | Not started | Not measured | Not assigned | — | — |
| 21 | `hand-right` | Not started | Not measured | Not assigned | — | — |
| 22 | `leg-left` | Not started | Not measured | Not assigned | — | — |
| 23 | `shin-left` | Not started | Not measured | Not assigned | — | — |
| 24 | `foot-left` | Not started | Not measured | Not assigned | — | — |
| 25 | `leg-right` | Not started | Not measured | Not assigned | — | — |
| 26 | `shin-right` | Not started | Not measured | Not assigned | — | — |
| 27 | `foot-right` | Not started | Not measured | Not assigned | — | — |
| 28 | `tail-base` | Not started | Not measured | Not assigned | — | — |
| 29 | `tail-mid` | Not started | Not measured | Not assigned | — | — |
| 30 | `tail-tip` | Not started | Not measured | Not assigned | — | — |
| 31 | `wing-left` | Not started | Not measured | Not assigned | — | — |
| 32 | `wing-right` | Not started | Not measured | Not assigned | — | — |
| 33 | `skirt-left` | Not started | Not measured | Not assigned | — | — |
| 34 | `skirt-right` | Not started | Not measured | Not assigned | — | — |
| 35 | `companion` | Not started | Not measured | Not assigned | — | — |

## Global acceptance gates

- [ ] All 35 PNGs are real, independently separated RGBA images at 1254 × 1254.
- [ ] Root is a transparent anchor and not a duplicated character image.
- [ ] Every layer has a measured full-canvas pivot and unique, visually justified zIndex.
- [ ] Hidden joint continuations are reviewed at 100% and across supported poses.
- [ ] Neutral composite matches the approved master without seams, halos or double edges.
- [ ] Solo/toggle test confirms intended ownership for every layer.
- [ ] `npm run validate:portrait` passes against the production manifest.
- [ ] Full `npm test` passes.
- [ ] Runtime remains on the approved master until all gates pass.

## Blockers that require visual review

- Screen-left ear shape where concealed by hair.
- Rear thigh and lower-leg anatomy not visible in the master.
- Tail path and depth where it crosses/vanishes behind the costume.
- Wing roots and any wing/tail/skirt intersections.
- Rear-hair and skirt boundaries where the source does not reveal the hidden contour.

Do not invent concealed design. Mark uncertain geometry blocked and request art-direction review.

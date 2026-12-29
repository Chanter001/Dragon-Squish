# 73523 generator portability + hash spec + pose delta

- `make_candidates_94628.py`: removed `Path.home()/workspace/goals/...` hardcoding.
  Defaults are script-relative (`candidate dir`, parent = tail dir,
  `../batch7-draft`); CLI: `--candidate-dir --tail-dir --batch7-dir
  --source-commit` (default `unknown`, never guessed).
- Batch7 layers load from `.png` if present, else decode committed
  `.png.b64` (clean-checkout layout).
- Manifest records generator SHA-256, full argv, cwd, generated_at,
  source_commit, and SHA-256 of all 49 actually-read inputs (6 canonical,
  batch7 PNG/b64 layers + batch7-meta, tail layers + tail-meta,
  texture_repair.py). Canonical six hashes compared before/after; any
  change asserts/fails.
- Hash spec: every output records BOTH `sha256_decoded_image_bytes`
  (raw JPG/PNG) and `sha256_b64_text_file_bytes` (.b64 text file).
  73520 evidence-index used b64-text hashes, old 94628 manifest used
  decoded hashes — that was the discrepancy. Example
  07-joint1: decoded f904a22b…, b64-text 78d7c357….
- Pose delta: `pose-delta-73523.md` + manifest
  `pose_delta_current_vs_candidate` for neutral/alternating/large/
  Pose09/Pose10 x J1-C/J1-D/J2-D/J2-E: enclosed-hole px/components,
  boundary perimeter, alpha px, before/after/delta. All deltas 0
  (candidates change RGB only, alpha untouched). Enclosed holes only;
  natural transparent gaps are not holes. This does NOT prove visual
  fusion; J1/J2 remain unapproved/blocked, fabric/hem unresolved,
  root/tip pivot blocked, mid tested-only.
- Clean-layout run (only committed .b64 inputs, repo-relative dirs):
  `python3 make_candidates_94628.py --source-commit 294982c850fb57827718b31c58d68396d8e056a7`
  exit 0, sheets byte-identical decoded hashes, canonical unchanged OK.

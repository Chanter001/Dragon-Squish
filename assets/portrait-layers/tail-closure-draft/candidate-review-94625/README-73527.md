# 73527 input-source classification (consumed vs optional missing fallbacks)

Baseline head `2def7ae1c6b24ad07f35a1a0bb9873e949d1602f` (PR #43, Draft).
Scope: only `candidate-review-94625/` generator / manifest / this report.
No new Joint1/Joint2 variants, no candidate approved (J1/J2 remain blocked),
no canonical/pivot/formal-asset/production-manifest/runtime/reward/save/
gameplay change, no merge/deploy/main change. Historical runs 73522/73524/
73525 are retained unmodified.

## What was wrong

The 73525 manifest `input_sha256` mixed 43 real consumed-input SHA-256
values with 3 `"unknown"` entries: `batch7-draft/tail-{base,mid,tip}.png`.
Those optional PNGs do not exist in a clean checkout; the generator
actually decoded the committed `batch7-draft/tail-*.png.b64` files.

## Fix (`make_candidates.py`, SHA-256 `2495dcfc07bc4875f7824653dab964ebadc7696f81fb54c4faeb556985cf6b02`)

- `consumed_inputs`: only files actually read and used in generation,
  each with a real SHA-256 — all consumed `.png.b64` layers (batch7 +
  tail + both occlusion backfills), `batch7-meta.json`, `tail-meta.json`,
  `texture_repair.py`, and the generator script itself (44 entries).
  A missing required input now fails closed instead of recording
  `"unknown"`.
- `optional_missing_fallbacks`: attempted-but-absent optional files,
  each `{attempted_path, status: "missing", fallback_path,
  fallback_sha256}` naming the actual fallback file used (3 entries:
  batch7 `tail-base/mid/tip.png` → same-name `.png.b64`). An absent
  `.png.b64` with a present `.png` is recorded the same way; neither
  present fails closed.
- Legacy `input_sha256` is gone from new manifests; no `"unknown"` in
  either record.
- Schema validation (`validate_input_schema`) runs before the manifest
  is written and fails closed on: non-SHA-256 consumed values, a
  missing file also listed as consumed, a fallback not in
  `consumed_inputs`, or a fallback hash mismatch. It is also runnable
  standalone: `python3 make_candidates.py --validate-manifest <path>`.
- Retained from 73525: environment fingerprint (Python/Pillow/NumPy/
  SciPy/OS/font SHA-256), dual decoded-JPEG + `.b64`-text output hashes,
  and canonical fail-closed hashing of the six canonical files
  (`tail-base/mid/tip.png.b64`, `occlusion-backfill-tailbase/static.png.b64`,
  `tail-meta.json`) before output creation and after generation.

## Clean-layout rerun (raw stdout/stderr)

Method, stated plainly: an isolated clean layout containing only
committed-type inputs (`.png.b64` + metadata + scripts, zero `.png`
files), assembled locally; every input was SHA-256-verified against the
73525 manifest (43/43) and git-blob-verified against head `2def7ae`
(44/44 batch7+tail files). This is the same clean-layout method as
73525, not a claim of a fresh `git clone`.

Command (cwd = `.../tail-closure-draft/candidate-review-94625` in the
clean layout):

```
$ /usr/bin/python3 make_candidates.py --run-id 73527 --source-commit 2def7ae1c6b24ad07f35a1a0bb9873e949d1602f --historical-baseline bbc56468f6d0ba905b2ef54cd49b1a18023b29db
```

stdout (exit 0):

```
01-backfill-components-static.jpg (1080, 1864) 339256 da2587d2450d 01-backfill-components-static.jpg.b64 452344 67ea94368b77
01-backfill-components-tailbase.jpg (1080, 4384) 722736 112bfdc26fbb 01-backfill-components-tailbase.jpg.b64 963648 92910bbad60f
02-transform-hypotheses.jpg (2090, 2160) 1040075 72d43428c159 02-transform-hypotheses.jpg.b64 1386768 0ef8c8632e5c
03-joint1-candidates.jpg (1900, 1210) 618263 3d5b8376aedb 03-joint1-candidates.jpg.b64 824352 a971ad3087e1
03-joint2-candidates.jpg (1900, 1590) 768738 e722cbdbe847 03-joint2-candidates.jpg.b64 1024984 72e64c3200ee
input schema validation: PASS consumed_inputs=44 optional_missing_fallbacks=3 unknown=0
manifest written: /tmp/73527-run/assets/portrait-layers/tail-closure-draft/candidate-review-94625/runs/73527/candidate-manifest-73527.json
canonical unchanged: True
```

stderr: empty.

Independent checks on `runs/73527/candidate-manifest-73527.json`:
consumed = 44, all 64-hex; fallbacks = 3 as above; no `input_sha256`
key; canonical before == after == 73525 canonical hashes
(`canonical_unchanged: true`); environment fingerprint identical to
73525; all five regenerated sheets' dual hashes identical to
`runs/73525` — so the sheets are **not recommitted** (no new candidate
images); only the manifest is added under `runs/73527/`, and its
`output_sha256` refers to those identical sheet bytes.

## Schema-validation controls

New manifest (exit 0, stdout):

```
$ /usr/bin/python3 make_candidates.py --validate-manifest runs/73527/candidate-manifest-73527.json
input schema validation: PASS consumed_inputs=44 optional_missing_fallbacks=3 unknown=0
```

Old 73525 manifest (exit 1, stderr; historical record left as-is):

```
FAIL: input schema: legacy input_sha256 present with non-SHA-256 entries: ['/tmp/73525-clean/assets/portrait-layers/batch7-draft/tail-base.png', '/tmp/73525-clean/assets/portrait-layers/batch7-draft/tail-mid.png', '/tmp/73525-clean/assets/portrait-layers/batch7-draft/tail-tip.png']
```

Canonical negative control (temp copy, `tail-mid.png.b64` removed;
exit 1, stdout empty, stderr below, no `runs/73527-neg` output created):

```
FAIL: required canonical file missing: /tmp/73527-neg/assets/portrait-layers/tail-closure-draft/tail-mid.png.b64
```

## Still blocked / not approved

J1/J2 candidates remain unapproved; fabric/hem ownership unresolved;
root/tip pivot blocked, mid tested-only. This is a provenance-schema
fix only.

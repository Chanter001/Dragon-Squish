# 73524 fail-closed + dual hash

- `canonical_hashes()` fail-closed: six canonical files must exist/readable before and after; missing/unreadable exits non-zero; no unknown==unknown.
- `save_b64()` records decoded JPEG sha256+bytes and .b64 text sha256+bytes with hash scopes.
- Manifest environment: Python/Pillow/NumPy/SciPy versions, font path+sha256 or fallback.
- Run: `python3 make_candidates.py --run-id 73524 --source-commit unknown --historical-baseline bbc56468f6d0ba905b2ef54cd49b1a18023b29db` exit 0, canonical unchanged True, 5 sheets.
- Independent check: all dual hashes match, b64 decodes to JPEG.
- Negative control (temp copy, tail-mid.png.b64 removed): exit 1 `FAIL: required canonical file missing`. Repo canonical untouched.
- No J1/J2 variants, no candidate approved. Draft only.

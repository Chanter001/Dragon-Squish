# Batch 1 layer extraction notes (draft, acceptance-fix pass)

Real independent transparent layers from the approved 1254x1254 master at
original coordinates. Not production layers, not 35 layers, not wired into
any manifest or reward system. Pivots below are candidates only, unreviewed.

## Recovery (single path)

Binary PNGs cannot be pushed through the GitHub connector (UTF-8 snapshot
limit), so exact bytes are committed as `.png.b64`. Restore + verify:

```bash
python3 assets/portrait-layers/batch1-draft/materialize-batch1.py
```

`extract-batch1.py` is also reproducible: it reads the committed master
`assets/银白龙姬与云灵伙伴(2).png`, creates its output/preview directories,
and regenerates the five layers (Pillow + numpy).

| Layer | Size | Bytes | Visible px | Alpha bbox | SHA-256 |
|---|---|---:|---:|---|---|
| head.png | 1254x1254 RGBA | 28597 | 11935 | [520, 116, 661, 225] | `8652a3494bdf47972b518bcd44785670447baeec5437299e6042f40a32179a5b` |
| hair-back.png | 1254x1254 RGBA | 85628 | 25590 | [399, 51, 822, 445] | `58faefb03d6984deb344c5bec368d3aed07b9e4b6215e953efa7ce033217292e` |
| hair-side-left.png | 1254x1254 RGBA | 24662 | 5046 | [501, 86, 552, 304] | `802cdcd67d5182de015fcde1efd7cf851d9819e93a3a9616e42515229483ae68` |
| hair-side-right.png | 1254x1254 RGBA | 29579 | 7078 | [625, 100, 731, 298] | `c525163accb43ef002da585f996d728603fb1df9a36ce91ed7eec0a0ef7cef6a` |
| companion.png | 1254x1254 RGBA | 23224 | 6191 | [863, 129, 955, 215] | `c0dedf6be1815a3ffd8e8b3dbd0a385b8c3891ffb49cad73e410e7fe9afe6158` |

## Fix-pass changes vs first pass

- head: face polygon completed; fringe-hidden forehead/cheeks diffusion-
  repainted from skin tones, no transparent holes; eyes/mouth kept verbatim.
- hair-side-right: eye fragment and ear-right excluded by explicit guards;
  rose ornament retained.
- hair-back: sleeve fragment removed (polygon cut above sleeve); centre
  fall edge cleaned; left-lower mass rechecked — it is wing membrane, not
  hair, so it stays excluded.
- side locks: enclosed near-white highlight pinholes filled.
- companion: unchanged, byte-identical SHA-256 to first pass.

## Still unresolved (not claimed done)

- Head repaint is smooth skin-tone fill; brows under fringe are not
  reconstructed and hairline edge needs artist review in the workbench.
- Hair-back does not yet extend to calf level; lower flowing hair vs wing
  ownership below y~445 needs GPT/artist decision.
- Side-lock roots under fringe/horns are approximate; pivot candidates
  (head 585,230; hair-back 585,95; side-left 520,100; side-right 650,105;
  companion 909,172) are unreviewed estimates.
- No hidden-region repaint behind shoulders; do not promote to production.

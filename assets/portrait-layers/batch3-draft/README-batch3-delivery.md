# Batch 3 draft extraction (not production)

1254x1254 RGBA original coordinates. Pivots unreviewed candidates. Not in manifest/runtime/rewards.

| Layer | Bytes | Visible px | Alpha bbox | SHA-256 | Pivot candidate |
|---|---:|---:|---|---|---|
| hand-left.png | 15699 | 2768 | [495, 252, 576, 326] | `1fa16890081dcf57c2ee74eec81c84ddb642cdd0570095a474f9ce7660038626` | [515, 300] unreviewed |
| forearm-left.png | 19068 | 4249 | [472, 307, 536, 406] | `f9193945a97a93f7cfdd59f2174d40e10f0d8ca9882be08a08932b36e14aae6a` | [505, 330] unreviewed |
| arm-left.png | 11113 | 1615 | [472, 360, 522, 439] | `1c9c92bb5a9482e01f9459aed0dd53b6742d38d76814ea14b6a49e62b84ab17d` | [500, 395] unreviewed |
| chest.png | 45059 | 16367 | [528, 245, 672, 399] | `2097fbe970483aef071a589734fdb228e58bd2618cad5d6a86a1d8b9a3dc494f` | [590, 300] unreviewed |
| neck.png | 11706 | 1664 | [582, 207, 650, 255] | `fb870d10736db19c8d9824580319fd793056196fdffad588eabc81fc35e27128` | [618, 235] unreviewed |

## Ownership / unresolved
- neck: skin + choker collar; chin/hair excluded via Batch1 head/hair masks. Hidden back of neck not repainted.
- chest: bodice + side skin cutout + pendant; waist boundary vs spine (y~390-399) unresolved, GPT to confirm.
- arm-left: upper arm mostly hidden behind hair/chest/forearm; only elbow-back visible segment extracted. Hidden upper arm NOT repainted - blocker.
- forearm-left: vertical forearm + bracelet/cuff; sleeve drape below elbow belongs to forearm per approved rule, boundary vs wing/dress unresolved.
- hand-left: fist/fingers at chest; finger occlusion vs hair strands approximate.
- Hair/head pixels subtracted using Batch1 masks; root junctions approximate polygons.

Restore: `python3 assets/portrait-layers/batch3-draft/materialize-batch3.py`

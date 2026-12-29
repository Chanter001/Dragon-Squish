# 94628 来源纠正 + 新候选（candidate-only，Draft）

## 来源基线（纠正）
- 历史 94625 候选（01/02/03 图、candidate-manifest.json、README-决策报告-94625.md）
  来自 post-split `bbc5646`，**只是历史研究资料**，不是当前 canonical；
  其中 H2–H5 黑洞保留为失败证据。
- 当前 canonical 六文件已恢复到 `a6393fc`（94626，head 3386374），
  SHA 见 README-94626-restore.md。
- 94627（04/05/06 图）与本轮 94628（07/08 图）均从恢复后 canonical
  `.png.b64` 解码重新生成，可复现；旧候选保留对照、未覆盖。
- 每输出 SHA/来源/脚本/时间见 candidate-manifest-94628.json；
  运行前后六 canonical SHA-256 一致（实跑 OK）。

## 新候选（inferred，未选定，非大羽化/镜像）
- J1-C 窄带(24px)逐 bin 色调传递，alpha 不动：阶梯仍 12.9，未改善。
- J1-D 切向纹理延续 s-18：阶梯 13.4，更差，保留为失败候选。
- J2-D 逐 bin 色度匹配 / J2-E 切向 s+18：joint1 指标不变，
  joint2 视觉见 07 图，未宣称通过。
结论：无可靠纹理来源能消除接缝，joint1/2 继续 **blocked**，
不强行推荐。root/tip pivot blocked，mid tested-only。

## 布料/遮挡
S1 不分配 forearm/skirt，归属 unresolved；只做遮挡顺序诊断，
不补绘裙摆/尾巴。Pose10 全身错位只记录。
全身封闭空洞 px（current，含角色内天然空隙，非新增黑洞判定）：
neutral 17575 / alternating 7758 / large 12588 / Pose09 4267 / Pose10 21299。
候选 alpha 未改（仅 RGB），不新增轮廓断裂。

## 验证
19 姿势/负控本轮未重跑（canonical 未变，94627 结果仍适用：
19/19 PASS、双负控 detected；连通≠视觉通过）。

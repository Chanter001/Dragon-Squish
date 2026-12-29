# 94627 Joint 候选研究（canonical 基线，候选-only）

基线 PR #43 Draft head `33863748dc6504f5a946a9430f9ca4247fb8b371`。
六个 canonical 文件已恢复到 `a6393fc` 版本；本轮只在
`candidate-review-94625/` 新增候选，未改 canonical 图层/meta/pivot，
未碰 main/合并/部署/manifest/runtime/rewards/master。
候选层从 canonical `.png.b64` 解码生成（非本地拆分版 PNG）。
全部候选为 inferred（source-derived 克隆/色调/羽化），非 source-authentic。
**不选定最终方案**，等 GPT 独立复核。连通 PASS ≠ 视觉融合 PASS。
pivot：root (905,600) blocked / mid (968,855) tested-only / tip (630,1028) blocked。

## 证据文件
- `04-joint1-candidates-94627.jpg.b64` / `04-joint2-candidates-94627.jpg.b64`：
  原尺寸 380px 特写，每候选棋盘+暗底两行，列 neutral/alternating/large/Pose09/Pose10。
- `05-fullbody-candidates-94627.jpg.b64`：现状+各候选单独应用的全身对照（未组合）。
- `06-large-skirt-gap-diagnostic.jpg.b64`：large 左裙缺口诊断。
- `cand94627-*.png.b64`：10 个候选层（1254×1254），SHA/尺寸/alpha 见
  `candidate-manifest-94627.json`。
- `make_joint_candidates_94627.py`：可复现，输出限制在本目录，
  运行前后断言六个 canonical SHA-256 不变（实跑 OK）。

## Joint1（现状阶梯 12.9，重叠 5,909px）
- **J1-A 色调匹配+70px 羽化**：阶梯仍 12.9，重叠 5,483px。斜 seam 变柔，
  但阶梯源于 s260 后 mid 自身 master 色调梯度，指标不改善；
  风险：偏离 master 梯度、neutral 与原画差异。
- **J1-B 克隆延续+50px 羽化**：阶梯降至 8.1，重叠 5,738px，seam 最弱；
  风险：克隆鳞行错位/重复、带区偏亮涂抹感、neutral 差异最大。

## Joint2（推断段亮度 184.9 vs 可见尾尖 192.7，重叠 12,106px）
- **J2-A 亮度匹配**：184.9→191.2，接近尾尖；风险洗白明暗层次，kink/重复未解。
- **J2-B 去镜像重克隆**：亮度 184.3，重复感打散；风险新接缝、鳞向不一致。
- **J2-C kink 羽化**：重叠→11,576px，kink 边变柔；风险 halo/重影，方向不连续仍在。
- 三者可组合，组合未预览，需人工选定后再做。

## large 左裙缺口根因（与尾巴关节无关）
large 姿势（skirt-left -12° 诊断角）下，posed 轮廓内封闭透明空洞仅
325px（bbox [365,696,382,732]，neutral 归属全为 skirt-left）。
可见大缺口主要是轮廓边缘的腾空凹口：skirt-left 旋转移开、
static backfill 不跟随、tail-tip 同时弯走，三者 transform/所有权不一致，
不是 joint1/joint2 接缝问题。修复需先定 fabric/hem 骨骼归属（仍 unresolved），
本轮不猜、不改。

## Pose10
全身非尾巴骨骼错位（头/臂/翼/腿组合角）只记录，未为它改尾巴素材或 pivot。

## 验证（实跑原始结果）
- `make_joint_candidates_94627.py --layers ../../batch7-draft` exit 0，
  canonical SHA-256 unchanged: OK。
- canonical 解码到临时目录后跑 `tail_harness.py`：19/19 姿势
  components=1、largest_ratio=1.0、双关节 local gap=0 PASS；
  双负控均 detected PASS（joint1 gap=159.6 comp=2；joint2 comp=3）。
  这是连通性证据，不是视觉验收。

## 剩余 blocker
joint1 矩形硬切/seam、joint2 角形重叠/镜像重复/halo、fabric/hem 归属
unresolved、root/tip pivot blocked、mid tested-only、隐藏段 inferred 待美术批准。

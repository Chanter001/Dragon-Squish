# 94625 A 部分：尾巴候选方案决策报告（纯预览，未改正式草稿）

基线：PR #43 Draft，分支 `experiment/muse-batch1-layer-extraction`，
head `bbc56468f6d0ba905b2ef54cd49b1a18023b29db`（ownership split 之后，未回退）。
本目录全部为候选预览：**未改** tail-base/mid/tip 正式草稿图层、tail-meta.json、
pivot（base 905,600 blocked / mid 968,855 tested / tip 630,1028 blocked，均未 reviewed），
未碰 main / 合并 / 部署 / manifest / runtime / rewards / master。
二进制图以 `.jpg.b64` 提交（连接器只支持 UTF-8），`make_candidates.py` 可复现全部图与
`candidate-manifest.json`。所有候选纹理/几何均为 **inferred（source-derived）**，
不是 source-authentic 原画。

姿势列统一为 neutral / alternating / large / Pose09 / Pose10。尾巴角取 tail_harness
原角；transform 假设图额外加了诊断用 forearm/skirt 角（alternating forearm+30、
skirtR-10/L+10；large forearm-25、skirtR+12/L-12；Pose09 forearm+35、skirtR-8/L+8），
Pose10 用 harness 全身原角。诊断角是假设，不是生产姿势定义。

## 1) backfill 两层连通域（01-*.jpg.b64）

每域三视图：原图上下文（红框）| 透明棋盘隔离 | ownership（本域彩色/他域灰），
标注 ID / 像素 / bbox；候选解释**不选骨骼**。ID 按像素降序为本表新 ID。
注意：S2/S4/S5 在 neutral 合成里被上层 skirt 遮住，上下文红框内多为遮挡层，
隔离视图才是本域像素。

static 池（20,141px，6 域，exact master px）：

| ID | 像素 | bbox | 候选解释（未选） | 相邻层边界 px（前三） |
|---|---|---|---|---|
| S1 | 16,617 | [795,557,903,845] | 布料垂坠，已证非尾巴；袖子/荷叶边（forearm-right）或裙身垂片（skirt-right） | skirt-right 293 / tail-base 264 / wing-right 94 |
| S2 | 2,199 | [304,996,381,1051] | 裙摆下缘块；skirt-left 裙摆或尾尖上方布料/阴影 | tail-tip 91 / skirt-left 69 |
| S3 | 561 | [935,1039,981,1057] | 裙拖上缘条；skirt-right 裙拖或 tail-mid 下缘邻接布料 | skirt-right 51 / tail-mid 29 |
| S4 | 351 | [326,985,374,995] | 蕾丝条；skirt-left 蕾丝或尾尖背缘邻接 | tail-tip 119 / skirt-left 5 |
| S5 | 222 | [326,928,361,939] | 蕾丝/裙摆碎片；skirt-left 或尾尖邻接 | tail-tip 54 / skirt-left 42 |
| S6 | 191 | [309,1079,336,1101] | 深色裙摆碎片；skirt-left 裙摆阴影或尾鳍阴影 | tail-tip 22 |

tailbase 池（12px，7 域）：T1 3px [917,579,920,580]、T2 3px [885,941,887,944]、
T3 2px [1028,752,1029,754]、T4–T7 各 1px（见 manifest）。
候选解释均为抗锯齿残留（可删）或相邻段边缘，未选；隔离视图加了红圈标记便于定位。

## 2) 五种 transform 假设（02-transform-hypotheses.jpg.b64）

| 假设 | 定义 | 优点 | 缺点/风险 |
|---|---|---|---|
| H1 布料静态（现状） | 全部 static 池不动，碎点跟 tail-base | neutral 与 master 一致；无猜测 | forearm/skirt 动时布料不跟随，相对滑动/露边；S1 直切边在裙/袖移开时暴露 |
| H2 跟 sleeve/forearm | S1 跟 forearm-right，其余 static | S1 褶皱与袖子连续的解释下跟随最自然 | forearm pivot 远（730,350），30° 诊断角下 S1 完全离开原位（腾空 16,617px），若归属错会大面积错位；裙摆碎片仍静态 |
| H3 跟 skirt | S1/S3 跟 skirt-right，S2/S4/S5/S6 跟 skirt-left | 位移幅度小（腾空约 10.8k–14.4k px），与裙身一体感好 | S1 若实为袖子，抬手时布料被裙子拖住；左右裙分工是假设 |
| H4 尾尖跟 tail-tip | S2/S4/S5/S6 跟 tail-tip，S1/S3 static | 左侧碎片随尾尖走，alternating/large 左裙摆碎片感减轻 | 碎片若实为裙摆，会被尾巴拖出裙外；S1 问题未解决 |
| H5 混合拆独立对象 | 每域独立对象：S1=forearm、S3=skirt-R、左裙摆=skirt-L、碎点独立 static | 每域可单独定骨骼/删除，后续调整粒度最细；预览组合效果最完整 | 对象数增加，manifest/z-order 需逐域定义；预览里的具体分配仍是假设，未证明 |

腾空像素 = 原 static 池位置被腾空的像素数，只表示偏离原位幅度，不是好坏判据
（详见 manifest）。neutral 列五种假设完全相同（无旋转），差异只在运动姿势。

## 3) Joint1 候选（03-joint1-candidates.jpg.b64，现状 + 2 种）

指标：neutral 合成沿中心线 s 的亮度剖面（10px 分箱，|u|<0.7），最大相邻阶梯；
neutral joint1 重叠像素。现状阶梯 12.9（s260→270），重叠 5,909px。

- **J1-A 色调匹配 + 70px 羽化（inferred）**：mid 重叠带按 s 分箱向 base 源色调匹配
  （舌端 s>~260 以缓梯度外推），base 羽化 35→70px。重叠 5,483px。
  视觉：斜向 seam 在 alternating/large 下变柔，但亮度阶梯指标未改善（13.0）——
  阶梯主要来自 s260 之后 mid 自身的 master 色调梯度，不是舌边本身。
  风险：改动 mid 原画色调，偏离 master 梯度；收益主要是边缘柔和。
- **J1-B 克隆延续 + 50px 羽化（inferred）**：mid 带（s195–345）克隆 s-110 源鳞片
  （u 收缩 0.8、边缘衰减、色调 ×0.92，85% 混合）。阶梯降至 8.1，重叠 5,738px。
  视觉：seam 阶梯最弱，但克隆带偏亮、鳞片行与原行不完全对齐，边缘有轻微涂抹感。
  风险：鳞片重复/错位、洗白；neutral 与 master 差异最大。

## 4) Joint2 候选（03-joint2-candidates.jpg.b64，现状 + 3 种）

指标：推断段（mid+tip inferred 51,356px）平均亮度 vs 可见尾尖 clean 187.6；
neutral joint2 重叠像素。现状推断段亮度 184.9，重叠 12,106px。

- **J2-A 亮度色调匹配（inferred）**：推断段 s≥480 增益向可见尾尖均色（70% 强度）。
  亮度 184.9→188.0，接近尾尖 187.6。视觉：隐藏段不再明显偏暗，鳞片不变。
  风险：整体提亮可能洗掉 master 的明暗层次；kink/镜像重复未解决。
- **J2-B 去镜像重克隆（inferred）**：换 fold 区间 [300,470] + u 镜像 + 相位 37，
  45% 混合。亮度 184.3。视觉：镜像重复感减弱，但克隆来源变化处有轻微纹理不连续。
  风险：新接缝、鳞向不一致；重复只是被打散，未消除。
- **J2-C kink 羽化软化（inferred 几何）**：joint2 两侧舌羽化 35→70px。
  重叠 12,106→11,576px。视觉：alternating 的角度 kink 边缘变柔，方向不连续仍在
  （pivot/中心线未改）。风险：内弯光晕/重影鳞片加重；治标不治本。

三者可组合（如 A+C），但组合效果未在本轮预览，需人工选定后再做组合候选。

## 5) 待人工/GPT 决定

1. S1 布料归属：forearm-right（H2/H5）还是 skirt-right（H3）？这是最大单项（16,617px）。
2. 左侧裙摆/蕾丝碎片（S2/S4/S5/S6）跟 skirt-left、tail-tip，还是拆独立对象（H5）？
3. S3 裙拖条跟 skirt-right 还是保持 static？T1–T7 碎点删除还是保留跟随？
4. Joint1 选 J1-A（柔边、指标不升）/ J1-B（阶梯最弱、克隆感强）/ 保持现状等美术重绘？
5. Joint2 选 J2-A / J2-B / J2-C 或组合？隐藏段 inferred 纹理与缺失背棘是否接受？
6. pivot 仍 blocked/tested/blocked，未 reviewed；本轮未动，是否另开 pivot 审查？

## 验证

- `make_candidates.py` 运行成功（exit 0），生成 5 张图 + manifest；
  运行前后正式图层/meta 的 SHA-256 校验全部 OK（未被修改）。
- 候选 neutral 重叠像素均 >0（joint1 ≥5,483，joint2 ≥11,576），无断裂引入。
- 本轮未跑 npm test（未改代码/runtime）；如 GPT 要求可补跑。

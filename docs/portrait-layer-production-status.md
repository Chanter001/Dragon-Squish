# 35层素材制作状态表与验收流程

批准日期：2026-12-29（GPT确认）。状态：**素材未制作**，无35张PNG、无生产manifest，不得声称完成。

## 已批准规则（唯一口径）

- 左右按**画面方向**定义：`*-left` = 画面左，`*-right` = 画面右（非角色自身左右）。
- 主图：`assets/银白龙姬与云灵伙伴(2).png`，1254×1254。
- 垂袖归 `forearm-left/right`；玫瑰发饰归 `hair-side-right`；腰链归 `pelvis`；腿环归 `leg-right`。
- 旧版粉发/1024×1536 规格已废弃，不得作为制作依据；现行规格见 `docs/CHARACTER_ART_SPEC.md`、`docs/portrait-layer-export-spec.md`、`assets/portrait-layers/ARTWORK_SPEC.md`，三者与本表一致。

## 导出目录与manifest模板

- 导出目录：`assets/portrait-layers/<bone>.png`（35张，1254×1254，统一原点，禁紧裁切，禁整图冒充）。
- 模板：`docs/portrait-layers-manifest.template.json`（占位模板，pivot/zIndex 为 null，**不是**生产manifest，校验器不会读取它）。
- 生产manifest：素材齐备并实测 pivot/zIndex 后才生成 `assets/portrait-layers.json`。

## 35骨骼状态表

|#|bone|父骨骼|素材归属|遮挡/补绘|PNG状态|pivot|zIndex|
|---:|---|---|---|---|---|---|---|
|1|`root`|—|全角色锚点（可全透明）|无；不得放整图|未制作|待实测|待定序|
|2|`pelvis`|root|腰胯/裙腰基础+腰链|腰腹与大腿根遮挡补绘|未制作|待实测|待定序|
|3|`spine`|pelvis|下躯干/腰腹|上下延入 pelvis/chest|未制作|待实测|待定序|
|4|`chest`|spine|上躯干/肩基/领口|颈与双上臂下补绘|未制作|待实测|待定序|
|5|`neck`|chest|脖颈+颈饰|头/胸下延伸|未制作|待实测|待定序|
|6|`head`|neck|脸与头基|额头刘海下补全|未制作|待实测|待定序|
|7|`ear-left`|head|画面左尖耳|主图几乎被发盖住，待GPT补绘整耳|未制作|待实测|待定序|
|8|`ear-right`|head|画面右尖耳+耳坠|根部发下延伸|未制作|待实测|待定序|
|9|`horn-left`|head|画面左白弯角|根部发际下延伸|未制作|待实测|待定序|
|10|`horn-right`|head|画面右白弯角|根部发际下延伸，与玫瑰发饰分离|未制作|待实测|待定序|
|11|`hair-back`|head|后发大团至小腿|与裙摆同色边界待定，后脑/颈后补全|未制作|待实测|待定序|
|12|`hair-side-left`|head|画面左侧发束|根部/肩后延伸|未制作|待实测|待定序|
|13|`hair-side-right`|head|画面右侧发束+玫瑰发饰|根部/肩后延伸|未制作|待实测|待定序|
|14|`hair-bang-left`|head|左刘海片|额上延伸，中缝无隙|未制作|待实测|待定序|
|15|`hair-bang-right`|head|右刘海片|额上延伸，中缝无隙|未制作|待实测|待定序|
|16|`arm-left`|chest|画面左上臂（屈肘）|肩/肘铰链延伸|未制作|待实测|待定序|
|17|`forearm-left`|arm-left|画面左前臂+垂袖+臂环|袖与翼/裙重叠补绘|未制作|待实测|待定序|
|18|`hand-left`|forearm-left|画面左手|腕部袖下延伸|未制作|待实测|待定序|
|19|`arm-right`|chest|画面右上臂（伸出）|肩/肘铰链延伸，不可镜像左臂|未制作|待实测|待定序|
|20|`forearm-right`|arm-right|画面右前臂+垂袖+臂环|袖与翼/裙重叠补绘|未制作|待实测|待定序|
|21|`hand-right`|forearm-right|画面右手（指向）|腕部袖下延伸|未制作|待实测|待定序|
|22|`leg-left`|pelvis|画面左大腿（后腿）|多被裙盖，待补绘|未制作|待实测|待定序|
|23|`shin-left`|leg-left|画面左小腿|膝/踝延伸|未制作|待实测|待定序|
|24|`foot-left`|shin-left|画面左脚+高跟鞋|踝部延伸|未制作|待实测|待定序|
|25|`leg-right`|pelvis|画面右大腿（前腿）+腿环|髋/膝延伸|未制作|待实测|待定序|
|26|`shin-right`|leg-right|画面右小腿|膝/踝延伸|未制作|待实测|待定序|
|27|`foot-right`|shin-right|画面右脚+高跟鞋|踝部延伸|未制作|待实测|待定序|
|28|`tail-base`|pelvis|尾根|裙下宽根补绘|未制作|待实测|待定序|
|29|`tail-mid`|tail-base|尾中段|被裙盖段补绘|未制作|待实测|待定序|
|30|`tail-tip`|tail-mid|尾尖|根部盖 mid|未制作|待实测|待定序|
|31|`wing-left`|chest|画面左翼|翼根发/袖下补绘|未制作|待实测|待定序|
|32|`wing-right`|chest|画面右翼|翼根发/袖下补绘|未制作|待实测|待定序|
|33|`skirt-left`|pelvis|左裙摆片|腰边/内缝延伸，玫瑰纹完整|未制作|待实测|待定序|
|34|`skirt-right`|pelvis|右裙摆片|腰边/内缝延伸|未制作|待实测|待定序|
|35|`companion`|root|蓝色云灵|独立轮廓|未制作|待实测|待定序|

## 待补绘清单（主图无法确认，不得编造，等GPT供图/确认）

1. `ear-left` 整耳（主图被头发盖住）。
2. `leg-left` 后腿大腿被裙遮挡段。
3. `tail-mid`/`tail-base` 被裙摆遮挡段的连续鳞纹。
4. `wing-left/right` 翼根被长发/垂袖遮挡段。
5. `hair-back` 与裙摆同色边界线。
6. 双垂袖与翼/裙重叠区的被盖轮廓。
7. `head` 额头被刘海遮挡段、`pelvis/spine/chest` 关节被盖段（铰链延伸，按主图邻近色补绘，GPT复核）。

## 自动验收流程（素材到位后依次执行）

1. `npm run validate:portrait` — 35文件存在、PNG结构、1254×1254、manifest骨骼/zIndex唯一/pivot/src basename一致。
2. `npm test` — 全测试通过。
3. 合成预览：z序合成与主图叠加对比，无缺块/双轮廓/串色。
4. 逐层开关：只消失对应部位。
5. 关节极端姿势100%检查：无洞、无拉伸伪影。
6. GPT视觉验收通过后才启用分层图；此前游戏继续显示主图 fallback。

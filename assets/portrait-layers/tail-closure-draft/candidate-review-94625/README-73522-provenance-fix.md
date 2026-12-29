# 73522 make_candidates 来源追踪修复
- 删除硬编码 baseline_head=bbc5646；新记录区分 source_commit（实际来源，未确认=unknown，不猜）与 historical_baseline（仅历史参考）。
- 记录实际读取的 batch7 PNG/meta、tail PNG/meta、texture_repair.py 共43个输入 SHA-256；generator SHA-256、执行命令、参数、输出 SHA-256。
- 生成前后比较六个 canonical 文件 hash，变化立即失败（exit 非0）。
- 每次运行独立 runs/<run-id>/candidate-manifest-<run-id>.json，不覆盖历史94625/94626记录；输出限制在 candidate-review 内。
- 实跑：python3 make_candidates.py --run-id 73522 --source-commit unknown --historical-baseline bbc56468f6d0ba905b2ef54cd49b1a18023b29db
  输出5张sheet，canonical unchanged: True，exit 0。source_commit=unknown（本地输入无法证明对应commit，如实标注）。
- Joint1 repaint brief 已补明确拒绝标准。旧候选图/历史报告保留未改写。canonical/pivot/manifest/runtime未改。

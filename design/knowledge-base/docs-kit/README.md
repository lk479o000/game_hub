# 文档套件（docs-kit）

> 选好模板后，把对应骨架复制到 `design/<project>/`，按 `[填写]` 提示替换。骨架是「提问清单」，不是要交的作文；发布前删掉提示语。

## 1. 复制顺序

1. `gdd.md`：先锁核心循环与范围外。
2. `balance-sheet.md`：把数值写成表，能对应代码常量。
3. `wave-pacing.md`：写波次/关卡与失败样本。
4. `ui-flow.md`：写触控、拖拽、失败/撤销。
5. `vfx-contract.md`：写特效/音频契约与上限。
6. `acceptance.md`：把验收写成命令/阈值/证据。
7. `milestones.md`：排切片与阻塞项。

按需追加：`meta-liveops.md`（局外/长线）、`device-matrix.md`（真机适配）、`audio-contract.md`（音频细化）。

## 2. 每份文档的完成标准

- 开头写「模板 + 必选卡 ID」。
- 每个数字标来源：`（config.js:行号）` 或 `（卡 ID）`。
- 每个验收项写「断言/命令/阈值/报告路径」，不能只写「体验良好」。
- 没有卡片支撑的设计标「实验性」，不能写成既成事实。

## 3. 与主文档的关系

- 主文档：[README](../README.md)、[index](../index.md)、[docs-map](../docs-map.md)、[selection-scorecard](../selection-scorecard.md)。
- 模板：[T1](../templates/T1-hanzi-merge-tower-defense.md)、[T2](../templates/T2-action-escort.md)、[T3](../templates/T3-patrol-sigil-defense.md)。

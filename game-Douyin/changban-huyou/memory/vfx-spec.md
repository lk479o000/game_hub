# memory / vfx-spec

## 已确认
- 唯一事实源：`spec/vfx-contract.json`；`spec/vfx-contract.js` 是浏览器/抖音可直接加载的镜像，由 `scripts/build-contract.mjs` 生成。
- 每个状态含 `trigger` / `totalDuration` / `layers` / `performance`；四类图层：`node-tween` / `glyph-deform` / `particle` / `hit-feedback`。
- 时间轴语义：`{t, duration, 目标通道}`，区间起点 + 长度；`t` 时刻取上一段终点值，保证 0.08/0.18 精确采样。
- 字形压缩同时出现在 node-tween 的 `glyphScaleX` 与 `glyph-deform` 的 `amount`，运行时取二者较小值（`composite: min`），不会叠乘成 0.49。
- `bindings.events` 把战斗事件映射到单位/状态/key，逻辑层只调用 `vfx.handleEvents(events)`。

## 坑
- 浏览器不能 `require JSON`，因此必须有 JS 镜像；`tests/vfx.test.js` 做全量 deepEqual，防止两份分叉。
- 单位解析有两种：`unitField`（友军 kind）与 `unitMap + mapField`（敌人 type → enemyUnits），漏写会静默不触发。
- 粒子/震动等 `emitAt: 0` 的层必须在 `trigger()` 当场发射，否则只有等到下一次 `update` 才出现，0.00s 读数会缺。

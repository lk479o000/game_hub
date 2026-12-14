# memory / qa

## 已确认
- 验收不接受“看起来不错”：每个时间点同时存截图 + `vfxSample` 状态回读，报告里写期望/实际/截图路径。
- `scripts/qa-vfx.mjs`：21 项检查，21 PASS；截图 `qa/shots/attack-000/008/018/025`、`attack-021-arrow`、`cap-20`、`battle-ink`。
- 20 个同类特效：真实 RAF 59fps（16.85ms/帧），纯特效更新 ~0.01ms/帧，第 21 个回收最旧实例（`recycled=1`）。
- headless：`tests/vfx.test.js` 13 项；`npm test` 合计 53 项全通过。

## 坑
- 抖动/粒子生命周期只有 0.10s，截图与读数必须落在窗口内；先采样峰值再截图会把时间推过窗口。
- `vfxStopAll()` 之后立刻统计实例会得到 0；测“同屏 20”必须在 0.25s 生命周期内读。
- 截图里弓兵符在同一画面出现两次（兵营 + 战场），断言只认 key，不认像素。
- 受击抖动是叠加在 idle 之上的偏移，读 `dx/dy` 而不是 `scale`。
- E2E 里友军击杀会掉兵符钱/粮草，涉及金币精确断言的用例要先清 `enemies/drops/projectiles`。

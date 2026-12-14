# memory / logic

## 已确认
- `src/core.js` 只补齐事件标识，不参与表现：`companionShot` 增 `cid/targetId/tx/ty`，`damage`/`enemyDeath` 增 `eid`，`arrow` 增 `eid/enemyType`。
- `src/main.js`：`this.vfx = new VfxMod.GlyphFx()`；`handleEvents` 里一行 `this.vfx.handleEvents(events)` 消费契约；托盘点选发一条合成事件 `traySelected`。
- 帧循环：`tick()` 内 `this.vfx.update(dt)`（商店打开时按 0.25 倍慢放）；`beginRun` / `goHome` 调 `vfx.stopAll()`。
- 震屏通过 `vfx.onShake = n => fx.addShake(n)` 注入，vfx 不依赖 fx 模块。

## 坑
- `damage` 事件原本没有敌人 id，补 id 前所有受击特效只能落在玩家/阿斗身上。
- QA 需要可复现时间轴：`debug.setManual(true)` 后 `frame()` 只渲染不推进；`debug.step(t)` 按 1/240 切片推进，保证 0.08/0.18/0.25 读数精确。
- 章节数值/波次/合成/出阵/守营/商人逻辑未改动；只在 `deployTray` 加 `id` 字段，属于纯附加。

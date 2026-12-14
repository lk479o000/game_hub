# memory / logic

## 已确认（汉字特效轮）

- `src/core.js` 只补齐事件标识，不参与表现：`companionShot` 增 `cid/targetId/tx/ty`，`damage`/`enemyDeath` 增 `eid`，`arrow` 增 `eid/enemyType`。
- `src/main.js`：`this.vfx = new VfxMod.GlyphFx()`；`handleEvents` 里一行 `this.vfx.handleEvents(events)` 消费契约；托盘点选发一条合成事件 `traySelected`。
- 帧循环：`tick()` 内 `this.vfx.update(dt)`（商店打开时按 0.25 倍慢放）；`beginRun` / `goHome` 调 `vfx.stopAll()`。
- 震屏通过 `vfx.onShake = n => fx.addShake(n)` 注入，vfx 不依赖 fx 模块。

## 本轮（出阵/护幼）

- 坐标唯一来源：`Config.ARENA` + `Config.BOARD`，`core.cellCenter/cellAt` 与 `Layout.boardCellRect/cellAt` 必须一致；单测 `出阵格命中` 防漂移。
- 放置入口只有 `core.placeCompanion(slot,col,row)`；`deployTray` 退化为「自动找营前两翼」，供旧接口与对照机器人使用。
- 职责由行号决定（`COMPANION.roleRows`）：0–1 陷阵、2 游骑、3–4 守营；前压距离在 `COMPANION.lunge`，用「营位到目标」的距离算，不要用当前位置反馈（会只走一半）。
- 挡刀 `guardIntercept` 需要 `stats.guardEnabled`（任意护幼牌置 true）；单测与 E2E 都锁了「无护幼牌不生效」。
- 挡刀后 `stagger` 期间不射击、不再挡；`adou.invuln` 补 0.5s，避免一波敌人瞬间耗光守军。
- 威喝在 `useSkill('taunt')` 内联动 `campVolley`，并给守营友军 `cd=0`；不要把这部分塞进渲染层。
- 营地守军优先 `targetIsAdou` 的敌人（射程 240），威震光环（`adouAuraBreak`）会让 170px 内的敌人改追赵云。

## 坑

- `damage` 事件原本没有敌人 id，补 id 前所有受击特效只能落在玩家/阿斗身上。
- QA 需要可复现时间轴：`debug.setManual(true)` 后 `frame()` 只渲染不推进；`debug.step(t)` 按 1/240 切片推进，保证 0.08/0.18/0.25 读数精确。
- `e.speedMul = 0` 会被 `(e.speedMul || 1)` 当成 1；测试里要「原地敌人」得用 `0.0001`。
- 营地格 = `core.campCell()`（阿斗站位所在格），出阵要判非法；不要用固定 `(2,4)` 写死。
- 机器人经营策略必须和测试共用 `tests/bot-lib.js`，否则「路线对比」会混入操作差异。

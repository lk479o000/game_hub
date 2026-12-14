# Task Board · 汉字特效（弓试点）

## 当前任务
- [x] #design 输出「弓」单位状态机与验收标准 → `spec/design-spec.md`
- [x] #vfx-spec 输出「弓攻击」分层特效契约 → `spec/vfx-contract.json`
- [x] #engine 配置「弓」字块节点与字形压缩/描边参数 → `src/vfx.js`、`src/renderer.js`
- [x] #logic 实现状态机与特效触发（消费契约，不硬编码） → `src/main.js`、`src/core.js`
- [x] #qa 验证「弓攻击」0.25s 时间轴、同屏 20 特效性能 → `qa/report.md`（21/21 PASS）

## 阻塞
- 无

## 最近通过
- 弓攻击 0.00/0.08/0.18/0.25 时间轴与状态回读（`qa/shots/attack-*.png`）
- 同屏 20 个同类特效：真实 59fps，第 21 个回收最旧实例
- 复制到 枪/刀/骑/云/斗/盾/督，headless 13 项 + E2E 41 项全通过

## 备注
- 本轮为单任务串行扮演 5 个角色，制品与手册要求一致；未启用多 Agent 并行。
- 1v1 对战不在本轮范围，PvE 守营闭环优先。

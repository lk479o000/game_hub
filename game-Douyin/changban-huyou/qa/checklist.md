# 汉字特效 QA Checklist · 弓攻击

> 对应手册第 8 节。执行：`NODE_PATH=<playwright> node scripts/qa-vfx.mjs`
> 报告：`qa/report.md`；截图：`qa/shots/`

## 弓攻击
- [x] 点击「弓」有 selected 反馈（E2E：`vfxInstance('t0').state === 'selected'`）
- [x] 攻击在 0.25s 内完成拉弦-射出-回弹（`attack` 实例 0.25s 后消失）
- [x] 0.08s 时字块 scale 约 1.15（实测 1.150）
- [x] 0.18s 时字形横向压缩约 0.70（实测 `glyphScaleX = 0.700`）
- [x] 0.18s 时生成箭粒子并向右飞行（`particles.arrow = 1`，`vx > 0`）
- [x] 命中目标抖动 ±3px，持续 0.10s（峰值 2.96~3.00px，24 帧后结束）
- [x] 命中生成 6 个水墨粒子（`particles.ink = 6`）
- [x] 同屏 20 个同类特效不卡顿（真实 59fps / 整帧 0.56ms / 纯特效 0.012ms）
- [x] 所有参数可在契约里调整（`spec/vfx-contract.json`；headless 用改后的契约验证表现随之变化）
- [x] 使用对象池，无持续内存增长（60 轮触发后粒子归零，池上限 arrow 24 / ink 64 / dust 48）

## 阻塞项
- 无。21/21 通过，见 `qa/report.md`。

## 复现
```bash
cd game-Douyin/changban-huyou
npm test
NODE_PATH=/home/trae/.npm/_npx/e41f203b7505f1fb/node_modules node scripts/qa-vfx.mjs
```

# 汉字特效 QA 报告 · 弓攻击

- 生成时间：2026-12-15T01:58:04.831Z
- 结论：**PASS**（通过 21 / 失败 0）
- 契约：`spec/vfx-contract.json`（`units.gong.states.attack`）
- 复现：`NODE_PATH=<playwright> node scripts/qa-vfx.mjs`

## 时间轴验收

| 检查项 | 期望 | 实际 | 结果 | 截图 |
| --- | --- | --- | --- | --- |
| 0.00s 进入 attack 状态 | attack | attack | PASS | qa/shots/attack-000.png |
| 0.00s 未放大 | scale=1.00 | scale=1.000 | PASS | - |
| 0.00s 尚未出箭 | arrow=0 | arrow=0 | PASS | - |
| 0.08s 字块放大到 1.15 | scale=1.15±0.02 | scale=1.150 | PASS | qa/shots/attack-008.png |
| 0.08s 转入朱红并加描边 | color=#C0392B, stroke>=2 | color=#c0392b, stroke=2 | PASS | - |
| 0.08s 仍未出箭 | arrow=0 | arrow=0 | PASS | - |
| 0.18s 字形横向压缩到 0.70 | glyphScaleX=0.70±0.03 | glyphScaleX=0.700 | PASS | qa/shots/attack-018.png |
| 0.18s 发射 1 支箭粒子 | arrow=1 | arrow=1 | PASS | - |
| 0.18s 目标开始抖动 | shaking=true | shaking=true, dx=2.12 | PASS | - |
| 0.18s 命中生成 6 个水墨粒子 | ink=6 | ink=6 | PASS | - |
| 0.25s 攻击实例已结束 | finished | null | PASS | qa/shots/attack-025.png |
| 0.25s 字形回弹到 1.00 | glyphScaleX=1.00 | glyphScaleX=1.000 | PASS | - |
| 0.25s 抖动仍在 0.10s 窗口内 | shaking=true（0.18→0.28） | shaking=true | PASS | - |
| 命中抖动峰值 ±3px | peak≈3.00px | peak=2.963px | PASS | - |
| 抖动持续 0.10s（24 帧内活、之后结束） | alive>=23 且 0.28s 后停止 | alive=24, after=false | PASS | - |
| 同屏同类特效不超过 20 | active=20 | active=20, after=20 | PASS | qa/shots/cap-20.png |
| 第 21 个不新增（回收最旧实例） | recycled>=1 | recycled=1 | PASS | - |
| 20 个特效的更新耗时 < 2ms | <2ms | 0.000ms | PASS | - |
| 20 个特效的整帧耗时 < 33ms(30fps) | <33ms | 0.66ms | PASS | - |
| 20 个同类特效真实帧率 >= 30 | >=30fps | 58fps (17.22ms) | PASS | - |
| 页面无运行时错误 | 0 errors | 0 | PASS | - |

## 截图

| 时刻 | 文件 |
| --- | --- |
| 0.00s | `qa/shots/attack-000.png` |
| 0.08s | `qa/shots/attack-008.png` |
| 0.18s | `qa/shots/attack-018.png` |
| 0.25s | `qa/shots/attack-025.png` |
| 0.21s 箭飞行 | `qa/shots/attack-021-arrow.png` |
| 同屏 20 | `qa/shots/cap-20.png` |
| 全量战斗 | `qa/shots/battle-ink.png` |

## 性能

- 单帧特效更新（20 个同类）：0.000 ms
- 整帧（含 Canvas 重绘）：0.66 ms
- 真实帧率（持续 20 个同类特效）：58 fps（17.22 ms/帧）
- 对象池余量：arrow=1 / ink=6 / dust=0

## 复现命令

```bash
cd game-Douyin/changban-huyou
node scripts/build-contract.mjs   # 改参数后重建 JSON + JS 镜像
npm test                          # 含 tests/vfx.test.js 的 headless 断言
NODE_PATH=/home/trae/.npm/_npx/e41f203b7505f1fb/node_modules node scripts/qa-vfx.mjs
```

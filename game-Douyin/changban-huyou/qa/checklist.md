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

## 本轮：出阵放置 / 护幼联动 / 冲锋读秒

- [x] 第二次点 Lv2 兵符进入放置模式（E2E：`state.placeMode.slot === 1`）
- [x] 合法格按职责高亮（陷阵/游骑/守营），营地格、占用格、Lv1、满员都给出原因
- [x] 点格落子后 `companions[i]` 带 `col/row/role`，后排=guard、前排=van
- [x] 从兵符拖到棋盘也能出阵（E2E 拖拽链路）
- [x] 再点兵符 / 点空白 / `Esc` 可取消，不消耗兵符
- [x] 无护幼牌时守营不能挡刀；有护幼牌时代受一击且不掉命（E2E：`intercepts >= 1`、`hearts` 不变）
- [x] 威喝触发营地齐射并让守营友军立刻开火（单测 `威喝联动`）
- [x] 冲锋/盾击/横扫有读秒与侧闪提示（截图 `screenshots/09-charge-warning.png`、`10-boss.png`）
- [x] 胜利结算显示「护幼成功 · 阿斗 X/Y 命 · 守营挡刀 N 次」（截图 `screenshots/14-win.png`）
- [x] 机器人 3 路线 × 16 种子：护幼流阿斗剩余最高（`qa/bot-report.json`）

## 本轮：动作状态机 + 重击/眩晕 + 兵符稀有度

- [x] 移动状态机 7 态（idle/walk/run/sprint/turn/attack/heavy），全程不插值（单测：`移动状态机`）
- [x] 走 = 3 步循环、跑 = 2 步循环（步频 0.17s / 0.115s），每步发 `footstep` 落 1 颗尘土
- [x] 转身 = 2 步 0.14s，只在朝向差 > 109° 触发，走完自动回走/跑/待机（不卡在转身）
- [x] 友军同一套状态机（advance/run/turn/attack/hurt/stagger），受击 > 开火 > 转身 > 推进 > 待机
- [x] 重击每 4 次横扫触发一次，0.18s 金色读招弧 → 落点更宽更远（单测：`重击`）
- [x] 重击伤害数字带「重」前缀、字号 34、深红加粗；命中顿帧 0.07s、击退 235
- [x] 重击命中给小兵眩晕 0.4s，头顶「眩」牌 + 碎星，眩晕期间不动不出招
- [x] 眩晕当场打断盾卫盾击 / 轻骑冲锋读招（`interrupted: true`）；首领取 0.3s 硬直且亮相免控（单测）
- [x] 兵符六档稀有度（白/绿/蓝/橙/红/彩）颜色 + 单字角标 + 兵符槽色条与品阶名（截图 `27-rarity.png`）
- [x] 稀有度接入掉落（权重随波次上移，独立随机流）与军功（出阵 +0/5/11/20/32/48）
- [x] 合成只取较高品阶、不额外升阶（单测：`稀有度`）
- [x] E2E 新增 3 项：状态机取值、重击读招/眩晕、稀有度出阵加军功（截图 `26-action-states.png`）
- [x] 补偿只改出怪构成（normal W4/W6、hard W4/W5），敌人血量与 easy 参数未动
- [x] 性能：`qa-vfx` 仍 21/21、60fps；规则层 40 敌人 × 1800 帧未回归
- [x] 5×5 棋盘、换位、友军血条、VFX 契约与单位种类均未改

## 上一轮：路线质变 + 首领读招/阶段反馈

- [x] 同线 3 张触发质变、每局每条线只触发一次（单测：`同一条线选满 3 张触发质变`）
- [x] 破阵·青釭给横扫加溅射，70px 内命中、80px 外不命中（单测）
- [x] 铁壁·长坂壁给护盾加碎裂冲击波（单测：`damagePlayer` 后贴身敌人掉血）
- [x] 护幼·长坂令：营地双箭 + 友军开火间隔 -35%（单测断言 `campArrows = 2`）
- [x] 质变在卡面有进度、顶栏路线变金、播报不被波次提示覆盖（E2E，截图 `23/24`）
- [x] 首领阶段 1/2/3 出招表与间隔倍率生效，阶段切换有 0.4s 亮相暂停（单测）
- [x] 阶段越线播「第 N 阶段 · 名称」横幅 + 读招提示（E2E，截图 `25-boss-phase.png`）
- [x] 读招红圈/直线写招名（横扫/箭雨/冲锋/盾击），血条 60%/30% 刻度 + 当前段描金
- [x] easy 未被质变误伤：三线 93.8 / 100 / 100，出怪与恢复参数未改
- [x] 失败重试保留难度、清空质变与强化（E2E）
- [x] 新增 `evolve` / `phase` 音效，仍受设置里的音效开关控制
- [x] 性能：40 敌人 × 1800 帧规则层 0.003–0.012ms/帧；`qa-vfx` 仍 21/21、59fps

## 上一轮：压 W3–W5 中段

- [x] normal 敌人血量仍为 1.0、`hunterChance`/`gapMul` 均未回调为「加数值」（单测 `normal 用出怪构成与节奏加压`）
- [x] W3–W5 各补一组 normal 专属构成（`NORMAL_MID`），W3/W4/W5 出怪数均多于 easy
- [x] `hunter: true` 强制猎幼：`expandWave` 输出标记、`spawnEnemy` 直接 `preferAdou`（W3 至少 3 个）
- [x] easy 的 `WAVE_EXTRAS` 为空、`gapMul === 1`、无 `hunter`，`waveHeal/companionHeal` 仍为 12/55
- [x] 第 5 波预告显示追加构成（E2E：`total >= 20`，截图 `22-wave5-composition.png`）
- [x] 三线（进攻/生存/护幼）在 W3–W5 各至少 1 局失败，W6 仍是单波最高失败数（`qa/bot-report.json` 的 `failHist`）
- [x] 换位、友军血条、VFX、5×5 棋盘与合成/征兵/商人主循环未改（E2E 54 项、`qa-vfx` 21 项仍全绿）

## 上一轮：normal 加压 / 友军换位 / 友军血条

- [x] normal 敌人血量仍为 1.0，加压只来自出怪构成与间隔（单测 `normal 用出怪构成与节奏加压`）
- [x] 波次预告面板同步显示追加构成（`waveComposition(index, difficulty)`）
- [x] 点已出阵友军进入换位模式，可选空格按职责高亮、当前格有标记（截图 `20-move-mode.png`）
- [x] 换位扣 4 兵符钱、进入 9s 冷却；冷却中再点提示「换位冷却中 8.8s」
- [x] 换位后职责按新行号重算（E2E：前排→中军变游骑）
- [x] 友军有独立血量，受击掉血、血条随血量变色（截图 `21-companion-hp.png`）
- [x] 友军 0 血溃散并空出格子（单测）
- [x] 机器人 3 路线 × 16 种子：normal 胜率 87.5/81.3/93.8，hard 87.5/75/62.5（`qa/bot-report.json`）

## 复现
```bash
cd game-Douyin/changban-huyou
npm test
node scripts/e2e.mjs
node scripts/qa-vfx.mjs
node scripts/bot-report.mjs
```

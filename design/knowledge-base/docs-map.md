# 文档生成清单（docs-map）

> 选好模板后，按本表生成文档。每份文档都要引用卡片 ID，验收标准要能被执行（测试/机器人/截图），不能只写「手感好」。
> 目录建议：`design/<project>/` 下放 7 份主文档；`spec/` 放 VFX 契约；`qa/` 放报告。
> 骨架：[docs-kit](docs-kit/README.md) 提供 7 份主文档 + 3 份可选文档的填空模板；本表的「必须包含」列就是骨架的填写要求。
> 选型前置：先用 [selection-scorecard.md](selection-scorecard.md) 过一票否决，再进入本表。

## 0. 通用生成顺序

| 顺序 | 文档 | 为什么先写 | 不写会怎样 |
| --- | --- | --- | --- |
| 1 | `GDD.md` | 锁定核心循环、目标、失败条件 | 团队对「做什么」理解不一致 |
| 2 | `balance-sheet.md` | 把数值写成表，才能跑机器人 | 数值散在代码里，无法对照 |
| 3 | `wave-pacing.md` / `level-pacing.md` | 定波次/关卡的呼吸与失败点 | 难度曲线靠感觉，回归不可测 |
| 4 | `ui-flow.md` | 定触控热区、拖拽、失败/撤销 | 小屏误触、静默失败 |
| 5 | `vfx-contract.md` + `vfx-contract.json` | 定特效触发/时长/层/上限 | 参数硬编码，改手感要改多处 |
| 6 | `acceptance.md` | 把验收写成断言 | 「看起来差不多」就发版 |
| 7 | `milestones.md` | 排切片与阻塞项 | 首版范围失控 |

## 1. T1 汉字合成塔防

| 文档 | 必须包含 | 输入卡片 | 完成标准 |
| --- | --- | --- | --- |
| `GDD.md` | 目标（守 9 波）、四段循环、4 兵种职责、5 阶合成、胜负条件 | C01、U01、U03 | 新成员 10 分钟能讲清一局怎么玩 |
| `balance-sheet.md` | 兵种 1 阶数值、5 阶倍率、4 档稀有度、经济（48 开局/12+2−4）、9 波编成与压力估值 | E01、E04、U02、U04 | 每个数字都能在代码里找到同名常量 |
| `wave-pacing.md` | 9 波表、喘息波/压力波、第 5 波 `pack 0.5`、第 8 波督军、第 9 波蛮王 | P01、P02、P03、F04 | 断言 3<2、6<5、第 4 波不最长 |
| `ui-flow.md` | 7×7 棋盘、手牌 5 格、拖拽/点选、非法落点原因、暂停/结算 | UI01、UI02、UI03、UI04 | 360pt 宽所有主操作 ≥44pt |
| `vfx-contract.md` | 兵种攻击笔触、合成阶名、稀有度光环、践踏红圈、粒子上限 240 | A01、A02、A03、F04 | 渲染层无硬编码时长/倍率 |
| `acceptance.md` | 第 8 节测试门槛：44 项核心 + 27 项 E2E + 3×64 机器人 + 禁兵种矩阵 | Q01–Q04、M03 | 每条门槛有命令/阈值/报告路径 |
| `milestones.md` | M1 可玩循环（抽/布/合/守）、M2 9 波与首领、M3 稀有度/精英、M4 性能/真机 | 全部必选卡 | 每个里程碑有可演示产物与阻塞项 |

**T1 额外产物**：`qa/audit/report.json`（3 机器人 × 64 种子）、`qa/e2e-report.json`、`screenshots/`（标题/布阵/合成/精英/首领/失败死因）。

## 2. T2 动作护送

| 文档 | 必须包含 | 输入卡片 | 完成标准 |
| --- | --- | --- | --- |
| `GDD.md` | 护幼目标、6 波、3 难度、3 路线、5×5 棋盘、出阵职责 | C01、C03、C04、P05 | 能解释「为什么放前排/后排」 |
| `balance-sheet.md` | 赵云 135 血/218 移速、长枪 15/0.4/108、重击 1.7×/0.07 顿帧/0.4 眩晕、三技能、友军血量、6 档稀有度 | F02、F03、U02、E04 | 自动落位与手放的胜率差 ≥15pt |
| `wave-pacing.md` | 6 波表、W4 喘息、W6 首领、`NORMAL_MID/HARD_ADD`、难度 `gapMul`/`hunterChance`/`waveHeal` | P01、P04 | W3–W5 各有失败样本、W6 单波最高 |
| `ui-flow.md` | 摇杆、兵营 4 格、合成→出阵、放置模式合法/非法、换位、暂停、结算/重试 | UI01–UI04、C03 | 重试后质变/强化清零 |
| `vfx-contract.md` + `.json` | 每个单位 5 状态（idle/selected/attack/hit/death）、0.00/0.08/0.18/0.25 时间轴、粒子池、同屏 20 | A02、A03、F01–F04 | `qa-vfx` 21 项通过 |
| `acceptance.md` | 70 项核心 + 63 项 E2E + 21 项 VFX + 3 难度×2 策略×3 路线×16 种子 | Q01、Q03、Q04、M03 | normal 85–90%、hard 75–80% |
| `milestones.md` | M1 走位/合成/出阵、M2 三选一/质变、M3 动作/重击/眩晕、M4 稀有度/首领阶段 | 全部必选卡 | 每个里程碑有机器人对照数据 |

**T2 额外产物**：`spec/design-spec.md`（逐单位状态机）、`qa/checklist.md`、`qa/shots/attack-*`、`qa/bot-report.json`。

## 3. T3 巡逻符印守城

| 文档 | 必须包含 | 输入卡片 | 完成标准 |
| --- | --- | --- | --- |
| `GDD.md` | 30 秒准备、关店、巡逻充能、6 符印、6 关机制、胜负条件 | C01、C02、E02 | 能解释「英雄为什么不打伤害」 |
| `balance-sheet.md` | 6 符印数值/价格/充能/成长、6 档稀有度 `growthBonus`、怪物三档、首领抗性、补给/利息 | E02、E03、U01–U03、F05 | 每关开局币/血量系数/池/上限可查 |
| `level-pacing.md` | 6 关表、每关机制、波次构成、L5 82 秒黎明、L6 冰甲 | P01、P04、P05 | 每关至少一种打法 60–90%，且至少一种失败 |
| `ui-flow.md` | 3×3/48px、商店/出售/撤销、拖动合成、波次预览、失败原因 | UI01–UI04 | 出售 5 秒撤销、黎明判负无复活 |
| `vfx-contract.md` | 符印充能/攻击、霜盾、冰甲、护送灯火、同屏上限 | A01、A03、F05 | 逻辑 1.15ms/帧、headless 59fps |
| `acceptance.md` | 99 项 headless + 114 项 E2E + 6 打法×6 关×24 种子 | Q01、Q03、Q04、M01–M03 | L5 `pure` ≥50%、L6 `aoe` 60–75% |
| `milestones.md` | M1 买/放/合/充能、M2 6 关机制、M3 稀有度/暴击/定身、M4 护送/黎明/冰甲 | 全部必选卡 | 每个里程碑有 24 种子表 |

**T3 额外产物**：`test/bots.js` 报告、`qa/level-report.json`、`screenshots/35-shop-rarity.png`、`36-escort.png`、`37-escort-result.png`。

## 3.5 可选文档（三套通用）

| 文档 | 何时写 | 必须包含 | 输入卡片 | 骨架 |
| --- | --- | --- | --- | --- |
| `meta-liveops.md` | 单局验证通过、内容量 ≥6 关后 | 纪录/解锁/货币三层、局外强化 ≤15%、事件与 D1/D7 | C05、Q05 | [meta-liveops.md](docs-kit/meta-liveops.md) |
| `device-matrix.md` | 上线前必写 | 3 种比例、safeArea、触控原点、DPR、真机 p95 | UI05、UI01 | [device-matrix.md](docs-kit/device-matrix.md) |
| `audio-contract.md` | 有音频/音效时 | 事件/通道/优先级/并发上限/静默降级 | A01、A03 | [audio-contract.md](docs-kit/audio-contract.md) |

> 这三份不替代 7 份主文档：`device-matrix` 补 `acceptance` 的真机部分，`meta-liveops` 补 `GDD` 的跨局目标，`audio-contract` 补 `vfx-contract` 的音频层。

## 3.6 主文档骨架对应

| 主文档 | 骨架 |
| --- | --- |
| `GDD.md` | [gdd.md](docs-kit/gdd.md) |
| `balance-sheet.md` | [balance-sheet.md](docs-kit/balance-sheet.md) |
| `wave-pacing.md` / `level-pacing.md` | [wave-pacing.md](docs-kit/wave-pacing.md) |
| `ui-flow.md` | [ui-flow.md](docs-kit/ui-flow.md) |
| `vfx-contract.md` | [vfx-contract.md](docs-kit/vfx-contract.md) |
| `acceptance.md` | [acceptance.md](docs-kit/acceptance.md) |
| `milestones.md` | [milestones.md](docs-kit/milestones.md) |

## 4. 文档与卡片的引用规则

1. 每份文档开头写「本文件对应的模板 + 必选卡 ID」，例如：
   `> 模板：T1 · 必选卡：C01, E01, P01, U01 ...`
2. 数值表每个数字后面写来源：`（config.js:245-258）` 或 `（卡 E01）`。
3. 验收清单每条写「断言/命令/阈值/报告路径」，不能只写「体验良好」。
4. 如果某条设计没有卡片支撑，先补卡或标「实验性」，不要直接写进 GDD 当既成事实。

## 5. 最小文档集（时间不够时）

至少生成：
- `GDD.md`（一页）
- `balance-sheet.md`（一张表）
- `wave-pacing.md` 或 `level-pacing.md`（一张表）
- `acceptance.md`（10 条断言）

`ui-flow.md`、`vfx-contract.md`、`milestones.md` 可以在第一个可玩原型后再补；但没有 `acceptance.md` 的原型不进入下一阶段。

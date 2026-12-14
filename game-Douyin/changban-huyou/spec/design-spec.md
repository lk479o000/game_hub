# 设计 Spec · 汉字单位「弓」

> 对应《汉字交互特效多 Agent 开发手册》第 1、5、7、8 节。
> 本文件只描述「应该发生什么」，不写实现；实现见 `src/vfx.js`，参数见 `spec/vfx-contract.json`。
> 引擎是 Canvas 2D，不是 Unity/Cocos：手册中的 Label / TextMeshPro / Shader 已按 README 的适配分析改写。

## 1. 单位定义

| 字段 | 值 |
| --- | --- |
| 单位 | 弓 |
| 归属 | 友军（出阵兵符，`TILE_KINDS.gong`）/ 敌方弓手（`ENEMIES.archer`）共用同一套字形状态机 |
| 语义 | 远程兵种：蓄力拉弦 → 射出 → 命中制造水墨 |
| 视觉 | 黑白水墨 + 朱红点缀；字即单位，不出现小人 |
| 落点 | 5×5 棋盘内、营地（阿斗）周围；友军默认守在营前，敌人进入射程才开火 |

## 2. 状态机

```
          spawn / 无事件
                │
             ┌──▼──┐  点选兵符 / 被选中
             │idle ├───────────────► selected ──(0.28s)──► idle
             └──┬──┘
   开火（友军射程内 / 敌弓手 aim 结束）
                │
             ┌──▼───┐  0.25s 内完成蓄力-拉弦-射出-回弹
             │attack├───────────────► idle
             └──┬───┘
   被 damage 事件命中（同一 key 抢占表现）
                │
             ┌──▼──┐  0.18s
             │ hit ├───────────────► idle
             └──┬──┘
   被 enemyDeath 事件命中
                │
             ┌──▼───┐  0.40s 后淡出，实例销毁
             │death │
             └──────┘
```

抢占规则：同一个 `key`（`player` / `adou` / `e<id>` / `c<id>` / `t<slot>`）同一时刻只播放一个状态，后到者替换先到者，避免缩放叠乘导致 QA 读数不可判定。

`merge` / `skill` 本轮不单独建状态：合成走兵营 UI 的 `selected` 反馈，技能（突刺/护盾/威喝）已有独立水墨特效（`src/fx.js`），不混进字形状态机。

## 3. 逐状态规格

### 3.1 idle（待机）

| 项 | 内容 |
| --- | --- |
| 触发 | 单位存在即生效（不占用同屏特效名额） |
| 时长 | 2.4s 循环 |
| 表现 | `scale` 1.00 → 1.02 → 1.00 的呼吸；相位按 key 哈希错开，避免整屏同步 |
| 可判定 | 取任意 key 的 `sample()`：`state === 'idle'`，`scale ∈ [0.99, 1.03]` |
| 验收 | `tests/vfx.test.js`「idle 呼吸不占用同类特效上限」 |

### 3.2 selected（选中）

| 项 | 内容 |
| --- | --- |
| 触发 | 点击兵营托盘里的弓兵符（`traySelected` 事件） |
| 时长 | 0.28s |
| 表现 | 0–0.12s 放大到 1.10、转金色 `#C6973F`、描边 3px、上移 4px；0.12–0.28s 回落至 1.04 |
| 可判定 | `state === 'selected'`，0.12s 时 `scale ≈ 1.10`、`color === '#C6973F'`、`stroke === 3` |
| 验收 | E2E「点选兵符触发 selected 汉字特效」 |

### 3.3 attack（弓攻击，本轮的验收主目标）

| 项 | 内容 |
| --- | --- |
| 触发 | `companionShot` 事件（友军开火）或 `arrow` 事件（敌弓手放箭） |
| 总时长 | **0.25s** |
| 表现 | ① 0–0.08s 蓄力：字块放大到 **1.15**、字色转朱红 `#C0392B`、描边 2px<br>② 0.08–0.18s 拉弦：字形横向压缩到 **0.70**（字块不变形，只有字形变窄）<br>③ 0.18s 射出：向右（朝目标）发射 1 支箭粒子，寿命 0.20s<br>④ 0.18s 命中：目标抖动 **±3px / 0.10s**、生成 **6 个水墨粒子**、震屏 3 级<br>⑤ 0.18–0.25s 回弹：字色回墨、描边归零、字形回 1.00 |
| 可判定 | 0.08s：`scale ≈ 1.15`；0.18s：`glyphScaleX ≈ 0.70`、`particles.arrow === 1`、`particles.ink === 6`、目标 `shaking === true`；0.25s：实例已结束、`glyphScaleX === 1.00` |
| 验收 | `scripts/qa-vfx.mjs` 21 项全 PASS，报告 `qa/report.md` |

### 3.4 hit（受击）

| 项 | 内容 |
| --- | --- |
| 触发 | `damage` 事件（带 `eid`）、`playerHurt`、`adouHurt` |
| 时长 | 0.18s |
| 表现 | 0–0.06s 缩到 0.94、转朱红、描边 2；0.06–0.18s 回弹到 1.00 + 墨色；同时叠一次自身抖动（±3px / 0.10s）与 3~8 个水墨粒子 |
| 可判定 | `state === 'hit'`，0.06s 时 `scale ≈ 0.94`，`shaking === true` |
| 验收 | `tests/vfx.test.js`「事件绑定表把战斗事件翻译成触发」 |

### 3.5 death（阵亡）

| 项 | 内容 |
| --- | --- |
| 触发 | `enemyDeath` 事件（带 `eid`） |
| 时长 | 0.40s |
| 表现 | 0–0.10s 胀到 1.08、微倾 0.06rad、转暗红 `#7D2119`；0.10–0.40s 缩到 0.82、旋转 0.35rad、透明度降到 0.12；期间抛撒 10 个水墨粒子 |
| 可判定 | `state === 'death'`，0.40s 后实例消失；渲染层 `alpha < 1` |
| 验收 | headless 断言 + `qa/shots/` 战斗截图 |

## 4. 事件 → 契约绑定（逻辑层不硬编码）

| 战斗事件 | 单位解析 | 状态 | key |
| --- | --- | --- | --- |
| `companionShot` | `ev.kind`（弓/枪/刀/骑） | attack | `c` + `cid` |
| `slash` | 固定 `yun` | attack | `player` |
| `damage` | `enemyUnits[ev.enemyType]` | hit | `e` + `eid` |
| `enemyDeath` | `enemyUnits[ev.enemyType]` | death | `e` + `eid` |
| `arrow` | `enemyUnits[ev.enemyType]` | attack | `e` + `eid` |
| `playerHurt` | 固定 `yun` | hit | `player` |
| `adouHurt` | 固定 `dou` | hit | `adou` |
| `traySelected` | `ev.kind` | selected | `t` + `slot` |

映射表本身在 `spec/vfx-contract.json` 的 `bindings.events` 里，改表即改行为，`src/main.js` 只有一行 `this.vfx.handleEvents(events)`。

## 5. 复制到枪 / 刀 / 骑 / 云 / 斗

同一套五状态由 `scripts/build-contract.mjs` 的参数表生成，差异只在数值与粒子口味：

| 单位 | 总时长 | 峰值 scale | 字形压缩 | 位移 | 攻击粒子 | 命中水墨 | 震屏 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 弓 | 0.25 | 1.15 | 0.70 | — | 箭 ×1 | 6 | 3 |
| 枪 | 0.28 | 1.12 | 0.80 | 前冲 10px | 尘 ×3 | 5 | 3 |
| 刀 | 0.30 | 1.20 | 0.86 | 前冲 6px | 尘 ×5 | 6 | 4 |
| 骑 | 0.32 | 1.18 | 0.78 | 前冲 22px | 尘 ×6 | 5 | 5 |
| 云（赵云） | 0.26 | 1.10 | 0.88 | 前冲 12px | 尘 ×4 | 4 | 3 |
| 斗（阿斗） | 0.22 | 1.08 | 0.92 | — | 墨 ×2 | 3 | 2 |
| 盾（敌盾卫） | 0.34 | 1.16 | 0.90 | 前冲 4px | 尘 ×5 | 5 | 4 |
| 督（首领） | 0.40 | 1.22 | 0.86 | 前冲 8px | 墨 ×10 | 8 | 8 |

## 6. 性能与防跑飞

- 同屏同类特效上限 20，写死在每个状态的 `performance.maxSameTypeOnScreen`；超限回收最旧实例，实例数不会上涨。
- 粒子全部走对象池（arrow 24 / ink 64 / dust 48），QA 连续 60 轮触发后粒子数组归零、池容量不越界。
- idle 不占名额，避免满屏单位把攻击特效挤掉。
- 所有参数（时长、倍率、颜色、粒子数、上限）只存在于 `spec/vfx-contract.json`；`src/vfx.js` 不出现任何具体秒数/倍率。

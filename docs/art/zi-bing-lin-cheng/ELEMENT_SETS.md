# zi-bing-lin-cheng 成套元素表（ELEMENT_SETS）

> 对应 [ELEMENT_CATALOG.md](./ELEMENT_CATALOG.md)。本项目的「素材」是**笔画数据 + 骨架姿态**，不是图集。

## 1. 资源形态结论

| 判断 | 证据 |
| --- | --- |
| 无 Sprite Sheet | 没有图集/`resources.load`；单位由 `glyphs.js` 的折线笔画 + `glyph-pen.js` 的 ribbon 绘制。 |
| 无序列帧 | 7 个状态由 `rig.js` 实时计算骨骼角度（`idle/walk/attack/hurt/die/spawn/merge`），没有帧数组。 |
| 无运行期位图 | 宣纸/远山/墨迹全部 Canvas 路径；`assets_temp/` 是 LayaAir 参考包，已从打包排除。 |
| 音频 | 11 个 WAV，浏览器合成/tt 预生成；全部有调用点。 |
| 字形数据 | 15 个字 × 5~10 条笔画，坐标在 100×100 字格，`y=100` 为脚底。 |

## 2. 成套元素表

### 2.1 字阶成套 SET-GLYPH-*

| 成套 ID | 成员 | 共享 | 变化维度 | 代码 |
| --- | --- | --- | --- | --- |
| SET-GLYPH-ZU | 卒/士/兵 | 同一兵种数值链 + slash | 血/攻/体型/速度；笔画造型 | `units.js:29-44`；`glyphs.js:36-83` |
| SET-GLYPH-DAO | 刀/戈/斧 | slash | 同上 | `units.js:45-60`；`glyphs.js:119-162` |
| SET-GLYPH-JIA | 甲/盾 | slam | 同上 | `units.js:61-76`；`glyphs.js:84-118` |
| SET-GLYPH-GONG | 弓/弩 | draw + 远程墨箭 | 同上 | `units.js:77-92`；`glyphs.js:163-193` |
| SET-GLYPH-CHI | 走/奔 | thrust + 拆关 ×2.2 | 同上 | `units.js:93-109`；`glyphs.js:214-247` |
| SET-GLYPH-JIANG | 将 | slash + 全军光环 | 单体最强 | `units.js:110-126`；`glyphs.js:194-213` |
| SET-GLYPH-FORT | 关 | 牌位 + idle | 归属色/血条/「我/敌/空」 | `glyphs.js:248`；`field.js:196-235` |
| SET-GLYPH-BASE | 城 | 城门 + idle | 归属色/血条 | `glyphs.js:262`；`field.js:166-195` |

### 2.2 骨架成套 SET-RIG

| 状态 | 用途 | 成员 | 代码 |
| --- | --- | --- | --- |
| idle | 待机 | 全部单位/关/城 | `rig.js:236-249` |
| walk | 行军 | 全部兵种 | `rig.js:250-265` |
| attack | 挥砍/重击/突刺/拉弓 | 四套 `style` | `rig.js:266-319` |
| hurt | 受击 | 全部兵种 | `rig.js:320-333` |
| die | 散架 | 全部兵种 | `rig.js:334-348` |
| spawn | 聚形 | 全部兵种 | `rig.js:349-362` |
| merge | 合流 | 同字同阶 | `rig.js:363-374` |

### 2.3 战场成套

| 成套 ID | 成员 | 说明 |
| --- | --- | --- |
| SET-FIELD-LANE | 三条兵道 | `layout.js:32/58-62` |
| SET-FIELD-FORT | 3 座关隘 | 可被拆/占，归属决定推进 |
| SET-FIELD-FX | 墨箭/墨花/受击/合流/占城/火油/破城 | `field.js:382-451` |
| SET-HUD | 资源条/兵牌/技能/补给/结果/选关/引导 | `hud.js` |
| SET-BOON | 16 关三选一词条 | `boons`（`app.js` 选词条；无独立美术） |

### 2.4 状态成套（本轮优化）

| 状态 | 视觉 | 代码 | 区分对象 |
| --- | --- | --- | --- |
| 阵营 | 玩家=脚下圆圈；敌军=脚下左向三角 | `field.js:290-311` | 敌我（灰度/色盲） |
| 字阶 | 脚下 1~3 个点，空位淡显 | `field.js:312-320` | 1/2/3 阶 |
| 可合流 | 脚下金色虚线圈 | `field.js:322-331` | 即将自动合成 |
| 残血 | 脚下红色下弧（呼吸） | `field.js:332-341` | HP <35% |

## 3. Sprite Sheet / 序列帧判定

| 元素 | Sprite Sheet | 序列帧 | 实际 |
| --- | --- | --- | --- |
| 13 个兵种字 | 否 | 否 | 笔画数据 + 骨骼形变 |
| 关/城 | 否 | 否 | 笔画数据 + idle |
| 墨箭/墨花 | 否 | 否 | 路径/粒子 |
| UI | 否 | 否 | 路径 + 文字 |
| 音频 | — | — | 11 WAV |

## 4. 动画用途对照

| 用途 | 本作对应 | 触发 | 代码 | 音频 |
| --- | --- | --- | --- | --- |
| idle | 呼吸 | 站立 | `rig.js:236` | 无 |
| walk | 迈步 | 移动 | `rig.js:250` | 无（脚步无音） |
| attack | 挥砍/重击/突刺/拉弓 | 接战 | `rig.js:266` | `hit`/`arrow` |
| hit | 后仰 | 受击 | `rig.js:320` | `hit` |
| death | 散架 | 死亡 | `rig.js:334` | `kill` |
| skill | 擂鼓 | 主动技能 | `rig.js`（attack 复用）+ `app.js` | `skill` |
| merge | 合流 | 同字同阶相撞 | `rig.js:363`；`battle.js:723-762` | `merge` |
| combine | 无 | 本作没有羁绊；对应「词条」在战前选择 | `app.js` boonOffer | `tap` |

## 5. 音频事件对照（全量）

| 事件 | 音频 | 调用点 | 备注 |
| --- | --- | --- | --- |
| BGM | 无 | — | 只有 SFX |
| 关卡出场 | `tap`/`deploy` | 开局 | 无专属出场音 |
| Boss 出场 | 无 | — | 本作没有 Boss 单位（只有关隘/主城） |
| 武将大招 | `skill` | `app.js:219/490` | 擂鼓 |
| 打击 | `hit` | `app.js:191/205/208` | 受击/火油/破城 |
| 受击 | `hit` | 同上 | — |
| 击杀 | `kill` | `app.js:193` | — |
| 合成 2 阶 | `merge` | `app.js:196` | 卒→士、甲→盾、弓→弩、走→奔 |
| 合成 3 阶 | `merge` | 同上 | 士→兵、戈→斧；**与 2 阶同一个音** |
| 组合 | 无 | — | 词条无音效 |
| 升级（墨） | `upgrade` | `app.js:217/505` | 墨升级，不是字阶 |
| 占城/占关 | `capture` | `app.js:200` | — |
| 出兵 | `deploy` | `app.js:214/550` | — |
| 远程 | `arrow` | `app.js:211` | 弓/弩/箭塔 |
| 胜负 | `win`/`lose` | `app.js:250` | 结算 |
| 点击 | `tap` | 20+ 处 | — |

### 覆盖核对

| 口径 | 结果 |
| --- | ---: |
| WAV 文件 | 11 |
| `FILES` 映射 | 11 |
| `RECIPES` | 11 |
| 有调用点 | 11 |
| 未引用 | 0 |
| 缺失 | 0 |
| 无 BGM | 已确认 |

## 6. 成套缺口

1. 字阶 2/3 合成共用 `merge.wav`，没有音高/音色变化。
2. 词条（boon）没有独立音效，选择时只有 `tap`。
3. 无 BGM、无脚步音；三路同时行军时只有视觉。
4. 关隘/主城被拆只有 `hit`/`capture`，没有「城门破」专属音。
5. 复杂字（关/城/将）在 30px 时笔画间距最小，仍是主要辨识风险（见 GAP P1）。

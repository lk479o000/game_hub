# ember-watch 成套元素表（ELEMENT_SETS）

> 对应 [ELEMENT_CATALOG.md](./ELEMENT_CATALOG.md)。本文件回答三件事：
> 1）哪些是 Sprite Sheet / 序列帧；2）哪些元素成套、成套状态如何变化；3）音频事件与动画用途的完整对照。

## 1. 资源形态结论：0 图集、0 序列帧

| 判断 | 证据 |
| --- | --- |
| 无 Sprite Sheet | 全项目没有 `resources.load`、`cc.resources`、`new Image()`、`Texture` 或图集 JSON；`painter.js` 只有 `ctx.beginPath/fill/stroke/ellipse/arc` 等路径绘制。 |
| 无序列帧 | 所有动作都由时间参数 `t` 与状态计时器（`life/maxLife`、`reactionTimer`、`atkAnim`）实时计算；没有 `{base}_{state}_NN.png` 命名或帧数组。 |
| 唯一的 `drawImage` | `painter.js:346-363` 把**背景**预渲染到离屏 canvas 再贴回，属于缓存，不是外部位图。 |
| 音效 | 23 个 WAV 由 `tools/gen-audio.js` 生成，运行时按 `name` 播放（`src/audio/bank.js`）。 |

因此下文的「成套」是**同一套绘制函数 + 同一套状态语义**的集合，而非图集帧组。

## 2. 成套元素表

### 2.1 棋盘成套 SET-BOARD

| 成套 ID | 成员 | 共享状态 | 变化维度 | 代码 |
| --- | --- | --- | --- | --- |
| SET-BOARD-FULL3 | EW-TILE-01..09 | 空/障碍/篝火/祭坛/选中/可合成/满充/堵塞 | 8 种布局（见 2.6） | `config.js:367-427`；`layout.js:27-57` |
| SET-BOARD-RING | 同上 | 同上 | 5×3、10 可放格 | `config.js:411-418` |
| SET-BOARD-LANE | 同上 | 同上 | 3×4、9 可放格 | `config.js:419-426` |

地块状态机：`空 → 放置符印 → 充能 0..need → 满充 → 开火 → 回到 0`；任何时刻可被空投箱置为「堵塞」，或被玩家拖拽/出售。

### 2.2 符印成套 SET-SIG-*

| 成套 ID | 成员（L1–L5） | 共享绘制 | 共享音频 | 差异维度 |
| --- | --- | --- | --- | --- |
| SET-SIG-SPEAR | 守夜矛 L1..L5 | 图标 `drawItemIcon('spear')` + 突刺动画 | `spear.wav` | 伤害 ×2.25^(L-1)；L1/L3/L5 穿刺 2/3/4；暴击/连击 |
| SET-SIG-BOW | 月牙弓 L1..L5 | 图标 + 三弧动画 | `bow.wav` | 伤害成长；L1/L3/L5 箭数 3/4/5 |
| SET-SIG-FLAME | 不灭火种 L1..L5 | 图标 + 火环 | `flame.wav` | 伤害成长；半径 +0.12/阶 |
| SET-SIG-HERB | 月光草 L1..L5 | 图标 + 治疗脉冲 | `herb.wav` | 治疗 ×1.8^(L-1)；羁绊 +25% |
| SET-SIG-HASTE | 疾行铃 L1..L5 | 图标 + 三环 | `haste.wav` | 加速倍率/时长；羁绊 +15% 时长 |
| SET-SIG-FROST | 霜纹符 L1..L5 | 图标 + 雪花环 | `frost.wav` | 伤害成长；半径 +0.15/阶；减速更强 |

**L1–L5 通用规则**：`MAX_LEVEL=5`（`config.js:25`）；属性倍率 `growthOf(type)^(level-1)`（`config.js:1082-1115`）；升阶只改数值与角标，不换图标造型。**没有 2–5 星独立音效**，L2–L5 合成统一播 `merge.wav`。

### 2.3 敌人成套 SET-ENM-*

| 成套 ID | 成员 | 共享状态层 | 差异 |
| --- | --- | --- | --- |
| SET-ENM-NORMAL | 苔团/迅狸/孢子蛾/壳甲虫/游魂/蚀根虫 | 血条、受击闪白、死亡粒子、击退/减速 | 各自体型/速度/抗性；壳甲虫/游魂目前共用苔团绘制 |
| SET-ENM-ELITE | 石背獾/枯枝巫 | 金色光环 + 「精英」+ 词缀环/字 | 体型/攻击方式/死亡分裂 |
| SET-ENM-BOSS | 古树守卫 | 红色大光环 + 「首领」+ 顶部 Boss 血条（`painter.js:2633-2696`） | 40s 狂暴、治疗减半 |
| SET-ENM-ESCORT | 提灯人 | 放大 1.22×、灯火范围、被围攻 | 护送阶段 `walk/hold/return` |

### 2.4 主角与特效成套

| 成套 ID | 成员 | 说明 |
| --- | --- | --- |
| SET-HERO | 守夜人 + 疾行 buff | 状态：idle / walk / 突刺反应 / 加速；朝向翻转 |
| SET-FX-PROJECTILE | 长矛弹道 / 月牙箭弹道 | 两种弹道共用 `drawProjectiles` 分支 |
| SET-FX-PARTICLE | 火花/烟团/死亡/余烬/治疗/环/飘字/抖屏 | `effects.js` 统一粒子池 |

### 2.5 UI 成套

| 成套 ID | 成员 | 共享样式 |
| --- | --- | --- |
| SET-UI-BATTLE | EW-UI-01..06、16 | 深色圆角面板 + 金色描边 + 10~17px 字号 |
| SET-UI-SHOP | EW-UI-07 | 卡牌 139×64、3 列 |
| SET-UI-MENU | EW-UI-08..13 | 标题衬线字 + 金色横幅 |
| SET-UI-RESULT | EW-UI-14..15 | 392×574 面板 + 诊断行 |
| SET-UI-ADS | EW-UI-17 | Mock 广告 372×236 + 2s 进度条 |

### 2.6 棋盘布局成套（8 套）

| 布局 ID | 名称 | 尺寸 | 可放格 | 障碍 | 代码 |
| --- | --- | --- | ---: | --- | --- |
| `full3` | 全 3×3 | 3×3 | 8 | 0 | `config.js:367-373` |
| `cross` | 十字阵 | 3×3 | 4 | 4 角 | `config.js:374-379` |
| `hedge` | 林障 3×3 | 3×3 | 6 | 2 | `config.js:380-387` |
| `gap` | 缺口 3×3 | 3×3 | 6 | 2 | `config.js:388-395` |
| `gate` | 铁栅 3×3 | 3×3 | 5 | 3 | `config.js:396-403` |
| `stagger` | 错位 3×3 | 3×3 | 5 | 3 | `config.js:404-410` |
| `ring` | 环廊 5×3 | 5×3 | 10 | 4 角 | `config.js:411-418` |
| `lane` | 窄道 3×4 | 3×4 | 9 | 2 | `config.js:419-426` |

## 3. Sprite Sheet / 序列帧判定表

| 元素 | Sprite Sheet？ | 序列帧？ | 实际形态 |
| --- | --- | --- | --- |
| 守夜人 | 否 | 否 | 路径实时绘制 + 参数化姿态 |
| 9 种敌人 | 否 | 否 | 同上 |
| 提灯人 | 否 | 否 | 同上 |
| 6 种符印图标/攻击 | 否 | 否 | 同上 |
| 弹道 | 否 | 否 | 同上 |
| 粒子/环/飘字 | 否 | 否 | 粒子系统 |
| 背景/树/灌木 | 否 | 否 | 预渲染离屏 canvas（缓存） |
| UI | 否 | 否 | 路径 + `fillText` |
| 音频 | — | — | 23 个 WAV（非序列） |

## 4. 动画用途对照（idle / walk / attack / hit / death / skill / merge / combine）

| 用途 | 本作对应 | 元素 | 代码 | 音频 |
| --- | --- | --- | --- | --- |
| idle | 待机呼吸/摆动 | 守夜人、全部敌人、提灯人 | `painter.js:482-667`、`693-862`、`869-953` | 无 |
| walk | 走格/推进 | 守夜人走格；敌人向篝火移动 | `painter.js:482`（`walk` 参数）、`699`（bob） | `step`（主角） |
| attack | 开火/冲撞 | 6 符印攻击动画；敌人 `atkAnim` 前冲；提灯人灼烧 | `painter.js:2201-2277`、`700`、`790-800` | `spear/bow/flame/frost/haste/herb`、`campfire` |
| hit | 受击 | 敌人闪白；主角反应 | `painter.js:876-887`、`697` | `hit` |
| death | 死亡 | 敌人爆散；提灯人倒下 | `effects.js:84-107`、`painter.js:1911-1916` | `kill` / `error` |
| skill | 号角/加速 | 号角全屏环；疾行铃/疾风 | `painter.js:1966-1972`、`2144-2172` | `horn` / `haste` |
| merge | 合成升阶 | 棋盘两枚同类型同阶合并；金环 + 「N 阶！」+ 正交相邻对金色括号 | `app.js:1340-1349`；`board.js:80-125`；`painter.js:1622-1664` | `merge` |
| combine | 羁绊组合 | 棋盘同时存在矛+弓 / 火+霜 / 草+铃，首次触发飘字 | `config.js:211-242`；`battle.js:814-860`；`app.js:1771-1786` | `clear`（复用） |

## 5. 音频事件对照（全量）

### 5.1 按事件类型

| 事件类型 | 本作事件 | 音频 | 调用点 | 备注 |
| --- | --- | --- | --- | --- |
| BGM | 无 | — | — | 项目没有 BGM，只有 SFX |
| 关卡出场 | 进入战斗/选关 | `click` | `app.js:404/413/420` 等 | 无专属「关卡出场」音 |
| 波次开始 | `waveStart` / 夜袭冲锋 | `wave` | `app.js:1412/1507/1729` | 每波一次 |
| Boss 出场 | 首领波开始 | `wave`（复用） | `app.js:1729` | **无专属 Boss 出场音**（差距项） |
| Boss 大招 | 无独立大招 | — | — | 首领只有狂暴/冲撞，沿用 `campfire` |
| 武将大招 | 无武将；对应「号角」 | `horn` | `app.js:1741` | 全屏减速 |
| 打击 | 符印开火 | `spear`/`bow`/`flame`/`frost`/`haste`/`herb` | `app.js:1620-1637` | 按 kind 分 |
| 受击 | 敌人受伤/分裂 | `hit` | `app.js:1434/1561` | 90ms 级高频，manifest 降增益 |
| 合成 2–5 星 | L1→L2…L4→L5 | `merge` | `app.js:1175/1346` | **单一音效，无按阶变调** |
| 组合 | 3 组羁绊首次生效 | `clear` | `app.js:1782` | 复用守波音 |
| 升级 2–5 星 | 同「合成」 | `merge` | 同上 | 无独立升级音 |
| 充能 | 踩格 +1 | `charge` | `app.js:1370` | 高频，增益 0.34 |
| 购买/出售 | 商店 | `buy` | `app.js:703/738/924/1336/1384/1497` | — |
| 篝火受击 | 冲撞 | `campfire` | `app.js:1516/1587` | — |
| 胜负 | victory/defeat | `win`/`lose` | `app.js:1749/1756` | — |
| 失败诊断 | 天亮/耐久 | `lose` | `app.js:1454` | — |
| 无效操作 | 各类 reject | `error` | 15 处（见目录） | — |
| 主角环境 | 靠近怪/符印/篝火 | `hero_monster`/`hero_sigil`/`hero_campfire` | `app.js:1648-1653` | 3 个独立音 |
| 提灯人 | 倒下/抵达 | `error`/`herb` | `app.js:1687/1701` | — |

### 5.2 音频覆盖核对

| 口径 | 结果 |
| --- | ---: |
| `assets/audio/*.wav` | 23 |
| `manifest.js` 声明 | 23 |
| 有 `playSound(name)` 调用点 | 23 |
| 未被引用的文件 | **0** |
| 被引用但不存在的文件 | **0** |
| 无 BGM | 已确认（`audio/manifest.js` 只有 SFX） |

## 6. 成套缺口（本轮优化后）

1. ~~`SET-ENM-NORMAL` 中 EW-ENM-04/05 共用 EW-ENM-01 的绘制~~ → 已拆为 `drawShieldling` / `drawWisp`。
2. `SET-ENM-ELITE/BOSS` 的层级区分依赖光环颜色 + 文字；本轮已加菱形/六边冠形状码，仍建议在 5×3 大棋盘复核尺寸。
3. `SET-BOARD` 的「可合成」已加正交配对括号 + 小金点；非相邻对仍只有虚线，且最多显示 4 对（其余显示计数）。
4. `SET-SIG-*` 的 L2–L5 没有独立音高/音色，合成反馈相同（未做）。
5. `combine`（羁绊）复用 `clear.wav`，与「守波」听感冲突（未做）；HUD 也还没有常驻羁绊 chip。

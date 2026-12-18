# ember-watch 元素目录（ELEMENT_CATALOG）

> 项目：`game-Douyin/ember-watch`（篝火守夜人 v2.15.0）
> 口径：设计分辨率 480×854；棋盘 `step` 由 `src/render/layout.js:27-48` 动态计算，3×3 默认 `step≈54`、格 50×50。表中「像素尺寸」为该默认值下的逻辑像素，实际随屏宽等比缩放（360 宽约 ×0.75）。
> **本项目没有任何运行期位图、图集或序列帧**：`painter.js` 的 56 个 `draw*` 函数 + `render()` 入口全部用 Canvas 路径实时绘制。因此「帧数 / FPS / 锚点」按程序化元素填写为「实时/无序列帧」，不虚构帧率。
> 音频文件 23 个，全部有调用点（见第 7 节，23/23 归类）。

ID 约定：`EW-<类别>-<编号>`；成套 ID 见 [ELEMENT_SETS.md](./ELEMENT_SETS.md)。

## 1. 棋盘与地块（EW-TILE）

| ID | 名称 | 类型 | 玩法作用 | 代码引用 | 资源/帧 | 像素尺寸 | 帧数/FPS | 锚点/循环 | 音频 | 触发 | 成套 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| EW-TILE-01 | 空格 | 地块 | 可放置符印；准备阶段显示「放 XX/选符印」，战斗中显示「战斗」 | `src/render/painter.js:1807-1838` | 程序化 | 50×50 | 1 / 实时 | 左上角；循环 | 无 | 始终 | SET-BOARD |
| EW-TILE-02 | 障碍格 | 地块 | 不可放置、不可通行；石堆+灌木+「障碍」 | `painter.js:1771-1798`（分支 `1432-1433`） | 程序化 | 50×50 | 1 / 实时 | 左上角 | 无 | 布局 `blocked` | SET-BOARD |
| EW-TILE-03 | 篝火格 | 地块 | 世界原点；怪物目标；显示篝火血条 | `painter.js:1947-1979` | 程序化 | 50×50；火焰约 42×54 | 实时，火焰由 `t` 摆动 | 左上角 + 火焰底边 | `campfire`（被撞） | 敌人抵达结界冲撞 | SET-BOARD |
| EW-TILE-04 | 余烬祭坛 | 地块 | L7/L9 指定格首次购买直接 2 阶；用后变暗 | `painter.js:1669-1701` | 程序化 | 50×50；环半径 0.42×格 | 实时旋转（`elapsed*0.3`） | 格中心 | 无（购买走 `buy`） | 关卡带 `altar` | SET-BOARD |
| EW-TILE-05 | 空投堵塞格 | 状态覆盖 | 被空投箱压住，倒计时内不充能 | `painter.js:1910-1919` | 程序化遮罩 | 全格；标签 50×20 | 1 / 实时 | 格中心 | `error`（放置堵塞） | `lockTimer>0` | SET-BOARD |
| EW-TILE-06 | 选中/拖拽高亮 | 状态覆盖 | 选中格金框；拖拽目标绿/红框表示可否合并 | `painter.js:1703-1717` | 程序化描边 | 格 +4px | 1 / 实时 | 左上角 | 无 | `app.selection` / `app.drag` | SET-BOARD |
| EW-TILE-07 | 可合成括号 | 状态覆盖 | 参与任一可合并对的格子金色呼吸描边；**正交相邻的一对**额外画金色括号 + 左上小金点，直接回答「谁和谁合」 | `painter.js:1849-1860`（呼吸边）、`painter.js:1864-1868`（稀有度边）、`painter.js:1622-1664`（配对括号） | 程序化 | 格内 2.5px 线；括号 3px | 实时（sin 5） | 左上角 | `merge`（成功后） | `mergeablePairs()` | SET-BOARD |
| EW-TILE-08 | 满充待发边 | 状态覆盖 | 充能满，下一次踩格即开火 | `painter.js:1921-1929` | 程序化 | 格内 2.2px 线 | 实时（sin 6） | 左上角 | 无（开火走符印音） | `charge>=need` | SET-BOARD |
| EW-TILE-09 | 走位暗角/结界 | 场景 | 棋盘外方环，怪物出生与推进参照 | `painter.js:1571-1594`、`2055-2092` | 程序化 | 全屏 | 实时 | 屏幕 | 无 | 始终 | SET-BOARD |

## 2. 符印（EW-SIG）

6 种符印 × 5 阶 × 6 稀有度。稀有度只影响成长倍率与边框/底色（`src/core/config.js:100-107`），不改图标造型；阶数由角标「稀有度名+阶」表示（`painter.js:1878-1885`）。

| ID | 名称 | 类型 | 玩法作用 | 代码引用（定义 / 图标 / 攻击动画） | 资源/帧 | 像素尺寸 | 帧数/FPS | 锚点/循环 | 音频 | 触发 | 成套 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| EW-SIG-01 | 守夜矛 | 单体穿刺 | 向最近敌人掷矛，贯穿 2 个目标；1/3/5 阶穿刺数递增 | `config.js:153-160` / `painter.js:1993-2014` / `1978-1996` | 程序化 | 图标 34×34（×k）；格子 50 | 实时，攻击 0.28s | 格中心；循环 | `spear` 0.26s | 充能 2 次后开火 `app.js:1637` | SET-SIG-SPEAR |
| EW-SIG-02 | 月牙弓 | 多目标连射 | 连射 3 箭（每 2 阶 +1），优先不同目标 | `config.js:161-168` / `painter.js:2015-2042` / `1997-2006` | 程序化 | 图标 34×34 | 实时，攻击 0.20s | 格中心 | `bow` 0.20s | 充能 2 次 `app.js:1637` | SET-SIG-BOW |
| EW-SIG-03 | 不灭火种 | 范围灼烧 | 以篝火为中心火环，范围伤害；每阶半径 +0.12 | `config.js:169-176` / `painter.js:2043-2055` / `2007-2012` | 程序化 | 图标 34×34；火环半径 3.0~3.5 格 | 实时，0.28s 环 | 格中心；火环循环 | `flame` 0.55s | 充能 3 次 `app.js:1620` | SET-SIG-FLAME |
| EW-SIG-04 | 月光草 | 治疗 | 恢复篝火耐久；羁绊「守望」+25% | `config.js:177-184` / `painter.js:2056-2080` / `2013-2018` | 程序化 | 图标 34×34 | 实时，0.28s 脉冲 | 格中心 | `herb` 0.42s | 充能 3 次 `app.js:1607` | SET-SIG-HERB |
| EW-SIG-05 | 疾行铃 | 加速 | 守夜人移速 ×1.3 持续 3.6s | `config.js:185-192` / `painter.js:2081-2109` / `2019-2026` | 程序化 | 图标 34×34 | 实时，0.28s 三环 | 格中心 | `haste` 0.50s | 充能 4 次 `app.js:1633` | SET-SIG-HASTE |
| EW-SIG-06 | 霜纹符 | 冻结减速 | 外围减速 4s；命中叠霜盾；可钉住精英 | `config.js:193-200` / `painter.js:2110-2133` / `2027-2046` | 程序化 | 图标 34×34；范围 4.2~4.8 格 | 实时，0.28s 六角雪花 | 格中心 | `frost` 0.52s | 充能 3 次 `app.js:1625` | SET-SIG-FROST |

**符印成套内部状态**（每个 SET-SIG 都含）：

| 状态 | 视觉 | 代码 |
| --- | --- | --- |
| L1–L5 | 左上角「稀有度+阶」标签；图标不变 | `painter.js:1878-1885` |
| 稀有度 | 边框/底色按白绿蓝橙红彩；高阶更粗 | `painter.js:1864-1868`；`config.js:100-107` |
| 充能 0..need | 底部 need 段进度条 + 右上 `x/need` | `painter.js:1887-1908` |
| 满充 | 整格金色呼吸 + 「充能完成」飘字 | `painter.js:1921-1929`；`app.js:1362-1372` |
| 开火 | 6 种独立攻击动画（矛/箭/火环/治疗/三环/雪花） | `painter.js:2201-2277` |
| 锁定 | 暗罩 + 「堵塞 Ns」 | `painter.js:1910-1919` |

## 3. 敌人（EW-ENM）

基础数值见 `src/core/config.js:256-325`；绘制分发 `painter.js:794-800`。身体半径 `r = enemy.radius × worldScale`（worldScale≈54）。

| ID | 名称 | 类型/层级 | 玩法作用 | 代码引用 | 资源/帧 | 像素尺寸 | 帧数/FPS | 锚点/循环 | 音频 | 触发 | 成套 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| EW-ENM-01 | 苔团 | 普通 | 基础杂兵；被石背獾死亡分裂 | `config.js:257-262` / `painter.js:998-1051` | 程序化 | r≈8.6px，含耳约 24×22 | 实时；走路 bob | 身体中心；影子 +0.8r | `hit`/`kill` | 受击/死亡 | SET-ENM-NORMAL |
| EW-ENM-02 | 迅狸 | 普通 | 高速低血；冲锋 | `config.js:263-268` / `painter.js:1191-1262` | 程序化 | r≈7px，含尾约 26×16 | 实时；尾巴摆动 | 身体中心；按 x 朝向翻转 | `hit`/`kill` | 同上 | SET-ENM-NORMAL |
| EW-ENM-03 | 孢子蛾 | 普通 | 远程/悬浮，站得稍远 | `config.js:269-274` / `painter.js:1380-1445` | 程序化 | r≈8.1px，翅展约 28 | 实时；翅膀扇动 | 身体中心 | `hit`/`kill` | 同上 | SET-ENM-NORMAL |
| EW-ENM-04 | 壳甲虫 | 普通 | 慢、肉、抗击退/减速；消耗单体爆发 | `config.js:279-284` / `painter.js:1057-1131`（`drawShieldling`） | 程序化 | r≈10.3px | 实时 | 身体中心 | `hit`/`kill` | 同上 | SET-ENM-NORMAL |
| EW-ENM-05 | 游魂 | 普通 | 快、脆、站得远；逼射程覆盖 | `config.js:289-294` / `painter.js:1133-1189`（`drawWisp`） | 程序化 | r≈6.5px | 实时 | 身体中心 | `hit`/`kill` | 同上 | SET-ENM-NORMAL |
| EW-ENM-06 | 蚀根虫 | 普通（特殊） | 活够久结茧羽化为石背獾；冻结可打断 | `config.js:300-306` / `painter.js:1263-1308` | 程序化 | r≈10.8px | 实时；结茧环 | 身体中心；结茧进度环 | `merge`（羽化）/`error`（冻） | `evolveAfter>0` | SET-ENM-SPECIAL |
| EW-ENM-07 | 石背獾 | 精英 | 死亡裂成 3 只苔团；可带 3 词缀 | `config.js:307-312` / `painter.js:1309-1379` | 程序化 | r≈11.3px | 实时 | 身体中心 | `kill`/`merge`（词缀） | 死亡/词缀 | SET-ENM-ELITE |
| EW-ENM-08 | 枯枝巫 | 精英 | 远程施法；可带 3 词缀 | `config.js:313-318` / `painter.js:1446-1505` | 程序化 | r≈10.3px | 实时 | 身体中心 | `kill`/`merge` | 死亡/词缀 | SET-ENM-ELITE |
| EW-ENM-09 | 古树守卫 | 首领 | 640 血；40s 后狂暴；治疗减半 | `config.js:319-324` / `painter.js:1506-1570` | 程序化 | r≈16.2px | 实时；根须摆动 | 身体中心 | `campfire`（死亡特写）/`kill` | 首领死亡 | SET-ENM-BOSS |
| EW-ENM-10 | 提灯人 | 护送目标 | L5 护送，守住给补给；被围攻击 | `painter.js:912-996`；绘制序 `2121-2129` | 程序化 | 1.22× 放大，约 28×40 | 实时；提灯晃动 | 脚底中心 | `error`（倒下）/`herb`（抵达） | 护送事件 | SET-ENM-ESCORT |

**敌人通用状态层**（每个敌人可叠加，全部程序化）：

| 状态 | 视觉 | 代码 | 音频 |
| --- | --- | --- | --- |
| 普通 | 无光环；受伤后血条 | `painter.js:890-904` | `hit` |
| 精英 | 金色椭圆光环 + 「精英」文字 + 加宽血条 + 脚下菱形码 | `painter.js:671-691`、`895-898`、`697-729` | `merge`（词缀出现） |
| 首领 | 红色更大光环 + 「首领」+ 1.45× 血条 + 脚下六边冠码 | 同上 | `campfire`/`kill` |
| 词缀 铁壁/疾行/再生 | 外圈彩色环 + 头顶单字（壁/疾/生） | `painter.js:782-793`、`802-806` | `merge` |
| 夜袭冲锋 | 红色冲锋环 | `painter.js:795-804` | `wave` |
| 寒霜易感速度线 | 左侧 3 条蓝速度线 | `painter.js:805-818` | 无 |
| 结茧进度 | 头顶完整环 + 进度弧；冻住变蓝 + 「冻」 | `painter.js:851-869` | `merge` |
| 钉住 | 脚下冰钉圈 + 4 根冰刺 | `painter.js:883-899` | 无 |
| 暴击瞬间 | 金色闪边 | `painter.js:901-912` | 无 |
| 受击闪白 | 白色加亮 + 描边 | `painter.js:914-925` | `hit` |
| 贴脸燃烧 | 脚下橙色火光 | `painter.js:871-881` | `campfire` |

## 4. 主角与弹道（EW-HERO / EW-FX）

| ID | 名称 | 类型 | 玩法作用 | 代码引用 | 资源/帧 | 像素尺寸 | 帧数/FPS | 锚点/循环 | 音频 | 触发 | 成套 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| EW-HERO-01 | 守夜人 | 主角 | 沿巡逻路线走格，踩符印充能；靠近怪物会突刺反应 | `painter.js:482-667`；调用 `2402-2408` | 程序化 | scale 0.46，约 37px 高 | 实时；idle 呼吸 / walk 摆动 / 突刺 | 身体中心（影子 +24×scale）；朝向翻转 | `step`/`hero_*` | 走格/进入格 | SET-HERO |
| EW-HERO-02 | 疾行 buff | 状态 | 移速提升，脚下青环 + 拖影 + HUD 计时条 | `painter.js:2372-2400`、`2329-2336` | 程序化 | 环半径 36px | 实时 | 脚下 | `haste` | `heroBuffTimer>0` | SET-HERO |
| EW-FX-01 | 长矛弹道 | 弹道 | 直线蓝色拖尾 + 箭头 | `painter.js:2167-2195` | 程序化 | 长约 36px | 实时 | 弹道中心 | `spear` | 守夜矛开火 | SET-FX-PROJECTILE |
| EW-FX-02 | 月牙箭弹道 | 弹道 | 月牙拖尾 + 弧形箭头 | `painter.js:2145-2166` | 程序化 | 约 20×16 | 实时 | 弹道中心 | `bow` | 月牙弓开火 | SET-FX-PROJECTILE |
| EW-FX-03 | 火花 | 粒子 | 购买/命中/充能反馈 | `effects.js:43-62` | 程序化 | 2~4px 粒子 | 实时 | 世界坐标 | `buy`/`hit`/`charge` | 事件 | SET-FX |
| EW-FX-04 | 烟团 | 粒子 | 死亡/飘散 | `effects.js:63-83` | 程序化 | 3~8px | 实时 | 世界坐标 | `kill` | 死亡 | SET-FX |
| EW-FX-05 | 死亡爆散 | 粒子 | 敌人死亡 | `effects.js:84-107` | 程序化 | 按敌人 scale | 实时 | 敌人坐标 | `kill` | 死亡 | SET-FX |
| EW-FX-06 | 余烬 | 粒子 | 篝火/火环 | `effects.js:108-125` | 程序化 | 2~5px | 实时 | 世界坐标 | `flame` | 火环/篝火 | SET-FX |
| EW-FX-07 | 治疗光点 | 粒子 | 月光草/修补 | `effects.js:126-142` | 程序化 | 2~6px | 实时 | 世界坐标 | `herb` | 治疗 | SET-FX |
| EW-FX-08 | 环 | 特效 | 购买/合成/波次/技能范围 | `effects.js:143-152` | 程序化 | 20~132px | 实时 | 世界坐标 | 视事件 | 事件 | SET-FX |
| EW-FX-09 | 飘字 | 特效 | 伤害/治疗/阶数/提示 | `effects.js:153-166` | 程序化 | 9~13px 字号 | 实时 | 世界坐标 | 无 | 事件 | SET-FX |
| EW-FX-10 | 抖屏/闪屏 | 全屏 | 火环/失败/波次 | `effects.js:167-184` | 程序化 | 全屏 | 实时 | 屏幕 | 视事件 | 事件 | SET-FX |

## 5. UI 元素（EW-UI）

| ID | 名称 | 玩法作用 | 代码引用 | 尺寸（480×854 逻辑） | 音频 | 成套 |
| --- | --- | --- | --- | --- | --- | --- |
| EW-UI-01 | 战斗 HUD | 关卡名/波次节点/金币/暂停/倍速/波次状态/首领血条 | `painter.js:2521-2696` | 顶部 0–148 | `click` | SET-UI-BATTLE |
| EW-UI-02 | 波次状态条 | 当前波、剩余怪、倒计时 | `painter.js:2858-2913` | 240,101；条 118×6 | 无 | SET-UI-BATTLE |
| EW-UI-03 | 波次预览 | 下一波构成 | `painter.js:2914-2938` | y=712 | 无 | SET-UI-BATTLE |
| EW-UI-04 | 号角按钮 | 全场减速 3.5s，CD 20s | `painter.js:2747-2777` | 54,778 r=34 | `horn` | SET-UI-BATTLE |
| EW-UI-05 | 篝火球 | 耐久/护罩 | `painter.js:2778-2857` | 426,774 r=38 | `campfire` | SET-UI-BATTLE |
| EW-UI-06 | 补给按钮 | 修补/疾风 | `painter.js:2697-2746` | 112/248,656 120×38 | `herb`/`haste` | SET-UI-BATTLE |
| EW-UI-07 | 商店 | 6 符印卡、刷新、出售撤销、开战 | `painter.js:2939-3098` | 面板 452×238 | `buy`/`click`/`error` | SET-UI-SHOP |
| EW-UI-08 | 开始页 | 标题、开始、玩法、天赋、声音 | `painter.js:3256-3372` | 280×64 等 | `click` | SET-UI-MENU |
| EW-UI-09 | 天赋页 | 4 张天赋卡、重置 | `painter.js:3373-3437` | 384×96/卡 | `click` | SET-UI-MENU |
| EW-UI-10 | 玩法说明 | 6 页图文 | `painter.js:3438-3498` | 412×690 | `click` | SET-UI-MENU |
| EW-UI-11 | 选关页 | 13 关两列、月卡入口 | `painter.js:3506-3637` | 368×82/行 | `click` | SET-UI-MENU |
| EW-UI-12 | 携带页 | 6 符印卡、羁绊预览、开战 | `painter.js:3638-3743` | 184×78/卡 | `click` | SET-UI-MENU |
| EW-UI-13 | 新符印引导卡 | 首次获得符印说明 | `painter.js:3744-3792` | 384×478 | `clear` | SET-UI-MENU |
| EW-UI-14 | 结算页 | 胜负、诊断、数字、换阵容/下一关 | `painter.js:3793-3902` | 392×574 | `win`/`lose` | SET-UI-RESULT |
| EW-UI-15 | 暂停页 | 继续/重开/返回 | `painter.js:3903-3917` | 340×336 | `click` | SET-UI-RESULT |
| EW-UI-16 | Toast | 一行提示 | `painter.js:3966-3997` | y≈760 | 无 | SET-UI-BATTLE |
| EW-UI-17 | Mock 广告 | 2 秒倒计时领取 | `painter.js:3144-3166`、`2871-2899` | 372×236 | `click` | SET-UI-ADS |

## 6. 场景装饰（EW-DECOR）

| ID | 名称 | 代码引用 | 尺寸 | 说明 |
| --- | --- | --- | --- | --- |
| EW-DECOR-01 | 森林背景 | `painter.js:160-268`、`346-363` | 480×854 + bleed | 预渲染到离屏 canvas 缓存（`ensureBackground`） |
| EW-DECOR-02 | 树 | `painter.js:269-305` | 约 60×110 | 两层树线，四面出怪 |
| EW-DECOR-03 | 灌木 | `painter.js:306-323` | 约 30×20 | 边界装饰 |
| EW-DECOR-04 | 萤火虫 | `painter.js:364-386` | 2~3px | 16 只，循环 |
| EW-DECOR-05 | 篝火火焰 | `painter.js:387-481` | 约 42×54 | 三层火舌 + 光晕 |
| EW-DECOR-06 | 结界/接近雾 | `painter.js:1571-1594`、`2055-2092` | 全屏 | 怪物推进参照 |

## 7. 音频元素（EW-AUD，23/23）

全部为 `tools/gen-audio.js` 预生成 WAV（22050Hz / 16bit / 单声道）；浏览器与 tt 共用 `assets/audio/`。**无 BGM**。

| ID | 文件 | 时长 | 触发（代码） | 用途 |
| --- | --- | ---: | --- | --- |
| EW-AUD-01 | click.wav | 0.07s | `app.js:374` 等 UI 按钮 | UI 点击 |
| EW-AUD-02 | step.wav | 0.11s | `app.js:1642` `heroStep` | 守夜人走格 |
| EW-AUD-03 | merge.wav | 0.42s | `app.js:1175/1346/1429/1441/1481` | 合成/词缀/羽化 |
| EW-AUD-04 | buy.wav | 0.24s | `app.js:703/738/924/1336/1384/1497` | 购买/撤销 |
| EW-AUD-05 | spear.wav | 0.26s | `app.js:1637` | 守夜矛开火 |
| EW-AUD-06 | bow.wav | 0.20s | `app.js:1637` | 月牙弓开火 |
| EW-AUD-07 | flame.wav | 0.55s | `app.js:1620` | 火环 |
| EW-AUD-08 | herb.wav | 0.42s | `app.js:1393/1607/1701` | 治疗/修补/提灯抵达 |
| EW-AUD-09 | hit.wav | 0.09s | `app.js:1434/1561` | 敌人受击/分裂 |
| EW-AUD-10 | kill.wav | 0.32s | `app.js:1575` | 敌人死亡（非首领） |
| EW-AUD-11 | campfire.wav | 0.42s | `app.js:1516/1587` | 篝火被撞/首领死亡 |
| EW-AUD-12 | wave.wav | 0.62s | `app.js:1412/1507/1729` | 波次开始/夜袭冲锋 |
| EW-AUD-13 | clear.wav | 0.60s | `app.js:993/1309/1735/1782` | 守波/新符印卡/收尾 |
| EW-AUD-14 | charge.wav | 0.24s | `app.js:1370` | 踩格充能 |
| EW-AUD-15 | haste.wav | 0.50s | `app.js:1402/1633` | 疾风/疾行铃 |
| EW-AUD-16 | frost.wav | 0.52s | `app.js:1625` | 霜纹冻结 |
| EW-AUD-17 | horn.wav | 0.62s | `app.js:1741` | 号角 |
| EW-AUD-18 | win.wav | 0.95s | `app.js:1749` | 胜利 |
| EW-AUD-19 | lose.wav | 1.05s | `app.js:1454/1756` | 失败/天亮 |
| EW-AUD-20 | error.wav | 0.16s | `app.js:464/716/742/906/939/963/1065/1072/1168/1353/1420/1475/1603/1687/1723` | 无效操作/失败反馈 |
| EW-AUD-21 | hero_monster.wav | 0.20s | `app.js:1648` | 主角靠近怪物 |
| EW-AUD-22 | hero_sigil.wav | 0.35s | `app.js:1650` | 主角经过符印 |
| EW-AUD-23 | hero_campfire.wav | 0.28s | `app.js:1653` | 主角靠近篝火 |

## 8. 视觉函数 100% 归类（56 个 draw* + render）

| 函数（行号） | 归属 ID | 函数（行号） | 归属 ID |
| --- | --- | --- | --- |
| drawTree 269 | EW-DECOR-02 | drawBush 306 | EW-DECOR-03 |
| drawBackground 346 | EW-DECOR-01 | drawFireflies 364 | EW-DECOR-04 |
| drawFire 404 | EW-DECOR-05 | drawHero 482 | EW-HERO-01 |
| drawTierAura 671 | EW-ENM 状态层 | drawTierMark 697 | EW-ENM 层级形状码 |
| drawEnemy 731 | EW-ENM-01..09 | drawEscort 912 | EW-ENM-10 |
| drawMite 998 | EW-ENM-01 | drawShieldling 1057 | EW-ENM-04 |
| drawWisp 1133 | EW-ENM-05 | drawRunner 1191 | EW-ENM-02 |
| drawGrub 1263 | EW-ENM-06 | drawBrute 1309 | EW-ENM-07 |
| drawSpore 1380 | EW-ENM-03 | drawShaman 1446 | EW-ENM-08 |
| drawTreant 1506 | EW-ENM-09 | drawBarrier 1571 | EW-DECOR-06 |
| drawBoard 1596 | EW-TILE-01..09 | drawObstacleCell 1771 | EW-TILE-02 |
| drawTile 1801 | EW-TILE-01/05..08 + EW-SIG | drawCampfireCell 1947 | EW-TILE-03 |
| drawItemIcon 1984 | EW-SIG-01..06 | drawProjectiles 2137 | EW-FX-01/02 |
| drawAttackAnim 2201 | EW-SIG-01..06 | drawApproachMist 2283 | EW-DECOR-06 |
| drawBattleScene 2322 | 战斗合成入口 | drawCoinIcon 2453 | EW-UI-01 |
| drawHornIcon 2478 | EW-UI-04 | drawHud 2521 | EW-UI-01 |
| drawSupply 2697 | EW-UI-06 | drawHornButton 2747 | EW-UI-04 |
| drawBaseOrb 2778 | EW-UI-05 | drawWaveStatus 2858 | EW-UI-02 |
| drawWavePreview 2914 | EW-UI-03 | drawShop 2939 | EW-UI-07 |
| drawAdButtons 3099 | EW-UI-17 | drawTutorial 3128 | EW-UI-10 |
| drawAdOverlay 3144 | EW-UI-17 | drawHint 3167 | EW-UI-16 |
| drawButton 3186 | EW-UI-07/08/14 | drawPanel 3209 | EW-UI-07/08/14 |
| drawSectionTitle 3240 | EW-UI-07/08 | drawStartScene 3256 | EW-UI-08 |
| drawSoundToggle 3335 | EW-UI-08 | drawTalentScene 3373 | EW-UI-09 |
| drawTalentCard 3398 | EW-UI-09 | drawGuide 3438 | EW-UI-10 |
| drawLevelSelect 3506 | EW-UI-11 | drawLoadout 3638 | EW-UI-12 |
| drawSigilIntro 3744 | EW-UI-13 | drawResult 3793 | EW-UI-14 |
| drawPause 3903 | EW-UI-15 | drawToast 3966 | EW-UI-16 |
| render 3918 | 场景路由 | — | — |

> 未归类项：0。56 个 draw 函数全部落到 ID；`render()` 是路由入口，不单独出元素。
> 本轮已拆出 `drawShieldling` / `drawWisp`，壳甲虫与游魂不再共用苔团绘制。

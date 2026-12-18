# ink-siege 元素目录（ELEMENT_CATALOG）

> 项目：`game-Douyin/ink-siege`（墨临城下 v2.15.0）；原生 JS + Canvas 2D。
> 口径：设计分辨率 480×854；尺寸遵循 `docs/美术尺寸规范.md` 与 `RULE.unitToCityDrawn=0.40`。
> **运行期位图 0、音频文件 34**；`assets/ref-art/` 16 张是解包参照，不参与运行（见第 8 节）。所有战斗美术由 `src/render/{units,field,pen,hud,ui,guide}.js` 实时绘制。
> ID：`IS-<类别>-<编号>`。

## 1. 兵种（IS-UNIT）

定义：`src/core/config.js:96-102`（5 主兵种）+ `173-176`（3 特殊）；绘制：`src/render/units.js:35-299`。

| ID | 名称 | 类型 | 玩法作用 | 代码引用 | 资源/帧 | 像素尺寸 | 帧数/FPS | 锚点/循环 | 音频 | 触发 | 成套 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| IS-UNIT-01 | 枪兵 | 近战 | 克骑；3.2 墨 | `config.js:97` / `units.js:35`（`cls==='spear'` 段） | 程序化 | 兵高 = 城可见直径 × 0.40 | 实时；walk sin(7t)、atk sin(11t) | 脚底中心；行走循环 | `deploy` / `hit` | 出兵/受击 | SET-UNIT-CORE |
| IS-UNIT-02 | 骑兵 | 高速近战 | 克盾；4.3 墨，速度 110 | `config.js:98` / `units.js:52-100` | 程序化 | 同上，含马/枪溢出 | 实时；四腿摆动 + 马头 | 脚底中心 | `deploy`/`cav` | 出兵/卡面 | SET-UNIT-CORE |
| IS-UNIT-03 | 盾兵 | 坦克 | 克弓；5.3 墨 | `config.js:99` / `units.js`（`cls==='shield'`） | 程序化 | 同上 | 实时 | 脚底中心 | `deploy`/`shield` | 出兵/卡面 | SET-UNIT-CORE |
| IS-UNIT-04 | 弓兵 | 远程 | 克枪；射程 94 | `config.js:100` / `units.js`（`cls==='bow'`） | 程序化 | 同上 | 实时；拉弓 | 脚底中心 | `deploy`/`bow` | 出兵/卡面 | SET-UNIT-CORE |
| IS-UNIT-05 | 剑侠 | 高机动近战 | 克弓、怕枪；3.4 墨，速度 131 | `config.js:101` / `units.js`（`cls==='sword'`） | 程序化 | 同上 | 实时；突进 | 脚底中心 | `deploy`/`sword` | 出兵/卡面 | SET-UNIT-CORE |
| IS-UNIT-06 | 野猪 | 召唤物 | 冲撞；4.6 墨 | `config.js:174` / `units.js` | 程序化 | 同上 | 实时 | 脚底中心 | `cav` | 野猪卡 | SET-UNIT-SPECIAL |
| IS-UNIT-07 | 鬼兵 | 召唤物 | 高速脆皮；2.0 墨，速度 140 | `config.js:175` / `units.js` | 程序化 | 同上 | 实时；飘移 | 脚底中心 | `ghost` | 百鬼/野怪 | SET-UNIT-SPECIAL |
| IS-UNIT-08 | 野怪 | 召唤物 | 中立野怪；3.0 墨 | `config.js:176` / `units.js` | 程序化 | 同上 | 实时 | 脚底中心 | `ghost` | 野怪卡 | SET-UNIT-SPECIAL |

兵种通用状态：移动/接战/受击（`alpha=0.55+0.45*ratio`，`scale=0.72+0.28*ratio`）、披甲（3 级城出兵，荆棘伤害减半，`config.js:86-88`）、残血淡出。**无独立死亡动画**：墨量归零即移除（`field.js` 战斗段）。

## 2. 城池（IS-CITY）

类型：`config.js:126-135`；绘制：`units.js:372-534`。7 类型 × 5 层级（`garrisonCap`/`cityHp`/`popNeed` 见 `config.js:37-44`）。

| ID | 类型 | 玩法作用 | 产出 | 代码引用 | 像素尺寸 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| IS-CITY-01 | 攻击城（攻） | 全军伤害 +15%~24% | 剑侠 | `config.js:128` / `units.js:372` | 城径按地图缩放；密图最小约 9px | 归属色墨团 + 类型角标「攻」 |
| IS-CITY-02 | 防御城（守） | 全军减伤 +15%~24% | 盾兵 | `config.js:129` | 同上 | 角标「守」 |
| IS-CITY-03 | 资源城（粮） | 回墨 +0.25~0.4/秒 | 枪兵 | `config.js:130` | 同上 | 角标「粮」 |
| IS-CITY-04 | 驿站（驿） | 全军移速 +10%~16% | 骑兵 | `config.js:131` | 同上 | 角标「驿」 |
| IS-CITY-05 | 弩城（弩） | 城池自动放箭 | 弓兵 | `config.js:132` | 同上 | 角标「弩」 |
| IS-CITY-06 | 医城（医） | 脱战部队回墨 | 盾兵 | `config.js:133` | 同上 | 角标「医」 |
| IS-CITY-07 | 中央大城（要） | 三系加成 + 自动放箭 | 剑侠 | `config.js:134` | 同上，带塔影 | 角标「要」 |

城池状态层（全部程序化）：

| 状态 | 视觉 | 代码 | 音频 |
| --- | --- | --- | --- |
| 己方/敌方 | 归属色墨团 + 实线层级环 + `a~e` 层级字母 | `units.js:372-470` | `capture`（易主） |
| 空城 | 宣纸色墨团 + 极淡虚环 + 人口弧 | `units.js:440-520` | `capture` |
| 无主 NPC | 灰色双虚环 + 城头降旗 + 「降」字 | `units.js:456-486` | `capture`/`gate` |
| 正在升级 | 下一层虚环 + 人口进度弧 + `pop/need` | `units.js:398-420`、`487-520` | `upgrade` |
| 升级瞬间 | 整圈清零动画 + 「层级 +1」 | `units.js:487-500` | `upgrade` |
| 守军/血条 | 城下血条 + `garrison/cap` | `units.js:522-534` | 无 |
| 密集图 | 省类型角标与层级字母，只留城名；字号 `max(9, r*0.46)` | `units.js:440-454` | 无 |

## 3. 塔（IS-TOWER）

10 种塔卡，绘制统一 `units.js:300-371`；数值/目标在 `config.js:224-273`。

| ID | 名称 | 玩法作用 | 代码引用 | 像素尺寸 | 音频 |
| --- | --- | --- | --- | --- | --- |
| IS-TOWER-01 | 箭塔 | 单体速射 | `config.js:224` / `units.js:300` | 城径 × 0.72 | `arrow` |
| IS-TOWER-02 | 弩塔 | 高伤慢射 | `config.js:229` | 同上 | `tower` |
| IS-TOWER-03 | 镖塔 | 穿透 | `config.js:234` | 同上 | `tower` |
| IS-TOWER-04 | 炮塔 | 范围爆炸 | `config.js:239` | 同上 | `cannon` |
| IS-TOWER-05 | 鬼爪塔 | 拖拽/减速 | `config.js:244` | 同上 | `tower` |
| IS-TOWER-06 | 升弓塔 | 强化周围弓兵 | `config.js:249` | 同上 | `tower` |
| IS-TOWER-07 | 喷火塔 | 扇形灼烧 | `config.js:254` | 同上 | `flame` |
| IS-TOWER-08 | 闪电塔 | 链式闪电 | `config.js:259` | 同上 | `bolt` |
| IS-TOWER-09 | 火枪塔 | 高单发 | `config.js:264` | 同上 | `musket` |
| IS-TOWER-10 | 连铳塔 | 三连发 | `config.js:269` | 同上 | `musket` |

## 4. 卡牌（IS-CARD）

34 家族 / 101 卡面（I/II/III）；卡面绘制 `units.js:987-1060`，图标 `units.js:593-844`，施法表现 `config.js:398-437`，音效表 `config.js:439-447`。

| 类别 | 家族数 | 家族 ID | 卡面数 | 图标/音效 |
| --- | ---: | --- | ---: | --- |
| 兵卡 | 9 | levy/archer/guard/wall/coolie/quick/drill/elite/rider | 27 | 图标按 `art`；音效 deploy/bow/shield/build/summon/combo/sword/cav |
| 塔卡 | 10 | arrow/crossbow/dart/cannon/claw/bowup/flame/bolt/musket/repeater | 30 | 图标按塔型；音效 tower/cannon/flame/bolt/musket |
| 技卡 | 15 | convert/reorg/rocket/boar/mine/ghost/volley/chain/reinforce/march/ward/charge/firepit/monster/vanguard | 44 | 施法风格 burst/beam/zone/summon/build；音效见 CARD_SFX |
| **合计** | **34** | — | **101** | 每家族都有 CARD_FX / CARD_SFX，单测校验无默认分支 |

卡面通用状态：级别点 + 罗马数字（I/II/III）、费用角、名称、类别底色（兵/塔/技）。手牌 3、卡组 8、队列 3（`config.js:52-55`）。

## 5. 特效与场景（IS-FX / IS-DECOR）

| ID | 名称 | 玩法作用 | 代码引用 | 尺寸 | 音频 |
| --- | --- | --- | --- | --- | --- |
| IS-FX-01 | 施法 burst | 火箭/爆点 | `field.js:434`；`config.js:423` | r0 8 → r1 84 | `rocket` |
| IS-FX-02 | 施法 beam | 齐射/连锁 | `config.js:427-428` | r0 6 → r1 80 | `volley`/`chain` |
| IS-FX-03 | 施法 zone | 劝降/布雷/火坑 | `config.js:421-425` | r0 6~10 → r1 60~90 | 对应卡 |
| IS-FX-04 | 施法 summon | 召唤墨迹 | `config.js:400-408` | r0 6~10 → r1 36~60 | `summon`/`ghost` |
| IS-FX-05 | 施法 build | 落塔 | `config.js:410-419` | r0 4~6 → r1 36~48 | `build` |
| IS-FX-06 | 荆棘丛 | 地形伤害/可被塔烧 | `units.js:536-592`；`config.js:78-92` | 城距 × 0.2 | `firepit` |
| IS-FX-07 | 箭矢/子弹 | 远程弹道 | `field.js` 弹道段 | 2~6px | `arrow`/`fire` |
| IS-FX-08 | 卡名飘字 | 施法确认 | `field.js:434` 附近 | 9~14px | 无 |
| IS-FX-09 | 抖屏 | 炮/火箭 | `config.js:413/423` | 全屏 | 无 |
| IS-DECOR-01 | 宣纸底 + 远山 | 场景基底 | `field.js:228-364` | 480×854 + 溢出 | 无 |
| IS-DECOR-02 | 城池墨团 | 城池本体 | `units.js:426-440` | 城径 r | 无 |
| IS-DECOR-03 | 势力色 | 6 势力归属 | `config.js:529-531` | — | 无 |

## 6. 皮肤（IS-SKIN）

3 套：素墨/青绿/赭石；**几何完全相同，只换纸色/墨色/主色/地貌线色**。`config.js:147-166`。

| ID | 名称 | 纸色 | 墨色 | 主色 | 代码 |
| --- | --- | --- | --- | --- | --- |
| IS-SKIN-01 | 素墨 | `#f2e9d6` | `#1b1815` | `#a5352c` | `config.js:147-153` |
| IS-SKIN-02 | 青绿 | `#e3ecdd` | `#13302b` | `#2f6f4f` | `config.js:154-159` |
| IS-SKIN-03 | 赭石 | `#f6e6cc` | `#2a1a13` | `#b4552a` | `config.js:160-165` |

尺寸规范三套共用；E2E 有「三皮肤城半径完全一致」断言（`test/browser.e2e.js`）。

## 7. UI（IS-UI）

| ID | 名称 | 玩法作用 | 代码引用 |
| --- | --- | --- | --- |
| IS-UI-01 | 顶部资源条 | 墨水/时间/势力 | `src/render/hud.js` |
| IS-UI-02 | 手牌/卡组 | 3 手牌、费用、队列 | `hud.js`、`units.js:987` |
| IS-UI-03 | 城池信息卡 | 名称/类型/等级/人口/守军 | `hud.js`、`units.js:372` |
| IS-UI-04 | 小地图/势力列表 | 多势力归属 | `hud.js` |
| IS-UI-05 | 选图/难度/人数 | 115 图筛选 | `src/render/ui.js` |
| IS-UI-06 | 战报/结算 | 城数→人口→破城 | `ui.js` |
| IS-UI-07 | 引导层 | 步骤机、不压暗 | `guide.js` |
| IS-UI-08 | 暂停/观战 | 投降转 NPC | `ui.js` |

## 8. 参照素材（非运行期，100% 归类）

`assets/ref-art/` 共 16 张，**不加载**（`grep -r "ref-art" src` 无命中）：

| 文件 | 尺寸 | 用途 |
| --- | --- | --- |
| `city/city_0..6.png` | 7 × 100×100 | 城池参照 |
| `fog/fog_0.png` | 1077×111 | 迷雾参照 |
| `ground/ground_0..3.png` | 4 × 1400×215 | 地表参照 |
| `themes/theme_0..3.png` | 4 × 800×204/255 | 主题参照 |

## 9. 音频 100% 归类（34/34）

文件：`assets/audio/*.wav`（22.05kHz 单声道）。浏览器走 `RECIPES` 实时合成（`audio.js:34-105`），tt 走 `FILES` 预生成 WAV（`audio.js:15-31`）。**无 BGM**。

| ID | 文件 | 时长 | 主要触发（`app.js`） | TT 可播 |
| --- | --- | ---: | --- | --- |
| IS-AUD-01 | tap.wav | 0.103s | 所有按钮点击（30+ 处） | ✅ |
| IS-AUD-02 | deploy.wav | 0.183s | 出兵（6 处） | ✅ |
| IS-AUD-03 | ink.wav | 0.263s | 墨水不足/消耗 | ✅ |
| IS-AUD-04 | hit.wav | 0.103s | 命中 | ✅ |
| IS-AUD-05 | capture.wav | 0.583s | 占城/易主（6 处） | ✅ |
| IS-AUD-06 | arrow.wav | 0.103s | 箭塔/弓兵射击 | ✅ |
| IS-AUD-07 | build.wav | 0.203s | 落塔 | ✅ |
| IS-AUD-08 | skill.wav | 0.453s | 技能释放 | ✅ |
| IS-AUD-09 | gate.wav | 0.503s | 城门/守卫/失败 | ✅ |
| IS-AUD-10 | win.wav | 0.763s | 胜利 | ✅ |
| IS-AUD-11 | lose.wav | 0.803s | 失败 | ✅ |
| IS-AUD-12 | match.wav | 0.603s | 匹配/开局（4 处） | ✅ |
| IS-AUD-13 | fire.wav | 0.553s | 火焰/灼烧 | ✅ |
| IS-AUD-14 | combo.wav | 0.523s | 连击/练兵 | ✅ |
| IS-AUD-15 | upgrade.wav | 0.543s | 城池升级 | ✅ |
| IS-AUD-16 | bow.wav | 0.103s | 弓兵卡 | ❌ TT 静默 |
| IS-AUD-17 | shield.wav | 0.163s | 护盾/卫兵卡 | ❌ |
| IS-AUD-18 | sword.wav | 0.203s | 剑侠/先锋卡 | ❌ |
| IS-AUD-19 | cav.wav | 0.423s | 骑兵/野猪卡 | ❌ |
| IS-AUD-20 | tower.wav | 0.103s | 弩/镖/鬼爪/升弓塔 | ❌ |
| IS-AUD-21 | cannon.wav | 0.403s | 炮塔 | ❌ |
| IS-AUD-22 | flame.wav | 0.503s | 喷火塔 | ❌ |
| IS-AUD-23 | bolt.wav | 0.303s | 闪电塔 | ❌ |
| IS-AUD-24 | musket.wav | 0.183s | 火枪/连铳塔 | ❌ |
| IS-AUD-25 | convert.wav | 0.363s | 劝降 | ❌ |
| IS-AUD-26 | rocket.wav | 0.643s | 火箭 | ❌ |
| IS-AUD-27 | mine.wav | 0.123s | 地雷 | ❌ |
| IS-AUD-28 | volley.wav | 0.203s | 齐射 | ❌ |
| IS-AUD-29 | chain.wav | 0.403s | 连营 | ❌ |
| IS-AUD-30 | march.wav | 0.303s | 行军 | ❌ |
| IS-AUD-31 | charge.wav | 0.563s | 一马当先 | ❌ |
| IS-AUD-32 | firepit.wav | 0.603s | 火坑 | ❌ |
| IS-AUD-33 | ghost.wav | 0.623s | 百鬼/野怪 | ❌ |
| IS-AUD-34 | summon.wav | 0.343s | 速召/援军 | ❌ |

> **归类核对**：34 个 WAV 全部有 `RECIPES` 条目；但 `FILES` 只映射前 15 个，导致 tt 端后 19 个 `src` 为 `undefined`（`audio.js:118-133`）。这是 P0 音频缺口，详见 GAP_ANALYSIS。
> 待确认：`FILES` 是否在构建时由脚本补齐（`tools/gen-audio.js` 只生成 WAV，未见写回 `FILES`）。

# 墨守三路 · Ink Three Lanes

竖屏 9:16 三路塔防射击，原生 JavaScript + Canvas，**无构建步骤、无第三方依赖**。英雄固定在底部一条线上左右滑动，自动向上无限开火；中路守怪，两侧抢增益。v2 加入 30 关 / 6 章、Boss 后三选一奇遇、局外修炼、铜钱存档、双广告位、Web Audio 合成音效与对象池；v2.1 把道具扩到 **22 种**（数值 / 3 种外援 / 控制 / 其他），新增**无尽模式、怪物图鉴、失败后成长（铜钱·钻石·碎片）与温和动态难度**。

| 入口 | 文件 | 说明 |
|---|---|---|
| 浏览器 | `index.html` | `python3 -m http.server` 直接打开 |
| 抖音小游戏 | `game.js` + `game.json` + `project.config.json` | 抖音开发者工具以「小游戏」导入，`appid` 为 `testAppId` |

## 快速开始

```bash
# 浏览器预览（本目录）
python3 -m http.server 8166
# http://127.0.0.1:8166/index.html

npm test          # 78 核心单测 + 53 项 tt 冒烟 + 45 行尺寸测量
npm run test:e2e  # 125 项 Chromium E2E + 截图 + 动态图 + perf.json
npm run rhythm    # 24 种子节奏采样（JSON）
npm run levels    # 100 关难度曲线（每关 240 局）
npm run growth    # 成长曲线：每章保底修炼线成本 vs 可得铜钱
npm run composition # 30 关每波小怪/小精英/大精英/Boss 构成
npm run measure   # 三皮肤 × 15 变体尺寸
```

## 玩法

- 战场逻辑分辨率 `480×854`，等比缩放并延伸到刘海/挖孔边缘。
- 英雄固定在 `y=780`，拖拽 / ←→ 横滑；自动 0.30s 基础间隔向上射击，无手动冷却。
- 中路怪物推进到 `y=812` 防线即失败；每波首怪为「先锋」，在 `y=260` 提前入场，避免前几波空等。
- 左路（广度/控场）：分（弹道+1）、疾（射速+14%）、寒（减速18%）。
- 右路（深度/爆发）：倍（8s伤害×2）、暴（暴击+8%）、破（穿透+1）。
- 每 5 波常规 Boss，**每关最后一波必有 Boss**；Boss 死亡后弹出古风卷轴「三选一奇遇」。
- 三列有可见分割：x=160 / x=320 边界上 2.6px 深墨竖线（alpha 0.46）+ 金色刻度，两侧道压暗底纹明暗差 0.34→0.06，左右道具道与中路不再靠猜。
- 中路出怪间隔 1.30s（原 1.70s），小怪更密；第 2 章起穿插小精英「煞」，第 3 章起后段出现大精英「魃」。
- 道具逐颗结算：每颗子弹 −1 血、不吃暴击；暴击只作用于怪物（单测锁死 20 颗/帧 = −20）。
- 同侧道具排成纵深队列：**4 个可见位**（队列到 4 停止补货），只有最下（slot 0）那一个可击中；缩放/透明度 1.00/0.84/0.68/0.54，最远两档带模糊。打掉队首整列下移补位，顶部还有未来道具时滑入。血量越低外观越破（裂纹/崩口/开箱），档位阈值 66% / 33%。

### 节奏（24 种子，详见 [节奏报告](docs/节奏报告.md)）

| 指标 | v1 | v2 |
|---|---:|---:|
| 只守中路平均波次 | 6.9 | **4.8**（第 5 波破防） |
| 中路首次贴脸 | 第 6 波 | **第 4 波**（第 5 波 2.8s 破） |
| 抓两侧平均波次 | 18.7 | **13.4** |
| 单次贪刀窗口 | 11.17s | **3.43s**（后期 2.78s） |
| 道具寿命 / 刷新 / 并存 | 12s / 7.4s / 3 | **7s / 4.2s（两侧同刷）/ 3 层队列（最多 5 层）** |
| 出怪间隔 W1→W10 | 2.10→0.65s | **1.70→0.42s** |
| 推进速度 W1→W10 | 20→29 px/s | **34→52 px/s** |

结论：只守中路第 4~5 波明显打不动；抓两侧能多活 8.6 波，但每次离中必须在 2.8~3.6s 窗口内完成击碎并回防。

## 30 关 / 6 章

数据表：`src/core/levels.js`。**100 关 / 20 章**、每章 5 关、每 5 关章节 Boss；每关的波数、出怪池、倍率、目标胜率、奖励全部写在表里。完整表见 [100关总表](docs/100关总表.md)。

| 章 | 主题 | 出怪池 | 目标胜率带 |
|---:|---|---|---|
| 1 | 竹影初境 | 兵/妖 | 95–100% |
| 2 | 寒潭古刹 | 兵/妖/鬼/小精英 | 85–95% |
| 3 | 赤壁残阳 | 妖/鬼/小精英/大精英 | 75–88% |
| 4 | 黄泉渡口 | 兵/鬼/小精英/大精英 | 60–78% |
| 5 | 天阙云阶 | 全类型 | 45–65% |
| 6 | 无字碑林 | 全类型 | 30–50% |

每章首关回落、Boss 关为本章最高，6 章目标带逐章下移；**每关最后一波都有 Boss**（普通关魔将、章节关专属 Boss），每 5 波另有常规 Boss。逐关波内出怪构成（小怪/小精英/大精英/Boss）见 [出怪构成](docs/出怪构成.md)；逐关胜率、章内回落、瓶颈关与动态难度见 [难度曲线](docs/难度曲线.md)；100 关曲线（正常成长 + 裸装两条线）见 [100-level-curve.svg](screenshots/100-level-curve.svg)，已知未达标项也写在该文档开头。扩展关卡只需加表项。

## 局内奇遇（三选一）

Boss 死亡后战斗暂停，弹卷轴三选一；词条有实际数值并进入 `stats()`：

| 词条 | 效果 | 上限 |
|---|---|---:|
| 连弩 | 弹道 +1，射速 +8% | 2 |
| 墨爆 | 击杀对 58 范围造成 45% 最大生命 | 2 |
| 回春 | 每 12s 获得 2.5s 护盾 | 2 |
| 破阵 | 对 Boss +25% 伤害，穿透 +1 | 2 |
| 疾风 | 移速 +25%，射速 +8% | 1 |
| 金钟 | Boss 死亡后 5s 护盾 | 1 |
| 灼墨 | 命中附加 3s 灼烧，2 伤害/秒 | 2 |

## 道具体系（22 种）

两侧道具池各 11 种，全部真实生效、有施放动画与飘字，完整表见 [道具体系](docs/道具体系.md)。

| 类别 | 数量 | 代表 |
|---|---:|---|
| 数值 | 11 | 裂帛（弹道）、疾风 / 连珠（射速）、迅羽（弹速）、暴击、重击（暴击倍率）、破甲（穿透）、破防（Boss/精英增伤）、聚气、远略 |
| 召唤 | 3 | 墨鸦（快射单发）、石狮（慢速重击穿透）、狼骑（三向散射高暴击），各有独立射速/弹速/弹道/暴击/重击与外观 |
| 控制 | 5 | 寒墨（命中减速）、缓阵（减速场）、止戈（停出怪）、清墨（清屏）、雷罚（全场雷击） |
| 其他 | 3 | 墨盾 / 回墨（护盾）、金铢（结算铜钱） |

审计单测遍历 22 条定义：每条应用后「属性 / 场上实体 / 计时器 / 结算」至少一项必须变化，并断言 `fx`（9 种）与 `sfx`（16 种）都已实现 —— 目前 22/22 通过。外援与召唤子弹在 `snapshot().summons` / `bullets[].owner='summon'` 可查，E2E 有同屏三外援截图。

## 无尽 / 图鉴 / 失败后成长

- **无尽模式**：通关第 30 关解锁；`level = null`、无胜利条件，第 10 波后再叠 `1.08^w` 血量与出怪加码，记录最高波（`meta.endless.bestWave`）。
- **怪物图鉴**：12 条（5 小怪/精英 + 常规 Boss + 6 章节 Boss），含简介、外形、动作、克制关系；`Bestiary.coverage()` 与关卡表、怪物表对齐，缺失即测试失败。
- **失败后成长**：结算页三行按钮 —— 看广告（`ads.grow`）、开通会员（+30 钻，结算 +40%）、每日免费（+60 铜钱 / +2 钻 / +3 碎片）；碎片 30 个可替代广告复活。存档升到 **version 3**，v2 存档自动迁移补齐新字段。
- **动态难度**：连续失败最多降 3 档（血 −12% / 速 −6% / 出怪间隔 +15%），不改种子，胜利清零。
- 细节：[无尽与成长](docs/无尽与成长.md)。

## 局外循环

- 结算按 `评分/10 + 通关奖励×2（失败 40%）` 发铜钱，会员再 +40%；Boss 关首通另发铜钱 / 钻石 / 碎片。
- 修炼 / 武器库：墨力（攻击 +1/级，20 级）、轻身（移速 +4%/级，10 级）、锐目（暴击 +1.5%/级，10 级）。
- 存档键 `ink-lanes.save`（version 3），含铜钱、钻石、碎片、会员、每日领取、升级、皮肤、解锁、胜场、Boss 首通、无尽最高、连败计数；v2 与 v1 自动迁移。
- 关卡选择显示波数、Boss、目标胜率；通关自动解锁下一关，30 关后进入无尽。

## 输入、打击感与音效

- **拖拽跟手**：触摸同帧写入目标，`dragMaxSpeed=3200px/s`；166px 横移约 4 帧（67ms），取消指数拖尾。键盘 `follow=30`、`1600px/s`。
- **Web Audio 纯代码合成**（`src/audio.js`）：木鱼命中、剑鸣暴击、道具闷响、Boss 铜锣、铜钱/奇遇音；命中与射击做 30–55ms 节流，无外部音频文件。
- **击碎顿帧**：70ms hitstop + 白闪 + 5.2 级震动 + 吸收粒子；Boss 死亡 12 级震动 + 全屏白闪；暴击 50ms 白闪 + 金色飘字。

## 广告位（真实 tt + Mock）

两个独立广告位 + 一个成长位，均调用 `tt.createRewardedVideoAd`，按 adUnitId 分别创建：

| 位置 | 奖励 | 占位 adUnitId | 真实接入 |
|---|---|---|---|
| 复活 | 清场 + 4s 护盾，每局 1 次 | `adunit-placeholder-revive` | 改 `Config.ADS.adUnits.revive` |
| 开局双倍火力 | 本局前 60s 伤害 ×2 | `adunit-placeholder-double` | 改 `Config.ADS.adUnits.double` |
| 成长补给 | 失败结算 +40 铜钱，每局 1 次 | `adunit-placeholder-grow` | 改 `Config.ADS.adUnits.grow` |

未配置真实广告位、无 `tt`、创建/播放失败均自动回退 **Mock**，界面明确显示「模拟广告（占位广告位）」，不伪装成真实广告。

## 皮肤与素材规格

三套皮肤：水墨活字兵法（默认）、Q版道士抓鬼、非遗皮影戏。渲染层与逻辑层完全解耦，`Battle` 不引用任何皮肤；切换皮肤只替换 painter。

- 规范表：英雄 36×50/r16、小怪 42×46/r19、精英 56×62/r26、Boss 84×92/r38、道具 48×56/r23、子弹 10×20/r6。
- 三皮肤 × 15 变体实测绘制外接框全部等于规范 box（45/45，100%）。
- 标准化贴图：`assets/skins/{skin}/{key}.png`，2× 尺寸；尺寸不符会拒绝并回退矢量。
- 完整清单与命名：[素材规格](docs/素材规格.md)；带标尺对照图：[14-asset-rulers.png](screenshots/14-asset-rulers.png)。
- 第 2 轮重做：水墨拆笔画级骨骼（肩/肘/胯/膝/胸），站立呼吸、两腿交替带髋部起伏、出手后坐、受击后仰，击杀时笔画逐笔飞散；Q 版道士放大头身比、窄剪影留白、道袍/广袖摆动，纸扎僵尸与狐妖各有辨识度，青花瓷坛与红木宝箱加质感与开箱分档；皮影强化镂空团花、提线与关节圆点、幕布暗角与暖黄顶光。
- 第 5 轮收紧水墨：7 个字共 61 根字形笔画逐笔绑定骨骼节点（不再只随腰），死亡按绑定部位分方向飞散。标注图：[侠](screenshots/glyph-bone-xia.png)、[兵](screenshots/glyph-bone-bing.png)、[妖](screenshots/glyph-bone-yao.png)、[鬼](screenshots/glyph-bone-gui.png)、[煞](screenshots/glyph-bone-sha.png)、[魃](screenshots/glyph-bone-ba.png)、[魔](screenshots/glyph-bone-mo.png)，动态图 [glyph-bones.gif](screenshots/glyph-bones.gif)。
- 三套物理尺寸与碰撞体完全不变（测量 45/45）；每套动态图：[skin-ink.gif](screenshots/skin-ink.gif)、[skin-taoist.gif](screenshots/skin-taoist.gif)、[skin-shadow.gif](screenshots/skin-shadow.gif)。

## 性能

- 对象池覆盖子弹、怪物、粒子、飘字；swap-pop 回收，避免每帧 `splice`。
- 实测 1479 帧：平均 16.94ms、P95 16.7ms、>20ms 帧 1.1%；堆最大波动 0.73MB（GC 回收）；负载下粒子池创建 260、复用 1025。
- 战斗循环无 `setInterval`、无每帧新建定时器；倒计时统一走固定步长字段。
- 详见 [性能报告](docs/性能报告.md) 与 [perf.json](screenshots/perf.json)。

## 目录结构

```
src/
├── core/        shapes / config / rng / battle / buffs / perks / levels / bestiary / meta / ads / pool
├── render/      skins/{ink,taoist,shadow} / effects / hud / debug / scene / assets / measure / draw
├── platform.js  tt / 浏览器适配（canvas、触摸、键盘、音频、存储、rAF）
├── audio.js     Web Audio 合成音效
└── app.js       主界面 / 关卡 / 修炼 / 图鉴 / 无尽 / 战斗 / 奇遇 / 结算 / 广告 / 性能采样
test/            core 64 · tt 53 · e2e 125
tools/           simulate / rhythm / levels-report / composition / measure-skins / spec-sheet.html
docs/            素材规格 / 节奏报告 / 难度曲线 / 出怪构成 / 道具体系 / 无尽与成长 / 性能报告
screenshots/     关键截图、三皮肤标尺、三套皮肤 GIF、perf.json
```

## 测试

| 套件 | 数量 | 覆盖 |
|---|---:|---|
| `test/core.test.js` | **78** | 三路、22 种道具审计、外援独立开火、控制类效果、碰撞、波次、奇遇数值、30 关表、无尽、图鉴覆盖、存档 v2→v3 迁移、成长货币、瓶颈奖赏、动态难度、心流通道、双/三广告位、对象池、拖拽跟手、皮肤外接框、道具 4 层纵深队列与破损分档、水墨 61 笔骨骼绑定与飞散方向 |
| `test/tt-smoke.js` | **53** | mock tt + canvas + touch：主界面/关卡/修炼/战斗/奇遇/结算/广告/复活/重试/通关/存档 |
| `test/browser.e2e.js` | **125** | Chromium + CDP：全部界面截图（含图鉴、三外援、成长、无尽）、道具 4 层队列/补位/分档、分割线像素对比、三皮肤数值一致、击碎顿帧、双倍火力、Mock 复活、窄屏、三套皮肤 GIF、7 张笔画标注图 + `glyph-bones.gif`、性能采样 |
| `tools/measure-skins.js` | **45** | 3 皮肤 × 15 变体绘制外接框 = 规范 box |

最近一次：`npm test` 通过（78 + 53 + 测量 45）；`npm run test:e2e` **125/125**；`npm run levels`（240 局/关）通过。

## 截图

| 文件 | 内容 |
|---|---|
| `01-title.png` | 主界面（铜钱、关卡、双倍广告、皮肤卡） |
| `02-battle-ink.png` / `03-battle-taoist.png` / `04-battle-shadow.png` | 三皮肤同场景战斗 |
| `05-prop-break.png` / `06-crit.png` | 道具击碎吸收 / 暴击 |
| `08-skin-ruler-row.png` / `14-asset-rulers.png` | 三皮肤同尺寸对比 / 15 类素材标尺 |
| `10-debug-panel.png` | 可折叠调试面板 |
| `11-result.png` / `19-victory.png` | 失败 / 通关结算 |
| `12-ad-mock.png` / `18-ad-double.png` | Mock 复活 / 开局双倍火力 |
| `15-levels.png` / `16-meta.png` / `17-perk.png` | 关卡 / 修炼 / 三选一 |
| `20-lanes.png` | 三列分割（x=160/320 深墨竖线 + 两侧道底纹，E2E 像素比对 ≥6 灰阶） |
| `21-prop-queue.png` / `22-prop-wear.png` | 道具 4 层纵深队列（近实远虚）/ 三档破损对照 |
| `glyph-bone-*.png` / `glyph-bones.gif` | 7 个字 × 4 姿态的笔画编号与绑定节点标注 / 笔画随肢体摆动 |
| `23-codex.png` / `24-summons.png` | 怪物图鉴 / 三种外援同屏 |
| `25-growth.png` / `26-growth-choices.png` | 成长广告 / 铜钱·钻石·碎片三条来源 |
| `27-title-endless.png` / `28-endless.png` / `29-endless-result.png` | 无尽解锁 / 无尽战斗 / 无尽结算 |
| `30-ending.png` | 第 100 关通关结局：标题「墨守成章」、三行结局文案、「无尽模式已解锁」 |
| `13-phone-360x640.png` | 窄屏适配 |
| `skin-ink.gif` / `skin-taoist.gif` / `skin-shadow.gif` | 三套皮肤动态图（含走路、出手、击碎） |
| `battle-clip.gif` | 水墨测试动态图 |

![主界面](screenshots/01-title.png)
![水墨战斗](screenshots/02-battle-ink.png)
![三皮肤同尺寸](screenshots/08-skin-ruler-row.png)
![素材规格](screenshots/14-asset-rulers.png)
![奇遇](screenshots/17-perk.png)
![修炼](screenshots/16-meta.png)
![结算](screenshots/11-result.png)
![动态图](screenshots/battle-clip.gif)

## 已知边界

- 未在真机抖音安装包验证；真实广告需配置三个 `adUnitId` 并上传。
- 无外部图片/音频；书法字依赖系统 CJK 字体，设备缺衬线字体时回退宋体，不影响布局与判定。
- 难度目标胜率是中位玩家设计值，机器人上界会更高，仍需真人校准。
- GIF 依赖本机 `ffmpeg`；无 ffmpeg 时其余测试仍可执行。

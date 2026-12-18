# game_hub 美术元素逻辑索引（Art Elements Index）

> 方法参考 MineIsStronger 的 v3 文档体系：**元素目录 → 成套元素表 → 战斗可读性 → 差距分析 → 逐风格文档**。
> 本文只沿用方法结构；项目结论、素材与文案均在 game_hub 内重新盘点，未复制 MineIsStronger 的任何素材或文档内容。
>
> 盘点时间：2026-12-18。统计口径：
> - **运行期位图** = 游戏运行时会加载的 png/jpg/webp/svg（排除 `screenshots/`、`qa/`、`docs/`、`promo/`、`assets_temp/`、`ref-art/` 等证据或参考目录）。
> - **音频文件** = `assets/audio` 下的 wav/mp3/ogg（排除 `assets_temp/`）。
> - **程序化美术** = 由 Canvas / WebAudio 在运行时绘制或合成，不落位图/音频文件。
> - 行号均以本仓库当前分支的源码为准。

## 1. 结论速览

| 判定 | 项目 | 理由一句话 |
| --- | --- | --- |
| **full（本轮已覆盖）** | ember-watch | 9 种敌人（本轮补齐 9 套剪影）、6 符印 × 5 阶 × 6 稀有度、8 棋盘、23 个音效全部有调用点，状态语义最密。 |
| **full（本轮已覆盖）** | ink-siege | 5 兵种 + 7 城池类型 + 34 卡族 / 101 卡面 + 3 皮肤，34 个 WAV 与 55 处音频调用，已有尺寸规范可接续。 |
| **full（本轮已覆盖）** | zi-bing-lin-cheng | 15 个手写字形 + 6 状态骨骼动画 + 自动合成，是「元素辨识」问题最典型的项目。 |
| **full（下期，P3）** | hero-surge-game-client | 571 张序列帧（6 个 Boss × 10 帧等）、有完整帧命名；但音频文件缺失、Cocos 工具链重，本轮先给 lite 资产总表。 |
| **lite** | changban-huyou | 10848 行、VFX 多，但全部程序化、无运行期位图/音频文件；本期先给元素与音频事件一页清单。 |
| **lite** | ink-three-lanes | 3 套矢量皮肤 + 15 条位图替换 manifest（文件未落盘），音频实时合成；先给清单。 |
| **lite** | slap-storm | 程序化透视地台 + 6 个 WAV，元素类型少（小人/巴掌/金币/五条升级线）。 |
| **lite** | beacon-merge-defense | 汉字合成塔防，4 兵种 5 阶；美术集中在 `render/art.js`、`heroes.js`，无音频文件。 |
| **lite** | beacon-duel | 美术为 1:1 占位，V2 才替换；先记录占位元素与缺口。 |
| **lite** | xiaodie-yiba | 几何卡牌叠放，`render/card.js` + `theme.js`，无音频。 |
| **lite** | game-WeChat 7 款 Taro 小游戏 | 全 Canvas/CSS 程序化，0 位图、0 音频文件，元素量小。 |
| **lite** | bullet_lane_defense（Cocos） | 只有脚本、无资源文件，判 lite。 |
| **排除** | hero-surge-game（素材源） | 不是可运行工程，是 hero-surge-game-client 的素材来源目录。 |
| **排除** | admin / server / docs | 运营后台、后端、文档，不是游戏客户端。 |

## 2. 项目矩阵

### 2.1 抖音小游戏（`game-Douyin/`，原生 Canvas 为主）

| 项目 | 技术栈 | 源码行数 | 运行期位图 | 音频文件 | 图集/序列帧 | 主要动画 | 主要音频事件 | 可读性问题（初判） | 判定 |
| --- | --- | ---: | ---: | ---: | --- | --- | --- | --- | --- |
| `ember-watch` 篝火守夜人 | 原生 JS + Canvas 2D，tt/浏览器双端 | 11100 | 0（全程序化） | 23 WAV | 无图集/无序列帧，按 `t` 参数连续绘制 | 守夜人 idle/walk/突刺；9 种敌人摆动/冲撞/受击闪白/死亡粒子；6 符印攻击动画；篝火火焰 | 点击、脚步、合成、购买、6 类符印、受击、击杀、篝火被撞、波次、守波、充能、号角、胜负、错误、主角三种靠近提示 | 壳甲虫/游魂与苔团共用同一绘制；精英/首领主要靠光环+文字；可合成只有描边呼吸，无配对指示 | **full** |
| `ink-siege` 墨临城下 | 原生 JS + Canvas 2D | 9301 | 0（`assets/ref-art` 16 张仅参考，不加载） | 34 WAV | 无图集/无序列帧 | 5 兵种剪影（枪/骑/盾/弓/剑）+ 野猪/鬼/兽；城池层级环/人口弧/血条；10 类塔；卡面 5 种施法表现；三皮肤 | 15 个基础音 + 19 个卡面音（`CARD_SFX`），55 处调用 | 密图兵/城比例已压到 0.40，但 TT 端 `FILES` 只映射 15/34，19 个音效在真机静默；6 势力颜色区分仍是主要辨识手段 | **full** |
| `zi-bing-lin-cheng` 字兵临城 | 原生 JS + Canvas 2D | 5214 | 0（`assets_temp/` 为只读参考包，不进包） | 11 WAV | 无图集/无序列帧，字形骨架实时变形 | 15 字形的 idle/walk/attack/hurt/die/spawn/merge；关隘/主城血条；箭矢/墨点/占城金圈 | 出兵、合成、受击、击杀、占城、射箭、升级、擂鼓、胜负、点击 | 敌我仅靠墨色（黑/朱砂）；字阶只靠体型；没有「可合成」与「残血」提示；复杂字（关/城/将）小尺寸难认 | **full** |
| `hero-surge-game-client` 英雄突击 | Cocos Creator 3.8.8 + TS | 85 个 TS | **571** 张 PNG | 0（只有 `bgm.meta`/`sfx.meta` 目录占位） | 目录即图集：`atlas/{hero,bullets,effects,companion,ui,enemies}`，按 `{name}_{state}_{NN}.png` 序列帧 | 英雄移动/死亡、4 类敌人死亡、6 阶 Boss idle/attack/special/death、同伴攻击、子弹、爆炸/暴击/升级特效、开箱 | 代码里 `playSfx('hit'|'kill'|'levelup'|'shoot'|'item'|'boss_warn')`、`playBgm('bgm_forest'|'bgm_boss_N')`，但音频文件缺失 | 帧数充足，缺的是「帧尺寸/锚点/帧率」文档与音频资源；Cocos 内实际观感未实测 | **full（P3 下期）** |
| `changban-huyou` 长坂护幼 | 原生 JS + Canvas 2D | 10848 | 0（7 张 promo 为宣传图） | 0（WebAudio 合成 + base64 WAV） | 无 | 赵云走位/横扫、友军合成、6 波敌人、Boss、VFX/受击特效多层（`vfx.js`/`hitfx.js`） | `audio.js` 程序化合成，事件名在代码内 | 10848 行但美术集中在 `renderer.js`；角色与特效层叠多，需单独做可读性 | lite |
| `ink-three-lanes` 墨守三路 | 原生 JS + Canvas 2D | 9726 | 0（`assets/skins` manifest 15 条，文件未落盘） | 0（WebAudio 实时合成） | 无；`render/assets.js` 预留 15 张标准贴图替换位 | 英雄横滑/自动射击、3 类小怪/精英/Boss、6 类道具、3 套矢量皮肤 | `audio.js` 合成，事件在代码内 | 3 套皮肤只换色不换形；Boss/精英靠体型与颜色 | lite |
| `slap-storm` 巴掌风暴 | 原生 JS + Canvas 2D | 7463 | 0 | 6 WAV | 无 | 小人走路/被拍扁、巨掌落下、金币、五条升级线、60 关 | slap/crit/tap/upgrade/clear/fail，22 处调用 | 透视地台 + 大量同质小人，依赖颜色区分升级线 | lite |
| `beacon-merge-defense` 烽火·赤壁 | 原生 JS + Canvas 2D | 6103 | 0 | 0（`Audio` 模块程序化） | 无 | 4 兵种 5 阶汉字、合成、9 波、Boss | 模块内合成音效 | 汉字阶数与兵种靠字/色，小屏辨识 | lite |
| `beacon-duel` 烽火对垒 | 原生 JS + Canvas 2D | 3435 | 0 | 0 | 无 | 镜像半场、征召合成、幼主血量 | 无独立音频文件 | 明确标注「美术为程序化占位，V2 1:1 替换」 | lite |
| `xiaodie-yiba` 小叠一把 | 原生 JS + Canvas 2D | 5221 | 0 | 0 | 无 | 卡牌叠放/旋转/覆盖、2–4 人 | 无音频 | 几何卡面靠颜色/数字；覆盖合法性提示 | lite |

### 2.2 微信小游戏（`game-WeChat/`）

| 项目 | 技术栈 | 源码规模 | 运行期位图 | 音频文件 | 主要动画/音频事件 | 判定 |
| --- | --- | ---: | ---: | ---: | --- | --- |
| `arrow-game` 箭头解谜 | Taro 4.1.9 + React + TS | 13 个 TS | 0 | 0 | DOM/CSS 过渡：箭头滑出、错误抖动；无音频 | lite |
| `bridge-defense` 守桥射击 | Taro + React + Canvas 2D | 13 个 TS | 0 | 0 | Canvas 绘制士兵/子弹/宝箱；无音频 | lite |
| `bullet-lane-defense` 弹道通道防御（小程序版） | Taro + React + Canvas 2D | 15 个 TS | 0 | 0 | 自动射击、塔防放置、肉鸽成长；无音频 | lite |
| `color-sort-game` 颜色分类 | Taro + React | 13 个 TS | 0 | 0 | 倒液体 CSS/Canvas 动画；无音频 | lite |
| `sheep-game` 羊了个羊 | Taro + React | 14 个 TS | 0 | 0 | 三消堆叠、道具位移；无音频 | lite |
| `survivor-game` 生存射击 | Taro + React + Canvas 2D | 23 个 TS | 0 | 0 | 自动射击、敌人波次；无音频 | lite |
| `tower-defense-game` 阴镇守塔 | Taro + React + Canvas 2D | 13 个 TS | 0 | 0 | 塔防、敌人路径；无音频 | lite |
| `bullet_lane_defense` 弹道通道防御（Cocos 版） | Cocos Creator 3.8 + TS | 23 个 TS | 0（只有脚本） | 0 | 脚本内有 `AudioManager`，无资源文件 | lite |
| `hero-surge-game-client` | Cocos Creator 3.8.8 + TS | 85 个 TS | **571** | 0 | 见 2.1 | **full（P3）** |
| `hero-surge-game` | 素材源目录 | — | 555 | 0 | 不是可运行工程 | 排除 |
| `admin` | Vue Vben Admin | — | 17（后台图标） | 0 | 运营后台 | 排除 |
| `server` | NestJS + Prisma | 143 个 TS | 0 | 0 | 后端 | 排除 |

### 2.3 PC 网页合集（`game-PC/`）

| 项目 | 技术栈 | 规模 | 运行期位图 | 音频 | 说明 | 判定 |
| --- | --- | ---: | ---: | ---: | --- | --- |
| `game-PC` | React 18 + TS + Vite + Tailwind | 33 个 TS，17 个游戏模块 | 1（`src/assets/react.svg`，非游戏美术） | 0 | 12 款经典小游戏集合（贪吃蛇/俄罗斯方块/2048/扫雷/数独/五子棋/连连看/记忆/打地鼠/乒乓/Flappy/打砖块）；DOM/CSS 绘制 | lite |

## 3. full / lite 判定理由

判定标准（按顺序取满足项）：

1. **元素状态维度**：是否存在「同一视觉体 + 多状态/多阶/多皮肤」需要逐项列清（≥ 3 类状态维度）。
2. **战斗读屏压力**：同屏可动元素 ≥ 8 种，或存在「敌我/阶数/可操作状态」至少两类必须靠视觉区分。
3. **资源可归类量**：运行期位图/序列帧 ≥ 100 张，或音频文件 ≥ 10 个且调用点分散。
4. **可验证性**：有现成 Node 单测或浏览器 E2E，能对美术改动做回归。

- **ember-watch**：满足 1（6 符印 × 5 阶 × 6 稀有度 × 9 敌人 × 3 档 × 3 词缀）、2（同屏敌人 + 符印 + 充能/合成/锁定）、3（23 音效，56 个绘制函数）、4（`npm test` 119 项）。→ full。
- **ink-siege**：满足 1（5 兵种 + 7 城型 + 5 城级 + 3 皮肤 + 34 卡族）、2（多人同场 6 势力 + 城池归属/人口/层级）、3（34 WAV / 55 调用点 / 6 个渲染模块）、4（155 单测 + 70 tt + 131 E2E）。→ full。
- **zi-bing-lin-cheng**：满足 1（15 字形 × 3 阶 × 6 状态）、2（敌我同字形不同色、三兵道、关隘/主城、合成态）、3（11 WAV / 27 调用点）、4（39+59+75 测试）。→ full。
- **hero-surge-game-client**：满足 3（571 帧）且帧状态完整，但缺音频文件与可读性实测；Cocos 工具链不在本轮验证范围。→ full 但 P3 下期，先给 lite 总表。
- **其余**：元素类型 ≤ 6、无运行期位图/音频文件、或美术明确为占位；一页清单足以支撑后续改动。→ lite。

## 4. 优先级与覆盖计划

| 优先级 | 项目 | 本轮动作 | 原因 |
| --- | --- | --- | --- |
| P0 | ember-watch | 四件套文档 + 实际优化（敌人剪影/阶数形状码/合成配对提示） | 状态最多、可读性缺陷最具体（2 种敌人共用绘制），且有 119 项单测兜底 |
| P1 | ink-siege | 四件套文档（含 34 WAV 100% 归类、TT 映射缺口） | 音频与卡面数量最大；尺寸规范已存在，需要接上元素目录与成套表 |
| P2 | zi-bing-lin-cheng | 四件套文档 + 实际优化（阵营形状码/字阶刻度/可合成提示） | 「字即单位」的辨识问题最典型，改动面小、E2E 完整 |
| P3 | hero-surge-game-client | lite 资产总表；full 文档排下期 | 帧多但音频缺失，Cocos 内实测成本高 |
| P4 | changban-huyou / ink-three-lanes | lite 清单 + 优化候选项 | 程序化程度高、无位图依赖，先记录 |
| P5 | slap-storm / beacon-merge-defense / beacon-duel / xiaodie-yiba | lite 清单 | 元素量小或美术为占位 |
| P6 | game-WeChat 7 款 + bullet_lane_defense + game-PC | lite 清单 | 0 运行期位图/音频，DOM/CSS 或极简 Canvas |

本轮文档覆盖：`ember-watch`、`ink-siege`、`zi-bing-lin-cheng` 三套完整四件套；`hero-surge-game-client` 等全部其余项目进入 [LITE_INVENTORY.md](./LITE_INVENTORY.md)。本轮实际优化：`ember-watch`、`zi-bing-lin-cheng`。

## 5. 目录约定

```
docs/art/
├── INDEX.md                     # 本文件
├── LITE_INVENTORY.md            # lite 项目一页式元素/音频清单
├── ember-watch/
│   ├── ELEMENT_CATALOG.md
│   ├── ELEMENT_SETS.md
│   ├── BATTLE_READABILITY.md
│   └── GAP_ANALYSIS.md
├── ink-siege/                   # 同上四件套
└── zi-bing-lin-cheng/           # 同上四件套
```

ID 规则：`<项目缩写>-<类别>-<序号>`，类别用 `ENM`（敌人）、`SIG`（符印/塔/兵）、`CITY`、`CARD`、`UI`、`FX`、`AUD`、`TILE`、`HERO`。跨文档引用一律用 ID，避免改名后失联。

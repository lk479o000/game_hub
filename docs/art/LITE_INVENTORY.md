# LITE 元素与音频清单

> 覆盖 [INDEX.md](./INDEX.md) 中判为 **lite** 的项目，以及判为 full 但本轮未展开四件套的 `hero-surge-game-client`。
> 每个项目一页：元素清单（含代码入口）、音频清单、未归类/待确认项。统计口径见 INDEX 第 0 节。
> 原则：**有文件就逐类列全，没有文件就明确写 0**；无法从代码确认的标「待确认」，不臆造帧率/时长。

---

## 1. hero-surge-game-client（full，P3 下期）

路径：`game-WeChat/hero-surge-game-client`；技术栈 Cocos Creator 3.8.8 + TypeScript。

### 1.1 运行期位图 100% 归类（571 张，8 类）

| 类别 | 数量 | 目录/命名 | 尺寸 | 状态/帧 |
| --- | ---: | --- | --- | --- |
| 背景 | 8 | `sprites/backgrounds/bg_*.png` | 待确认（未逐张量） | 单帧：森林/冰川/菜单/海洋/暗影/选关/雷/火山 |
| 英雄 | 27 | `atlas/hero/hero_{idle,move,shoot,hit,shield,death}_NN.png` | 64×64（18）/128×128（5）/96×96（4） | idle 4、move 6、shoot 4、hit 3、shield 4、death 6 |
| 普通敌人 | 72 | `atlas/enemies/enemy_{normal,fast,tank,shooter,elite}_*` | 64×64（42）/128×128（30） | 每类 move 4 + attack 4/6 + death 6；elite 为 move 4 + attack 6 + death 6 |
| Boss | 216 | `atlas/enemies/boss_stage{1..6}_{idle,attack,special,death}_NN` | 256×256（216） | 6 阶 ×（idle 6 + attack 10 + special 10 + death 10） |
| 子弹 | 23 | `atlas/bullets/bullet_*` | 待确认 | 普通/火/冰/雷/水/暗/分裂/散射/链/爆炸/光 |
| 特效 | 55 | `atlas/effects/fx_*` | 待确认 | 暴击/爆炸/治疗/命中/升级/拾取/护盾/破盾/出生/拖尾/六元素附着/Boss 预警/金币与钻石飘字 |
| 同伴 | 58 | `atlas/companion/companion_{bow,drone,mage,shieldbot,sword,turret}_*` | 待确认 | 每个同伴 idle/attack 各 4~6 帧，drone/shieldbot 为单体 |
| UI | 112 | `atlas/ui/*` | 待确认 | 按钮 3 态、血/蓝/经验/Boss 血条、面板、数字 0–9、摇杆、小地图、暂停/结算/设置、教学手/点击、Loading、宝箱开合 |

合计 8+27+72+216+23+55+58+112 = **571**，与 `find assets -name '*.png' | wc -l` 一致，无未归类文件。

**动画事实**：`assets/scripts/effects/EnemyAnimator.ts:58` 默认 `fps = 8`，按 `Math.floor(time * fps) % frames.length` 循环；`CompanionVisuals.ts:41` 同样 `fps = 8`。锚点、SpriteFrame 的 trim/offset 由 Cocos `.meta` 决定，**待确认**（未逐张解析 meta）。

### 1.2 音频

- 文件：`assets/audio/` 下只有 `bgm.meta`、`sfx.meta` 两个目录描述文件，**0 个音频文件**。
- 代码调用点（`assets/scripts/core/GameEntry.ts`）：
  - `playSfx('hit')`（英雄受伤）`:320`
  - `playSfx('item')`（解锁道具）`:321`
  - `playSfx('kill')`（击杀）`:323`
  - `playSfx('levelup')`（升级）`:326`
  - `playSfx('shoot')`（开火）`:327`
  - `playSfx('boss_warn')`（Boss 预警）`:314`
  - `playBgm('bgm_boss_${stage}')`（Boss 战）`:317`
  - `playBgm(stage.bgmKey ?? 'bgm_forest')`（关卡 BGM）`:507`
- 归类：**7 个 SFX 键 + 2 类 BGM 键，资源 0/7 落盘**；`AudioManager` 对缺失资源静默（`AudioManager.ts` 注释「缺资源静默」）。→ 下期补 full 文档时列为 P0 资源缺口。

### 1.3 未归类/待确认

- 571 张逐帧的锚点、PPU、是否 trim：待确认。
- 音频文件是否在其它分支/LFS：待确认。
- Cocos 内实际战斗可读性（同屏敌人尺寸/描边）：本轮未跑 Cocos 预览。

---

## 2. changban-huyou 长坂护幼（lite）

路径：`game-Douyin/changban-huyou`；原生 JS + Canvas 2D，tt/浏览器双端；10848 行。

### 2.1 元素清单

| 元素 | 玩法作用 | 代码入口 |
| --- | --- | --- |
| 赵云（主角） | 棋盘走位，长枪自动横扫；突进/重击/受击/眩晕状态机 | `src/renderer.js`（角色绘制段）、`src/core.js`（状态机）、`src/input.js` |
| 阿斗 / 营地 | 护幼目标，受击判负；底部营地格 | `src/renderer.js`、`src/layout.js`、`src/core.js` |
| 友军（多兵种） | 兵符合成/征召，出阵后推进/开火/挡刀；独立血条与 6 档稀有度 | `src/renderer.js`、`src/core.js`、`src/config.js` |
| 敌军（含弓/冲/枪/盾/首领） | 六波推进，攻击营地与友军；首领有阶段与读招 | `src/renderer.js`、`src/core.js` |
| 督战旗 | 中段压力源：圈内增伤/齐射/战鼓，可被打掉 | `src/core.js`、`src/renderer.js` |
| 汉字特效 | 伤害字、暴击、治疗、护盾、眩晕、阶段横幅 | `src/fx.js`、`src/vfx.js`、`src/hitfx.js`、`src/vfx-contract.js` |
| 棋盘/营地/UI | 5×5 棋盘、路线、出阵/换位、失败归因卡 | `src/renderer.js`、`src/layout.js`、`src/theme.js` |
| 宣传图（非运行期） | `promo/cover-*.png`、`art-{ink,neon,cel}.png`、`art-compare-*.png`、`hitfx-units-*.png` 共 7 张 | 仅宣传，不加载 |

**运行期位图 0，图集/序列帧 0**；角色与特效全部按帧参数实时绘制。

### 2.2 音频清单

- 音频文件：**0**。`src/audio.js` 在运行时合成 PCM → 16bit WAV → base64，浏览器与 tt 共用同一套波形。
- 事件（代码内，非文件）：合成、征兵、横扫命中、重击、受击、眩晕、破旗、质变 `evolve`、阶段 `phase`、胜负等；README 明确新增 `evolve` 与 `phase` 两个事件。完整键名**待确认**（未逐条枚举 `AudioKit` 调用）。

### 2.3 未归类/待确认

- `AudioKit` 的事件名与时长未逐条列出（程序化合成，无文件可量）。
- `renderer.js` 3202 行内的角色/敌人分层未拆成独立函数，需下期 full 时按绘制段建目录。

---

## 3. ink-three-lanes 墨守三路（lite）

路径：`game-Douyin/ink-three-lanes`；原生 JS + Canvas 2D；9726 行；100 关 / 20 章 / 3 皮肤。

| 元素 | 玩法作用 | 代码入口 |
| --- | --- | --- |
| 英雄 | 底部横滑、自动开火、受击/复活 | `src/render/scene.js`（drawWorld）、`src/core/battle.js` |
| 小怪·兵/妖/鬼、精英、Boss | 三路推进、弹幕、Boss 光束 | `src/render/scene.js`（drawMonster）、`src/core/battle.js` |
| 6 类道具（分/疾/寒/倍/暴/破） | 左右两侧增益 | `src/render/scene.js`（drawProp） |
| 3 套皮肤 | 素墨/影/道，严格同尺寸 | `src/render/skins/{ink,shadow,taoist}.js` |
| 位图替换 manifest | 15 个标准贴图位（英雄/3 小怪/精英/Boss/6 道具/3 子弹），文件未落盘 | `src/render/assets.js:20-52` |
| UI/关卡/图鉴/修炼/结算 | 100 关、奇遇三选一、失败成长 | `src/render/scene.js`（drawLevels/Codex/Meta/Perk/Result） |
| 特效 | 命中、暴击、Boss 预警、拾取 | `src/render/effects.js` |

**运行期位图 0**（manifest 15 条未落盘），**音频文件 0**；`src/audio.js` WebAudio 合成，事件含 hit/crit/fire/break/boss/defeat/victory/perk/buff/summon/clear/bolt（`audio.js:178-189`）。

未归类/待确认：manifest 的 15 张图未生成，尺寸以 `src/core/shapes.js` 的 `SPRITE` 为准（待接入时核对）。

---

## 4. slap-storm 巴掌风暴（lite）

路径：`game-Douyin/slap-storm`；原生 JS + Canvas 2D；7463 行；60 关 / 6 章 / 5 条升级线。

| 元素 | 玩法作用 | 代码入口 |
| --- | --- | --- |
| 小人 | 传送门刷新、行走、被拍扁、逃跑 | `src/render/world.js`（`onManual/onKill/onEscape`） |
| 巴巴掌 | 手动/自动落下，拍击判定 | `src/render/world.js`（`onSlap`）、`src/core/game.js` |
| 金币/掉落 | 拍扁产金币，离线收益 | `src/render/world.js`、`src/core/economy.js` |
| 五条升级线 + 转生 | 数值成长与永久 +12% | `src/core/levels.js`、`src/render/hud.js` |
| 透视地台/灯笼/天空 | 场景氛围 | `src/render/world.js`（`drawSky/drawLantern`） |
| UI/关卡/星星路 | 60 关、章节硬指标、结算 | `src/render/hud.js` |

**运行期位图 0**，**音频 6 个 WAV**：`slap.wav`（拍击）、`crit.wav`（暴击）、`tap.wav`（点击）、`upgrade.wav`（升级）、`clear.wav`（过关）、`fail.wav`（失败）；代码内 22 处播放调用，集中在 `src/app.js` 与 `src/render/world.js`。

未归类：6 个 WAV 的逐秒时长未量（非本轮 full 范围）。

---

## 5. beacon-merge-defense 烽火·赤壁（lite）

路径：`game-Douyin/beacon-merge-defense`；原生 JS + Canvas 2D；6103 行；7×7 合成塔防 / 9 波 / 4 兵种 5 阶。

| 元素 | 玩法作用 | 代码入口 |
| --- | --- | --- |
| 汉字兵（4 兵种 × 5 阶） | 7×7 棋盘合成、驻防、攻击 | `src/render/heroes.js`（`drawTile/drawWeapon/drawHit`） |
| 武器/兵种剪影 | 矛/关刀/长弓/蛇矛/双剑/旗 | `src/render/heroes.js`（`drawSpear/drawGuandao/drawLongbow/drawSerpent/drawTwinSwords/drawFlag`） |
| 棋盘/城墙/敌人路径 | 塔防推进 | `src/render/world.js` |
| 特效/飘字 | 合成、命中、升级 | `src/render/fx.js`、`src/render/anim.js` |
| HUD/商店/结算 | 波次、余烬、购买 | `src/render/hud.js` |
| 印章/笔触底 | 国风质感 | `src/render/art.js` |

**运行期位图 0，音频文件 0**；`src/app.js:15` 引入 `BMD.Audio`，为程序化音效（待确认事件名）。

---

## 6. beacon-duel 烽火对垒（lite）

路径：`game-Douyin/beacon-duel`；原生 JS + Canvas 2D；3435 行；镜像半场汉字合成对战（人机 + 联机）。

| 元素 | 玩法作用 | 代码入口 |
| --- | --- | --- |
| 镜像半场地图 | 双方对称布局 | `src/render/world.js`（`drawInkBackdrop/drawPathCell`）、`src/core/maps.js` |
| 汉字征召/合成 | 半场内合成升阶、出兵 | `src/core/game.js`、`src/core/rules.js` |
| 幼主血量/道具 | 胜负与局内道具 | `src/core/game.js`、`src/render/hud.js` |
| 联机同步 | 人机/真人协议 | `src/net/`、`server/` |
| 占位美术 | README 明确「美术程序化占位，V2 1:1 替换」 | `src/render/art.js`、`src/render/fx.js` |

**运行期位图 0，音频文件 0**。未归类：`src/assets/` 为空目录，V2 资源位待定。

---

## 7. xiaodie-yiba 小叠一把（lite）

路径：`game-Douyin/xiaodie-yiba`；原生 JS + Canvas 2D；5221 行；2–4 人几何卡牌叠放。

| 元素 | 玩法作用 | 代码入口 |
| --- | --- | --- |
| 几何卡面 | 颜色/点数/形状，不可旋转或可旋转 | `src/render/card.js`（`drawCard/drawDots`） |
| 棋盘/候选区 | 叠放覆盖、合法预览 | `src/render/board.js`、`src/engine/rules.js` |
| 主题/配色 | 玩家色与桌面 | `src/render/theme.js` |
| UI/结算/规则弹层 | 4 人局、翻倍、提示 | `src/ui/*.js` |
| 证据图 | `docs/evidence/*.png` 12 张（非运行期） | 仅验收 |

**运行期位图 0，音频 0**。

---

## 8. game-WeChat 7 款 Taro 小游戏（lite）

| 项目 | 元素入口 | 运行期位图 | 音频 |
| --- | --- | ---: | ---: |
| `arrow-game` 箭头解谜 | `src/pages/{index,game,result}/index.tsx`、`src/store/gameStore.ts`、`styles/theme.scss` | 0 | 0 |
| `bridge-defense` 守桥射击 | `src/engine/GameEngine.ts`、`ObjectPool.ts`、`pages/game` | 0 | 0 |
| `bullet-lane-defense` 弹道通道防御 | `src/engine/`、`pages/game` | 0 | 0 |
| `color-sort-game` 颜色分类 | `pages/game`、`styles/theme.scss` | 0 | 0 |
| `sheep-game` 羊了个羊 | `pages/game`、`store/gameStore.ts` | 0 | 0 |
| `survivor-game` 生存射击 | `src/engine/GameEngine.ts`、`ObjectPool.ts`、`pages/game` | 0 | 0 |
| `tower-defense-game` 阴镇守塔 | `src/engine/`、`pages/game` | 0 | 0 |

全部为 DOM/CSS/Canvas 程序化，**0 位图、0 音频**；无图集/序列帧。

`game-WeChat/bullet_lane_defense`（Cocos 版）：23 个 TS 脚本，资源目录未提供贴图/音频，`AudioManager.ts` 存在但无 clip；判 lite。

---

## 9. game-PC 网页合集（lite）

路径：`game-PC`；React 18 + TS + Vite + Tailwind；17 个游戏模块（registry 注册 12 款）。

| 类别 | 内容 | 代码入口 |
| --- | --- | --- |
| 经典小游戏 | 贪吃蛇/俄罗斯方块/2048/扫雷/数独/五子棋/连连看/记忆/打地鼠/乒乓/Flappy/打砖块 | `src/games/{snake,tetris,g2048,minesweeper,sudoku,gomoku,match3,memory,whack,pong,flappy,breakout}.ts` |
| 注册与类型 | 游戏元数据、统一接口 | `src/games/registry.ts`、`types.ts` |
| UI/路由 | 大厅、游戏页 | `src/components/`、`src/pages/` |
| 位图 | 仅 `src/assets/react.svg`（脚手架图标，非游戏美术） | — |

**运行期游戏位图 0，音频 0**。

---

## 10. 排除项（不按游戏美术处理）

| 路径 | 原因 | 文件情况 |
| --- | --- | --- |
| `game-WeChat/hero-surge-game` | hero-surge-game-client 的素材源目录，不是可运行工程 | 555 张 PNG，与 client 的 571 张大量重复 |
| `game-WeChat/admin` | Vue Vben 运营后台 | 17 张后台图标，非游戏元素 |
| `game-WeChat/server` | NestJS 后端 | 0 美术/音频 |
| `game-WeChat/docs` | 设计文档 | 0 |
| `game-Douyin/ink-siege/assets/ref-art` | 参照解包的美术参照，**不参与运行** | 16 张：城 7×100×100、雾 1077×111、地表 4×1400×215、主题 4×800×204~255 |
| `game-Douyin/zi-bing-lin-cheng/assets_temp` | LayaAir 参考包，`packOptions.ignore` 已排除 | 1581 文件，不打包 |
| `delivery/`、`design/` | 交付补丁与知识库 | 非项目 |

---

## 11. 缺口汇总（所有 lite 项目）

1. `changban-huyou` 与 `ink-three-lanes` 的**程序化音频事件名/时长**没有文件可量，需从 `AudioKit`/`AudioEngine` 调用点逐条导出（下期 full 时做）。
2. `hero-surge-game-client` 的 571 帧**锚点/PPU/是否 trim**未解析 `.meta`，音频文件 0/7。
3. 所有 Taro 小游戏与 `game-PC` 都是**0 位图/0 音频**；可读性只受 CSS 对比度与字号影响，不需要元素目录。
4. `beacon-duel` 的美术是明确占位，V2 资源替换前列元素目录收益低。

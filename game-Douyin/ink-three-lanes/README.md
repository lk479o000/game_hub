# 墨守三路 · Ink Three Lanes

竖屏 9:16 三路塔防射击，原生 JavaScript + Canvas，**无构建步骤、无第三方依赖**。英雄固定在底部一条线上左右滑动，自动向上无限开火；中路守怪，两侧抢增益。内置三套原创中国风皮肤，渲染层与逻辑层完全解耦。

| 入口 | 文件 | 说明 |
|---|---|---|
| 浏览器 | `index.html` | 直接 `python3 -m http.server` 打开；无打包器 |
| 抖音小游戏 | `game.js` + `game.json` + `project.config.json` | 抖音开发者工具以「小游戏」导入本目录，`appid` 为 `testAppId` |

## 快速开始

```bash
# 浏览器预览（在本目录执行）
python3 -m http.server 8166
# 打开 http://127.0.0.1:8166/index.html

# 核心单测 + 抖音冒烟 + 尺寸一致性
npm test

# 浏览器 E2E（自动启动 headless Chrome，生成 screenshots/ 与 GIF）
npm run test:e2e

# 数值模拟（中路 vs 两侧）
npm run sim

# 单独跑尺寸测量
npm run measure
```

## 玩法

- **9:16 竖屏**，战场逻辑分辨率 `480×854`，等比缩放并延伸到刘海/挖孔边缘；坐标与判定全部基于逻辑坐标。
- **英雄**：固定在 `y=780` 的一条线上，只能左右滑动（拖拽 / 键盘 ←→），自动以 0.30s 基础间隔向上射击，无手动冷却。
- **中路（压力）**：怪物从顶部不断涌出并向下推进，**任意怪物触碰到 `y=812` 的防线立即失败**。波次越高，怪物越肉、出怪越密、推进越快；每 5 波出现「魔将」Boss。
- **左路（广度与控场）**：固定刷在 `x=74` 的印章/青铜鼎，带独立血条，打碎获得：弹道 +1、射速 +14%、命中减速。
- **右路（深度与爆发）**：固定刷在 `x=406` 的印章/青铜鼎，打碎获得：8 秒伤害 ×2、暴击率 +8%、穿透 +1。
- **安全窗口**：怪物离防线还远时离开中路去两侧输出；怪物逼近必须回中路。只守中路时永久成长不足，约第 7 波被压垮；会抓两侧可活到约第 17 波。

### 增益表

| 侧 | 字 | 名称 | 效果 | 上限 |
|---|---|---|---|---|
| 左 | 分 | 裂帛 | 弹道 +1（横向铺开，每条独立命中） | 4（总计 5 条） |
| 左 | 疾 | 疾风 | 射击间隔 ×0.86 | 8（最短 0.10s） |
| 左 | 寒 | 寒墨 | 命中减速 18%，持续 1.4s | 3（最高 54%） |
| 右 | 倍 | 倍击 | 8 秒内伤害 ×2，可刷新 | 3 |
| 右 | 暴 | 暴击 | 暴击率 +8%（基础 5%，上限 65%） | 8 |
| 右 | 破 | 破甲 | 子弹穿透 +1 | 4 |

## 数值曲线

公式（`src/core/config.js`）：

- 小怪 HP：`14 × 1.34^(wave-1) × 类型系数`（兵 1.0 / 妖 0.78 速度 1.32 / 鬼 1.5 速度 0.76）
- 出怪间隔：`max(0.50, 2.10 × 0.90^(wave-1))` 秒
- 推进速度：`min(36, 20 + wave - 1)` px/s
- Boss HP：`260 × 1.55^(bossIndex-1)`，速度 13 px/s
- 道具 HP：`min(150, 24 + 6×(wave-1))`，刷新间隔从 7.4s 递减到 5.0s，存活 12s
- 压力指标：`waveHp / waveInterval`（每秒需要清掉的血量）

| 波次 | 小怪 HP | 出怪间隔 | 速度 | 压力 HP/s | 道具 HP |
|---|---|---|---|---|---|
| W1 | 14.0 | 2.10s | 20 | 6.7 | 24 |
| W2 | 18.8 | 1.89s | 21 | 9.9 | 30 |
| W3 | 25.1 | 1.70s | 22 | 14.8 | 36 |
| W4 | 33.7 | 1.53s | 23 | 22.0 | 42 |
| W5 | 45.1 | 1.38s | 24 | 32.8 | 48 |
| W6 | 60.5 | 1.24s | 25 | 48.8 | 54 |
| W7 | 81.1 | 1.12s | 26 | 72.6 | 60 |
| W8 | 108.6 | 1.00s | 27 | 108.1 | 66 |
| W9 | 145.5 | 0.90s | 28 | 161.0 | 72 |
| W10 | 195.0 | 0.81s | 29 | 239.7 | 78 |
| W11 | 261.3 | 0.73s | 30 | 356.9 | 84 |
| W12 | 350.2 | 0.66s | 31 | 531.4 | 90 |
| W13 | 469.2 | 0.59s | 32 | 791.1 | 96 |
| W14 | 628.8 | 0.53s | 33 | 1177.9 | 102 |
| W15 | 842.5 | 0.50s | 34 | 1685.1 | 108 |

### 两只脚本机器人（24 个固定种子，`npm run sim`）

| 策略 | 平均波次 | 平均存活 | 平均击碎道具 | 最终成长 |
|---|---|---|---|---|
| 只守中路 | **W7.0**（7~7） | 130.1s | 0.0 | 无 |
| 抓两侧安全窗 | **W17.1**（15~19） | 332.6s | 48.9 | 分4 / 疾7 / 寒3 / 倍3 / 暴5 / 破4 |

结论：两侧收益 +10.1 波，验证「只顾中路后期火力不够必输、必须抓安全窗发育」。人类操作通常低于满状态机器人，实际单局约 3~5 分钟。

## 三皮肤与严格尺寸规范

### 解耦方式

- `src/core/battle.js` 只做状态推进与碰撞，**不引用任何皮肤**；`Battle` 没有 skin 字段。
- 皮肤模块只实现 5 个单位 painter + 背景，接收统一的 `box`（中心点 + 宽高）。
- 场景装配 `src/render/scene.js` 调用 painter，切换皮肤只替换模块引用。
- 单测「同种子 30 秒逐字段一致」与浏览器 E2E「定格场景切肤后数值逐字段一致」双重验证切肤不影响手感与平衡。

### 规范表（唯一事实来源：`src/core/shapes.js`）

| 单位 | 逻辑占位 box | 碰撞圆半径 | 标准化贴图（2×） |
|---|---|---|---|
| 英雄 | 36×50 | r16 | 72×100 |
| 小怪（兵/妖/鬼） | 42×46 | r19 | 84×92 |
| Boss 魔将 | 84×92 | r38 | 168×184 |
| 左右道具 | 48×56 | r23 | 96×112 |
| 子弹 | 10×20 | r6 | 20×40 |

每个 painter 先画一个**正好铺满 box 的内切椭圆占位光环**，再在 box 内作画并裁剪。光环既是视觉呼吸光，也让「实测绘制外接框」可被记录器精确测量，任何人都不能悄悄把某个皮肤的单位画大。

### 实测证据（`npm run measure`）

`tools/measure-skins.js` 用一个记录型 Canvas2D 上下文（含变换矩阵）实际执行三套 painter，计算真实绘制外接框：

| 皮肤 | 单位 | 规范 box | 实测 | 占位率 |
|---|---|---|---|---|
| ink | 英雄 / 小怪·兵/妖/鬼 / Boss / 左右道具 / 子弹·基础·暴击 | 36×50 / 42×46 / 84×92 / 48×56 / 10×20 | 同规范 | 100% |
| taoist | 英雄 / 小怪·兵/妖/鬼 / Boss / 左右道具 / 子弹·基础·暴击 | 同上 | 同规范 | 100% |
| shadow | 英雄 / 小怪·兵/妖/鬼 / Boss / 左右道具 / 子弹·基础·暴击 | 同上 | 同规范 | 100% |

共 27 项测量（3 皮肤 × 9 个变体），全部与规范 box 完全一致，误差 < 0.01px；超出 0.6px 会直接失败。三皮肤同尺寸对比见下方 `08-skin-ruler-row.png` 与逐皮肤判定框截图。

### 三套皮肤

1. **水墨活字兵法（默认）**：宣纸米黄 + 纸纤维 + 淡山水剪影；英雄是带迈步笔画的「侠」，移动摇摆、开火后坐；小怪为「妖/兵/鬼」毛笔字；Boss 是金字描边的「魔」；左印章 / 右青铜鼎；子弹由黑点「矢」→ 朱砂「剑」→ 金字「雷」；击碎为水墨飞溅 + 笔画碎条。
2. **Q版道士抓鬼**：青石庭院透视地砖 + 八卦阵 + 朱漆立柱；小道士有阴阳胸徽、飘动道袍与符箓；纸扎僵尸（额前红符）、狐妖、游魂；Boss 为纸扎鬼王；左青花瓷坛 / 右红木宝箱；子弹为黄符 → 桃木剑 → 掌心雷；命中金光与铜钱散落。
3. **非遗皮影戏**：暖黄牛皮幕布 + 雕花横梁 + 垂幕 + 台板暗角；小武将有长枪与关节提线感，镂空纹样；深褐/靛蓝山精野怪；Boss 为双角鬼王；左雕花灯笼 / 右锦囊；子弹为剪纸飞镖 → 火莲花；受击剪纸碎片飞散。

三套皮肤的背景均在 `App.ensureBackground()` 中按皮肤缓存到离屏画布，避免每帧重画砖石/纸纹/幕布。

## 打击感

- **受击闪白**：每个单位按 `flash` 值绘制白色剪影，0.12s 内衰减。
- **微震**：命中 1.6、小怪死亡 2.2、道具击碎 3.4、Boss 死亡 12，主场景按正弦抖动。
- **击碎爆炸粒子**：水墨（墨点 + 笔画条）、道士（金点 + 铜钱方孔）、皮影（三角纸片），粒子池上限 260。
- **能量吸收**：道具击碎生成 7 个 `mote` 粒子飞向英雄，并弹出增益名。
- **暴击飘字**：金色「暴击 N」带描边与弹入缩放；Boss 死亡额外提示「魔将破」。
- **Boss 击杀**：全屏白闪 + 强震 + 90px 冲击环。

截图：`05-prop-break.png`（吸收瞬间）、`06-crit.png`（暴击与铜钱）。

## 可折叠调试面板

右上角「调试」展开：判定框、慢动作（×0.35）、冻结怪物、防线护盾、加一波、左路道具、右路道具、清场、收起。面板不阻断面板外的拖动；判定框同时显示 box 尺寸、碰撞圆与三路分界线，用于人工复核三皮肤一致性。

## 广告（真实机制 + Mock 兜底）

- 使用 `tt.createRewardedVideoAd({ adUnitId })`，监听 `onLoad / onError / onClose`；`onClose` 仅在 `isEnded !== false` 时发奖。
- 默认 `Config.ADS.adUnitId = 'adunit-placeholder'`（占位），因此：
  - 浏览器 / 没有 `tt.createRewardedVideoAd` → **Mock**；
  - 抖音里但仍是占位广告位 → **Mock**；
  - 创建或播放失败 → 自动回退 **Mock**，并把回退原因写进 `ads.reason`。
- 界面上始终显示 `广告位：模拟广告（adunit-placeholder）` 或 `真实广告 adunit-xxx`，不伪装成真实广告。
- 奖励：结算页「看广告复活（每局 1 次）」→ 清场 + 4 秒护盾，回到战斗；Mock 会播放 1.2s 的「模拟广告播放中…（占位广告位）」遮罩。
- 接入真实广告：改 `src/core/config.js` 的 `ADS.adUnitId` 即可，无需改调用方。

## 标准化贴图接口（AI 生图替换）

`src/render/assets.js` 定义了 10 个变体的 manifest，全部带**强制像素尺寸**（逻辑 ×2）与路径：

```
assets/skins/{skin}/{key}.png
hero · monster_bing · monster_yao · monster_gui · boss
prop_left · prop_right · bullet_base · bullet_sword · bullet_thunder
```

启用方式（默认关闭，回退矢量绘制）：

```js
InkLanes.Assets.configure({
  enabled: true,
  loader: function (src, done) {
    var img = new Image();
    img.onload = function () { done(img); };
    img.onerror = function () { done(null); };
    img.src = src;
  }
});
InkLanes.Assets.prepare(app.skin.id);
```

尺寸不等于 manifest（如英雄非 72×100）的图片会被拒绝并自动回退矢量，保证替换贴图不会打破三皮肤同尺寸约定。`scene.js` 在战斗内优先走贴图，标题页展示仍使用矢量。

## 目录结构

```
ink-three-lanes/
├── index.html                # 浏览器入口（按顺序加载 UMD 脚本）
├── game.js / game.json / project.config.json
├── src/
│   ├── platform.js           # tt / 浏览器适配（canvas、触摸、键盘、存储、帧循环）
│   ├── app.js                # 屏幕状态机、输入、皮肤切换、广告复活、背景缓存、主循环
│   ├── core/
│   │   ├── shapes.js         # 尺寸/碰撞/贴图规范（唯一事实来源）+ 布局
│   │   ├── config.js         # 波次曲线、怪物、道具、增益、广告位
│   │   ├── rng.js            # mulberry32，核心逻辑不使用 Math.random
│   │   ├── battle.js         # 三路模拟：出怪、开火、碰撞、增益、Boss、复活
│   │   ├── buffs.js          # 增益叠加与数值结算
│   │   └── ads.js            # 激励视频封装 + Mock 回退
│   └── render/
│       ├── measure.js        # Canvas2D 记录器（尺寸一致性证据）
│       ├── draw.js           # 占位光环、裁剪、书法字、血条
│       ├── assets.js         # 标准化贴图 manifest / 加载 / 尺寸校验
│       ├── effects.js        # 粒子、飘字、冲击环、吸收
│       ├── hud.js            # HUD 与按钮布局
│       ├── debug.js          # 调试面板 + 判定框
│       ├── scene.js          # 场景装配与题名/结算/广告遮罩
│       └── skins/{ink,taoist,shadow}.js
├── test/
│   ├── core.test.js          # 30 项核心单测
│   ├── tt-smoke.js           # 37 项 tt + canvas + touch 冒烟
│   └── browser.e2e.js        # 54 项浏览器 E2E + 截图断言 + GIF
├── tools/{simulate,measure-skins}.js
└── screenshots/              # 交付截图与动态图
```

模块采用 UMD 双模式：`module.exports` 供 Node 测试，浏览器挂到 `InkLanes.*`。`game.js` 使用 CommonJS 直接 require。

## 测试与验证

| 套件 | 数量 | 覆盖 |
|---|---|---|
| `test/core.test.js` | **30** | 三路位置/边界、自动开火、命中列、道具侧别、触线判负、六种增益（弹道/射速/减速/倍击/暴击/穿透）、碰撞半径边界、三皮肤外接框、贴图接口尺寸校验、波次曲线单调性与 Boss 周期、广告真/Mock/回退、复活唯一性、同种子确定性、中路 vs 两侧收益 |
| `test/tt-smoke.js` | **37** | mock `tt` + canvas + touch：启动/安全区/dpr、题名换肤、开始、拖动、调试面板刷道具、击碎增益、换肤数值逐字段一致、暴击飘字、破防结算、Mock 广告复活、二次破防、再来一局、存储、异常捕获 |
| `test/browser.e2e.js` | **54** | 真实 Chromium + CDP：加载、截图尺寸/非空/互异、题名换肤、三路行为、调试面板、干净击碎吸收帧、三皮肤定格逐字段一致、背景像素差异、暴击帧、三皮肤判定框、结算、Mock 广告遮罩/复活/限额、360×640 窄屏、GIF 采集、无 JS 异常 |
| `tools/measure-skins.js` | **27 行测量 + 5 行规范** | 三皮肤 × 9 变体绘制外接框必须等于规范 box |

最近一次运行：`npm test` 通过（30 + 37 + 尺寸一致性），`node test/browser.e2e.js` **54/54** 通过，`npm run sim` 通过（两侧 +10.1 波）。

## 截图与动态图

| 文件 | 内容 |
|---|---|
| `screenshots/01-title.png` | 题名页 / 皮肤卡片 / 开始按钮 |
| `screenshots/02-battle-ink.png` | 水墨皮肤定格战斗（Boss、三路、六增益） |
| `screenshots/03-battle-taoist.png` | 道士皮肤同场景 |
| `screenshots/04-battle-shadow.png` | 皮影皮肤同场景 |
| `screenshots/05-prop-break.png` | 道具击碎 + 能量飞向英雄 |
| `screenshots/06-crit.png` | 暴击飘字 + 金光/铜钱 |
| `screenshots/07-ruler-{ink,taoist,shadow}.png` | 三皮肤判定框标尺（同一坐标） |
| `screenshots/08-skin-ruler-row.png` | 三皮肤并排同尺寸对比 |
| `screenshots/10-debug-panel.png` | 可折叠调试面板 |
| `screenshots/11-result.png` | 结算页（含广告位标注） |
| `screenshots/12-ad-mock.png` | Mock 广告播放遮罩（明确占位） |
| `screenshots/13-phone-360x640.png` | 窄屏 360×640 适配 |
| `screenshots/battle-clip.gif` | 约 9 秒测试动态图（三皮肤切换、开火、粒子） |

![题名](screenshots/01-title.png)
![水墨战斗](screenshots/02-battle-ink.png)
![道士战斗](screenshots/03-battle-taoist.png)
![皮影战斗](screenshots/04-battle-shadow.png)
![三皮肤同尺寸](screenshots/08-skin-ruler-row.png)
![道具击碎](screenshots/05-prop-break.png)
![暴击](screenshots/06-crit.png)
![结算](screenshots/11-result.png)
![动态图](screenshots/battle-clip.gif)

## 已知边界

- 未在真机抖音环境安装包验证；`tt` 侧通过 mock 与抖音 API 约定冒烟，真机需配置真实 `adUnitId` 与上传权限。
- 无外部图片/音频；书法字依赖系统 CJK 字体（`Noto Serif CJK SC / Songti SC / KaiTi`），设备缺少衬线字体时会回退系统宋体，不影响布局与判定。
- GIF 由 E2E 自动采集帧后经 `ffmpeg` 生成，需本机安装 ffmpeg；无 ffmpeg 时其余测试仍可执行（GIF 项会失败）。
- 背景为静态缓存（按皮肤），切肤或尺寸变化时重建；缓存不参与逻辑与碰撞。

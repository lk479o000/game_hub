# 篝火守夜人 · Ember Watch

> 抖音小游戏 · 竖屏 · 3×3 合成守夜塔防
>
> 森林深处，一位守夜人沿着符阵外圈巡逻。布置四类守夜符、合成升阶，守住六波夜袭。
> 全部美术与音效都由程序生成：无外部素材、无品牌借用、无版权音频。

| 战斗（主角 / 弹道 / 飘字） | 篝火受击 | 主角突刺反应 |
| --- | --- | --- |
| ![战斗](screenshots/12-combat.png) | ![篝火受击](screenshots/14-campfire-hit.png) | ![主角反应](screenshots/15-hero-reaction.png) |

8–10 秒战斗片段：[combat-clip.mp4](screenshots/combat-clip.mp4) · [combat-clip.gif](screenshots/combat-clip.gif)

## 玩法

- **棋盘**：屏幕中央是 3×3 符阵，中心格是篝火（基地，100 点耐久），周围 8 格放置守夜符。
- **召唤**：点击空格子，消耗「余烬币」随机获得一枚 1 阶守夜符；价格随购买次数上涨（6 → 8 → 10，上限 16）。
- **合成**：拖动（或先点选再点目标）两枚**同种同阶**符印叠在一起升阶，最高 5 阶。
- **四类符印**（攻击动作、弹道/光束、命中特效与音效各自独立）：

  | 符印 | 战斗表现 | 数值（1 阶） |
  | --- | --- | --- |
  | 守夜矛 | 突刺动作 + 蓝色直线弹道，单体穿刺，命中带击退 | 伤害 14 / 冷却 0.95s / 射程 2.55 / 击退 0.52 |
  | 月牙弓 | 拉弓连射，月牙拖尾箭矢，3 阶起多目标 | 伤害 7 / 冷却 0.5s / 射程 2.75 / 击退 0.24 |
  | 不灭火种 | 以篝火为中心的火环，持续灼烧并留下燃烧光晕 | 伤害 10 / 冷却 1.75s / 半径 2.5 / 击退 0.12 |
  | 月光草 | 绿色治疗脉冲 + 光晕上升粒子，修复篝火 | 治疗 5 / 冷却 3.2s |

- **夜袭**：共 6 波。怪物从森林边缘冲向结界，抵达后**停在环上按攻击间隔反复冲撞篝火**，不再一击消失；
  被命中会被击退（普通怪明显、精英/首领抗性高），贴脸怪物会被篝火反灼（2 点 / 0.55s），避免远程怪在塔的射程外永久僵持。
- **怪物体型分档**：普通 / 精英 / 首领三档，精英与首领有光环、常驻血条与档位标签；首领额外显示顶部大血条。
- **受击反馈**：闪白、击退位移、血条、伤害飘字、死亡粒子；篝火被撞有震屏、火花/余烬与耐久跳字。
- **号角**：危急时点击左下角号角，全场敌人减速 3.5 秒，冷却 20 秒。
- **胜负**：篝火耐久归零失败；清空第 6 波通关。
- **得分**：击杀 ×10 + 精英 ×15 + 首领 ×80 + 已守波次 ×150 + 剩余耐久 ×4 + 通关奖励 600，最高分本地保存。
- **操作**：竖屏单指触控；点空格召唤、拖动合成、点 HUD 切换 1×/2× 速度或暂停。

### 守夜人

- 沿 3×3 棋盘外圈（结界外侧）顺时针巡逻，有朝向、走路摆腿/披风摆动与脚步音效。
- **只在进入格子时**（`heroEnter` 事件）判定一次反应，不逐帧触发，优先级为：
  **怪物相邻 > 该格有符印 > 篝火**。
  - 怪物相邻：转向怪物、突刺长矛、触发警戒音效；
  - 经过符印：高举提灯、符印位置泛起对应颜色光环；
  - 靠近篝火：伸手取暖、暖光与余烬、柔和音效。
- 巡逻是纯表现，不改变战斗数值，因此不会破坏确定性模拟。

## 怪物数值表

数值同时写在 [`src/core/config.js`](src/core/config.js) 的 `ENEMIES` / `WAVES` 中，二者保持一致。

| 怪物 | 档位 | 血量 | 速度 | 冲撞伤害 | 攻击间隔 | 半径 | 击退抗性 | 赏金 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 苔团 mite | 普通 | 32 | 0.55 | 4 | 1.9s | 0.16 | 0 | 2 |
| 迅狸 runner | 普通 | 22 | 0.95 | 3 | 1.25s | 0.13 | 0.10 | 2 |
| 孢子蛾 spore | 普通 | 26 | 0.68 | 4 | 2.1s | 0.15 | 0.05 | 3 |
| 石背獾 brute | 精英 | 180 | 0.40 | 8 | 1.7s | 0.21 | 0.50 | 6 |
| 枯枝巫 shaman | 精英 | 140 | 0.50 | 6 | 2.2s | 0.19 | 0.38 | 7 |
| 古树守卫 treant | 首领 | 900 | 0.28 | 15 | 2.0s | 0.30 | 0.80 | 24 |

- 每波血量 +34%、速度 +4.5%（`HP_SCALE_PER_WAVE` / `SPEED_SCALE_PER_WAVE`）。
- 波次构成（共 95 只）：

  | 波次 | 组成 |
  | --- | --- |
  | 1 | 苔团 ×7 |
  | 2 | 苔团 ×8、迅狸 ×4 |
  | 3 | 苔团 ×7、迅狸 ×5、孢子蛾 ×3 |
  | 4 | 苔团 ×6、迅狸 ×5、孢子蛾 ×3、石背獾 ×2（精英登场） |
  | 5 | 苔团 ×7、迅狸 ×4、孢子蛾 ×4、石背獾 ×3、枯枝巫 ×2 |
  | 6 | 苔团 ×8、迅狸 ×6、孢子蛾 ×4、石背獾 ×3、枯枝巫 ×3、古树守卫 ×1（首领） |

- 出场节奏：第 1–2 波每拍 1 只，第 3–4 波每拍 2 只，第 5–6 波每拍 3 只；出场间隔 0.86s 起，每波 −0.05s（下限 0.5s）。

## 音频

全部音效由 [`tools/gen-audio.js`](tools/gen-audio.js) 用正弦/三角/锯齿/噪声 + 包络合成，输出 22050 Hz、单声道、16-bit PCM WAV 到 `assets/audio/`：

| 文件 | 用途 | 文件 | 用途 |
| --- | --- | --- | --- |
| `click.wav` | UI 点击 | `hit.wav` | 怪物受击 |
| `step.wav` | 守夜人脚步 | `kill.wav` | 怪物死亡 |
| `merge.wav` | 合成 | `campfire.wav` | 篝火被撞 |
| `buy.wav` | 召唤符印 | `wave.wav` | 波次开始 |
| `spear.wav` | 守夜矛突刺 | `clear.wav` | 波次守住 |
| `bow.wav` | 月牙弓连射 | `horn.wav` | 号角 |
| `flame.wav` | 不灭火种火环 | `win.wav` / `lose.wav` | 胜利 / 失败 |
| `herb.wav` | 月光草治疗 | `error.wav` | 无效操作 |
| `hero_monster.wav` | 主角警戒 | `hero_sigil.wav` | 主角经过符印 |
| `hero_campfire.wav` | 主角取暖 | | |

共 20 个文件、约 342 KB。重新生成：

```bash
node tools/gen-audio.js
```

播放路径：

- **浏览器**：`fetch` + `AudioContext.decodeAudioData` 预加载，`AudioBufferSourceNode` 播放；首次触摸后解锁。
- **抖音**：`tt.createInnerAudioContext()`，`src = 'assets/audio/<name>.wav'`，不依赖 DOM / WebAudio。
- 两端共用 `src/audio/bank.js` 的节流（脚步 0.14s、受击 0.045s 等），群怪混战时不会叠几百层音效。

## 粒子与性能

- 合成闪光、召唤光环、弹道拖尾、命中火花、死亡爆裂、篝火余烬、治疗光晕均由 `src/render/effects.js` 程序绘制。
- 粒子总数上限 240，超出时淘汰最旧粒子；怪物数量与波次挂钩，同屏通常不超过 20 只。
- 已把可合成格子的 `shadowBlur` 改为描边、精英光环改为椭圆叠加，减少 Canvas 模糊开销。
- 当前环境（Chrome DevTools Protocol，960×1708，headless，无 GPU）实测战斗场景约 **48 fps**；真机 GPU 路径未测（见已知限制）。

## 运行

### 1. 抖音开发者工具（正式运行方式）

1. 安装并打开「抖音开发者工具」，选择 **小游戏** 项目。
2. 导入本目录（包含 `game.json` 的 `game-Douyin/ember-watch`）。
3. `project.config.json` 的 `appid` 是占位值 `tt0000000000000000`，请替换为自己的小游戏 AppID（或使用测试号）。
4. 入口为根目录 `game.js`，竖屏由 `game.json` 的 `deviceOrientation: "portrait"` 指定。

工程不使用构建步骤：运行时代码是 CommonJS，抖音运行时可直接 `require`；`preview/` 只用于浏览器验证。

### 2. 浏览器 Canvas 预览（等价验证）

```bash
cd game-Douyin/ember-watch
python3 -m http.server 8123
# 打开 http://127.0.0.1:8123/preview/index.html
```

### 3. 测试与模拟

```bash
# 核心规则 headless 测试（27 项，含怪物数值/攻击频率/击退/巡逻/音频文件校验）
node test/run-tests.js

# 抖音入口 + 适配层冒烟测试（假 tt / 假 canvas / 假 innerAudioContext）
node test/tt-smoke.js

# 数值模拟：机器人通关 / 不操作失败 / 每波状态
node test/simulate.js
node test/simulate.js 1 42 --idle
```

### 4. 浏览器端到端验证、截图与录屏

需要本机 Chrome 与 ffmpeg。脚本通过 Chrome DevTools Protocol 发送真实鼠标事件，覆盖开始、引导、购买、拖拽合成、夜袭、通关、失败、重开、暂停，并构造高强度战斗场景截图 + 录制 8–10 秒片段。

```bash
# 终端 A
python3 -m http.server 8123

# 终端 B
/opt/google/chrome/chrome \
  --headless=new --no-sandbox --disable-gpu --hide-scrollbars \
  --remote-debugging-port=9222 --user-data-dir=/tmp/ember-chrome \
  --window-size=480,854 about:blank

# 终端 C
node tools/capture-screens.js
```

输出到 `screenshots/`，本次验证结果：

```
25 passed, 0 failed
```

## 目录结构

```
ember-watch/
├── game.js                  # 抖音入口
├── game.json                # 竖屏 / 状态栏配置
├── project.config.json      # 抖音小游戏项目配置（appid 占位）
├── package.json             # 测试 / 预览 / 音频生成脚本
├── src/
│   ├── main.js              # 创建适配器并启动 App（抖音路径）
│   ├── app.js               # 状态机：开始/引导/游玩/暂停/结算 + 输入 + 事件反馈
│   ├── core/                # 纯规则层，无 canvas / tt 依赖
│   │   ├── config.js        # 数值、怪物表、波次、商店价格、配色
│   │   ├── rng.js           # 确定性随机（mulberry32）
│   │   ├── board.js         # 3×3 棋盘与合成/移动规则
│   │   ├── hero.js          # 守夜人巡逻与进入格子的反应判定
│   │   └── battle.js        # 敌人、驻环攻击、击退、弹道、波次、经济、胜负
│   ├── audio/
│   │   ├── manifest.js      # 音效清单（生成器与运行时共用）
│   │   └── bank.js          # 统一 play/setMuted/unlock + 节流
│   ├── render/
│   │   ├── layout.js        # 逻辑坐标 UI 布局（渲染与命中共用）
│   │   ├── effects.js       # 粒子、飘字、光环、震屏
│   │   └── painter.js       # 程序化美术、主角动画、符印攻击、怪物分档
│   └── platform/
│       ├── tt-adapter.js    # 抖音 canvas / 触摸 / 存储 / 震动 / innerAudioContext
│       └── web-adapter.js   # 浏览器预览 + WebAudio WAV 播放
├── assets/audio/            # 20 个程序化合成的 WAV
├── preview/
│   ├── index.html           # 浏览器预览页
│   └── boot.js              # 预览启动 + 自动化验证/场景钩子
├── test/
│   ├── run-tests.js         # 核心规则断言测试
│   ├── simulate.js          # 整局数值模拟
│   └── tt-smoke.js          # 假 tt 运行时冒烟测试（含音频）
├── tools/
│   ├── gen-audio.js         # 程序化音效生成器
│   └── capture-screens.js   # CDP 端到端验证、截图与录屏
└── screenshots/             # 验证截图 + combat-clip.mp4/.gif
```

### 分层约定

- `core/` 只依赖纯 JS，不引用 `tt`、`document`、`canvas`，可直接在 Node 里模拟整局。
- `battle.js` 使用固定 1/60 步长与事件队列，渲染层只消费 `drainEvents()`，不反向改规则。
- 守夜人巡逻与反应只产出事件，不参与伤害计算，保证同种子 + 同操作结果一致。
- `painter.js` 的装饰使用固定种子，同一 `battle` 状态画面稳定。
- `app.js` 通过 `adapter` 抽象平台差异；新增平台只需实现 canvas/pointer/storage/声音/震动接口。

## 验证记录

- **核心规则测试**：27/27 通过。覆盖合成条件、经济、波次、治疗、号角、胜负、确定性、整局模拟，
  以及本次新增的 6 种怪物三档数值、波次组合、驻环周期攻击、篝火反灼、击退抗性、主角巡逻事件频率、
  反应优先级、20 个 WAV 的文件头/采样率/位深校验。
- **抖音入口冒烟**：通过。假 `tt` 环境下完成开始页 → 引导 → 游玩 → 购买 → 暂停 → 号角 → 渲染 900 帧；
  验证 `tt.createInnerAudioContext` 被创建、WAV 路径正确、静音后不再播放。
- **浏览器端到端**：25/25 通过。截图 15 张 + 9.8 秒战斗片段：

| 文件 | 内容 |
| --- | --- |
| `screenshots/01-start.png` | 开始页 |
| `screenshots/02-guide.png` | 玩法说明 |
| `screenshots/03-play-bought.png` | 购买 4 枚符印 |
| `screenshots/04-before-merge.png` | 合成前 |
| `screenshots/05-merged.png` | 拖拽合成到 2 阶 |
| `screenshots/06-wave.png` | 夜袭（主角 / 弹道 / 怪物） |
| `screenshots/07-late-wave.png` | 后段波次（多档怪物） |
| `screenshots/08-victory.png` | 通关结算 |
| `screenshots/09-defeat.png` | 失败结算 |
| `screenshots/10-restart.png` | 再来一局 |
| `screenshots/11-pause.png` | 暂停面板 |
| `screenshots/12-combat.png` | 高强度战斗（四符印 / 三档怪物 / Boss 血条） |
| `screenshots/13-projectile.png` | 弹道与攻击动作 |
| `screenshots/14-campfire-hit.png` | 篝火受击（火环 / 火花 / 耐久飘字） |
| `screenshots/15-hero-reaction.png` | 主角靠近怪物的突刺反应 |
| `screenshots/combat-clip.mp4` / `.gif` | 9.8 秒战斗片段（含 GIF） |

- **音频加载**：浏览器端 20/20 WAV 全部 `decodeAudioData` 成功；抖音端路径为 `assets/audio/*.wav`。

## 已知限制

- **未在真实抖音开发者工具 / 真机运行**：当前环境没有抖音开发者工具，使用浏览器 Canvas + 假 `tt` 适配层做等价验证。
  抖音侧仍需确认主画布尺寸、`tt.onTouch*` 坐标、`tt.createInnerAudioContext` 对本地 WAV 的加载行为与音量。
- **性能**：粒子已限量（240）、已移除高热 `shadowBlur`，但 headless CDP（无 GPU、960×1708）实测约 48 fps；
  低端真机 60fps 未实测，建议在目标机型上再压一压 DPR 或粒子上限。
- **音频版权**：全部为程序合成，无外部采样；但不同机型扬声器对低频（篝火/脚步）的还原会有差异。
- **分辨率**：逻辑分辨率固定 480×854（9:16），超长屏会上下留黑边；未做异形屏安全区偏移。
- **内容规模**：6 波、4 类符印、6 种怪物，单局约 2–3 分钟；无排行榜、广告、分享、云存档。
- **appid**：`project.config.json` 内为占位值，正式发布需替换。
- **无网络依赖**：全部资源在本地，无接口调用。
- 参考图仅用于判断品类、视角与 UI 布局；未使用其中的任何图片、角色、品牌或关卡数据。

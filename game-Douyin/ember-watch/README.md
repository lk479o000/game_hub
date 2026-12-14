# 篝火守夜人 · Ember Watch

> 抖音小游戏 · 竖屏 · 3×3 合成守夜塔防
>
> 在森林深处的篝火旁布置守夜符，合成升阶，守住六波夜袭。全部美术由 Canvas 程序化绘制，无外部素材、无品牌借用。

| 开始页 | 游玩 | 通关 |
| --- | --- | --- |
| ![开始页](screenshots/01-start.png) | ![游玩](screenshots/06-wave.png) | ![通关](screenshots/07-victory.png) |

## 玩法

- **棋盘**：屏幕中央是 3×3 符阵，中心格是篝火（基地，100 点耐久），周围 8 格用来放置守夜符。
- **召唤**：点击空格子，消耗「余烬币」随机获得一枚 1 阶守夜符；价格随购买次数缓慢上涨（6 → 8 → 10 …，上限 16）。
- **合成**：拖动（或先点选再点目标）两枚**同种同阶**符印叠在一起，升为更高阶；最高 5 阶。同种不同阶会提示，不会误合成。
- **四类符印**：
  | 符印 | 作用 |
  | --- | --- |
  | 守夜矛 | 单体穿刺弹道，伤害高、射速慢 |
  | 月牙弓 | 快速连射，3 阶起多目标 |
  | 不灭火种 | 以篝火为中心的范围灼烧 |
  | 月光草 | 周期修复篝火耐久 |
- **夜袭**：共 6 波，敌人从森林边缘冲向符阵结界，撞上结界会灼伤篝火。波次之间有数秒备战时间。
- **号角**：危急时点击左下角号角，全场敌人减速 3.5 秒，冷却 20 秒。
- **胜负**：篝火耐久归零即失败；清空第 6 波即通关。
- **得分**：击杀 ×10 + 已守波次 ×150 + 剩余耐久 ×4 + 通关奖励 600。最高分本地保存。
- **操作**：竖屏单指触控；点空格召唤、拖动合成、点 HUD 切换 1×/2× 速度或暂停。

### 引导与容错

- 首次开始会进入「守夜指南」，之后可从开始页随时查看。
- 底部提示会随进度从「召唤」→「合成」→「守住六波」变化。
- 可合成的符印会有金色呼吸描边，拖拽时目标格显示绿/红反馈。

## 运行

### 1. 抖音开发者工具（正式运行方式）

1. 安装并打开「抖音开发者工具」，选择 **小游戏** 项目。
2. 导入本目录（即包含 `game.json` 的 `game-Douyin/ember-watch`）。
3. `project.config.json` 中的 `appid` 是占位值 `tt0000000000000000`，请替换为自己的小游戏 AppID（或使用工具提供的测试号）。
4. 直接预览：入口为根目录 `game.js`，竖屏由 `game.json` 的 `deviceOrientation: "portrait"` 指定。

工程不使用构建步骤：运行时代码是 CommonJS，抖音运行时可直接 `require`；`preview/` 只用于浏览器验证。

### 2. 浏览器 Canvas 预览（等价验证）

```bash
cd game-Douyin/ember-watch
python3 -m http.server 8123
# 打开 http://127.0.0.1:8123/preview/index.html
```

也可以使用任意静态服务器（如 `npx serve`）。浏览器预览与抖音运行时的差异见「已知限制」。

### 3. 测试与模拟

```bash
# 核心规则 headless 测试（19 项）
node test/run-tests.js

# 抖音入口 + 适配层冒烟测试（假 tt / 假 canvas）
node test/tt-smoke.js

# 数值模拟：机器人通关 / 不操作失败 / 每波状态
node test/simulate.js
node test/simulate.js 1 42 --idle
```

### 4. 浏览器端到端验证与截图

需要本机 Chrome。脚本通过 Chrome DevTools Protocol 发送真实鼠标事件，覆盖开始、引导、购买、拖拽合成、夜袭、通关、失败、重开、暂停。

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

截图输出到 `screenshots/`，本次验证结果：

```
16 passed, 0 failed
```

## 目录结构

```
ember-watch/
├── game.js                  # 抖音入口
├── game.json                # 竖屏 / 状态栏配置
├── project.config.json      # 抖音小游戏项目配置（appid 占位）
├── package.json             # 测试与预览脚本
├── src/
│   ├── main.js              # 创建适配器并启动 App（抖音路径）
│   ├── app.js               # 状态机：开始/引导/游玩/暂停/结算 + 输入 + 事件反馈
│   ├── core/                # 纯规则层，无 canvas / tt 依赖
│   │   ├── config.js        # 数值、波次、商店价格、配色
│   │   ├── rng.js           # 确定性随机（mulberry32）
│   │   ├── board.js         # 3×3 棋盘与合成/移动规则
│   │   └── battle.js        # 敌人、弹道、波次、经济、胜负
│   ├── render/
│   │   ├── layout.js        # 逻辑坐标 UI 布局（渲染与命中共用）
│   │   ├── effects.js       # 粒子、飘字、光环、震屏
│   │   └── painter.js       # 程序化美术与全部界面
│   └── platform/
│       ├── tt-adapter.js    # 抖音 canvas / 触摸 / 存储 / 震动
│       └── web-adapter.js   # 浏览器预览 + WebAudio 合成音效
├── preview/
│   ├── index.html           # 浏览器预览页
│   └── boot.js              # 预览启动 + 自动化验证钩子
├── test/
│   ├── run-tests.js         # 核心规则断言测试
│   ├── simulate.js          # 整局数值模拟
│   └── tt-smoke.js          # 假 tt 运行时冒烟测试
├── tools/
│   └── capture-screens.js   # CDP 端到端验证与截图
└── screenshots/             # 验证截图
```

### 分层约定

- `core/` 只依赖纯 JS，不引用 `tt`、`document`、`canvas`，因此可以直接在 Node 里模拟整局。
- `battle.js` 使用固定 1/60 步长与事件队列，渲染层只消费 `drainEvents()`，不反向改规则。
- `painter.js` 不读取时间以外的随机状态（装饰使用固定种子），同一 `battle` 状态画面稳定。
- `app.js` 通过 `adapter` 抽象平台差异；新增平台只需实现同样的 canvas/pointer/storage/声音/震动接口。

## 验证记录

- 核心规则测试：19/19 通过（合成条件、经济、波次、治疗、号角、胜负、确定性、整局模拟）。
- 抖音入口冒烟：通过（假 `tt` 环境下完成开始页 → 引导 → 游玩 → 购买 → 暂停 → 号角 → 渲染 900 帧）。
- 浏览器端到端：16/16 通过，截图 11 张：

| 文件 | 内容 |
| --- | --- |
| `screenshots/01-start.png` | 开始页 |
| `screenshots/02-guide.png` | 玩法说明 |
| `screenshots/03-play-bought.png` | 购买 4 枚符印后的游玩界面 |
| `screenshots/04-before-merge.png` | 合成前 |
| `screenshots/05-merged.png` | 拖拽合成到 2 阶 |
| `screenshots/06-wave.png` | 夜袭战斗（敌人 / 弹道 / HUD） |
| `screenshots/07-late-wave.png` | 后段波次（三类敌人 / 高阶段符印） |
| `screenshots/08-victory.png` | 通关结算 |
| `screenshots/09-defeat.png` | 失败结算 |
| `screenshots/10-restart.png` | 再来一局（金币 / 波次 / 耐久重置） |
| `screenshots/11-pause.png` | 暂停面板 |

## 已知限制

- **未在真实抖音开发者工具 / 真机运行**：当前环境没有抖音开发者工具，使用浏览器 Canvas + 假 `tt` 适配层做等价验证。抖音侧仍需确认 `tt.createCanvas()` 的主画布尺寸行为、`tt.onTouch*` 坐标以及存储 API 的返回格式（适配层已做空值兜底）。
- **音效**：浏览器预览使用 WebAudio 程序化音效；抖音运行路径目前只有震动，没有接入音频资源（避免引入素材）。可在 `tt-adapter.js` 的 `sound` 中接入 `tt.createInnerAudioContext`。
- **分辨率**：逻辑分辨率固定 480×854（9:16），超长屏（如 20:9）会上下留黑边；未做异形屏安全区偏移。
- **内容规模**：6 波、4 类符印、3 类敌人，属于单局 1–2 分钟的小体量玩法；无排行榜、广告、分享、云存档。
- **appid**：`project.config.json` 内为占位值，正式发布需替换。
- **无网络依赖**：全部资源在本地，无接口调用。
- 参考图仅用于判断品类、视角与 UI 布局；未使用其中的任何图片、角色、品牌或关卡数据。

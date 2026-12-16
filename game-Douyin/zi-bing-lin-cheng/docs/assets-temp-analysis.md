# assets_temp 参考资源分析（2026-12）

> 本文针对 `game-Douyin/zi-bing-lin-cheng/assets_temp/`（随 main 同步进来的参考素材）。
> 结论先行：**这是从一款基于 LayaAir Conch 的安卓联运包《墨战》里解出来的 assets 目录，
> 不是抖音小游戏工程，也不是可直接复用的玩法代码**。我们只在“引导手势、文案命名、广告/合规清单”
> 三个层面做参考，不引入任何二进制、引擎、字体或美术资源。

## 1. 里面是什么

总量约 **40 MB / 1581 个文件**，按顶层目录盘点：

| 路径 | 规模 | 内容 | 判定 |
|---|---|---|---|
| `app.json` | 180 B | `{"name":"layaApp","mainjs":"scripts/index.js","updateUrl":"engine.layabox.com/..."}` | LayaAir App 清单，**不可用** |
| `scripts/` | 9 个 / 0.3 MB | `index.js`、`apploader.js`(263 KB)、`config.js`、`runtimeInit.js`、`webglPlus.js` | LayaAir **Conch 2.1.3.1** 原生运行时加载器，**不可用** |
| `cache/stand.alone.version/` | **1545 个 / 11.6 MB** | 1115 PNG、180 JPG、55 OGG、133 JSON/文本、6 未知 | 《墨战》的**图集/音频/配置文本缓存**，版权素材，**只能参考** |
| `font/layabox.ttf` | 9.3 MB | LayaAir 默认中文字体 | 体积过大、授权不明，**不可用** |
| `bdxadsdk.jar` | 1.7 MB | 百度联盟广告 SDK（含 `classes.dex`） | 安卓原生 SDK，**不可用** |
| `gdt_plugin/gdtadv2.jar` | 2.0 MB | 腾讯广点通广告插件（`classes.dex` + `lib`） | 安卓原生插件，**不可用** |
| `classes0.jar` | 9.7 MB | 非 zip 的加密/加固包 | **不可用**（且不应分发） |
| `na.czl` / `zlsioh.dat` | 2 KB / 56 KB | 魔数非标准格式的加密配置/数据 | **不可用** |
| `config.ini` | 61 B | `CheckNetwork=0 / ThreadMode=1 / JSDebugPort=5959` | Conch 调试配置，**不可用** |
| `hykb_*.ini` | 0 B ×3 | 好游快爆联运 SDK 空配置 | **不可用** |
| `ksad_idc.json` / `ksad_common_encrypt_image.png` | 2 KB / 2.8 KB | 快手广告 SDK 域名与加密图 | **不可用** |
| `video_yh_loading_icon.png` | 37 KB | 实际是 kwai 视频容器数据，不是 PNG | **不可用** |
| `ca/cacert.pem` | 0.2 MB | CA 根证书 | 通用证书，**不需要** |
| `meta-data/` | 3 个 / 0.1 MB | APK 签名 `manifest.mf` / `rsa.pub` / `rsa.sig` | **不可用** |
| `lottie_json/` | 3 个 / 0.03 MB | `shake_phone`(3 层/5s)、`swipe_right`(7 层/2s)、`twist_multi_angle`(13 层/5s) | 通用**手势引导动画**，可参考交互形式，**不直接使用** |
| `saio_res/` | 6 个 PNG | 广告 SDK 小图标（UUID 命名） | **不可用** |

### 来源判定依据

1. `app.json` 声明 `layaApp` + `mainjs: scripts/index.js`，`scripts/index.js` 打印
   `LAYA CONCH runtime 2.1.3.1`，并通过 `conchConfig.getOS()` 区分 `Conch-android / Conch-ios`；
2. `scripts/config.js` 用 `PlatformClass.createClass("demo.JSBridge")` 调安卓 `hideSplash`；
3. `cache` 中解析出 `墨战`（隐私协议/用户协议里出现 109 次）、`建塔成功 / 全军出击 / 城池升级`、
   `一级军士 → 皇帝` 军衔、塔卡/征兵卡/技能卡命名，以及 2044 帧的 LayaAir 图集清单；
4. 同时出现百度 `bdxadsdk.jar`、广点通 `gdtadv2.jar`、快手 `ksad_*`、好游快爆 `hykb_*`，
   是典型的**安卓联运/聚合广告包**，与抖音小游戏 `tt.*` 体系无关。

## 2. 与我们现有 `zi-bing-lin-cheng` 的差异

| 维度 | assets_temp（《墨战》安卓包） | 我们的实现 |
|---|---|---|
| 运行形态 | LayaAir Conch 原生 App（Android/iOS），依赖 `conchConfig`、`fs_*`、`PlatformClass` | 原生 Canvas + 抖音小游戏 `tt.*` / 浏览器 DOM，无引擎 |
| 玩法 | 卡牌塔防：建塔卡、征兵卡、技能卡、军衔、选卡 | 三兵道推进 + 字兵合成 + 占城 + 临阵词条 |
| 单位表现 | 位图/图集动画（1115 PNG + 180 JPG） | **手写笔画 + 骨架蒙皮**，零图片 |
| 音频 | 55 个 OGG 缓存音频 | WebAudio 程序化合成 + 脚本生成 wav（11 个） |
| 广告 | 百度/广点通/快手/好游快爆 安卓 SDK | `tt.createRewardedVideoAd / Interstitial / Banner` + Mock |
| 包体 | 40 MB 素材 + 9 MB 字体 + 33 MB jar | `src` 224 KB，整包（含测试截图）< 3 MB |
| 代码可读性 | `apploader.js` 263 KB 压缩运行时；游戏逻辑在加密包内 | 全量可读、可单测的 CommonJS 源码 |

## 3. 可用性分级

### 3.1 能直接用

**没有。** 原因有三：

- **架构不兼容**：Conch 运行时依赖 `conchConfig`、`fs_*`、`PlatformClass` 等全局对象，抖音小游戏不提供；
- **版权不归我们**：《墨战》的美术、音频、图集、协议文本属于原运营方，不能搬进我们的包；
- **合规风险**：jar/dex/加密包/CA/签名文件属于安卓分发包产物，不应进入小游戏仓库与小游戏包。

### 3.2 只能参考

| 参考对象 | 可借鉴的点 | 我们的落地方式 |
|---|---|---|
| `lottie_json/swipe_right` 等 3 个引导动画 | “用一段手势演示代替文字说明”的引导形式 | 自绘「手指 + 墨迹箭头」演示拖拽出兵（不引入 lottie） |
| 文案：`建塔成功/全军出击/城池升级`、军衔 `一级军士→皇帝` | 短句反馈与晋升命名的节奏 | 保持现有「合成/占城/擂鼓」短句，不照搬文案 |
| 塔卡/征兵卡/技能卡三栏结构 | 卡牌职责分层 | 我们已有「兵牌 / 词条 / 战法」三层，不再拆分 |
| 聚合广告位（激励/插屏/Banner + 隐私协议） | 广告位清单与合规自查项 | 已在 README 的广告位表覆盖；后续补合规清单 |
| 缓存资源规格（1115 PNG / 55 OGG / 11.6 MB） | 素材体积的警戒线 | 继续坚持程序化生成、零外部素材 |

### 3.3 不能用

- **运行时/引擎**：`scripts/*.js`、`app.json`、`config.ini`、`webglPlus.js`、`runtimeInit.js`；
- **安卓 SDK/加密物**：`bdxadsdk.jar`、`gdt_plugin/gdtadv2.jar`、`classes0.jar`、`na.czl`、`zlsioh.dat`、`ksad_*`、`hykb_*`、`video_yh_loading_icon.png`、`meta-data/*`；
- **字体**：`font/layabox.ttf`（9.3 MB，授权不明，且与我们的字形系统冲突）；
- **美术/音频/协议文本**：`cache/**`、`saio_res/**`（版权与风格均不匹配）；
- **证书**：`ca/cacert.pem`（通用但无必要，避免把证书打进包）。

## 4. 风险与结论

- **包体风险**：`assets_temp` 40 MB，一旦被 `project.config.json` 打进小游戏包，会直接触发平台包体上限与审核问题；
- **合规风险**：jar/dex/加密包/CA/签名文件不应随小游戏分发；
- **工程风险**：误把 Conch 运行时当入口会破坏现有 `game.js` 启动链。

**结论**：把 `assets_temp` 当作**只读参考素材库**，在打包配置里显式排除，并加自动化检查防止回归；
玩法与表现继续走“自创字形 + 程序化音效 + 纯 Canvas”的独立路线。

## 5. 后续实施计划（本轮执行）

| # | 事项 | 落地文件 | 验收 |
|---|---|---|---|
| 1 | appid 统一为 `testAppId` | `project.config.json`、README | `package.test.js` 断言 |
| 2 | 打包排除 `assets_temp` | `project.config.json` → `packOptions.ignore` | 断言 ignore 含 `assets_temp` |
| 3 | 新增打包自检 | `test/package.test.js` | 检查 appid / compileType / ignore / 源码不引用 assets_temp |
| 4 | 借鉴 lottie 手势引导 | `src/render/hud.js` 新手引导第 2 步 | 自绘滑动轨迹 + 提示文案，E2E 截图可见 |
| 5 | 文档化 | 本文件 + README | README 链接本文并说明 appid/打包 |
| 6 | 回归 | core / tt / e2e | 全绿后普通 push，不 force |

### 非本轮（记录在案，避免遗忘）

- 若后续要正式上线：替换 `testAppId` 为真实 AppID，申请 3 个真实广告位并打开 `Ads.CONFIG.published`；
- 若要做合规：参照聚合包的隐私/协议清单，补抖音小游戏的隐私政策与权限说明（不复制《墨战》文本）；
- 若要做“军衔/卡牌”扩展：只借鉴命名节奏，数值与实现必须重新设计并进 `core/` 单测。

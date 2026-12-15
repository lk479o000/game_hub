# 小叠一把（xiaodie-yiba）

抖音**小游戏**（原生 Canvas 2D，无构建步骤），几何卡牌叠放覆盖玩法。  
玩法灵感参考了 Tacta 这类叠放覆盖桌游；本作使用独立名称、独立卡面与独立规则实现。

> 工程形态说明：本工程早期用 Taro 构建成「抖音小程序」形态（`app.json` + 页面栈），导入到开发者工具
> 的「小游戏」类别时会报 `文件不存在或无权限访问 (dist/game.json)`。现已改为原生小游戏：根目录
> `game.js` + `game.json`，`project.config.json` 的 `compileType` 为 `game`，不再产出小程序入口。

## 快速开始

无需安装依赖、无需构建，直接用抖音开发者工具打开本目录：

```bash
# 可选：本地自检（Node 18+）
npm test      # 引擎回归（15 局完整对局 + 单独放置）+ 小游戏冒烟测试
npm run check # 工程体检：JSON、入口、小程序残留、require 解析、打包忽略项
```

在抖音开发者工具中重新导入为小游戏：

1. 打开抖音开发者工具 → 左侧选择「小游戏」（不是「小程序」）。
2. 项目目录选择 `game-Douyin/xiaodie-yiba/`（本目录，不要选 `game-Douyin/`）。
3. 项目名称 `xiaodie-yiba`，AppID 填 `tta0d4d6693ea446b302`（或先用测试号）。
4. 点击「导入」，工具会在根目录读到 `game.js` / `game.json`，即可在模拟器中运行。

如果之前已把本目录当成「小程序」导入过，请先在启动页删除旧项目再按上面的方式重新导入。

## 目录

```
xiaodie-yiba/
├── game.js                 # 小游戏入口
├── game.json               # 小游戏配置（竖屏、无状态栏）
├── project.config.json     # compileType=game，含打包忽略项
├── src/
│   ├── app.js              # 对局状态机 + 渲染循环 + 输入分发
│   ├── platform.js         # tt / canvas / storage 适配层
│   ├── storage.js          # 本地存档（星币、最佳、引导状态）
│   ├── ads/                # 广告适配（真实 tt API + 应用内 Mock）
│   ├── config/             # 游戏参数、颜色、调试开关
│   ├── engine/             # 纯逻辑：牌组、几何、合法性、计分、AI（含 selftest）
│   ├── render/             # 画布件：卡面、棋盘、主题
│   └── ui/                 # 首页、对局、结算、规则、Mock 广告弹层
├── docs/                   # 玩法设计 / 开发计划 / 广告接入 / 验证报告
└── tools/                  # 自检脚本（打包时忽略，不进小游戏包）
```

`src/engine`、`src/config`、`src/utils` 的 JS 由原 TypeScript 源码直接编译而来，规则与数值未改动；
`src/app.js` 与 `src/ui/**` 是旧版 Taro 页面与组件在 Canvas 上的等价实现。

## 玩法要点

- 2–4 人单机，默认 1 名玩家 + 2 名 AI。
- 每回合从牌堆顶/底二选一，旋转/翻面后用一个形状精准覆盖桌面同形状。
- 除对齐形状外不能压其他形状/圆点；只能与一张牌部分重叠。
- 顶/底都无处可放时，可单独放在空白处。
- 18 张打完，露出圆点最多者获胜。
- 「叠击」：单次落子压住对手圆点会累积连击，结算获得额外星币（不影响胜负）。
- 首次进入有分步新手引导；规则弹层提供 30 秒上手图示与教学局。

详细规则与几何实现见 [docs/GAME_DESIGN.md](./docs/GAME_DESIGN.md)，本轮优化与变现方案见 [docs/优化与变现方案.md](./docs/优化与变现方案.md)。

## 广告

- 激励视频：提示落点（首次免费）、结算星币翻倍、输掉后回溯一手（广告复活）。
- 插屏：结算后延迟展示，带局数与时间频控。
- 开发环境默认 `Mock`，弹层明确标注「开发环境 / 模拟激励视频」；真机替换广告位 ID 后走 `tt.createRewardedVideoAd` / `tt.createInterstitialAd`。
- Banner 广告位在抖音平台已下线，不再新增，因此未接入真实 Banner。

配置与审核注意事项见 [docs/AD_INTEGRATION.md](./docs/AD_INTEGRATION.md)。

## 开发进度

见 [docs/DEVELOPMENT_PLAN.md](./docs/DEVELOPMENT_PLAN.md)（含勾选、进度日志与中断接续协议）；本轮优化与变现进度见 [docs/优化与变现方案.md](./docs/优化与变现方案.md)。

## 验证状态

- 引擎回归：`npm test` 覆盖 2/3/4 人 × 5 个种子的完整对局与单独放置，全部通过。
- 小游戏冒烟：假 canvas + 假 tt 跑通「首页 → 规则 → 对局 → 选牌 → 候选 → 预览 → 确认 → 提示 → 结算 → 翻倍/回溯」。
- 静态体检：`npm run check` 校验 JSON、入口文件、无 `app.json`/`app.js` 等小程序残留、require 可解析、打包忽略项。
- 历史界面证据（小程序形态）见 [docs/evidence/](./docs/evidence/)，说明见 [docs/VERIFICATION.md](./docs/VERIFICATION.md)；小游戏形态需在开发者工具重新导入后复验。
- 未完成：真实广告位需替换后真机验证；预览/上传当前账号无该 AppID 的 IDE 权限。

## 调试桥

开发期 `src/config/gameConfig.js` 中 `DEBUG_BRIDGE_ENABLED = true`，抖音模拟器可通过：

```js
tt.__XIAODIE_DEBUG__.getState()
tt.__XIAODIE_DEBUG__.start(3, 20261206)
tt.__XIAODIE_DEBUG__.autoPlayAll()
tt.__XIAODIE_DEBUG__.tapById('btn-start')
tt.__XIAODIE_DEBUG__.showRewarded('revive')
tt.__XIAODIE_DEBUG__.revive()
```

发布前请改为 `false`。

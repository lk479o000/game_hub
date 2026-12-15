# 小叠一把（xiaodie-yiba）

抖音小游戏（Taro 小程序形态），几何卡牌叠放覆盖玩法。  
玩法灵感参考了 Tacta 这类叠放覆盖桌游；本作使用独立名称、独立卡面与独立规则实现。

## 快速开始

```bash
cd game-Douyin/xiaodie-yiba
npm install            # 首次
npm run build:tt       # 构建到 dist/
npm run typecheck      # TypeScript 检查
```

用抖音开发者工具**直接打开本目录**（不是 `game-Douyin/` 根目录）：

- 项目根目录：`game-Douyin/xiaodie-yiba/`
- `project.config.json` 的 `miniprogramRoot` 指向 `dist/`
- AppID：`tta0d4d6693ea446b302`

## 目录

```
xiaodie-yiba/
├── config/                 # Taro 构建配置
├── docs/                   # 玩法设计 / 开发计划 / 广告接入 / 验证报告
├── src/
│   ├── ads/                # 广告适配层（真实 tt API + Mock）
│   ├── components/         # 卡牌、棋盘、手牌、结算、规则、Mock 广告
│   ├── config/             # 游戏参数、颜色、调试开关
│   ├── debug/              # 开发验证调试桥
│   ├── engine/             # 纯逻辑：牌组、几何、合法性、计分、AI
│   ├── pages/              # 首页 + 对局页（本游戏自己的页面，不是游戏大厅）
│   ├── store/              # Zustand 对局状态机
│   ├── types/              # 类型与 tt 声明
│   └── utils/              # 随机、存储
├── project.config.json     # 抖音项目配置
└── project.tt.json         # Taro tt 构建项目配置
```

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

- 抖音开发者工具模拟器已跑通：首页 → 新手引导 → 对局 → 候选/预览/旋转/翻面 → 压制叠击 → 54 手终局 → 结算 → 提示/翻倍/回溯激励 → 插屏。
- 截图与 console 证据见 [docs/evidence/](./docs/evidence/)，完整说明见 [docs/VERIFICATION.md](./docs/VERIFICATION.md)。
- 未完成：真实广告位需替换后真机验证；预览/上传当前账号无该 AppID 的 IDE 权限。

## 调试桥

开发期 `src/config/gameConfig.ts` 中 `DEBUG_BRIDGE_ENABLED = true`，抖音模拟器可通过：

```js
tt.__XIAODIE_DEBUG__.getState()
tt.__XIAODIE_DEBUG__.start(3, 20261206)
tt.__XIAODIE_DEBUG__.autoPlayAll()
tt.__XIAODIE_DEBUG__.showRewarded('revive')
tt.__XIAODIE_DEBUG__.revive()
```

发布前请改为 `false`。

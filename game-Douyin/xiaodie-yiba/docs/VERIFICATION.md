# 小叠一把 — 验证报告

> 验证目标：在抖音开发者工具模拟器中真实跑通「开局 → 新手引导 → 出牌 → 结算 → 广告激励 → 回溯复活」闭环，并留存可复核证据。
> 证据目录：`docs/evidence/`。本轮数据来自 **2026-12-11** 模拟器实际操作与运行时状态探针；上一轮（2026-12-06）结果保留在第 5 节。
>
> **形态变更提示（2026-12-15）**：本工程已从 Taro 小程序形态改为原生小游戏（根目录 `game.js` / `game.json`，
> `project.config.json` 的 `compileType` 为 `game`）。下文的构建命令（`npm run build:tt`）、`dist/` 目录、
> `tt.__XIAODIE_DEBUG__` 之外的页面栈描述属于旧形态；界面证据在 `docs/evidence/` 仍然有效（玩法与画面一致），
> 小游戏形态下的回归以 `npm test`（引擎 + 冒烟）与 `npm run check`（工程体检）为准，界面需在开发者工具重新导入后复验。

## 1. 验证环境

| 项 | 值 |
|---|---|
| 工程根目录 | `game-Douyin/xiaodie-yiba/` |
| AppID | `tta0d4d6693ea446b302` |
| 运行时 | 抖音开发者工具（devtools） |
| 模拟器 | iPhone 15 Pro / iOS 15 / 393 × 852 |
| 抖音基础库 | 4.33.0.1（SDKVersion 4.33.0） |
| 构建形态 | Taro 4.1.9 + React 18 + TypeScript，构建目标 `tt` |
| 广告模式 | `AD_CONFIG.useMock = true`（开发环境 Mock） |
| 调试桥 | `tt.__XIAODIE_DEBUG__` v0.2.0（`DEBUG_BRIDGE_ENABLED = true`，发布前需关闭） |
| 项目窗口 ID | 2（`douyinide -c Trae get-project-windows-info`） |

## 2. 构建与静态检查

| 命令 | 结果 |
|---|---|
| `npx tsc --noEmit` | 通过（无类型错误） |
| `npm run build:tt` | 通过（仅 Sass `@import` 弃用告警与 Browserslist 提示） |
| 抖音开发者工具编译 | 通过，模拟器正常渲染首页与对局页 |
| console | 无 error / warn 级业务报错 |

## 3. 本轮验证结果总览

| # | 验证项 | 结果 | 证据 |
|---|---|---|---|
| 1 | 首页升级：四数据条、漂浮卡组、教学入口 | 通过 | `home-v2.png` |
| 2 | 新手引导第一步自动出现，选牌后推进到第二步 | 通过 | `game-guide.png` |
| 3 | 候选位显示 ▲/□/▬/■ 形状符号 | 通过 | `game-candidates.png` |
| 4 | 点候选位自动选合法朝向，预览角标与确认按钮完整可见 | 通过 | `game-preview.png` |
| 5 | 确认放置成功，AI 接管回合 | 通过 | `game-preview.png` 后续状态探针 |
| 6 | 压制反馈「压制 +2」与对手露点下降 | 通过 | `combo-feedback.png` |
| 7 | 4 人局玩家条、皇冠、手牌布局不溢出 | 通过 | `four-player.png` |
| 8 | 无处可放时「单独放置」按钮完整可见 | 通过 | `free-placement.png` |
| 9 | 规则弹层：30 秒上手、示例卡、FAQ、教学局按钮 | 通过 | `rules-modal.png` |
| 10 | 输掉结算：奖牌、最高叠击、历史最佳、回溯/翻倍按钮 | 通过 | `result-loss.png` |
| 11 | 回溯一手：Mock 激励视频 → 回到上一手之前 | 通过 | `mock-ad-revive.png`、`game-revived.png` |
| 12 | 回溯奖励回滚：星币 417→386、局数 8→7、history 1→0 | 通过 | 状态探针（见 4.4） |
| 13 | 提示首次免费并自动选好合法落点 | 通过 | `mock-ad-hint.png` |
| 14 | 第二次提示走 Mock 激励视频 | 通过 | `mock-ad-hint.png` |
| 15 | 星币翻倍 Mock 闭环 | 通过 | `result-loss.png` 后续状态探针 |
| 16 | 插屏 Mock 与频控时间写入 | 通过 | `console-2026-12-11.log` |
| 17 | 三种激励场景 + 插屏 console 日志 | 通过 | `console-2026-12-11.log` |

## 4. 关键操作与运行时证据

### 4.1 新手引导

- 首次进入对局（`profile.onboardingDone=false`）显示「第一步 · 选牌」引导条，不遮挡操作。
- 选中顶牌后自动推进到「第二步 · 选落点」；点候选位后推进到「第四步 · 确认放置」；首次成功放置后写入 `onboardingDone=true` 并隐藏引导。
- 规则弹层「开始教学局」会重置引导并开新局，已验证引导重新出现。
- 截图：`evidence/game-guide.png`、`evidence/game-candidates.png`、`evidence/game-preview.png`。

### 4.2 候选、预览与确认

- 候选位圆形内显示形状符号，避免只记颜色。
- 点击候选位后自动选择第一个合法朝向；状态探针 `hasSelectedPlacement=true`、`previewOptions` 中存在 `legal=true`。
- 布局修复后确认按钮完整位于屏幕内；预览角标在左上，不与右上缩放条重叠。
- 截图：`evidence/game-candidates.png`、`evidence/game-preview.png`。

### 4.3 压制与叠击

- 通过免费提示选择推荐落点并确认，落子覆盖对手 2 个可见圆点。
- 状态探针：`combo=1`、`bestCombo=1`；对手青藤露点 8→6。
- 页面出现「压制 +2」浮层；连击 ≥2 时会出现「叠击 ×N」状态胶囊与棋盘横幅。
- 截图：`evidence/combo-feedback.png`。

### 4.4 回溯一手（广告复活）

- 构造输局：真实确认一手（产生 `history` 快照）→ 调试桥 `autoPlayAll()` 打完；结果 `humanRank=3`、`historyLen=1`。
- 结算页出现「看广告 · 回溯一手」；点击后弹出 Mock 激励视频，场景显示「回溯一手」。
- 点击「观看完成」后状态探针：
  - `showResult=false`、`result=null`
  - `reviveCount=1`、`historyLen=0`
  - `turnName=你`、`turnCount=1`（回到上一手之前）
  - 星币 `417 → 386`、已玩局数 `8 → 7`（奖励与局数回滚）
  - `message=已回溯到你上一手之前，重新出牌`
- 每局最多 1 次；`reviveUsed` 后按钮显示「本局已使用回溯」。
- 截图：`evidence/result-loss.png`、`evidence/mock-ad-revive.png`、`evidence/game-revived.png`。

### 4.5 提示与广告场景

| 场景 | 触发 | 结果 | 证据 |
|---|---|---|---|
| `hint` 首次 | 对局中点击「提示」 | 免费，自动选中落点与合法朝向，按钮变为「提示 · 广告」 | `game-preview.png` 后的状态 |
| `hint` 第二次 | 再次点击「提示」 | Mock 激励视频 → 完成后重新选好落点 | `mock-ad-hint.png` |
| `double` | 结算点击「看广告 · 星币翻倍」 | Mock 完成 → 奖励 ×2、显示「已翻倍」 | `result-loss.png` 后续状态 |
| `revive` | 输掉结算点击「看广告 · 回溯一手」 | Mock 完成 → 回到上一手之前 | `mock-ad-revive.png` |
| `result` 插屏 | 结算后延迟 2.2s | Mock 插屏 Toast，`lastInterstitialAt` 更新 | `console-2026-12-11.log` |

### 4.6 console 日志（本轮）

`evidence/console-2026-12-11.log` 关键日志：

```
[debug] bridge attached, version= 0.2.0
[AdService][mock] interstitial
[AdService][mock] interstitial
[AdService][mock] rewarded scene= revive
[AdService][mock] rewarded result= completed
[AdService][mock] rewarded scene= hint
[AdService][mock] rewarded result= completed
[AdService][mock] interstitial
[AdService][mock] rewarded scene= double
[AdService][mock] rewarded result= completed
```

无 error / warn 级业务报错。

### 4.7 4 人局与单独放置

- 4 人局玩家条 4 枚状态块正常显示：姓名、你、皇冠、手牌数、露点，无溢出；截图 `four-player.png`。
- 通过调试桥构造「顶/底牌均无合法位」，页面出现「无处可放 · 单独放置」按钮且完整可见；截图 `free-placement.png`。
- 单独放置逻辑与上一轮一致，引擎侧已有断言覆盖。

## 5. 上一轮（2026-12-06）已验证项

- 完整 54 手对局与终局计分：你 79 / 青藤 71 / 赤焰 67，人类第 1。
- 翻面后合法放置、旋转 90° 后合法放置。
- 单独放置后棋盘出现独立卡牌。
- 星币翻倍 144→180；插屏频控写入。
- 证据：`home.png`、`game-initial.png`、`candidates.png`、`preview-illegal.png`、`preview-legal.png`、`preview-rotate-legal.png`、`after-placement.png`、`free-placement-done.png`、`result.png`、`mock-ad-double.png`、`result-doubled.png`、`hint-highlight.png`、`console.json`。

## 6. 已验证范围

- 2 人 / 3 人 / 4 人完整对局由引擎自测覆盖（15 局全通过 + 单放测试）。
- UI 路径以 3 人局完整验证，4 人局验证布局与状态条。
- 合法位校验覆盖：同形匹配、虚实通用、只重叠一张牌、不得压其他形状/圆点、槽位重合限制、无处可放单放。
- 旋转 / 翻面 8 朝向切换、合法/非法提示与确认放置。
- 终局可见圆点计分、排名、平局处理（引擎层）。
- 新手引导四步、跳过、教学局重看。
- 压制点数统计、叠击显示、结算星币加成。
- 广告：激励视频提示、翻倍、回溯与插屏频控的 Mock 闭环。
- 回溯奖励与局数回滚，重复结算不刷币。

## 7. 阻塞点与未完成验证

| 项 | 状态 | 说明 / 操作指引 |
|---|---|---|
| 真实激励视频 / 插屏 | 未验证 | 开发工具不支持真实广告。需在抖音开放平台创建广告位，替换 `src/ads/adConfig.ts` 中的 `rewardedUnitId` / `interstitialUnitId`，并将 `useMock` 改为 `false` 后真机验证。 |
| 预览二维码 | 阻塞 | `get-user-appids` 返回空；`create-preview-qrcode` 报「没有当前小程序 tta0d4d6693ea446b302 的 IDE 权限」。需用有该 AppID 权限的账号登录开发者工具。 |
| 上传 | 阻塞 | `upload` 返回同样的 AppID 权限错误。需先获得 AppID 管理权限，再执行上传。 |
| IDE `build-npm` | 不适用 | 工具报 `Cannot find module '@tt-miniprogram/ext-pack'`；本工程依赖由 Taro 构建打包，不需要走小程序 npm 构建。 |
| 真机适配 | 未验证 | 需真机检查安全区、性能、广告关闭回调与弱网加载；小屏（如 667 高度）布局需逐机型确认。 |
| Banner | 不接入 | 抖音 Banner 广告位已下线，产品内不放置 Banner；详见 `AD_INTEGRATION.md`。 |

## 8. 剩余风险

1. 真实广告位未配置时，`useMock=true` 的 Mock 弹层会一直生效；发布前必须替换广告位并关闭 Mock。
2. `DEBUG_BRIDGE_ENABLED` 当前为 `true`，会暴露 `tt.__XIAODIE_DEBUG__`；发布前应改为 `false`。
3. 真机安全区、刘海屏与小屏布局尚未逐机型验证。
4. 真实广告的填充率、关闭回调 `isEnded` 行为需以真机为准。
5. 回溯依赖内存快照，应用被杀进程后无法恢复；这是有意的公平性限制。
6. 回溯奖励回滚会恢复结算前的星币与局数；若未来增加赛季/排行榜，需要同步回滚对应数据。

## 9. 复现步骤

1. 在工程根目录执行 `npm install`（首次）、`npm run build:tt`。
2. 用抖音开发者工具打开 `game-Douyin/xiaodie-yiba`（`project.config.json` 已指向 `dist/`）。
3. 首页选择人数 → 开始对局，按引导完成一手；或使用调试桥：

```bash
douyinide -c Trae miniapp-execute-js --window-id 2 \
  --js 'JSON.stringify(tt.__XIAODIE_DEBUG__.start(3,20261211))'

douyinide -c Trae miniapp-execute-js --window-id 2 \
  --js 'JSON.stringify(tt.__XIAODIE_DEBUG__.autoPlayAll())'
```

4. 输局结算后点击「看广告 · 回溯一手」→ Mock 弹层「观看完成」→ 观察回到上一手之前与星币/局数回滚。
5. 对局中连续点击两次「提示」：第一次免费，第二次触发 Mock 激励视频。
6. 截图与 console：

```bash
douyinide -c Trae miniapp-image-screenshot --window-id 2
douyinide -c Trae miniapp-get-console-messages --window-id 2
```

## 10. 证据索引（本轮）

- [首页](evidence/home-v2.png)
- [新手引导](evidence/game-guide.png)
- [候选形状](evidence/game-candidates.png)
- [预览与确认](evidence/game-preview.png)
- [压制反馈](evidence/combo-feedback.png)
- [4 人局](evidence/four-player.png)
- [单独放置](evidence/free-placement.png)
- [规则弹层](evidence/rules-modal.png)
- [输局结算](evidence/result-loss.png)
- [回溯 Mock 广告](evidence/mock-ad-revive.png)
- [回溯后对局](evidence/game-revived.png)
- [提示 Mock 广告](evidence/mock-ad-hint.png)
- [console 日志](evidence/console-2026-12-11.log)

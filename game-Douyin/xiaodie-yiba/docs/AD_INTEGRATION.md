# 小叠一把 — 广告接入说明

## 1. 结论先行

| 能力 | 抖音小程序 | 本作是否使用 | 说明 |
|---|---|---|---|
| 激励视频 `tt.createRewardedVideoAd` | 支持（基础库 ≥ 1.57.0） | ✅ | 提示、结算星币翻倍、输掉后回溯一手 |
| 插屏广告 `tt.createInterstitialAd` | 支持（基础库 ≥ 1.70.0） | ✅ | 结算后展示，带频控 |
| Banner 广告 | 新增广告位已下线 | ❌ | 官方文档标注 Banner 广告位已下线，不再新增；因此不做真实 Banner 接入，首页不放置 Banner |
| 信息流广告 | 支持 | ❌ | 本作页面结构不适合，暂不接入 |

> 参考：抖音开放平台「流量主接入指南」「新增广告位」文档。Banner 广告位类型（type=1）已下线，不再支持新增。

**开发环境限制**：官方文档明确说明激励视频广告「开发者工具上暂不支持调试该 API，请在真机上进行调试」。因此开发者工具中真实广告会走失败/兜底；本作提供**明确标注的 Mock 广告**用于模拟完整奖励闭环，真机替换广告位 ID 后走真实 API。

**本轮实现状态（2026-12-11）**：激励视频三场景（`hint` / `double` / `revive`）与插屏均已完成适配层接入；Mock 下已在模拟器跑通提示、翻倍、回溯与插屏，console 日志见 `docs/evidence/console-2026-12-11.log`。真实广告位与真机验证仍待开放平台权限。

## 2. 工程内位置

```
src/ads/
├── adConfig.ts     # AppID、广告位 ID、Mock 开关、频控参数
├── AdService.ts    # 统一适配层：真实 tt API + Mock 兜底
└── types.ts        # 广告结果与场景类型
```

- 广告代码完全位于 `xiaodie-yiba/` 子项目内部，不做跨游戏共享运行时。
- 所有广告调用都通过 `AdService`，业务层不直接触碰 `tt.createXxxAd`，便于替换广告位与做审核降级。

## 3. 配置

### 3.1 抖音 AppID

已在以下文件写入：

- `project.config.json`（当前值 `testAppId`，本地调试用值）
- `project.tt.json`（Taro 时期的旧工程文件，现已不使用）

```json
{
  "appid": "testAppId"
}
```

> 当前 `project.config.json` 的 `appid` 已统一为本地调试用值 `testAppId`（用户指定的临时值）；历史正式应用 ID `tta0d4d6693ea446b302` 仅作记录，正式上传前需改回，并在抖音开放平台重新创建广告位。

### 3.2 广告位 ID

`src/ads/adConfig.ts`：

```ts
export const AD_CONFIG = {
  useMock: true,                 // 开发期 true；真机联调/上线改 false
  rewardedUnitId: 'adunit-xxxxxxxxxxxxxxxx',
  interstitialUnitId: 'adunit-xxxxxxxxxxxxxxxx',
  interstitialMinMatches: 2,     // 至少完成 2 局
  interstitialCooldownMs: 60_000,
  interstitialDelayMs: 2_200,    // 结算后延迟，避免打断回溯/翻倍操作
  rewardedTimeoutMs: 15_000,     // 激励视频最长等待
};
```

> 三种激励场景复用同一个激励视频广告位，通过业务层 `scene` 区分奖励；这样只需创建一个广告位即可覆盖提示、翻倍、回溯。如后续需要分场景统计收益，可在 `adConfig.ts` 扩展为按场景配置广告位 ID。

填写步骤：

1. 登录 [抖音开放平台控制台](https://developer.open-douyin.com/console)，进入对应小程序。
2. 「运营 → 商业化变现 → 广告管理 → 新增广告位」。
3. 类型选择「激励视频」和「插屏广告」（Banner 已下线，无法新增）。
4. 将生成的 `adunit-...` 填入上述配置。
5. 将 `useMock` 改为 `false`，用真机扫码预览/体验版验证。

### 3.3 广告场景

| 场景 key | 类型 | 触发 | 奖励 | 频控 |
|---|---|---|---|---|
| `hint` | 激励视频 | 对局中点击「提示」 | 自动选好推荐落点与合法朝向 | 每局首次免费，之后每次看广告 |
| `double` | 激励视频 | 结算点击「星币翻倍」 | 本局星币 ×2 | 每局一次 |
| `revive` | 激励视频 | 输掉后结算点击「回溯一手」 | 回到玩家上一手之前重新出牌 | 每局一次，仅未获胜且有历史时出现 |
| `result` | 插屏 | 结算界面出现后延迟 2.2s | 无 | 完成 ≥2 局、间隔 ≥60s |

### 3.4 预加载与降级

- `AdService.preload()` 在 App 启动时调用，提前 `load()` 激励视频与插屏，提高填充率与出广告速度。
- `showRewarded()` 对并发请求去重；广告播放期间业务层通过 `adBusy` 锁定提示/翻倍/回溯按钮，避免重复触发。
- 激励视频 15s 超时、`onError`、`show()` 失败后自动 `load()` 重试；仍失败返回 `unavailable`，奖励不发、主流程不阻塞。
- 插屏加载/展示失败静默降级，不影响结算与再来一局。

## 4. 真实 API 调用要点

### 4.1 激励视频

```ts
const ad = tt.createRewardedVideoAd({ adUnitId: AD_CONFIG.rewardedUnitId });
ad.onError((err) => { /* 无填充/广告位关闭等 */ });
ad.onClose((data) => {
  // data.isEnded === true 才发放奖励
});
await ad.load();
await ad.show();
```

注意：

- 全局只有一个 `RewardedVideoAd` 实例，重复创建不会覆盖；本作在 `AdService` 内单例缓存并复用。
- 必须校验 `data.isEnded`，不能仅凭 `onClose` 发奖。
- 广告是否出现受填充率影响，`onError` 时要给用户可理解的提示。
- 广告播放期间用户不能操作小程序，业务层需在 `await` 期间禁用按钮。

### 4.2 插屏

```ts
const ad = tt.createInterstitialAd({ adUnitId: AD_CONFIG.interstitialUnitId });
await ad.load();
await ad.show();
```

- 仅支持竖屏；本作全竖屏。
- 不在启动即弹，避免审核与体验问题；只在结算后且满足频控时展示。

### 4.3 Banner

- 官方已下线 Banner 广告位新增能力，本作不接入真实 Banner。
- 首页不放置虚假广告图；如未来平台恢复，可在 `AdService` 增加 `createBanner` 并在首页预留容器。

## 5. Mock 兜底规则

`AdService` 判定为 Mock 的条件（任一满足）：

1. `AD_CONFIG.useMock === true`；
2. 运行环境不存在 `tt` 或不存在对应广告 API；
3. 广告位 ID 仍为占位符（包含 `xxxxxxxx`）。

Mock 行为：

- 激励视频：在应用内弹出全屏 Mock 层（`MockAdOverlay`），标题明确写「模拟激励视频 / 开发环境」，并按场景显示奖励说明（提示落点 / 星币翻倍 / 回溯一手）；点「观看完成」返回 `completed`，点「跳过」返回 `skipped`。应用内弹层可被抖音模拟器元素级点击，便于完整验证奖励闭环。
- 插屏：Toast 提示「模拟插屏广告（开发环境）」。
- 所有 Mock 结果写入 console（`[AdService][mock] rewarded scene=...` / `result=...`），便于验证取证。

> 实现位置：`src/ads/mockAd.ts` + `src/components/MockAdOverlay.tsx`。AdService 在 Mock 分支中等待该弹层返回结果，业务层无感知。

**不会把 Mock 结果伪装成真实广告收入**；真实环境失败时返回 `unavailable`，奖励不发放，并提示用户稍后再试。

## 6. 审核与合规注意事项

1. **流量主资格**：小程序需满足平台流量主开通条件后，才能创建广告位并产生收益。
2. **奖励必须真实发放**：用户完整观看激励视频后必须到账；不得设置无法完成的奖励。
3. **不得诱导点击**：广告按钮需明确写「看广告」，不能伪装成普通「继续」或「领取」；本作所有激励按钮左侧均有「广告」角标，并写明具体奖励。
4. **奖励必须可兑现**：回溯一手必须真正回到上一手之前，且不能通过「结算 → 回溯 → 再结算」重复刷星币；实现中会在回溯时回滚本局已发放星币与局数。
5. **频控与体验**：插屏不得在启动、对局中频繁弹出；本作只在结算后延迟 2.2s 且间隔 ≥60s 展示。
6. **广告内容合规**：不得接入违规广告位；广告位被关闭/封禁时应降级并提示，不得阻塞游戏主流程。
7. **隐私与权限**：广告 SDK 由平台提供，不额外采集个人信息；如后续接入统计 SDK，需更新隐私政策。
8. **未成年人保护**：免费游戏无内购；如面向未成年人，需遵守平台防沉迷与广告展示规范。
9. **上线前检查**：将 `AD_CONFIG.useMock` 改为 `false`，确认真机激励视频 `isEnded` 发奖、插屏频控、失败降级均正常；开发者工具无法验证真实广告属预期。

## 7. 真机联调清单

- [ ] AppID 与广告位属于同一小程序主体
- [ ] `useMock=false`
- [ ] 激励视频完整观看 → 提示高亮/星币翻倍/回溯一手到账
- [ ] 激励视频中途关闭 → 不发奖
- [ ] 无填充/广告位关闭 → 提示且不阻塞游戏
- [ ] 插屏在结算后且满足频控才出现
- [ ] 回溯后星币与局数回滚，重复结算不刷币
- [ ] 真机弱网下广告加载失败可恢复

/**
 * 抖音小游戏广告配置
 *
 * 本作广告场景（全部复用同一个激励视频位，按 scene 区分奖励）：
 * - hint   提示落点（每局首次免费，之后看广告）
 * - double 结算星币翻倍（每局 1 次）
 * - revive 输掉后回溯一手（每局 1 次）
 * - result 结算后插屏（局数 + 时间双频控）
 *
 * 真机联调 / 上线前：
 * 1. 在抖音开放平台控制台 → 运营 → 商业化变现 → 广告管理，创建「激励视频」「插屏广告」广告位；
 * 2. 把生成的 adunit-... 填入下方；
 * 3. 将 useMock 改为 false；
 * 4. 使用真机扫码预览验证（开发者工具不支持真实激励视频调试）。
 *
 * Banner 广告位已下线，不再新增，因此本作不接入真实 Banner，也不放置虚假广告图。
 */
'use strict';

var AD_CONFIG = {
  appId: 'tta0d4d6693ea446b302',
  /** 占位开关：true 时全部广告走应用内 Mock，绝不下发真实请求；上线前必须改为 false */
  useMock: true,
  /** 占位广告位 ID（含 xxxxxxxx 视为未配置，仍会回退 Mock） */
  rewardedUnitId: 'adunit-xxxxxxxxxxxxxxxx',
  interstitialUnitId: 'adunit-xxxxxxxxxxxxxxxx',
  /** 至少完成多少局后才展示插屏 */
  interstitialMinMatches: 2,
  /** 两次插屏最小间隔 */
  interstitialCooldownMs: 60000,
  /** 结算后延迟多久再尝试插屏，避免打断结算/回溯操作 */
  interstitialDelayMs: 2200,
  /** 激励视频最长等待时间 */
  rewardedTimeoutMs: 15000,
};

function isPlaceholderAdUnit(unitId) {
  return !unitId || unitId.indexOf('xxxxxxxx') >= 0;
}

module.exports = { AD_CONFIG: AD_CONFIG, isPlaceholderAdUnit: isPlaceholderAdUnit };

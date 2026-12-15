/**
 * 广告频控与奖励规则（纯逻辑，不依赖 tt / canvas / 真实时间）。
 *
 * 设计目标：
 *   1) 频控在规则层，不在 UI 里散落 if；
 *   2) 广告失败只影响「这次奖励」，永远不影响主流程；
 *   3) 奖励描述集中在这里，README 与 UI 用的是同一份文案。
 *
 * 时间单位统一为「秒」，由调用方传入 now（src/ads.js 用 platform.now()/1000）。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.ZiBing = root.ZiBing || {};
    root.ZiBing.AdState = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /**
   * 广告位定义
   *   kind      rewarded / interstitial / banner
   *   cooldown  同一广告位两次展示的最小间隔（秒）
   *   sessionMax 单次启动最多展示次数（本地会话级，不写存档）
   *   reward    奖励文案（UI 与 README 共用）
   */
  var SLOTS = {
    offline_supply: {
      name: '额外兵符',
      kind: 'rewarded',
      cooldown: 90,
      sessionMax: 6,
      reward: '下一场开局 +8 兵符'
    },
    battle_supply: {
      name: '战地补给',
      kind: 'rewarded',
      cooldown: 120,
      sessionMax: 8,
      reward: '立即 +6 兵符'
    },
    result_bonus: {
      name: '犒赏复刷',
      kind: 'rewarded',
      cooldown: 15,
      sessionMax: 12,
      reward: '下一场开局 +4 兵符 +4 墨'
    },
    skin_trial: {
      name: '青墨试用',
      kind: 'rewarded',
      cooldown: 300,
      sessionMax: 2,
      reward: '青墨皮肤 3 场'
    },
    interstitial: {
      name: '结算插屏',
      kind: 'interstitial',
      cooldown: 75,
      sessionMax: 2,
      reward: ''
    },
    banner: {
      name: '首页横幅',
      kind: 'banner',
      cooldown: 0,
      sessionMax: 999,
      reward: ''
    }
  };

  var FAIL_BACKOFF = 90;
  var FAIL_LIMIT = 2;

  function create() {
    return { last: {}, count: {}, fails: {}, disabledUntil: {}, shown: 0, rewarded: 0 };
  }

  /** 能不能展示。返回 { ok, reason }，reason 用于 UI 文案。 */
  function canShow(state, slot, now) {
    var def = SLOTS[slot];
    if (!def) return { ok: false, reason: 'unknown' };
    if ((state.disabledUntil[slot] || 0) > now) return { ok: false, reason: 'backoff' };
    if ((state.count[slot] || 0) >= def.sessionMax) return { ok: false, reason: 'cap' };
    if (def.cooldown > 0 && (state.last[slot] || -1e9) + def.cooldown > now) return { ok: false, reason: 'cooldown' };
    return { ok: true, reason: '' };
  }

  function markShown(state, slot, now) {
    state.last[slot] = now;
    state.count[slot] = (state.count[slot] || 0) + 1;
    state.shown++;
  }

  function markRewarded(state) {
    state.rewarded++;
  }

  /** 加载/展示失败：连续失败 2 次就退避 90 秒，避免每次都点都报错。 */
  function markFail(state, slot, now) {
    state.fails[slot] = (state.fails[slot] || 0) + 1;
    if (state.fails[slot] >= FAIL_LIMIT) {
      state.disabledUntil[slot] = now + FAIL_BACKOFF;
      state.fails[slot] = 0;
    }
  }

  function markOk(state, slot) {
    state.fails[slot] = 0;
  }

  /** 给 UI 的一句话原因。 */
  function reasonText(reason) {
    if (reason === 'cooldown') return '广告冷却中，稍后再来';
    if (reason === 'cap') return '本次启动的广告次数已用完';
    if (reason === 'backoff') return '广告暂时不可用';
    return '广告暂不可用，已跳过';
  }

  return {
    SLOTS: SLOTS,
    FAIL_BACKOFF: FAIL_BACKOFF,
    FAIL_LIMIT: FAIL_LIMIT,
    create: create,
    canShow: canShow,
    markShown: markShown,
    markRewarded: markRewarded,
    markFail: markFail,
    markOk: markOk,
    reasonText: reasonText
  };
}));

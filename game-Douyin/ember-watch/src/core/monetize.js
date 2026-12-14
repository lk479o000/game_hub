/**
 * mock 商业化规则（纯逻辑）：
 *   - 激励广告：金币 / 复活 / 下一波双倍奖励，每关有次数上限
 *   - mock 月卡：每日金币 + 免广告（不接支付、不发真实请求）
 *
 * 真实广告网络与支付都不在这里：渲染层只调用 shouldPlayMock()，
 * 抖音端在 MOCK_ADS=false 时才会走 tt.createRewardedVideoAd 的占位分支。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./config'));
  } else {
    root.EmberWatch = root.EmberWatch || {};
    root.EmberWatch.Monetize = factory(root.EmberWatch.Config);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (C) {
  'use strict';

  function placement(kind) {
    return C.AD_PLACEMENTS[kind] || null;
  }

  /** 是否还能领这个广告奖励（次数 / 阶段 / 局面） */
  function canUse(battle, kind) {
    var def = placement(kind);
    if (!def) return { ok: false, reason: 'unknown' };
    if (!battle) return { ok: false, reason: 'battle' };
    var used = (battle.adUses && battle.adUses[kind]) || 0;
    if (used >= def.limit) return { ok: false, reason: 'limit', used: used };
    if (kind === 'revive') {
      if (battle.state !== 'defeat') return { ok: false, reason: 'state' };
    } else if (battle.isTerminal && battle.isTerminal()) {
      return { ok: false, reason: 'ended' };
    }
    return { ok: true, used: used, remaining: def.limit - used, placement: def };
  }

  /** 结算广告奖励（调用方负责先播放 mock 广告/真实广告） */
  function apply(battle, kind) {
    var check = canUse(battle, kind);
    if (!check.ok) return check;
    var def = check.placement;
    var result = { ok: true, kind: kind, placement: def };

    if (kind === 'coins') {
      battle.coins += def.coins;
      battle.adCoins = (battle.adCoins || 0) + def.coins;
      result.coins = def.coins;
    } else if (kind === 'double') {
      battle.doubleBonus = (battle.doubleBonus || 0) + 1;
      result.double = true;
    } else if (kind === 'revive') {
      var revived = battle.revive(def.hp);
      if (!revived.ok) return { ok: false, reason: revived.reason };
      result.hp = revived.hp;
    }

    battle.adUses[kind] = (battle.adUses[kind] || 0) + 1;
    battle.events.push({
      t: 'adReward', kind: kind, coins: result.coins || 0,
      hp: result.hp || 0, double: !!result.double,
      used: battle.adUses[kind], limit: def.limit
    });
    return result;
  }

  /** MOCK_ADS=true 时两端都只播放本地 3 秒模拟，不发起真实广告请求 */
  function shouldPlayMock() {
    return !!C.MOCK_ADS;
  }

  /** 等待秒数：月卡免广告时直接结算 */
  function adWaitSeconds(monthCard) {
    if (!shouldPlayMock()) return 0;
    if (monthCard && monthCard.owned && monthCard.noAds) return 0.35;
    return C.MOCK_AD_SECONDS;
  }

  /* ------------------------------ mock 月卡 ------------------------------ */

  function createMonthCard() {
    return { owned: false, lastClaim: '', noAds: false, claims: 0 };
  }

  function parseMonthCard(raw) {
    var state = createMonthCard();
    if (!raw) return state;
    try {
      var data = typeof raw === 'string' ? JSON.parse(raw) : raw;
      state.owned = !!data.owned;
      state.lastClaim = typeof data.lastClaim === 'string' ? data.lastClaim : '';
      state.noAds = !!data.noAds;
      state.claims = Math.max(0, data.claims | 0);
    } catch (error) {
      return createMonthCard();
    }
    return state;
  }

  function serializeMonthCard(state) {
    var safe = state || createMonthCard();
    return JSON.stringify({
      owned: !!safe.owned,
      lastClaim: safe.lastClaim || '',
      noAds: !!safe.noAds,
      claims: safe.claims | 0
    });
  }

  /** 以本地日期为界（同一自然日只能领一次） */
  function dayKey(date) {
    var d = date || new Date();
    var month = d.getMonth() + 1;
    var day = d.getDate();
    return d.getFullYear() + '-' + (month < 10 ? '0' + month : month)
      + '-' + (day < 10 ? '0' + day : day);
  }

  function status(state, today) {
    var card = state || createMonthCard();
    var key = today || dayKey();
    return {
      owned: !!card.owned,
      noAds: !!card.noAds,
      claimable: !!card.owned && card.lastClaim !== key,
      lastClaim: card.lastClaim || '',
      dailyCoins: C.MONTH_CARD.dailyCoins
    };
  }

  /** mock 购买：不接支付，直接标记已开通并打开免广告 */
  function purchase(state) {
    var card = state || createMonthCard();
    if (card.owned) return { ok: false, reason: 'owned', state: card };
    card.owned = true;
    card.noAds = true;
    return { ok: true, state: card };
  }

  function claim(state, today) {
    var card = state || createMonthCard();
    var key = today || dayKey();
    if (!card.owned) return { ok: false, reason: 'notOwned', coins: 0, state: card };
    if (card.lastClaim === key) return { ok: false, reason: 'claimed', coins: 0, state: card };
    card.lastClaim = key;
    card.claims = (card.claims || 0) + 1;
    return { ok: true, coins: C.MONTH_CARD.dailyCoins, state: card };
  }

  function toggleNoAds(state) {
    var card = state || createMonthCard();
    if (!card.owned) return { ok: false, reason: 'notOwned', state: card };
    card.noAds = !card.noAds;
    return { ok: true, noAds: card.noAds, state: card };
  }

  return {
    placement: placement,
    canUse: canUse,
    apply: apply,
    shouldPlayMock: shouldPlayMock,
    adWaitSeconds: adWaitSeconds,
    createMonthCard: createMonthCard,
    parseMonthCard: parseMonthCard,
    serializeMonthCard: serializeMonthCard,
    dayKey: dayKey,
    status: status,
    purchase: purchase,
    claim: claim,
    toggleNoAds: toggleNoAds
  };
}));

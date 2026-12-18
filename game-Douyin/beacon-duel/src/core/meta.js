/* 局外轻量：体力 / 金币 / 段位星 / 广告回体接线位 */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./config.js'));
  } else {
    root.BD = root.BD || {};
    root.BD.Meta = factory(root.BD.Config);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C) {
  'use strict';

  var KEY = 'bd.meta.v1';

  function defaultMeta() {
    return {
      stamina: C.META.staminaMax,
      staminaMax: C.META.staminaMax,
      lastRecoverAt: Date.now(),
      coins: C.META.startCoins,
      rankStars: 0,
      rankName: '军士',
      mapId: 'julu',
      mapName: '巨鹿',
      bestScore: 0,
      wins: 0,
      losses: 0,
      sound: true,
      weapons: [],
      adReady: true
    };
  }

  function rankTier(stars) {
    var rows = C.RANK_MAPS || [];
    var hit = rows[0] || { rankName: '军士', mapId: 'julu', mapName: '巨鹿' };
    for (var i = 0; i < rows.length; i++) {
      if (stars >= rows[i].minStars) hit = rows[i];
    }
    return hit;
  }

  function syncRank(m) {
    var t = rankTier(m.rankStars || 0);
    m.rankName = t.rankName;
    m.mapId = t.mapId;
    m.mapName = t.mapName;
    return m;
  }

  function load(storage) {
    var raw = storage && storage.get(KEY);
    var m = defaultMeta();
    if (!raw) return m;
    try {
      var o = typeof raw === 'string' ? JSON.parse(raw) : raw;
      for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) m[k] = o[k];
    } catch (e) { /* keep default */ }
    recoverStamina(m);
    syncRank(m);
    return m;
  }

  function save(storage, m) {
    if (!storage) return;
    storage.set(KEY, JSON.stringify(m));
  }

  function recoverStamina(m) {
    var now = Date.now();
    var elapsed = Math.max(0, now - (m.lastRecoverAt || now));
    var step = C.META.staminaRecoverSec * 1000;
    if (step <= 0) return m;
    var gain = Math.floor(elapsed / step);
    if (gain > 0) {
      m.stamina = Math.min(m.staminaMax, m.stamina + gain);
      m.lastRecoverAt = (m.lastRecoverAt || now) + gain * step;
    }
    return m;
  }

  function canStart(m) {
    recoverStamina(m);
    return m.stamina >= C.META.staminaCost;
  }

  function spendStart(m) {
    if (!canStart(m)) return false;
    m.stamina -= C.META.staminaCost;
    return true;
  }

  function applyResult(m, won, score, extras) {
    extras = extras || {};
    syncRank(m);
    var tier = rankTier(m.rankStars || 0);
    var winPay = (tier.reward != null ? tier.reward : C.META.winCoins);
    var losePay = Math.max(1, Math.floor(winPay / 3));
    if (won) {
      m.wins++;
      m.coins += winPay;
      m.rankStars++;
    } else {
      m.losses++;
      m.coins += losePay;
      m.rankStars = Math.max(0, m.rankStars - 1);
    }
    if (extras.staminaBonus) {
      m.stamina = Math.min(m.staminaMax, m.stamina + extras.staminaBonus);
    }
    if (score > m.bestScore) m.bestScore = score;
    syncRank(m);
    return { winPay: winPay, losePay: losePay, tier: tier };
  }

  function rankName(stars) {
    return rankTier(stars).rankName;
  }

  /**
   * 激励视频接线位：有 tt.createRewardedVideoAd 则拉起，否则 Mock 直接发奖。
   */
  function watchAdForStamina(platform, m, cb) {
    cb = cb || function () {};
    function grant() {
      m.stamina = Math.min(m.staminaMax, m.stamina + 5);
      save(platform && platform.storage, m);
      cb(true);
    }
    if (platform && platform.isTT && typeof tt !== 'undefined' && tt.createRewardedVideoAd) {
      try {
        var ad = tt.createRewardedVideoAd({ adUnitId: 'YOUR_AD_UNIT_ID' });
        ad.onClose(function (res) {
          if (res && res.isEnded) grant();
          else cb(false);
        });
        ad.onError(function () { grant(); /* 开发期兜底 */ });
        ad.show().catch(function () { ad.load().then(function () { return ad.show(); }).catch(function () { grant(); }); });
        return;
      } catch (e) { grant(); return; }
    }
    // Mock
    grant();
  }

  return {
    KEY: KEY,
    load: load,
    save: save,
    recoverStamina: recoverStamina,
    canStart: canStart,
    spendStart: spendStart,
    applyResult: applyResult,
    rankName: rankName,
    rankTier: rankTier,
    syncRank: syncRank,
    watchAdForStamina: watchAdForStamina,
    defaultMeta: defaultMeta
  };
});

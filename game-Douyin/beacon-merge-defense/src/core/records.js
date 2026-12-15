/* 本地纪录：最高分、最快通关、最佳评级、累计金币（金币只用于 Mock 军需展示） */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./config.js'), require('./rules.js'));
  } else {
    root.BMD = root.BMD || {};
    root.BMD.Records = factory(root.BMD.Config, root.BMD.Rules);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C, R) {
  'use strict';

  var DEFAULT = {
    bestScore: 0,
    bestRating: '',
    fastestClear: 0,
    bestWave: 0,
    runs: 0,
    wins: 0,
    coins: 0,
    sound: true,
    seenGuide: false
  };

  function sanitize(raw) {
    var out = {};
    Object.keys(DEFAULT).forEach(function (k) {
      out[k] = raw && raw[k] !== undefined && raw[k] !== null ? raw[k] : DEFAULT[k];
    });
    return out;
  }

  function load(storage) {
    var raw = null;
    try { raw = storage.get(C.STORAGE_KEY); } catch (e) { raw = null; }
    if (typeof raw === 'string') {
      try { raw = JSON.parse(raw); } catch (e2) { raw = null; }
    }
    return sanitize(raw);
  }

  function save(storage, rec) {
    try { storage.set(C.STORAGE_KEY, JSON.stringify(rec)); } catch (e) { /* 忽略配额问题 */ }
    return rec;
  }

  /*
   * 提交一局结果，返回 { records, newBestScore, newFastest, newBestRating, gainedCoins }
   * 只用本地存储，不涉及网络与真实广告。
   */
  function submit(storage, result) {
    var rec = load(storage);
    rec.runs += 1;
    var out = { newBestScore: false, newFastest: false, newBestRating: false, gainedCoins: 0 };
    if (result.score > rec.bestScore) { rec.bestScore = result.score; out.newBestScore = true; }
    if (result.won) {
      rec.wins += 1;
      if (!rec.fastestClear || result.elapsed < rec.fastestClear) {
        rec.fastestClear = Math.round(result.elapsed * 10) / 10;
        out.newFastest = true;
      }
      var gained = C.ECON.winCoinBase + Math.max(0, result.baseHp) * C.ECON.winCoinPerHeart;
      rec.coins += gained;
      out.gainedCoins = gained;
    } else {
      out.gainedCoins = Math.round(result.wavesCleared * 6);
      rec.coins += out.gainedCoins;
    }
    if (result.rating) {
      var rank = R.ratingRank(result.rating);
      var bestRank = rec.bestRating ? R.ratingRank(rec.bestRating) : 99;
      if (rank < bestRank) { rec.bestRating = result.rating; out.newBestRating = true; }
    }
    if (result.wavesCleared > rec.bestWave) rec.bestWave = result.wavesCleared;
    save(storage, rec);
    out.records = rec;
    return out;
  }

  return { load: load, save: save, submit: submit, DEFAULT: DEFAULT };
});

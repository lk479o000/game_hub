/**
 * 存档：抖音小游戏与浏览器统一走 platform.storage。
 * 版本化，旧档字段缺失时用默认值补齐，不做破坏性迁移。
 *
 * v2 新增：新手引导完成标记、青墨试用场次、下场开局奖励（兵符/墨）。
 *        KEY 不变，v1 档可直接读，缺字段补默认值。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.ZiBing = root.ZiBing || {};
    root.ZiBing.Save = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var KEY = 'zibing.save.v1';
  var VERSION = 2;
  var LEVELS = 16;

  function clampBonus(v, max) {
    return Math.max(0, Math.min(max, Math.round(Number(v) || 0)));
  }

  function defaults() {
    return {
      version: VERSION,
      cleared: 0,
      stars: [],
      muted: false,
      totalKills: 0,
      tutorialDone: false,
      skinTrial: 0,
      bonus: { supply: 0, ink: 0 }
    };
  }

  function load(storage) {
    var d = defaults();
    var raw = storage && storage.get(KEY);
    if (!raw) return d;
    var parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      return d;
    }
    if (!parsed || typeof parsed !== 'object') return d;
    d.cleared = Math.max(0, Math.min(LEVELS, Number(parsed.cleared) || 0));
    d.stars = Array.isArray(parsed.stars) ? parsed.stars.slice(0, LEVELS).map(function (v) {
      return Math.max(0, Math.min(3, Number(v) || 0));
    }) : [];
    d.muted = !!parsed.muted;
    d.totalKills = Math.max(0, Number(parsed.totalKills) || 0);
    d.tutorialDone = !!parsed.tutorialDone;
    d.skinTrial = Math.max(0, Math.min(99, Number(parsed.skinTrial) || 0));
    var b = parsed.bonus || {};
    d.bonus = {
      supply: clampBonus(b.supply, 24),
      ink: clampBonus(b.ink, 24)
    };
    return d;
  }

  function save(storage, data) {
    if (!storage) return data;
    var b = data.bonus || {};
    var payload = {
      version: VERSION,
      cleared: data.cleared || 0,
      stars: data.stars || [],
      muted: !!data.muted,
      totalKills: data.totalKills || 0,
      tutorialDone: !!data.tutorialDone,
      skinTrial: Math.max(0, Math.min(99, Math.round(Number(data.skinTrial) || 0))),
      bonus: {
        supply: clampBonus(b.supply, 24),
        ink: clampBonus(b.ink, 24)
      }
    };
    try {
      storage.set(KEY, JSON.stringify(payload));
    } catch (e) { /* ignore */ }
    return payload;
  }

  return { KEY: KEY, VERSION: VERSION, LEVELS: LEVELS, defaults: defaults, load: load, save: save };
}));

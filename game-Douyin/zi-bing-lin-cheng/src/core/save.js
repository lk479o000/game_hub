/**
 * 存档：抖音小游戏与浏览器统一走 platform.storage。
 * 版本化，旧档字段缺失时用默认值补齐，不做破坏性迁移。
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
  var VERSION = 1;

  function defaults() {
    return { version: VERSION, cleared: 0, stars: [], muted: false, totalKills: 0 };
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
    d.cleared = Math.max(0, Math.min(12, Number(parsed.cleared) || 0));
    d.stars = Array.isArray(parsed.stars) ? parsed.stars.slice(0, 12).map(function (v) {
      return Math.max(0, Math.min(3, Number(v) || 0));
    }) : [];
    d.muted = !!parsed.muted;
    d.totalKills = Math.max(0, Number(parsed.totalKills) || 0);
    return d;
  }

  function save(storage, data) {
    if (!storage) return data;
    var payload = {
      version: VERSION,
      cleared: data.cleared || 0,
      stars: data.stars || [],
      muted: !!data.muted,
      totalKills: data.totalKills || 0
    };
    try {
      storage.set(KEY, JSON.stringify(payload));
    } catch (e) { /* ignore */ }
    return payload;
  }

  return { KEY: KEY, VERSION: VERSION, defaults: defaults, load: load, save: save };
}));

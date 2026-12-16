/**
 * 局外存档：铜钱、修炼升级、皮肤、关卡解锁。
 *
 * 存档键：ink-lanes.save（JSON，version=2）
 * 迁移：旧版只存了 ink-lanes.skin（字符串）→ 自动并入新存档，不丢皮肤选择。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.InkLanes = root.InkLanes || {};
    root.InkLanes.Meta = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var KEY = 'ink-lanes.save';
  var LEGACY_SKIN_KEY = 'ink-lanes.skin';
  var VERSION = 2;

  var UPGRADES = [
    {
      id: 'atk', name: '墨力', glyph: '攻', max: 20,
      desc: '初始攻击 +1 / 级',
      effect: function (n) { return '攻击 +' + n; },
      cost: function (n) { return 30 + n * 25; }
    },
    {
      id: 'speed', name: '轻身', glyph: '身', max: 10,
      desc: '移动速度 +4% / 级',
      effect: function (n) { return '移速 +' + (n * 4) + '%'; },
      cost: function (n) { return 40 + n * 30; }
    },
    {
      id: 'crit', name: '锐目', glyph: '目', max: 10,
      desc: '暴击率 +1.5% / 级',
      effect: function (n) { return '暴击 +' + (n * 1.5).toFixed(1) + '%'; },
      cost: function (n) { return 50 + n * 40; }
    }
  ];

  var BY_ID = {};
  UPGRADES.forEach(function (u) { BY_ID[u.id] = u; });

  function defaults() {
    return {
      version: VERSION,
      coins: 0,
      upgrades: { atk: 0, speed: 0, crit: 0 },
      skin: 'ink',
      unlocked: 1,
      highest: 1,
      wins: {},
      runs: 0,
      createdAt: 0
    };
  }

  function num(v, lo, hi, fallback) {
    var n = Number(v);
    if (!isFinite(n)) return fallback;
    return Math.max(lo, Math.min(hi, Math.floor(n)));
  }

  function normalize(raw) {
    var d = defaults();
    if (!raw || typeof raw !== 'object') return d;
    d.coins = num(raw.coins, 0, 99999999, 0);
    d.skin = typeof raw.skin === 'string' && raw.skin ? raw.skin : 'ink';
    d.unlocked = num(raw.unlocked, 1, 30, 1);
    d.highest = num(raw.highest, 1, 30, 1);
    d.runs = num(raw.runs, 0, 9999999, 0);
    d.createdAt = num(raw.createdAt, 0, 9999999999999, 0);
    d.wins = (raw.wins && typeof raw.wins === 'object') ? raw.wins : {};
    if (raw.upgrades && typeof raw.upgrades === 'object') {
      UPGRADES.forEach(function (u) {
        d.upgrades[u.id] = num(raw.upgrades[u.id], 0, u.max, 0);
      });
    }
    return d;
  }

  /** 读取并迁移；storage 只需 get/set 字符串 */
  function load(storage) {
    var raw = null;
    try {
      var text = storage.get(KEY);
      if (text) raw = JSON.parse(text);
    } catch (e) { raw = null; }
    var migrated = false;
    if (!raw) {
      raw = defaults();
      try {
        var legacy = storage.get(LEGACY_SKIN_KEY);
        if (legacy) {
          raw.skin = legacy;
          migrated = true;
        }
      } catch (e2) { /* ignore */ }
    } else if (raw.version !== VERSION) {
      migrated = true;
    }
    var state = normalize(raw);
    state.version = VERSION;
    return { state: state, migrated: migrated };
  }

  function save(storage, state) {
    state.version = VERSION;
    try { storage.set(KEY, JSON.stringify(state)); } catch (e) { /* 存储满/隐私模式：本局仍可玩 */ }
    return state;
  }

  function bonus(state) {
    var u = (state && state.upgrades) || {};
    return {
      damage: (u.atk || 0) * 1,
      moveMul: 1 + 0.04 * (u.speed || 0),
      crit: 0.015 * (u.crit || 0)
    };
  }

  function costOf(id, level) {
    var u = BY_ID[id];
    if (!u) return Infinity;
    return u.cost(Math.max(0, Number(level) || 0));
  }

  function buy(state, id) {
    var u = BY_ID[id];
    if (!u) return { ok: false, reason: 'unknown' };
    var lv = state.upgrades[id] || 0;
    if (lv >= u.max) return { ok: false, reason: 'max' };
    var cost = u.cost(lv);
    if (state.coins < cost) return { ok: false, reason: 'coins', cost: cost };
    state.coins -= cost;
    state.upgrades[id] = lv + 1;
    return { ok: true, cost: cost, level: lv + 1 };
  }

  /** 结算铜钱：失败给部分，通关给双倍关卡奖励 */
  function rewardFor(battle, victory, level) {
    var lv = level || { reward: 30 };
    var base = Math.floor((battle.score || 0) / 10);
    var clear = victory ? lv.reward * 2 : Math.floor(lv.reward * 0.4);
    return Math.max(1, base + clear);
  }

  function recordResult(state, result) {
    state.runs = (state.runs || 0) + 1;
    state.coins = (state.coins || 0) + (result.coins || 0);
    var id = result.levelId || 1;
    if (result.victory) {
      state.wins[id] = (state.wins[id] || 0) + 1;
      state.highest = Math.max(state.highest || 1, Math.min(30, id));
      state.unlocked = Math.max(state.unlocked || 1, Math.min(30, id + 1));
    }
    return state;
  }

  return {
    KEY: KEY, LEGACY_SKIN_KEY: LEGACY_SKIN_KEY, VERSION: VERSION,
    UPGRADES: UPGRADES, BY_ID: BY_ID,
    defaults: defaults, normalize: normalize, load: load, save: save,
    bonus: bonus, costOf: costOf, buy: buy, rewardFor: rewardFor, recordResult: recordResult
  };
}));

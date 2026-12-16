/**
 * 局外存档：铜钱 / 钻石 / 碎片、修炼升级、皮肤、关卡解锁、无尽最高记录。
 *
 * 存档键：ink-lanes.save（JSON，version=3）
 * 迁移：
 *   v1（只有 ink-lanes.skin 字符串）→ 并入新存档，不丢皮肤选择；
 *   v2（只有铜钱/修炼）→ 补齐钻石、碎片、会员、每日领取、无尽记录，原字段原样保留。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./config.js'));
  else {
    root.InkLanes = root.InkLanes || {};
    root.InkLanes.Meta = factory(root.InkLanes.Config);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Config) {
  'use strict';

  var KEY = 'ink-lanes.save';
  var LEGACY_SKIN_KEY = 'ink-lanes.skin';
  var VERSION = 3;
  var E = Config.ECONOMY;
  var LEVEL_CAP = 100;

  var UPGRADES = [
    {
      id: 'atk', name: '墨力', glyph: '攻', max: 40,
      desc: '初始攻击 +1 / 级',
      effect: function (n) { return '攻击 +' + n; },
      cost: function (n) { return 30 + n * 25; }
    },
    {
      id: 'speed', name: '轻身', glyph: '身', max: 20,
      desc: '移动速度 +4% / 级',
      effect: function (n) { return '移速 +' + (n * 4) + '%'; },
      cost: function (n) { return 40 + n * 30; }
    },
    {
      id: 'crit', name: '锐目', glyph: '目', max: 20,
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
      gems: 0,
      shards: 0,
      member: false,
      dailyKey: '',
      bossCleared: {},
      endless: { bestWave: 0, bestKills: 0, bestTime: 0, runs: 0 },
      streak: {},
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
    d.gems = num(raw.gems, 0, 9999999, 0);
    d.shards = num(raw.shards, 0, 9999999, 0);
    d.member = !!raw.member;
    d.dailyKey = typeof raw.dailyKey === 'string' ? raw.dailyKey : '';
    d.skin = typeof raw.skin === 'string' && raw.skin ? raw.skin : 'ink';
    d.unlocked = num(raw.unlocked, 1, LEVEL_CAP, 1);
    d.highest = num(raw.highest, 1, LEVEL_CAP, 1);
    d.runs = num(raw.runs, 0, 9999999, 0);
    d.createdAt = num(raw.createdAt, 0, 9999999999999, 0);
    d.wins = (raw.wins && typeof raw.wins === 'object') ? raw.wins : {};
    d.bossCleared = (raw.bossCleared && typeof raw.bossCleared === 'object') ? raw.bossCleared : {};
    d.streak = (raw.streak && typeof raw.streak === 'object') ? raw.streak : {};
    if (raw.endless && typeof raw.endless === 'object') {
      d.endless.bestWave = num(raw.endless.bestWave, 0, 99999, 0);
      d.endless.bestKills = num(raw.endless.bestKills, 0, 9999999, 0);
      d.endless.bestTime = num(raw.endless.bestTime, 0, 9999999, 0);
      d.endless.runs = num(raw.endless.runs, 0, 9999999, 0);
    }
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
      state.highest = Math.max(state.highest || 1, Math.min(LEVEL_CAP, id));
      state.unlocked = Math.max(state.unlocked || 1, Math.min(LEVEL_CAP, id + 1));
    }
    return state;
  }

  /**
   * 一局结算：铜钱（会员 +40%）+ 钻石（通关 / Boss 首通）+ 碎片（击杀进度）。
   * 返回每项明细，结算页直接展示；同时负责胜负记录与解锁。
   */
  function grantRun(state, result) {
    var battle = result.battle || { score: result.score || 0 };
    var lv = result.level || null;
    var victory = !!result.victory;
    var base = rewardFor(battle, victory, lv);
    var memberBonus = state.member ? Math.ceil(base * E.memberCoinBonus) : 0;
    var bossFirst = !!(victory && lv && lv.bossBonus && !(state.bossCleared || {})[lv.id]);
    var bossCoins = bossFirst ? lv.bossBonus.coins : 0;
    var gems = victory ? E.winGems : 0;
    var shards = Math.floor((result.kills || 0) / E.shardPerKills) + (victory ? 3 : 1);
    if (bossFirst) {
      gems += lv.bossBonus.gems;
      shards += lv.bossBonus.shards;
      state.bossCleared[lv.id] = 1;
    }
    var coins = base + memberBonus + bossCoins;
    recordResult(state, {
      victory: victory, levelId: lv ? lv.id : 0,
      coins: coins, score: battle.score
    });
    state.gems += gems;
    state.shards += shards;
    return { coins: coins, base: base, memberBonus: memberBonus, gems: gems, shards: shards, bossFirst: bossFirst };
  }

  /** 无尽结算：记录最高到达波数 / 击杀 / 时长，按波数发铜钱 */
  function recordEndless(state, result) {
    state.runs = (state.runs || 0) + 1;
    state.endless.runs += 1;
    var wave = Math.max(0, result.wave || 0);
    var base = Math.floor(wave * 12 + (result.kills || 0) * 2);
    var memberBonus = state.member ? Math.ceil(base * E.memberCoinBonus) : 0;
    var coins = Math.max(1, base + memberBonus);
    state.coins += coins;
    state.shards += Math.floor((result.kills || 0) / E.shardPerKills * 2) + 2;
    var newBest = wave > (state.endless.bestWave || 0);
    if (newBest) {
      state.endless.bestWave = wave;
      state.endless.bestKills = result.kills || 0;
      state.endless.bestTime = result.time || 0;
    }
    return { coins: coins, memberBonus: memberBonus, newBest: newBest, bestWave: state.endless.bestWave };
  }

  /** 每日免费领取（按自然日去重；日期字符串由调用方传入，便于测试） */
  function claimDaily(state, dayKeyValue) {
    if (!dayKeyValue) return { ok: false, reason: 'no-day' };
    if (state.dailyKey === dayKeyValue) return { ok: false, reason: 'claimed' };
    state.dailyKey = dayKeyValue;
    state.coins += E.dailyCoins;
    state.gems += E.dailyGems;
    state.shards += E.dailyShards;
    return { ok: true, coins: E.dailyCoins, gems: E.dailyGems, shards: E.dailyShards };
  }

  /** 看广告成长补给：每局一次，由 App 记 run 级标记 */
  function grantAdCoins(state) {
    state.coins += E.adCoins;
    return { ok: true, coins: E.adCoins };
  }

  /** 开通会员（模拟内购）：一次性，立即给钻石，之后结算铜钱 +40% */
  function buyMember(state) {
    if (state.member) return { ok: false, reason: 'member' };
    state.member = true;
    state.gems += E.memberCoins;
    return { ok: true, gems: E.memberCoins };
  }

  /** 钻石换铜钱：每颗 25 铜钱 */
  function gemToCoins(state, count) {
    var n = Math.max(1, Math.floor(Number(count) || 1));
    if (state.gems < n) return { ok: false, reason: 'gems', cost: n };
    state.gems -= n;
    var coins = n * E.gemToCoins;
    state.coins += coins;
    return { ok: true, coins: coins, gems: n };
  }

  /** 碎片复活：30 碎片抵一次复活（与看广告互斥，每局 1 次） */
  function useShardRevive(state) {
    if (state.shards < E.shardReviveCost) return { ok: false, reason: 'shards', cost: E.shardReviveCost };
    state.shards -= E.shardReviveCost;
    return { ok: true, cost: E.shardReviveCost };
  }

  /** 无尽模式解锁条件：通关第 100 关（终章） */
  function endlessUnlocked(state) {
    return !!(state && state.wins && state.wins[LEVEL_CAP]);
  }

  return {
    KEY: KEY, LEGACY_SKIN_KEY: LEGACY_SKIN_KEY, VERSION: VERSION, LEVEL_CAP: LEVEL_CAP,
    UPGRADES: UPGRADES, BY_ID: BY_ID,
    defaults: defaults, normalize: normalize, load: load, save: save,
    bonus: bonus, costOf: costOf, buy: buy, rewardFor: rewardFor, recordResult: recordResult,
    grantRun: grantRun, recordEndless: recordEndless, claimDaily: claimDaily,
    grantAdCoins: grantAdCoins, buyMember: buyMember, gemToCoins: gemToCoins,
    useShardRevive: useShardRevive, endlessUnlocked: endlessUnlocked
  };
}));

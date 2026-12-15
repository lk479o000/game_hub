/**
 * 守夜人天赋（局外养成，纯逻辑）：
 *   - 每通关一关获得 2 枚「守夜印记」（首次通关才算，重复刷不叠加）
 *   - 印记投在 4 条分支上，每支 3 级，费用 1/2/3，随时可以免费重置
 *   - 天赋只在开局生效：巡逻速度 / 开局金币 / 篝火耐久上限 / 符印伤害
 *
 * 存档：`ember:talents` = {"patrol":0,"ember":0,"vigil":0,"sigil":0}
 *       `ember:cleared` = ["L1","L2",...]（用来算印记，也方便以后做章节）
 * 旧存档没有这两个键时按 0 级 / 未通关处理，不需要迁移脚本。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.EmberWatch = root.EmberWatch || {};
    root.EmberWatch.Talents = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MARKS_PER_CLEAR = 2;

  var BRANCHES = [
    {
      id: 'patrol', name: '巡夜', glyph: '巡', max: 3, cost: [1, 2, 3],
      desc: '巡逻速度 +1.5% / 级',
      tip: '一圈走得更快，充能更勤'
    },
    {
      id: 'ember', name: '余烬', glyph: '余', max: 3, cost: [1, 2, 3],
      desc: '开局金币 +3 / 级',
      tip: '第一波前能多买一枚'
    },
    {
      id: 'vigil', name: '守望', glyph: '守', max: 3, cost: [1, 2, 3],
      desc: '篝火耐久上限 +3 / 级',
      tip: '漏一两只也扛得住'
    },
    {
      id: 'sigil', name: '符文', glyph: '符', max: 3, cost: [1, 2, 3],
      desc: '符印伤害 +1% / 级',
      tip: '全部伤害生效，治疗不吃'
    }
  ];

  function branchOf(id) {
    for (var i = 0; i < BRANCHES.length; i++) {
      if (BRANCHES[i].id === id) return BRANCHES[i];
    }
    return null;
  }

  function empty() {
    var out = {};
    for (var i = 0; i < BRANCHES.length; i++) out[BRANCHES[i].id] = 0;
    return out;
  }

  /** 解析存档：坏数据 / 旧存档都退回 0 级，且把等级夹在 0..max */
  function parse(raw) {
    var out = empty();
    if (!raw) return out;
    var data = raw;
    if (typeof raw === 'string') {
      try {
        data = JSON.parse(raw);
      } catch (error) {
        return out;
      }
    }
    if (!data || typeof data !== 'object') return out;
    for (var i = 0; i < BRANCHES.length; i++) {
      var def = BRANCHES[i];
      var level = parseInt(data[def.id], 10);
      if (!isFinite(level) || level < 0) level = 0;
      out[def.id] = Math.min(def.max, level);
    }
    return out;
  }

  function serialize(state) {
    return JSON.stringify(parse(state));
  }

  /** 已花费的印记总数 */
  function spent(state) {
    var safe = parse(state);
    var total = 0;
    for (var i = 0; i < BRANCHES.length; i++) {
      var def = BRANCHES[i];
      for (var lv = 0; lv < safe[def.id]; lv++) total += def.cost[lv];
    }
    return total;
  }

  /** 可用印记 = 首次通关数 × 2 − 已花费（不会小于 0） */
  function available(state, clearedCount) {
    var marks = Math.max(0, (clearedCount || 0) * MARKS_PER_CLEAR);
    return Math.max(0, marks - spent(state));
  }

  function nextCost(state, id) {
    var def = branchOf(id);
    if (!def) return 0;
    var safe = parse(state);
    var level = safe[id];
    if (level >= def.max) return 0;
    return def.cost[level];
  }

  function canUpgrade(state, id, clearedCount) {
    var def = branchOf(id);
    if (!def) return { ok: false, reason: 'unknown' };
    var safe = parse(state);
    if (safe[id] >= def.max) return { ok: false, reason: 'max' };
    var cost = def.cost[safe[id]];
    if (available(safe, clearedCount) < cost) return { ok: false, reason: 'marks', need: cost };
    return { ok: true, cost: cost };
  }

  /** 升一级（调用方负责存回存档）；返回新的 state 与结果，失败时原样返回 */
  function upgrade(state, id, clearedCount) {
    var safe = parse(state);
    var check = canUpgrade(safe, id, clearedCount);
    if (!check.ok) return { ok: false, reason: check.reason, state: safe, need: check.need };
    safe[id] += 1;
    return { ok: true, state: safe, cost: check.cost, level: safe[id] };
  }

  /** 免费重置：返还全部印记 */
  function reset() {
    return empty();
  }

  /** 天赋加成（Battle 开局读取；没有天赋时全部是中性值） */
  function bonuses(state) {
    var safe = parse(state);
    return {
      heroSpeed: 1 + 0.015 * safe.patrol,
      startCoins: 3 * safe.ember,
      maxHp: 3 * safe.vigil,
      damage: 1 + 0.01 * safe.sigil,
      levels: safe
    };
  }

  /** 通关记录解析：容错成 id 数组，去重 */
  function parseCleared(raw) {
    var list = raw;
    if (typeof raw === 'string') {
      try {
        list = JSON.parse(raw);
      } catch (error) {
        return [];
      }
    }
    if (!list || !list.length) return [];
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var id = list[i];
      if (typeof id !== 'string' || !id) continue;
      if (out.indexOf(id) >= 0) continue;
      out.push(id);
    }
    return out;
  }

  return {
    BRANCHES: BRANCHES,
    MARKS_PER_CLEAR: MARKS_PER_CLEAR,
    branchOf: branchOf,
    empty: empty,
    parse: parse,
    serialize: serialize,
    spent: spent,
    available: available,
    nextCost: nextCost,
    canUpgrade: canUpgrade,
    upgrade: upgrade,
    reset: reset,
    bonuses: bonuses,
    parseCleared: parseCleared
  };
}));

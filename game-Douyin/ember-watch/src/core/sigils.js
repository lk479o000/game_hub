/**
 * 守夜符规则（纯函数）：充能需求、合成时的充能合并、关卡携带限制、首次引导判定。
 * 不依赖 canvas / 平台 API，可在 Node 中直接测试。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./config'));
  } else {
    root.EmberWatch = root.EmberWatch || {};
    root.EmberWatch.Sigils = factory(root.EmberWatch.Config);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (C) {
  'use strict';

  function need(type) {
    var def = C.SIGILS[type];
    return def ? def.need : 0;
  }

  function isSigil(type) {
    return !!C.SIGILS[type];
  }

  /**
   * 合成时的充能处理：按比例合并（MERGE_CHARGE_RULE = 'proportional'）。
   * 两枚同种符印需求相同，因此等价于「平均后向下取整」；
   * 结果被限制在 [0, needNew-1]，保证既不会凭空溢出、也不会合成就立刻开火。
   */
  function mergeCharge(type, chargeA, chargeB) {
    var def = C.SIGILS[type];
    if (!def) return 0;
    var needValue = def.need;
    var total = Math.max(0, chargeA || 0) + Math.max(0, chargeB || 0);
    var merged = Math.floor(total * needValue / (needValue * 2));
    return C.clamp(merged, 0, Math.max(0, needValue - 1));
  }

  /** 关卡携带校验：种类上限 / 数量上限 / 只能带本关池内的符印 */
  function validateLoadout(level, loadout) {
    var list = loadout || [];
    if (!level) return { ok: false, reason: 'level' };
    if (!list.length) return { ok: false, reason: 'empty' };
    if (list.length > level.countLimit) return { ok: false, reason: 'count' };
    var seen = {};
    for (var i = 0; i < list.length; i++) {
      var type = list[i];
      if (level.pool.indexOf(type) < 0) return { ok: false, reason: 'pool' };
      seen[type] = true;
    }
    if (Object.keys(seen).length > level.typeLimit) return { ok: false, reason: 'type' };
    return { ok: true, types: Object.keys(seen).length, count: list.length };
  }

  /** 默认携带：按池顺序轮流填充，直到数量上限 */
  function defaultLoadout(level) {
    var out = [];
    if (!level) return out;
    var i = 0;
    while (out.length < level.countLimit && level.pool.length > 0) {
      var type = level.pool[i % level.pool.length];
      var other = {};
      for (var k = 0; k < out.length; k++) other[out[k]] = true;
      other[type] = true;
      if (Object.keys(other).length > level.typeLimit) break;
      out.push(type);
      i++;
    }
    return out;
  }

  /** 首次出现且没看过 → 需要弹一次引导；顺序按传入顺序去重 */
  function pendingIntros(seen, types) {
    var known = {};
    (seen || []).forEach(function (type) { known[type] = true; });
    var out = [];
    (types || []).forEach(function (type) {
      if (known[type]) return;
      known[type] = true;
      out.push(type);
    });
    return out;
  }

  function parseSeen(raw) {
    if (!raw) return [];
    return String(raw).split(',').filter(function (type) {
      return !!C.SIGILS[type];
    });
  }

  function serializeSeen(list) {
    var seen = {};
    var out = [];
    (list || []).forEach(function (type) {
      if (!C.SIGILS[type] || seen[type]) return;
      seen[type] = true;
      out.push(type);
    });
    return out.join(',');
  }

  return {
    need: need,
    isSigil: isSigil,
    mergeCharge: mergeCharge,
    validateLoadout: validateLoadout,
    defaultLoadout: defaultLoadout,
    pendingIntros: pendingIntros,
    parseSeen: parseSeen,
    serializeSeen: serializeSeen
  };
}));

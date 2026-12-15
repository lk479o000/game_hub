/**
 * 兵种表：每个兵种 = 一条「字阶链」，靠合成升阶换字。
 *
 * 升阶不是换皮，而是换字：卒 → 士 → 兵，越合成字越壮，
 * 笔画、体型、数值一起长，所以「合成」在画面上就是字变得更像老兵。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.ZiBing = root.ZiBing || {};
    root.ZiBing.Units = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /**
   * chain   字阶链，第 1 个字是 1 阶
   * cost    出兵消耗兵符
   * cd      同类出兵冷却（秒）
   * hp/atk  1 阶基础值
   * range   攻击距离（世界单位，1000 宽战场）
   * speed   行军速度
   * interval 出手间隔
   * style   字形攻击动作：slash / slam / thrust / draw
   * ranged  是否远程（会射出墨箭）
   * unlock  解锁关卡（1 起）
   */
  var TYPES = {
    zu: {
      key: 'zu',
      name: '步卒',
      chain: ['卒', '士', '兵'],
      cost: 1,
      cd: 1.5,
      hp: 54,
      atk: 12,
      range: 78,
      speed: 118,
      interval: 0.85,
      style: 'slash',
      ranged: false,
      unlock: 1,
      desc: '便宜、成队、合成快'
    },
    dao: {
      key: 'dao',
      name: '刀手',
      chain: ['刀', '戈', '斧'],
      cost: 2,
      cd: 2.6,
      hp: 88,
      atk: 23,
      range: 86,
      speed: 110,
      interval: 0.95,
      style: 'slash',
      ranged: false,
      unlock: 2,
      desc: '近战输出，挥砍范围大'
    },
    jia: {
      key: 'jia',
      name: '甲兵',
      chain: ['甲', '盾'],
      cost: 3,
      cd: 4.2,
      hp: 175,
      atk: 15,
      range: 76,
      speed: 82,
      interval: 1.2,
      style: 'slam',
      ranged: false,
      unlock: 1,
      desc: '重甲顶线，替弓手挡刀'
    },
    gong: {
      key: 'gong',
      name: '弓手',
      chain: ['弓', '弩'],
      cost: 2,
      cd: 3.0,
      hp: 46,
      atk: 18,
      range: 330,
      speed: 90,
      interval: 1.35,
      style: 'draw',
      ranged: true,
      unlock: 3,
      desc: '隔空放箭，怕近身'
    },
    chi: {
      key: 'chi',
      name: '斥候',
      chain: ['走', '奔'],
      cost: 2,
      cd: 3.2,
      hp: 42,
      atk: 16,
      range: 70,
      speed: 168,
      interval: 0.75,
      style: 'thrust',
      ranged: false,
      fortMul: 2.2,
      unlock: 4,
      desc: '跑得快，拆关隘伤害 ×2.2'
    },
    jiang: {
      key: 'jiang',
      name: '将军',
      chain: ['将'],
      cost: 5,
      cd: 10,
      hp: 360,
      atk: 48,
      range: 88,
      speed: 84,
      interval: 1.05,
      style: 'slash',
      ranged: false,
      unlock: 6,
      aura: { atk: 0.15, hp: 0.1 },
      desc: '全军加攻，压阵核心'
    }
  };

  var ORDER = ['zu', 'jia', 'dao', 'gong', 'chi', 'jiang'];

  // 每升一阶的乘区（幂次叠加，保证 3 阶明显更强但不失控）
  var TIER = {
    hp: 1.85,
    atk: 1.7,
    size: 1.13,
    speed: 0.94,
    range: 1.04
  };

  function def(key) {
    return TYPES[key] || null;
  }

  function maxTier(key) {
    var t = TYPES[key];
    return t ? t.chain.length : 0;
  }

  function glyphFor(key, tier) {
    var t = TYPES[key];
    if (!t) return null;
    var i = Math.max(0, Math.min(t.chain.length - 1, (tier || 1) - 1));
    return t.chain[i];
  }

  /** 单位在某阶、某升级等级下的实际数值。level = 墨升级（0 起）。 */
  function stats(key, tier, level, aura) {
    var t = TYPES[key];
    if (!t) return null;
    var step = Math.max(0, (tier || 1) - 1);
    var lv = Math.max(0, level || 0);
    var hpMul = Math.pow(TIER.hp, step) * (1 + lv * 0.12);
    var atkMul = Math.pow(TIER.atk, step) * (1 + lv * 0.12);
    if (aura) {
      hpMul *= 1 + (aura.hp || 0);
      atkMul *= 1 + (aura.atk || 0);
    }
    return {
      hp: Math.round(t.hp * hpMul),
      atk: Math.round(t.atk * atkMul),
      range: t.range * Math.pow(TIER.range, step),
      speed: t.speed * Math.pow(TIER.speed, step),
      interval: t.interval,
      size: Math.pow(TIER.size, step),
      glyph: glyphFor(key, tier),
      style: t.style,
      ranged: t.ranged,
      fortMul: t.fortMul || 1
    };
  }

  /** 合成：两个同阶 → 高一阶；到顶阶再合成只回血不换字。 */
  function mergeResult(key, tier) {
    var max = maxTier(key);
    var next = Math.min(max, (tier || 1) + 1);
    return { tier: next, upgraded: next > (tier || 1) };
  }

  /** 敌军兵种池：按关卡给不同组合。 */
  function enemyPool(keys) {
    var out = [];
    for (var i = 0; i < keys.length; i++) {
      if (TYPES[keys[i]]) out.push(keys[i]);
    }
    return out;
  }

  return {
    TYPES: TYPES,
    ORDER: ORDER,
    TIER: TIER,
    def: def,
    stats: stats,
    maxTier: maxTier,
    glyphFor: glyphFor,
    mergeResult: mergeResult,
    enemyPool: enemyPool
  };
}));

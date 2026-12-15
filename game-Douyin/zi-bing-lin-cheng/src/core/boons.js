/**
 * 战场词条（三选一）：每关开局从词条池里抽 3 个，玩家选 1 个带进战斗。
 *
 * 为什么放在规则层：词条直接改战斗乘区，必须能被单测与机器人模拟复用，
 * 也要保证同一个（关卡 + 种子）抽出来的 3 个词条完全一致。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./rng.js'));
  } else {
    root.ZiBing = root.ZiBing || {};
    root.ZiBing.Boons = factory(root.ZiBing.RNG);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (RNG) {
  'use strict';

  /**
   * mods 里的字段都是「乘区增量」，0.12 表示 +12%：
   *   atk / hp / speed / range  全军基础乘区
   *   inkRate / supplyRate      资源产出
   *   fortDmg                   对关隘伤害
   *   baseHp                    我方主城血量
   *   skillCdMul / skillCost    擂鼓冷却倍率 / 墨耗增减
   *   mergeAtk                  每次合成后攻击额外增加
   */
  var BOONS = [
    { key: 'edge', name: '锋锐', seal: '锋', desc: '全军攻击 +12%', mods: { atk: 0.12 } },
    { key: 'wall', name: '坚壁', seal: '坚', desc: '全军生命 +15%', mods: { hp: 0.15 } },
    { key: 'swift', name: '疾行', seal: '疾', desc: '全军移速 +10%', mods: { speed: 0.10 } },
    { key: 'ink', name: '墨涌', seal: '墨', desc: '墨产出 +50%', mods: { inkRate: 0.5 } },
    { key: 'seal', name: '符刻', seal: '符', desc: '兵符产出 +12%', mods: { supplyRate: 0.12 } },
    { key: 'ram', name: '破关', seal: '破', desc: '对关隘伤害 +40%', mods: { fortDmg: 0.4 } },
    { key: 'volley', name: '箭雨', seal: '箭', desc: '远程射程 +15%，攻击 +8%', mods: { range: 0.15, atk: 0.08 } },
    { key: 'drum', name: '战鼓', seal: '鼓', desc: '擂鼓冷却 -30%，墨耗 -2', mods: { skillCdMul: 0.7, skillCost: -2 } },
    { key: 'rampart', name: '固垒', seal: '垒', desc: '我方主城生命 +15%', mods: { baseHp: 0.15 } },
    { key: 'flow', name: '合流', seal: '合', desc: '每次合成后攻击 +10%', mods: { mergeAtk: 0.1 } }
  ];

  var BY_KEY = {};
  for (var i = 0; i < BOONS.length; i++) BY_KEY[BOONS[i].key] = BOONS[i];

  function def(key) {
    return BY_KEY[key] || null;
  }

  /**
   * 抽 3 个不重复词条。seed 相同结果相同；
   * 第 1 关不出词条（留给新手引导），从第 2 关开始。
   */
  function offer(levelId, seed) {
    if (!levelId || levelId < 2) return [];
    var rng = new RNG((seed === undefined ? 1 : seed) * 31 + levelId * 7);
    var pool = BOONS.slice();
    var out = [];
    var n = Math.min(3, pool.length);
    for (var i = 0; i < n; i++) {
      var idx = Math.floor(rng.next() * pool.length);
      if (idx >= pool.length) idx = pool.length - 1;
      out.push(pool[idx]);
      pool.splice(idx, 1);
    }
    return out;
  }

  /** 把词条 mods 归一成一组乘区，战斗层只读这个对象。 */
  function normalize(boon) {
    var base = {
      name: '',
      key: '',
      atk: 0,
      hp: 0,
      speed: 0,
      range: 0,
      inkRate: 0,
      supplyRate: 0,
      fortDmg: 0,
      baseHp: 0,
      skillCdMul: 1,
      skillCost: 0,
      mergeAtk: 0
    };
    if (!boon) return base;
    var d = typeof boon === 'string' ? def(boon) : boon;
    if (!d) return base;
    base.name = d.name;
    base.key = d.key;
    var mods = d.mods || {};
    for (var k in mods) {
      if (!Object.prototype.hasOwnProperty.call(mods, k)) continue;
      if (k === 'skillCdMul') base.skillCdMul *= mods[k];
      else if (typeof base[k] === 'number') base[k] = mods[k];
    }
    return base;
  }

  return {
    BOONS: BOONS,
    def: def,
    offer: offer,
    normalize: normalize
  };
}));

/**
 * 局内奇遇词条（肉鸽三选一）。
 *
 * 每条都必须落到可模拟的数值：弹道 / 射速 / 爆炸 / 护盾 / 灼烧 / 对 Boss 增伤。
 * Battle 只保存 `perks[id] = 层数`，具体加成由 stats() 汇总，方便单测与模拟器验证。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.InkLanes = root.InkLanes || {};
    root.InkLanes.Perks = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var LIST = [
    {
      id: 'liannu', glyph: '弩', name: '连弩', max: 2,
      desc: '弹道 +1，射速 +8%（可叠 2 层）'
    },
    {
      id: 'mobao', glyph: '爆', name: '墨爆', max: 2,
      desc: '击杀时对 58 范围内敌人造成其 45% 最大生命（可叠 2 层）'
    },
    {
      id: 'huichun', glyph: '春', name: '回春', max: 2,
      desc: '每 12 秒获得 2.5 秒护盾（叠层延长护盾）'
    },
    {
      id: 'pozhen', glyph: '阵', name: '破阵', max: 2,
      desc: '对 Boss 伤害 +25%，穿透 +1（可叠 2 层）'
    },
    {
      id: 'jifeng', glyph: '风', name: '疾风', max: 1,
      desc: '移动速度 +25%，射速 +8%'
    },
    {
      id: 'jinzhong', glyph: '钟', name: '金钟', max: 1,
      desc: 'Boss 死亡后获得 5 秒护盾'
    },
    {
      id: 'zhuomo', glyph: '灼', name: '灼墨', max: 2,
      desc: '命中附加 3 秒灼烧，每秒 2 伤害（可叠 2 层）'
    }
  ];

  var BY_ID = {};
  LIST.forEach(function (p) { BY_ID[p.id] = p; });

  function blank() {
    return {
      bullets: 0, intervalMul: 1, crit: 0, pierce: 0,
      bossMul: 1, moveMul: 1, explodePct: 0, explodeRadius: 58,
      burnDps: 0, burnDur: 3, healPeriod: 0, healShield: 0,
      bossShield: 0, damage: 0
    };
  }

  function stats(perks) {
    perks = perks || {};
    var s = blank();
    var lian = perks.liannu || 0;
    var ji = perks.jifeng || 0;
    s.bullets = lian;
    s.intervalMul = Math.pow(0.92, lian + ji);
    s.pierce = (perks.pozhen || 0);
    s.bossMul = 1 + 0.25 * (perks.pozhen || 0);
    s.moveMul = 1 + 0.25 * ji;
    s.explodePct = 0.45 * (perks.mobao || 0);
    s.burnDps = 2 * (perks.zhuomo || 0);
    s.burnDur = 3;
    s.healPeriod = (perks.huichun || 0) > 0 ? 12 : 0;
    s.healShield = 2.5 * (perks.huichun || 0);
    s.bossShield = (perks.jinzhong || 0) > 0 ? 5 : 0;
    return s;
  }

  /** 随机抽 3 个未满层词条（用战斗自己的种子 RNG，保证可复现） */
  function roll(battle) {
    var available = [];
    for (var i = 0; i < LIST.length; i++) {
      var p = LIST[i];
      if ((battle.perks[p.id] || 0) < p.max) available.push(p);
    }
    for (var j = available.length - 1; j > 0; j--) {
      var k = Math.floor(battle.rng() * (j + 1));
      var tmp = available[j]; available[j] = available[k]; available[k] = tmp;
    }
    if (available.length <= 3) return available.slice();
    return available.slice(0, 3);
  }

  /** 应用词条；返回是否成功 */
  function apply(battle, id) {
    var spec = BY_ID[id];
    if (!spec) return false;
    var n = battle.perks[id] || 0;
    if (n >= spec.max) return false;
    battle.perks[id] = n + 1;
    battle.perkStats = stats(battle.perks);
    battle.perkLog.push({ id: id, at: battle.time, count: n + 1 });
    if (battle.perkLog.length > 30) battle.perkLog.shift();
    return true;
  }

  function describe(id) {
    return BY_ID[id] || null;
  }

  function list() { return LIST.slice(); }

  return {
    LIST: LIST, byId: BY_ID, blank: blank, stats: stats, roll: roll,
    apply: apply, describe: describe, list: list
  };
}));

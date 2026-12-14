/**
 * 长坂护幼 · 全量数值与波次配置
 * 纯数据模块，不依赖 DOM / tt，可在 Node 中直接 require。
 */
(function (root, factory) {
  'use strict';
  var mod = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  root.CBH = root.CBH || {};
  root.CBH.Config = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var LOGICAL = { width: 720, height: 1280 };

  // 战场可活动区域（顶部 HUD、底部操作区之外）
  var ARENA = { left: 42, top: 144, right: 678, bottom: 1150 };

  var COLORS = {
    ink: '#241c17',
    inkSoft: '#4a3a2d',
    paper: '#f2e6cd',
    paperDeep: '#e3d0aa',
    paperShade: '#cbb185',
    red: '#a3342a',
    redDeep: '#7d2119',
    gold: '#c6973f',
    goldLight: '#e8c878',
    blue: '#3d6484',
    blueDeep: '#27465f',
    white: '#f8f1de',
    jade: '#5f8068',
    hp: '#b6402f',
    hpBack: '#3a2620'
  };

  var PLAYER = {
    maxHp: 120,
    speed: 218,
    radius: 18,
    hitInvuln: 0.5,
    attack: {
      interval: 0.4,
      range: 108,
      arc: 2.25,          // 弧度，约 129°
      damage: 15,
      knockback: 90
    },
    dash: {
      cooldown: 6.5,
      duration: 0.2,
      speed: 1150,
      damage: 32,
      hitRadius: 46,
      invuln: 0.55
    },
    shield: {
      cooldown: 11,
      amount: 45,
      duration: 5
    }
  };

  var ADOU = {
    maxHearts: 5,
    radius: 13,
    followDist: 46,
    followLerp: 6.5,
    hitInvuln: 1.5,
    regenInterval: 45
  };

  var ENEMIES = {
    spear: {
      key: 'spear',
      name: '曹枪兵',
      glyph: '枪',
      hp: 34,
      speed: 78,
      radius: 16,
      score: 2,
      color: '#8d3a2f',
      contactPlayer: 7,
      contactAdou: 1,
      contactCd: 0.95
    },
    archer: {
      key: 'archer',
      name: '曹弓手',
      glyph: '弓',
      hp: 24,
      speed: 56,
      radius: 14,
      score: 3,
      color: '#9b6a35',
      keepRange: 268,
      aimTime: 0.48,
      shootCd: 3.2,
      arrow: { speed: 285, damage: 8, life: 3.0 }
    },
    shield: {
      key: 'shield',
      name: '盾卫',
      glyph: '盾',
      hp: 105,
      speed: 36,
      radius: 24,
      score: 8,
      color: '#5d4a3a',
      armor: 0.35,
      contactPlayer: 9,
      contactAdou: 1,
      contactCd: 1.1,
      slam: { range: 82, windup: 0.85, radius: 96, damage: 16, cooldown: 2.4 }
    },
    boss: {
      key: 'boss',
      name: '曹军都督',
      glyph: '督',
      hp: 720,
      speed: 44,
      radius: 40,
      score: 120,
      color: '#5a1f1b',
      contactPlayer: 16,
      contactAdou: 1,
      contactCd: 1.25,
      patternCd: 3.4,
      sweep: { windup: 0.9, radius: 168, damage: 22, adouRadius: 100 },
      volley: { count: 10, speed: 225, damage: 7, life: 2.4 },
      charge: { speed: 500, duration: 0.6, damage: 22, radius: 58 }
    }
  };

  // 六个波次：压力曲线刻意做“起伏”而非线性递增
  var WAVES = [
    {
      index: 1,
      name: '哨骑试探',
      tip: '拖动移动，赵云会自动挥枪',
      timeline: [
        { t: 0.5, type: 'spear', count: 3, gap: 0.7 },
        { t: 6.0, type: 'spear', count: 2, gap: 1.1 },
        { t: 11.0, type: 'spear', count: 3, gap: 0.8 }
      ]
    },
    {
      index: 2,
      name: '弓雨压阵',
      tip: '箭矢会优先射向阿斗，用身体挡住',
      timeline: [
        { t: 0.5, type: 'archer', count: 2, gap: 1.2 },
        { t: 3.0, type: 'spear', count: 3, gap: 0.7 },
        { t: 7.0, type: 'archer', count: 2, gap: 1.1 },
        { t: 8.0, type: 'spear', count: 2, gap: 0.9 },
        { t: 13.0, type: 'spear', count: 2, gap: 0.8 }
      ]
    },
    {
      index: 3,
      name: '重甲合击',
      tip: '盾卫蓄力时会有红圈，及时拉开',
      timeline: [
        { t: 0.5, type: 'spear', count: 3, gap: 0.6 },
        { t: 2.0, type: 'shield', count: 1 },
        { t: 5.0, type: 'archer', count: 2, gap: 1.0 },
        { t: 7.0, type: 'spear', count: 5, gap: 0.55 },
        { t: 9.0, type: 'shield', count: 1 },
        { t: 12.0, type: 'archer', count: 1, gap: 1.0 }
      ]
    },
    {
      index: 4,
      name: '断桥喘息',
      tip: '压力回落，拾取粮草恢复',
      bonusDrop: 'heal',
      timeline: [
        { t: 1.0, type: 'spear', count: 2, gap: 1.2 },
        { t: 5.0, type: 'archer', count: 2, gap: 1.5 },
        { t: 10.0, type: 'spear', count: 2, gap: 1.2 }
      ]
    },
    {
      index: 5,
      name: '四门合围',
      tip: '四面来敌，护住阿斗',
      timeline: [
        { t: 0.5, type: 'spear', count: 4, gap: 0.6 },
        { t: 3.0, type: 'archer', count: 3, gap: 1.0 },
        { t: 5.0, type: 'shield', count: 2, gap: 1.0 },
        { t: 8.0, type: 'spear', count: 4, gap: 0.6 },
        { t: 10.0, type: 'archer', count: 1, gap: 1.0 },
        { t: 12.0, type: 'shield', count: 2, gap: 1.0 }
      ]
    },
    {
      index: 6,
      name: '都督亲征',
      boss: true,
      tip: '击败曹军都督，护阿斗突围',
      timeline: [
        { t: 1.0, type: 'boss', count: 1 },
        { t: 8.0, type: 'spear', count: 4, gap: 0.7 },
        { t: 12.0, type: 'archer', count: 3, gap: 0.9 },
        { t: 20.0, type: 'spear', count: 4, gap: 0.6 }
      ]
    }
  ];

  // 局内三选一：三条成长方向，每类至少一张
  var UPGRADES = [
    {
      id: 'dragon', cat: 'attack', name: '龙胆', glyph: '胆',
      desc: '长枪攻击力 +22%',
      apply: function (s) { s.damageMul *= 1.22; }
    },
    {
      id: 'swift', cat: 'attack', name: '疾风', glyph: '疾',
      desc: '自动攻击速度 +18%',
      apply: function (s) { s.attackSpeedMul *= 1.18; }
    },
    {
      id: 'reach', cat: 'attack', name: '穿云', glyph: '穿',
      desc: '枪围 +18%，横扫角度更宽',
      apply: function (s) { s.rangeMul *= 1.18; s.arcBonus += 0.22; }
    },
    {
      id: 'crit', cat: 'attack', name: '破军', glyph: '破',
      desc: '暴击率 +15%，暴击伤害 x2',
      apply: function (s) { s.critChance = Math.min(0.75, s.critChance + 0.15); s.critMul = 2; }
    },
    {
      id: 'armor', cat: 'defense', name: '铁甲', glyph: '甲',
      desc: '生命上限 +28，并立刻回复 28',
      apply: function (s, core) {
        s.maxHp += 28;
        core.player.hp = Math.min(s.maxHp, core.player.hp + 28);
      }
    },
    {
      id: 'regen', cat: 'defense', name: '回春', glyph: '春',
      desc: '每秒回复 1.2 点生命',
      apply: function (s) { s.regen += 1.2; }
    },
    {
      id: 'step', cat: 'defense', name: '疾步', glyph: '步',
      desc: '移动速度 +12%，突刺冷却 -12%',
      apply: function (s) { s.moveMul *= 1.12; s.dashCdMul *= 0.88; }
    },
    {
      id: 'swaddle', cat: 'escort', name: '襁褓', glyph: '襁',
      desc: '阿斗生命上限 +1，并回复 1 命',
      apply: function (s, core) {
        s.adouMax += 1;
        core.adou.max = s.adouMax;
        core.adou.hearts = Math.min(core.adou.max, core.adou.hearts + 1);
      }
    },
    {
      id: 'mirror', cat: 'escort', name: '护心镜', glyph: '镜',
      desc: '护盾量 +25，护盾冷却 -15%',
      apply: function (s) { s.shieldAmount += 25; s.shieldCdMul *= 0.85; }
    },
    {
      id: 'awe', cat: 'escort', name: '威震', glyph: '威',
      desc: '阿斗周围敌人减速 25%',
      apply: function (s) { s.slowAura = Math.max(s.slowAura, 0.25); }
    }
  ];

  var UPGRADE_CATS = ['attack', 'defense', 'escort'];

  var SPAWN_WARN = 0.75;

  var AUDIO = {
    volume: 0.55,
    sampleRate: 22050
  };

  function baseStats() {
    return {
      damageMul: 1,
      attackSpeedMul: 1,
      rangeMul: 1,
      arcBonus: 0,
      critChance: 0.05,
      critMul: 1.8,
      maxHp: PLAYER.maxHp,
      regen: 0,
      moveMul: 1,
      dashCdMul: 1,
      shieldAmount: 0,
      shieldCdMul: 1,
      adouMax: ADOU.maxHearts,
      slowAura: 0
    };
  }

  function expandWave(wave) {
    var list = [];
    wave.timeline.forEach(function (group) {
      var gap = group.gap || 0.8;
      for (var i = 0; i < group.count; i++) {
        list.push({ t: group.t + i * gap, type: group.type });
      }
    });
    list.sort(function (a, b) { return a.t - b.t; });
    return list;
  }

  /** 波次压力估值：用于测试“心流起伏”，不是战斗数值本身 */
  function wavePressure(index) {
    var wave = WAVES[index - 1];
    if (!wave) return 0;
    var weights = { spear: 51, archer: 43, shield: 270, boss: 2250 };
    var total = 0;
    wave.timeline.forEach(function (g) {
      total += (weights[g.type] || 0) * g.count;
    });
    return total;
  }

  return {
    LOGICAL: LOGICAL,
    ARENA: ARENA,
    COLORS: COLORS,
    PLAYER: PLAYER,
    ADOU: ADOU,
    ENEMIES: ENEMIES,
    WAVES: WAVES,
    UPGRADES: UPGRADES,
    UPGRADE_CATS: UPGRADE_CATS,
    SPAWN_WARN: SPAWN_WARN,
    AUDIO: AUDIO,
    baseStats: baseStats,
    expandWave: expandWave,
    wavePressure: wavePressure
  };
});

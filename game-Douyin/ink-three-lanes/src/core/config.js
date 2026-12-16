/**
 * 数值配置：波次曲线、怪物、道具、增益、广告位。
 * 所有数值集中在这里，便于用 tools/simulate.js 回归平衡。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.InkLanes = root.InkLanes || {};
    root.InkLanes.Config = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var BATTLE = {
    baseDamage: 5,
    baseInterval: 0.30,
    fireIntervalMin: 0.10,
    baseBullets: 1,
    maxBullets: 5,
    bulletOffset: 12,
    bulletSpeed: 980,
    critBase: 0.05,
    critMult: 2.2,
    critMax: 0.65,
    pierceMax: 4,
    heroFollow: 30,
    heroMaxSpeed: 1600,
    dragMaxSpeed: 3200,
    waveDuration: 20,
    levelWaveDuration: 16,
    adDoubleSeconds: 60,
    vanguardY: 260,
    vanguardDelay: 0.9,
    bossEvery: 5,
    reviveShield: 4,
    runTimeCap: 1800
  };

  var WAVE = {
    hpBase: 14,
    hpGrowth: 1.50,
    spawnBase: 1.30,
    spawnDecay: 0.90,
    spawnMin: 0.36,
    speedBase: 34,
    speedPerWave: 1.5,
    speedMax: 52,
    bossHpBase: 260,
    bossHpGrowth: 1.55,
    bossSpeed: 13,
    bossSpawnDelay: 0.4
  };

  /** 三类小怪：兵（均衡）/ 妖（快而脆）/ 鬼（慢而厚） */
  var MONSTER_TYPES = [
    {
      id: 'bing', glyph: '兵', name: '墨兵',
      hpMul: 1, speedMul: 1,
      weight: function (wave) { return wave < 3 ? 76 : (wave < 5 ? 58 : 46); }
    },
    {
      id: 'yao', glyph: '妖', name: '墨妖',
      hpMul: 0.78, speedMul: 1.32,
      weight: function (wave) { return wave < 3 ? 24 : 28; }
    },
    {
      id: 'gui', glyph: '鬼', name: '墨鬼',
      hpMul: 1.5, speedMul: 0.76,
      weight: function (wave) { return wave < 3 ? 0 : (wave < 5 ? 14 : 24); }
    },
    {
      id: 'elite', glyph: '煞', name: '墨煞', elite: true,
      hpMul: 3.0, speedMul: 0.82,
      weight: function (wave) { return wave < 4 ? 0 : (wave < 6 ? 8 : 14); }
    },
    {
      id: 'brute', glyph: '魃', name: '墨魃', elite: true, big: true,
      hpMul: 8.5, speedMul: 0.62,
      weight: function (wave) { return wave < 8 ? 0 : (wave < 11 ? 4 : 9); }
    }
  ];

  /**
   * 道具队列：同侧按纵深排 3 个可见位（0 = 最下 = 唯一可击中），
   * 更远的只是「未来道具」，打掉队首后整列下移补位。
   */
  var PROP = {
    firstDelay: 1.6,
    spawnEvery: 4.2,
    spawnEveryMin: 3.4,
    spawnDecayPerWave: 0.06,
    life: 7.0,
    hpBase: 5,
    hpPerWave: 1.5,
    hpMax: 30,
    hitDamage: 1,
    queueDepth: 3,
    queueMax: 5,
    slotGap: 62,
    frontY: 540,
    slideSpeed: 640,
    // 破损分档：hp/maxHp 跌破 0.66 → 一档，跌破 0.33 → 二档
    wearTiers: [0.66, 0.33]
  };

  /**
   * 左侧「广度与控场」：弹道 / 射速 / 减速
   * 右侧「深度与爆发」：倍击 / 暴击 / 穿透
   */
  var BUFFS = {
    fen: { side: 'left', glyph: '分', name: '裂帛', desc: '弹道 +1', color: '#8f2f26', max: 4 },
    ji: { side: 'left', glyph: '疾', name: '疾风', desc: '射速 +14%', color: '#2f6f5e', max: 8 },
    han: { side: 'left', glyph: '寒', name: '寒墨', desc: '命中减速 18%', color: '#2f5f8f', max: 3 },
    bei: { side: 'right', glyph: '倍', name: '倍击', desc: '8 秒伤害 ×2', color: '#a86b1f', max: 3 },
    bao: { side: 'right', glyph: '暴', name: '暴击', desc: '暴击率 +8%', color: '#9c3226', max: 8 },
    po: { side: 'right', glyph: '破', name: '破甲', desc: '穿透 +1', color: '#4a4a52', max: 4 }
  };

  var BUFF_ORDER = ['fen', 'ji', 'han', 'bei', 'bao', 'po'];

  var ADS = {
    // 占位广告位：未配置真实 adUnitId 时走 Mock，并在界面上明确标注
    adUnitId: 'adunit-placeholder',
    adUnits: {
      revive: 'adunit-placeholder-revive',
      double: 'adunit-placeholder-double'
    },
    placements: {
      revive: { label: '复活', reward: '清场 + 4 秒护盾' },
      double: { label: '开局双倍火力', reward: '本局前 60 秒伤害 ×2' }
    },
    mockDelay: 1000,
    rewardText: '看广告复活（每局 1 次）'
  };

  /** 第 wave 波小怪 HP（单调递增） */
  function waveHp(wave) {
    return WAVE.hpBase * Math.pow(WAVE.hpGrowth, Math.max(0, wave - 1));
  }

  /** 第 wave 波出怪间隔（单调递减，有下限） */
  function waveInterval(wave) {
    return Math.max(WAVE.spawnMin, WAVE.spawnBase * Math.pow(WAVE.spawnDecay, Math.max(0, wave - 1)));
  }

  /** 第 wave 波小怪基础速度（单调递增，有上限） */
  function waveSpeed(wave) {
    return Math.min(WAVE.speedMax, WAVE.speedBase + WAVE.speedPerWave * Math.max(0, wave - 1));
  }

  /** 第 index 只 Boss 的 HP */
  function bossHp(index) {
    return WAVE.bossHpBase * Math.pow(WAVE.bossHpGrowth, Math.max(0, index - 1));
  }

  /** 道具 HP 曲线 */
  function propHp(wave) {
    return Math.min(PROP.hpMax, PROP.hpBase + PROP.hpPerWave * Math.max(0, wave - 1));
  }

  /** 道具刷新间隔曲线 */
  function propInterval(wave) {
    return Math.max(PROP.spawnEveryMin, PROP.spawnEvery - PROP.spawnDecayPerWave * Math.max(0, wave - 1));
  }

  /**
   * 第 wave 波的「压力指标」：每秒推进到防线的等效血量。
   * 仅用于测试/调试展示，不是模拟的一部分。
   */
  function pressure(wave) {
    return waveHp(wave) / waveInterval(wave);
  }

  return {
    BATTLE: BATTLE,
    WAVE: WAVE,
    MONSTER_TYPES: MONSTER_TYPES,
    PROP: PROP,
    BUFFS: BUFFS,
    BUFF_ORDER: BUFF_ORDER,
    ADS: ADS,
    waveHp: waveHp,
    waveInterval: waveInterval,
    waveSpeed: waveSpeed,
    bossHp: bossHp,
    propHp: propHp,
    propInterval: propInterval,
    pressure: pressure
  };
}));

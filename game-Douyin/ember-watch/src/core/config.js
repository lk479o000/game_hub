/**
 * 篝火守夜人 · 数值与规则配置
 * 纯数据 + 纯函数，不依赖 canvas / 抖音 API，可在 Node 中直接 require。
 *
 * 本轮核心循环：守夜人在棋盘内圈巡逻 → 踏上符印格 +1 充能 → 充满后符印才攻击/生效。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.EmberWatch = root.EmberWatch || {};
    root.EmberWatch.Config = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var VERSION = '2.0.0';

  // 逻辑分辨率（竖屏 9:16 附近），渲染时等比缩放并居中
  var WIDTH = 480;
  var HEIGHT = 854;

  var GRID = 3;
  var CAMPFIRE_INDEX = 4;
  var MAX_LEVEL = 5;
  var BASE_HP = 100;

  var PREP_FIRST = 6;      // 第一波前的准备时间（秒）
  var PREP_TIME = 4;       // 波次之间的准备时间
  var SPAWN_INTERVAL = 0.9;

  var HORN_COOLDOWN = 20;  // 守夜号角冷却
  var HORN_SLOW_TIME = 3.5;
  var HORN_SLOW_FACTOR = 0.42;

  // 结界（棋盘外方环）半径：棋盘缩小后怪物的进场路径明显变长
  var LEAK_RADIUS = 1.75;
  // 森林边缘的出生椭圆（只在上半圈出场，路径从森林一路走到结界）
  var SPAWN_RX = 3.05;
  var SPAWN_RY = 4.9;
  var SPAWN_ANGLE_FROM = -Math.PI + 0.7;
  var SPAWN_ANGLE_TO = -0.7;

  // 击退：命中时沿远离篝火方向推开的距离（世界单位），再乘怪物抗性
  var KNOCKBACK = { spear: 0.5, bow: 0.2, flame: 0.1, ember: 0, frost: 0 };

  // 贴着篝火的怪物会被火焰反灼，避免远程怪站在塔的射程外永久僵持
  var CAMPFIRE_BURN_DAMAGE = 1;
  var CAMPFIRE_BURN_INTERVAL = 0.7;

  /**
   * 守夜符池（数据驱动）：新增符印只要在这里补一条定义，即可在关卡池里引用。
   * need   = 充满需要被守夜人踩几次
   * kind   = pierce（穿刺）/ volley（连射）/ aoe（范围）/ heal（治疗）/ haste（加速）/ frost（减速）
   */
  var SIGILS = {
    spear: {
      id: 'spear', name: '守夜矛', tag: '贯穿穿刺', kind: 'pierce', need: 2,
      damage: 48, growth: 1.6, range: 3.4, projectileSpeed: 9.5, pierce: 2,
      color: '#6fa8cf', dark: '#24455e', accent: '#d7efff',
      effect: '向最近的敌人掷出长矛，贯穿路径上最多 2 个目标',
      chargeTip: '守夜人踩过符印 2 次后掷矛'
    },
    bow: {
      id: 'bow', name: '月牙弓', tag: '高速连射', kind: 'volley', need: 2,
      damage: 16, growth: 1.55, range: 3.9, projectileSpeed: 11, shots: 3,
      color: '#d9b25f', dark: '#63491a', accent: '#fff1c4',
      effect: '连射 3 支月牙箭，优先瞄准不同的敌人',
      chargeTip: '守夜人踩过符印 2 次后连射'
    },
    flame: {
      id: 'flame', name: '不灭火种', tag: '范围灼烧', kind: 'aoe', need: 3,
      damage: 54, growth: 1.6, radius: 3,
      color: '#e07a3f', dark: '#6d2a12', accent: '#ffdca4',
      effect: '以篝火为中心爆开火环，灼烧范围内的所有敌人',
      chargeTip: '守夜人踩过符印 3 次后爆开火环'
    },
    herb: {
      id: 'herb', name: '月光草', tag: '修补篝火', kind: 'heal', need: 3,
      heal: 20, growth: 1.5,
      color: '#6fbf7a', dark: '#225c31', accent: '#d9ffdc',
      effect: '向篝火注入月光，恢复篝火耐久',
      chargeTip: '守夜人踩过符印 3 次后治疗篝火'
    },
    haste: {
      id: 'haste', name: '疾行铃', tag: '加速守夜人', kind: 'haste', need: 4,
      buffTime: 4.5, buffScale: 1.65,
      color: '#7fc6c4', dark: '#1f4a4c', accent: '#d6fffb',
      effect: '摇响铃铛，守夜人一段时间内移速提升，踩格更快',
      chargeTip: '守夜人踩过符印 4 次后摇铃加速'
    },
    frost: {
      id: 'frost', name: '霜纹符', tag: '冻结减速', kind: 'frost', need: 3,
      radius: 4.2, slowFactor: 0.4, slowTime: 3.6, damage: 20, growth: 1.55,
      color: '#7f9fe0', dark: '#243a63', accent: '#dce8ff',
      effect: '冻结结界外围，范围内的敌人短时间减速',
      chargeTip: '守夜人踩过符印 3 次后冻结外围'
    }
  };

  var SIGIL_ORDER = ['spear', 'bow', 'flame', 'herb', 'haste', 'frost'];

  /**
   * 怪物分三档：normal（普通）/ elite（精英）/ boss（首领）。
   * attackInterval = 抵达结界后每隔多少秒冲撞一次篝火。
   * standoff = 在结界外多远停下（远程怪可以站得稍远）。
   * knockResist = 击退抗性 0..1。
   */
  var TIERS = {
    normal: { id: 'normal', name: '普通', aura: 0, barWidth: 1, color: '#a8c47a' },
    elite: { id: 'elite', name: '精英', aura: 1, barWidth: 1.18, color: '#e0a94f' },
    boss: { id: 'boss', name: '首领', aura: 2, barWidth: 1.4, color: '#d4573f' }
  };

  var ENEMIES = {
    mite: {
      id: 'mite', name: '苔团', tier: 'normal',
      hp: 30, speed: 0.62, damage: 5, attackInterval: 1.9,
      radius: 0.16, reward: 2, standoff: 0, knockResist: 0,
      color: '#b7d47a'
    },
    runner: {
      id: 'runner', name: '迅狸', tier: 'normal',
      hp: 22, speed: 1.05, damage: 4, attackInterval: 1.25,
      radius: 0.13, reward: 2, standoff: 0, knockResist: 0.1,
      color: '#e3a05c'
    },
    spore: {
      id: 'spore', name: '孢子蛾', tier: 'normal',
      hp: 26, speed: 0.74, damage: 5, attackInterval: 2.1,
      radius: 0.15, reward: 3, standoff: 0.12, knockResist: 0.05,
      color: '#cfa8e0'
    },
    brute: {
      id: 'brute', name: '石背獾', tier: 'elite',
      hp: 150, speed: 0.42, damage: 10, attackInterval: 1.7,
      radius: 0.21, reward: 6, standoff: 0, knockResist: 0.5,
      color: '#c9c0a8'
    },
    shaman: {
      id: 'shaman', name: '枯枝巫', tier: 'elite',
      hp: 116, speed: 0.54, damage: 8, attackInterval: 2.2,
      radius: 0.19, reward: 7, standoff: 0.2, knockResist: 0.38,
      color: '#9b7fd4'
    },
    treant: {
      id: 'treant', name: '古树守卫', tier: 'boss',
      hp: 520, speed: 0.3, damage: 20, attackInterval: 2,
      radius: 0.3, reward: 24, standoff: 0.05, knockResist: 0.8,
      color: '#7fae5b'
    }
  };

  var ENEMY_ORDER = ['mite', 'runner', 'spore', 'brute', 'shaman', 'treant'];

  var HP_SCALE_PER_WAVE = 0.3;
  var SPEED_SCALE_PER_WAVE = 0.045;

  /**
   * 关卡序列：难度按心流曲线排布（升压 → 小回落 → 高峰），不是线性堆怪。
   * pool = 本关允许出现的符印种类；typeLimit = 同时存在的种类上限；
   * countLimit = 棋盘上符印数量上限；startCoins = 开局余烬币；
   * hpScale = 本关怪物血量系数；waves = 每波怪物构成。
   */
  var LEVELS = [
    {
      id: 'L1', name: '初火', subtitle: '第一夜的篝火',
      tip: '只有守夜矛可用：先学会踩格充能',
      pool: ['spear'], typeLimit: 1, countLimit: 2,
      startCoins: 10, hpScale: 0.95, flow: '教学',
      waves: [
        { mite: 4 },
        { mite: 5, runner: 1 },
        { mite: 4, runner: 3 }
      ]
    },
    {
      id: 'L2', name: '双焰', subtitle: '弓与矛的配合',
      tip: '两种符印可以同时上阵，注意种类上限',
      pool: ['spear', 'bow'], typeLimit: 2, countLimit: 3,
      startCoins: 14, hpScale: 1.15, flow: '升压',
      waves: [
        { mite: 5 },
        { mite: 4, runner: 3 },
        { mite: 4, runner: 2, spore: 2 },
        { mite: 3, runner: 2, spore: 2, brute: 1 }
      ]
    },
    {
      id: 'L3', name: '药烟', subtitle: '学会修补篝火',
      tip: '月光草充满后治疗篝火，别无脑叠输出',
      pool: ['spear', 'bow', 'herb'], typeLimit: 2, countLimit: 4,
      startCoins: 16, hpScale: 1.45, flow: '回落',
      waves: [
        { mite: 6, runner: 2 },
        { spore: 3, runner: 3, mite: 3 },
        { mite: 4, spore: 3 },
        { runner: 4, spore: 3, shaman: 1, brute: 1 }
      ]
    },
    {
      id: 'L4', name: '霜夜', subtitle: '控场与爆发',
      tip: '霜纹符能冻住一整片，火种负责收割',
      pool: ['spear', 'flame', 'frost', 'herb'], typeLimit: 3, countLimit: 4,
      startCoins: 18, hpScale: 1.85, flow: '峰值',
      waves: [
        { mite: 6, runner: 3 },
        { spore: 4, runner: 3, brute: 1 },
        { runner: 5, spore: 2 },
        { mite: 5, spore: 4, shaman: 2 },
        { brute: 2, shaman: 1, runner: 3, mite: 3 }
      ]
    },
    {
      id: 'L5', name: '疾行', subtitle: '加速连锁',
      tip: '疾行铃让守夜人跑得更快，全盘充能跟着加速',
      pool: ['spear', 'bow', 'flame', 'haste', 'frost'], typeLimit: 3, countLimit: 5,
      startCoins: 20, hpScale: 1.65, flow: '缓冲',
      waves: [
        { mite: 6, runner: 4 },
        { spore: 4, runner: 4, shaman: 1 },
        { runner: 6, mite: 4 },
        { brute: 3, shaman: 2, spore: 4 },
        { brute: 2, shaman: 2, runner: 3, mite: 4 }
      ]
    },
    {
      id: 'L6', name: '长夜', subtitle: '古树守卫',
      tip: '全部符印解锁：带上你最顺手的组合',
      pool: ['spear', 'bow', 'flame', 'herb', 'haste', 'frost'],
      typeLimit: 4, countLimit: 6,
      startCoins: 26, hpScale: 2.2, flow: '首领',
      waves: [
        { mite: 9, runner: 6 },
        { spore: 6, runner: 6, brute: 1 },
        { runner: 9, spore: 5 },
        { brute: 3, shaman: 2, spore: 5 },
        { brute: 2, shaman: 2, runner: 6, mite: 5 },
        { treant: 1, brute: 2, shaman: 2, runner: 5, spore: 4 }
      ]
    }
  ];

  /**
   * 守夜人巡逻：沿 3×3 棋盘内圈（8 个外格，顺时针）走动，
   * 只有「进入格子」事件会触发反应与符印充能。
   */
  var HERO = {
    path: [0, 1, 2, 5, 8, 7, 6, 3],
    speed: 4.0,         // 世界单位 / 秒（一圈约 2 秒，连续移动不停顿）
    reactionTime: 0.26, // 进入格子后的反应动作时长（只影响表现）
    stepEvery: 1.0,     // 每走多少世界单位触发一次脚步（约 0.25 秒）
    reactRange: 2.2,    // 与怪物的相邻判定距离（怪物在结界外也能被察觉）
    startIndex: 0
  };

  // 合成时充能按比例合并（见 Sigils.mergeCharge）
  var MERGE_CHARGE_RULE = 'proportional';

  function clamp(value, min, max) {
    return value < min ? min : (value > max ? max : value);
  }

  /** 合成后的单件属性（等级 1..MAX_LEVEL），渲染与战斗共用 */
  function sigilStats(type, level) {
    var def = SIGILS[type];
    if (!def) return null;
    var lv = clamp(Math.round(level || 1), 1, MAX_LEVEL);
    var mult = Math.pow(def.growth, lv - 1);
    var stats = {
      type: type,
      level: lv,
      kind: def.kind,
      need: def.need,
      range: def.range || 0,
      radius: def.radius || 0,
      damage: 0,
      heal: 0,
      shots: 1,
      pierce: def.pierce || 1,
      buffTime: def.buffTime || 0,
      buffScale: def.buffScale || 1,
      slowFactor: def.slowFactor || 1,
      slowTime: def.slowTime || 0
    };
    if (def.kind === 'pierce' || def.kind === 'volley') {
      stats.damage = Math.round(def.damage * mult);
      stats.shots = def.kind === 'volley' ? def.shots + Math.floor((lv - 1) / 2) : def.pierce;
    } else if (def.kind === 'aoe') {
      stats.damage = Math.round(def.damage * mult);
      stats.radius = def.radius + 0.12 * (lv - 1);
    } else if (def.kind === 'heal') {
      stats.heal = Math.round(def.heal * mult);
    } else if (def.kind === 'frost') {
      stats.damage = Math.round(def.damage * mult);
      stats.radius = def.radius + 0.15 * (lv - 1);
      stats.slowTime = def.slowTime + 0.2 * (lv - 1);
      stats.slowFactor = Math.max(0.18, def.slowFactor - 0.03 * (lv - 1));
    } else if (def.kind === 'haste') {
      stats.buffScale = def.buffScale + 0.06 * (lv - 1);
      stats.buffTime = def.buffTime + 0.35 * (lv - 1);
    }
    return stats;
  }

  function enemyStats(type, wave, hpScale) {
    var def = ENEMIES[type];
    if (!def) return null;
    var scale = hpScale === undefined ? 1 : hpScale;
    var hpScaleWave = 1 + HP_SCALE_PER_WAVE * ((wave || 1) - 1);
    var speedScale = 1 + SPEED_SCALE_PER_WAVE * ((wave || 1) - 1);
    return {
      type: type,
      name: def.name,
      tier: def.tier,
      hp: Math.max(1, Math.round(def.hp * hpScaleWave * scale)),
      speed: def.speed * speedScale,
      damage: def.damage,
      attackInterval: def.attackInterval,
      standoff: def.standoff,
      knockResist: def.knockResist,
      radius: def.radius,
      reward: def.reward,
      color: def.color
    };
  }

  /** 购买价格随购买次数缓慢上涨，避免无限铺满 */
  function buyCost(buyCount) {
    return Math.min(16, 6 + 2 * Math.floor((buyCount || 0) / 3));
  }

  function waveComp(levelIndex, wave) {
    var level = LEVELS[clamp(levelIndex || 0, 0, LEVELS.length - 1)];
    return level.waves[clamp(wave, 1, level.waves.length) - 1];
  }

  function waveSize(levelIndex, wave) {
    var comp = waveComp(levelIndex, wave);
    var total = 0;
    for (var key in comp) {
      if (Object.prototype.hasOwnProperty.call(comp, key)) total += comp[key];
    }
    return total;
  }

  /** 生成某一波的敌人出场顺序 */
  function buildWave(levelIndex, wave, rng) {
    var comp = waveComp(levelIndex, wave);
    var list = [];
    for (var type in comp) {
      if (!Object.prototype.hasOwnProperty.call(comp, type)) continue;
      for (var i = 0; i < comp[type]; i++) list.push(type);
    }
    for (var j = list.length - 1; j > 0; j--) {
      var k = rng.int(j + 1);
      var tmp = list[j];
      list[j] = list[k];
      list[k] = tmp;
    }
    return list;
  }

  var COLORS = {
    grassTop: '#4c6b2f',
    grassMid: '#38511f',
    grassBottom: '#223413',
    canopy: '#101d0d',
    canopyMid: '#1b2f15',
    canopyLight: '#2c4a20',
    wood: '#33251a',
    woodLight: '#6b4c2d',
    panel: '#261e16',
    panelLight: '#382d20',
    panelBorder: '#6c5330',
    gold: '#e8b955',
    goldBright: '#ffdc86',
    goldDark: '#8a6420',
    parchment: '#f4e3bd',
    ember: '#ffb04a',
    flame: '#ff7a2f',
    flameCore: '#ffe8a3',
    text: '#f6edd6',
    textDim: '#c2b18c',
    health: '#86d36d',
    healthDark: '#3f7a34',
    danger: '#e25a4c',
    dangerDark: '#7c241c',
    ink: '#1a140e',
    elite: '#e0a94f',
    boss: '#d4573f',
    charge: '#8fe3ff',
    chargeFull: '#ffe27a',
    frost: '#a8c8ff'
  };

  return {
    VERSION: VERSION,
    WIDTH: WIDTH,
    HEIGHT: HEIGHT,
    GRID: GRID,
    CAMPFIRE_INDEX: CAMPFIRE_INDEX,
    MAX_LEVEL: MAX_LEVEL,
    BASE_HP: BASE_HP,
    PREP_FIRST: PREP_FIRST,
    PREP_TIME: PREP_TIME,
    SPAWN_INTERVAL: SPAWN_INTERVAL,
    HORN_COOLDOWN: HORN_COOLDOWN,
    HORN_SLOW_TIME: HORN_SLOW_TIME,
    HORN_SLOW_FACTOR: HORN_SLOW_FACTOR,
    LEAK_RADIUS: LEAK_RADIUS,
    SPAWN_RX: SPAWN_RX,
    SPAWN_RY: SPAWN_RY,
    SPAWN_ANGLE_FROM: SPAWN_ANGLE_FROM,
    SPAWN_ANGLE_TO: SPAWN_ANGLE_TO,
    KNOCKBACK: KNOCKBACK,
    CAMPFIRE_BURN_DAMAGE: CAMPFIRE_BURN_DAMAGE,
    CAMPFIRE_BURN_INTERVAL: CAMPFIRE_BURN_INTERVAL,
    SIGILS: SIGILS,
    SIGIL_ORDER: SIGIL_ORDER,
    TIERS: TIERS,
    ENEMIES: ENEMIES,
    ENEMY_ORDER: ENEMY_ORDER,
    LEVELS: LEVELS,
    HERO: HERO,
    MERGE_CHARGE_RULE: MERGE_CHARGE_RULE,
    COLORS: COLORS,
    clamp: clamp,
    sigilStats: sigilStats,
    enemyStats: enemyStats,
    buyCost: buyCost,
    waveComp: waveComp,
    waveSize: waveSize,
    buildWave: buildWave
  };
}));

/**
 * 篝火守夜人 · 数值与规则配置
 * 纯数据 + 纯函数，不依赖 canvas / 抖音 API，可在 Node 中直接 require。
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

  var VERSION = '1.1.0';

  // 逻辑分辨率（竖屏 9:16 附近），渲染时等比缩放并居中
  var WIDTH = 480;
  var HEIGHT = 854;

  var GRID = 3;
  var CAMPFIRE_INDEX = 4;
  var MAX_LEVEL = 5;
  var TOTAL_WAVES = 6;
  var BASE_HP = 100;
  var START_COINS = 28;

  var PREP_FIRST = 7;      // 第一波前的准备时间（秒）
  var PREP_TIME = 4.5;     // 波次之间的准备时间
  var SPAWN_INTERVAL = 0.86;

  var HORN_COOLDOWN = 20;  // 守夜号角冷却
  var HORN_SLOW_TIME = 3.5;
  var HORN_SLOW_FACTOR = 0.42;

  var LEAK_RADIUS = 1.75;  // 敌人抵达结界（棋盘外圈方环）的距离
  var SPAWN_RX = 2.6;
  var SPAWN_RY = 3.85;

  // 击退：命中时沿远离篝火方向推开的距离（世界单位），再乘怪物抗性
  var KNOCKBACK = { spear: 0.52, bow: 0.24, flame: 0.12, ember: 0 };

  // 贴着篝火的怪物会被火焰反灼，避免远程怪站在塔的射程外永久僵持
  var CAMPFIRE_BURN_DAMAGE = 2;
  var CAMPFIRE_BURN_INTERVAL = 0.55;

  /**
   * 守夜符：棋盘上可合成的四类单位。
   * kind = projectile（弹道）/ aoe（范围）/ heal（治疗）
   */
  var ITEMS = {
    spear: {
      id: 'spear', name: '守夜矛', tag: '单体穿刺',
      kind: 'projectile', damage: 14, growth: 1.66, cooldown: 0.95,
      range: 2.55, projectileSpeed: 8.6, multiShot: false,
      color: '#6fa8cf', dark: '#24455e', accent: '#d7efff'
    },
    bow: {
      id: 'bow', name: '月牙弓', tag: '快速连射',
      kind: 'projectile', damage: 7, growth: 1.58, cooldown: 0.5,
      range: 2.75, projectileSpeed: 10.5, multiShot: true,
      color: '#d9b25f', dark: '#63491a', accent: '#fff1c4'
    },
    flame: {
      id: 'flame', name: '不灭火种', tag: '范围灼烧',
      kind: 'aoe', damage: 10, growth: 1.6, cooldown: 1.75,
      radius: 2.5,
      color: '#e07a3f', dark: '#6d2a12', accent: '#ffdca4'
    },
    herb: {
      id: 'herb', name: '月光草', tag: '修复篝火',
      kind: 'heal', heal: 5, growth: 1.55, cooldown: 3.2,
      color: '#6fbf7a', dark: '#225c31', accent: '#d9ffdc'
    }
  };

  var ITEM_ORDER = ['spear', 'bow', 'flame', 'herb'];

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
      hp: 32, speed: 0.55, damage: 4, attackInterval: 1.9,
      radius: 0.16, reward: 2, standoff: 0, knockResist: 0,
      color: '#b7d47a'
    },
    runner: {
      id: 'runner', name: '迅狸', tier: 'normal',
      hp: 22, speed: 0.95, damage: 3, attackInterval: 1.25,
      radius: 0.13, reward: 2, standoff: 0, knockResist: 0.1,
      color: '#e3a05c'
    },
    spore: {
      id: 'spore', name: '孢子蛾', tier: 'normal',
      hp: 26, speed: 0.68, damage: 4, attackInterval: 2.1,
      radius: 0.15, reward: 3, standoff: 0.12, knockResist: 0.05,
      color: '#cfa8e0'
    },
    brute: {
      id: 'brute', name: '石背獾', tier: 'elite',
      hp: 180, speed: 0.4, damage: 8, attackInterval: 1.7,
      radius: 0.21, reward: 6, standoff: 0, knockResist: 0.5,
      color: '#c9c0a8'
    },
    shaman: {
      id: 'shaman', name: '枯枝巫', tier: 'elite',
      hp: 140, speed: 0.5, damage: 6, attackInterval: 2.2,
      radius: 0.19, reward: 7, standoff: 0.2, knockResist: 0.38,
      color: '#9b7fd4'
    },
    treant: {
      id: 'treant', name: '古树守卫', tier: 'boss',
      hp: 900, speed: 0.28, damage: 15, attackInterval: 2.0,
      radius: 0.3, reward: 24, standoff: 0.05, knockResist: 0.8,
      color: '#7fae5b'
    }
  };

  var ENEMY_ORDER = ['mite', 'runner', 'spore', 'brute', 'shaman', 'treant'];

  // 每波敌人构成；波次内会被打乱顺序
  var WAVES = [
    { mite: 7 },
    { mite: 8, runner: 4 },
    { mite: 7, runner: 5, spore: 3 },
    { mite: 6, runner: 5, spore: 3, brute: 2 },
    { mite: 7, runner: 4, spore: 4, brute: 3, shaman: 2 },
    { mite: 8, runner: 6, spore: 4, brute: 3, shaman: 3, treant: 1 }
  ];

  var HP_SCALE_PER_WAVE = 0.34;
  var SPEED_SCALE_PER_WAVE = 0.045;

  /**
   * 守夜人巡逻：沿 3×3 棋盘外圈（8 个外格，顺时针）走动。
   * offset = 从格子中心向外偏移，让主角走在棋盘边缘而不是压住符印。
   */
  var HERO = {
    path: [0, 1, 2, 5, 8, 7, 6, 3],
    speed: 1.12,        // 世界单位 / 秒
    margin: 0.3,        // 巡逻线在结界外多远（避免和敌人重叠）
    pause: 0.34,        // 进入格子后的反应停顿（秒）
    stepEvery: 0.54,    // 每走多少世界单位触发一次脚步
    reactRange: 1.5,    // 与怪物的相邻判定距离
    startIndex: 0
  };

  function clamp(value, min, max) {
    return value < min ? min : (value > max ? max : value);
  }

  /** 合成后的单件属性（等级 1..MAX_LEVEL），渲染与战斗共用 */
  function itemStats(type, level) {
    var def = ITEMS[type];
    if (!def) return null;
    var lv = clamp(Math.round(level || 1), 1, MAX_LEVEL);
    var mult = Math.pow(def.growth, lv - 1);
    var stats = {
      type: type,
      level: lv,
      kind: def.kind,
      cooldown: def.cooldown,
      range: def.range || 0,
      radius: def.radius || 0,
      damage: 0,
      heal: 0,
      shots: 1
    };
    if (def.kind === 'projectile') {
      stats.damage = Math.round(def.damage * mult);
      stats.cooldown = def.cooldown * Math.pow(0.94, lv - 1);
      stats.projectileSpeed = def.projectileSpeed;
      if (def.multiShot) stats.shots = 1 + Math.floor((lv - 1) / 2);
    } else if (def.kind === 'aoe') {
      stats.damage = Math.round(def.damage * mult);
      stats.cooldown = def.cooldown * Math.pow(0.96, lv - 1);
      stats.radius = def.radius + 0.06 * (lv - 1);
    } else if (def.kind === 'heal') {
      stats.heal = Math.round(def.heal * mult);
      stats.cooldown = def.cooldown * Math.pow(0.95, lv - 1);
    }
    return stats;
  }

  function enemyStats(type, wave) {
    var def = ENEMIES[type];
    if (!def) return null;
    var hpScale = 1 + HP_SCALE_PER_WAVE * (wave - 1);
    var speedScale = 1 + SPEED_SCALE_PER_WAVE * (wave - 1);
    return {
      type: type,
      name: def.name,
      tier: def.tier,
      hp: Math.round(def.hp * hpScale),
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

  function waveSize(wave) {
    var comp = WAVES[clamp(wave, 1, TOTAL_WAVES) - 1];
    var total = 0;
    for (var key in comp) {
      if (Object.prototype.hasOwnProperty.call(comp, key)) total += comp[key];
    }
    return total;
  }

  /** 生成某一波的敌人出场顺序 */
  function buildWave(wave, rng) {
    var comp = WAVES[clamp(wave, 1, TOTAL_WAVES) - 1];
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
    boss: '#d4573f'
  };

  return {
    VERSION: VERSION,
    WIDTH: WIDTH,
    HEIGHT: HEIGHT,
    GRID: GRID,
    CAMPFIRE_INDEX: CAMPFIRE_INDEX,
    MAX_LEVEL: MAX_LEVEL,
    TOTAL_WAVES: TOTAL_WAVES,
    BASE_HP: BASE_HP,
    START_COINS: START_COINS,
    PREP_FIRST: PREP_FIRST,
    PREP_TIME: PREP_TIME,
    SPAWN_INTERVAL: SPAWN_INTERVAL,
    HORN_COOLDOWN: HORN_COOLDOWN,
    HORN_SLOW_TIME: HORN_SLOW_TIME,
    HORN_SLOW_FACTOR: HORN_SLOW_FACTOR,
    LEAK_RADIUS: LEAK_RADIUS,
    SPAWN_RX: SPAWN_RX,
    SPAWN_RY: SPAWN_RY,
    KNOCKBACK: KNOCKBACK,
    CAMPFIRE_BURN_DAMAGE: CAMPFIRE_BURN_DAMAGE,
    CAMPFIRE_BURN_INTERVAL: CAMPFIRE_BURN_INTERVAL,
    ITEMS: ITEMS,
    ITEM_ORDER: ITEM_ORDER,
    TIERS: TIERS,
    ENEMIES: ENEMIES,
    ENEMY_ORDER: ENEMY_ORDER,
    WAVES: WAVES,
    HERO: HERO,
    COLORS: COLORS,
    clamp: clamp,
    itemStats: itemStats,
    enemyStats: enemyStats,
    buyCost: buyCost,
    waveSize: waveSize,
    buildWave: buildWave
  };
}));

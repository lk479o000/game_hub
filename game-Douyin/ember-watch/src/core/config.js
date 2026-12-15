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

  var VERSION = '2.8.0';

  // 逻辑分辨率（竖屏 9:16 附近），渲染时等比缩放并居中
  var WIDTH = 480;
  var HEIGHT = 854;

  var GRID = 3;
  var CAMPFIRE_INDEX = 4;
  var MAX_LEVEL = 5;
  var BASE_HP = 100;

  /**
   * 全局放慢系数：只作用于战斗模拟（守夜人巡逻、怪物移动、弹道、攻击间隔）。
   * 准备倒计时与波间间隔用真实时间，玩家读秒不会被放慢。
   * 0.78 ≈ 原来的 78% 速度，接近「一格约 0.3 秒」的可读节奏。
   */
  var TIME_SCALE = 0.78;

  var PREP_FIRST = 30;     // 第一波前的准备倒计时（真实秒，仅此一次，商店可用）
  var INTERMISSION = 2.5;  // 之后波次之间的自动间隔（真实秒，无商店）
  var SPAWN_INTERVAL = 0.9;

  var HORN_COOLDOWN = 20;  // 守夜号角冷却
  var HORN_SLOW_TIME = 3.5;
  var HORN_SLOW_FACTOR = 0.42;

  // 结界（棋盘外方环）半径：棋盘缩小后怪物的进场路径明显变长
  var LEAK_RADIUS = 1.75;
  /**
   * 四面出怪：出生点在结界外的方形环上（上下左右四边各有一段树线），
   * SPAWN_CLEAR 是出生点到结界边的垂直距离（世界单位 = 格子），保证进场路径 ≥ 2 格。
   */
  var SPAWN_CLEAR = 2.1;
  var SPAWN_JITTER = 0.4;  // 树线参差：向外随机一点，避免一条直线
  var SPAWN_SIDES = ['top', 'right', 'bottom', 'left'];

  // 击退：命中时沿远离篝火方向推开的距离（世界单位），再乘怪物抗性
  var KNOCKBACK = { spear: 0.5, bow: 0.2, flame: 0.1, ember: 0, frost: 0 };

  // 贴着篝火的怪物会被火焰反灼，避免远程怪站在塔的射程外永久僵持
  var CAMPFIRE_BURN_DAMAGE = 1;
  var CAMPFIRE_BURN_INTERVAL = 0.7;

  /**
   * 首领腐化：首领在场时篝火受到的治疗减半。
   * 目的是让首领波比拼输出而不是「月光草+治疗拖时间」，避免无限续航僵持。
   */
  var BOSS_CORRUPT_HEAL = 0.5;

  /** 首领狂暴：在场超过 enrageAfter 秒后伤害与攻击频率提升（只用于终结续航僵持） */
  var BOSS_ENRAGE = { damageScale: 1.35, intervalScale: 0.92 };

  /**
   * 霜盾：霜纹符每次命中敌人会给篝火叠一层护盾，优先吸收冲撞伤害。
   * 这是「控制流」的独立生存线：不依赖全局减速，而是靠把霜纹打到更多目标上。
   * 每命中 1 个敌人 +perHit，符印每阶再 +perLevel，总上限 cap。
   */
  var WARD = { cap: 32, perHit: 3, perLevel: 2 };

  /**
   * 守夜符池（数据驱动）：新增符印只要在这里补一条定义，即可在关卡池里引用。
   * need   = 充满需要被守夜人踩几次
   * kind   = pierce（穿刺）/ volley（连射）/ aoe（范围）/ heal（治疗）/ haste（加速）/ frost（减速）
   */
  var SIGILS = {
    spear: {
      id: 'spear', name: '守夜矛', tag: '贯穿穿刺', kind: 'pierce', need: 2, price: 6,
      damage: 78, growth: 2.25, range: 3.4, projectileSpeed: 9.5, pierce: 2,
      color: '#6fa8cf', dark: '#24455e', accent: '#d7efff',
      effect: '向最近的敌人掷出长矛，贯穿路径上最多 2 个目标',
      chargeTip: '守夜人踩过符印 2 次后掷矛'
    },
    bow: {
      id: 'bow', name: '月牙弓', tag: '高速连射', kind: 'volley', need: 2, price: 7,
      damage: 18, growth: 2.25, range: 3.9, projectileSpeed: 11, shots: 3,
      color: '#d9b25f', dark: '#63491a', accent: '#fff1c4',
      effect: '连射 3 支月牙箭，优先瞄准不同的敌人',
      chargeTip: '守夜人踩过符印 2 次后连射'
    },
    flame: {
      id: 'flame', name: '不灭火种', tag: '范围灼烧', kind: 'aoe', need: 3, price: 9,
      damage: 72, growth: 2.25, radius: 3,
      color: '#e07a3f', dark: '#6d2a12', accent: '#ffdca4',
      effect: '以篝火为中心爆开火环，灼烧范围内的所有敌人',
      chargeTip: '守夜人踩过符印 3 次后爆开火环'
    },
    herb: {
      id: 'herb', name: '月光草', tag: '修补篝火', kind: 'heal', need: 3, price: 7,
      heal: 20, growth: 1.8,
      color: '#6fbf7a', dark: '#225c31', accent: '#d9ffdc',
      effect: '向篝火注入月光，恢复篝火耐久',
      chargeTip: '守夜人踩过符印 3 次后治疗篝火'
    },
    haste: {
      id: 'haste', name: '疾行铃', tag: '加速守夜人', kind: 'haste', need: 4, price: 8,
      buffTime: 3.6, buffScale: 1.3,
      color: '#7fc6c4', dark: '#1f4a4c', accent: '#d6fffb',
      effect: '摇响铃铛，守夜人一段时间内移速提升，踩格更快',
      chargeTip: '守夜人踩过符印 4 次后摇铃加速'
    },
    frost: {
      id: 'frost', name: '霜纹符', tag: '冻结减速', kind: 'frost', need: 3, price: 9,
      radius: 4.2, slowFactor: 0.35, slowTime: 4, damage: 60, growth: 2.25,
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
   * knockResist = 击退抗性 0..1；slowResist = 减速抗性（首领不会被霜纹符永久钉在森林里）。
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
      radius: 0.16, reward: 2, standoff: 0, knockResist: 0, slowResist: 0,
      color: '#b7d47a'
    },
    runner: {
      id: 'runner', name: '迅狸', tier: 'normal',
      hp: 22, speed: 1.05, damage: 4, attackInterval: 1.25,
      radius: 0.13, reward: 2, standoff: 0, knockResist: 0.1, slowResist: 0,
      color: '#e3a05c'
    },
    spore: {
      id: 'spore', name: '孢子蛾', tier: 'normal',
      hp: 26, speed: 0.74, damage: 5, attackInterval: 2.1,
      radius: 0.15, reward: 3, standoff: 0.12, knockResist: 0.05, slowResist: 0,
      color: '#cfa8e0'
    },
    /**
     * 蚀根虫（L5 兽潮新怪种）：慢、血薄、伤害低，但活着够久会结茧羽化成石背獾，
     * 而石背獾倒下又会裂成三只苔团——放着不管会滚成雪球。
     * 被霜纹冻住时结茧进度暂停（控制流是它的解法，纯堆输出不是）。
     */
    grub: {
      id: 'grub', name: '蚀根虫', tier: 'normal',
      hp: 420, speed: 0.55, damage: 7, attackInterval: 2.1,
      radius: 0.2, reward: 6, standoff: 0, knockResist: 0.35, slowResist: 0,
      wardPierce: true,
      color: '#c58f63'
    },
    brute: {
      id: 'brute', name: '石背獾', tier: 'elite',
      hp: 150, speed: 0.42, damage: 10, attackInterval: 1.7,
      radius: 0.21, reward: 6, standoff: 0, knockResist: 0.5, slowResist: 0.2,
      color: '#c9c0a8'
    },
    shaman: {
      id: 'shaman', name: '枯枝巫', tier: 'elite',
      hp: 116, speed: 0.54, damage: 8, attackInterval: 2.2,
      radius: 0.19, reward: 7, standoff: 0.2, knockResist: 0.38, slowResist: 0.15,
      color: '#9b7fd4'
    },
    treant: {
      id: 'treant', name: '古树守卫', tier: 'boss',
      hp: 640, speed: 0.3, damage: 20, attackInterval: 1.95,
      radius: 0.3, reward: 24, standoff: 0.05, knockResist: 0.8, slowResist: 0.7, enrageAfter: 40,
      color: '#7fae5b'
    }
  };

  var ENEMY_ORDER = ['mite', 'runner', 'spore', 'grub', 'brute', 'shaman', 'treant'];

  var HP_SCALE_PER_WAVE = 0.3;
  var SPEED_SCALE_PER_WAVE = 0.045;

  /**
   * 棋盘布局（数据驱动）：
   *   cols/rows  = 网格尺寸
   *   blocked    = 不可放置、不可通行的障碍格
   *   campfire   = 篝火格（世界原点，永远是棋盘中心）
   *   patrol     = 守夜人的环形巡逻路线（必须相邻、覆盖所有合法格）
   * 世界坐标以篝火格为原点，因此战斗与渲染不需要关心具体网格尺寸。
   */
  var LAYOUTS = [
    {
      id: 'full3', name: '全 3×3', shape: 'square', cols: 3, rows: 3,
      campfire: 4, blocked: [],
      patrol: [0, 1, 2, 5, 8, 7, 6, 3],
      note: '8 个合法格，守夜人沿外圈顺时针巡逻'
    },
    {
      id: 'cross', name: '十字阵', shape: 'cross', cols: 3, rows: 3,
      campfire: 4, blocked: [0, 2, 6, 8],
      patrol: [1, 4, 5, 4, 7, 4, 3, 4],
      note: '四角是石墙，只有十字四臂能放符印，守夜人绕篝火往返各臂'
    },
    {
      // 原来是 4×3（格子只有 38px，图标/充能条/热区都偏小）：
      // 改成 3×3 + 两处灌木障碍，格子回到 48px，四面出怪环也能完整留在安全区内。
      id: 'hedge', name: '林障 3×3', shape: 'rect', cols: 3, rows: 3,
      campfire: 4, blocked: [0, 8],
      patrol: [1, 2, 5, 4, 7, 6, 3, 4],
      note: '3×3 对角两处灌木，守夜人绕行；格子与全 3×3 同样大'
    }
  ];

  var layoutCache = {};

  /** 把原始布局补齐成可直接使用的对象（缓存，保证引用稳定） */
  function decorateLayout(raw) {
    if (layoutCache[raw.id]) return layoutCache[raw.id];
    var blockedMap = {};
    for (var b = 0; b < raw.blocked.length; b++) blockedMap[raw.blocked[b]] = true;
    var cells = [];
    var passable = [];
    var placeable = [];
    var size = raw.cols * raw.rows;
    var originCol = raw.campfire % raw.cols;
    var originRow = Math.floor(raw.campfire / raw.cols);
    var maxDist = 0;
    for (var i = 0; i < size; i++) {
      cells.push(i);
      if (blockedMap[i]) continue;
      passable.push(i);
      if (i === raw.campfire) continue;
      placeable.push(i);
      var col = i % raw.cols;
      var row = Math.floor(i / raw.cols);
      maxDist = Math.max(maxDist,
        Math.abs(col - originCol), Math.abs(row - originRow));
    }
    var layout = {
      id: raw.id,
      name: raw.name,
      shape: raw.shape,
      note: raw.note,
      cols: raw.cols,
      rows: raw.rows,
      size: size,
      campfire: raw.campfire,
      blocked: raw.blocked.slice(),
      blockedMap: blockedMap,
      cells: cells,
      passable: passable,
      placeable: placeable,
      patrol: raw.patrol.slice(),
      origin: { col: originCol, row: originRow },
      // 结界半径：棋盘最远格心 + 0.75，保证怪物绕在棋盘外侧
      leakRadius: maxDist + 0.75
    };
    // 大棋盘的结界更远，符印射程/范围按比例放大，保证不同布局的覆盖面一致
    layout.reachScale = +(layout.leakRadius / 1.75).toFixed(3);
    layoutCache[raw.id] = layout;
    return layout;
  }

  /** 兼容四种入参：布局对象本身 / 关卡对象 / 布局 id / 空值（默认第一套） */
  function layoutOf(source) {
    if (source && typeof source === 'object' && source.cols && source.patrol) {
      return source;
    }
    var id = source;
    if (source && typeof source === 'object') id = source.layout;
    for (var i = 0; i < LAYOUTS.length; i++) {
      if (LAYOUTS[i].id === id) return decorateLayout(LAYOUTS[i]);
    }
    return decorateLayout(LAYOUTS[0]);
  }

  /** 出生方环的半边长（世界单位）：结界半径 + 进场距离 */
  function spawnHalf(layout) {
    return layoutOf(layout).leakRadius + SPAWN_CLEAR;
  }

  /**
   * 四面出怪：在结界外的方形树线上取一个出生点。
   * side = 0 上 / 1 右 / 2 下 / 3 左；不传则随机（由 rng 决定，保持确定性）。
   * 返回值里的 side 名与 distance 供渲染与测试使用。
   */
  function spawnPoint(layout, rng, side) {
    var lay = layoutOf(layout);
    var half = lay.leakRadius + SPAWN_CLEAR;
    var pick = (side === undefined || side === null)
      ? rng.int(SPAWN_SIDES.length)
      : ((side % SPAWN_SIDES.length) + SPAWN_SIDES.length) % SPAWN_SIDES.length;
    var along = rng.range(-half + 0.45, half - 0.45);
    var depth = half + rng.range(0, SPAWN_JITTER);
    var x = 0;
    var y = 0;
    if (pick === 0) { x = along; y = -depth; }
    else if (pick === 1) { x = depth; y = along; }
    else if (pick === 2) { x = along; y = depth; }
    else { x = -depth; y = along; }
    return {
      x: x,
      y: y,
      side: SPAWN_SIDES[pick],
      index: pick,
      distance: Math.max(Math.abs(x), Math.abs(y)) - lay.leakRadius
    };
  }

  /** 网格索引 → 以篝火为原点的世界坐标 */
  function worldOf(index, layout) {
    var lay = layout || layoutOf();
    var col = index % lay.cols;
    var row = Math.floor(index / lay.cols);
    return { x: col - lay.origin.col, y: row - lay.origin.row };
  }

  /** 巡逻路线自检：相邻、不穿障碍、覆盖所有合法格（供测试与调试用） */
  function validatePatrol(layout) {
    var lay = layout && layout.patrol ? layout : layoutOf(layout);
    var issues = [];
    var covered = {};
    for (var i = 0; i < lay.patrol.length; i++) {
      var index = lay.patrol[i];
      if (index < 0 || index >= lay.size) {
        issues.push('越界: ' + index);
        continue;
      }
      if (lay.blockedMap[index]) issues.push('穿过障碍: ' + index);
      covered[index] = true;
      if (i === 0) continue;
      var prev = lay.patrol[i - 1];
      var dx = Math.abs(prev % lay.cols - index % lay.cols);
      var dy = Math.abs(Math.floor(prev / lay.cols) - Math.floor(index / lay.cols));
      if (dx + dy !== 1) issues.push('不连续: ' + prev + '→' + index);
    }
    var first = lay.patrol[0];
    var last = lay.patrol[lay.patrol.length - 1];
    var fx = Math.abs(first % lay.cols - last % lay.cols);
    var fy = Math.abs(Math.floor(first / lay.cols) - Math.floor(last / lay.cols));
    if (fx + fy !== 1) issues.push('首尾不闭合: ' + last + '→' + first);
    // 覆盖所有可放置格（篝火格本身不是合法放置格，允许只在部分布局中穿过）
    for (var k = 0; k < lay.placeable.length; k++) {
      if (!covered[lay.placeable[k]]) issues.push('漏掉合法格: ' + lay.placeable[k]);
    }
    return issues;
  }

  /**
   * 关卡序列：难度按心流曲线排布（升压 → 小回落 → 高峰），不是线性堆怪。
   * pool = 本关允许出现的符印种类；typeLimit = 同时存在的种类上限；
   * countLimit = 棋盘上符印数量上限；startCoins = 开局余烬币；
   * hpScale = 本关怪物血量系数；waves = 每波怪物构成。
   */
  var LEVELS = [
    {
      id: 'L1', name: '初火', subtitle: '第一夜的篝火',
      tip: '只有守夜矛可用：买 → 放 → 合 → 开始波次',
      rule: { id: 'tutorial', name: '教学夜', tip: '这一关只教你基础循环：买、放、合、开波' },
      pool: ['spear'], typeLimit: 1, countLimit: 2, layout: 'full3',
      startCoins: 18, hpScale: 0.95, flow: '教学',
      waves: [
        { mite: 4 },
        { mite: 5, runner: 1 },
        { mite: 4, runner: 3 }
      ]
    },
    {
      id: 'L2', name: '双焰', subtitle: '弓与矛的配合',
      tip: '只从左右两线来怪：先把两侧都覆盖住，再补中间',
      rule: {
        id: 'dual-lane', name: '双线夜袭',
        spawnSides: ['left', 'right'],
        chargeChance: 1,
        chargeSpeed: 1.35,
        chargeDamage: 1.3,
        shadowLane: true,
        tip: '只从左右出怪；被点名的一侧进入「黑暗夜袭」：只有同侧符印能命中它，另一侧照常'
      },
      pool: ['spear', 'bow'], typeLimit: 2, countLimit: 3, layout: 'full3',
      startCoins: 32, hpScale: 1.15, flow: '升压',
      waves: [
        { mite: 5 },
        { mite: 4, runner: 3 },
        { mite: 4, runner: 2, spore: 2 },
        { mite: 3, runner: 2, spore: 2, brute: 1 }
      ]
    },
    {
      id: 'L3', name: '药烟', subtitle: '学会修补篝火',
      tip: '十字阵 + 空投：每 2 波白得一枚随机符印，记得留空格',
      rule: {
        id: 'supply-drop', name: '空投堵塞',
        reinforceEvery: 2,
        lockTime: 8,
        lockCount: 3,
        lockStrongest: true,
        lockCap: 12,
        tip: '每 2 波空投：有空格就白得一枚；没有空格则箱子压住 3 枚最高阶符印 8 秒，'
          + '每压 1 枚篝火耐久上限 -12（治疗也填不回来）'
      },
      pool: ['spear', 'bow', 'herb'], typeLimit: 2, countLimit: 4, layout: 'cross',
      startCoins: 44, hpScale: 1.35, flow: '回落',
      waves: [
        { mite: 7, runner: 3 },
        { spore: 4, runner: 4, mite: 4 },
        { mite: 5, spore: 3, runner: 2 },
        { runner: 5, spore: 4, shaman: 1, brute: 2 }
      ]
    },
    {
      id: 'L4', name: '霜夜', subtitle: '控场与爆发',
      tip: '林障 3×3 + 寒霜易感：没被冻住的怪移速 ×3.2，霜纹覆盖断了就会漏怪',
      rule: {
        id: 'frost', name: '寒霜易感',
        chillRush: 3.2,
        chillBurst: 20,
        tip: '这一关的怪物「没被冻住就跑得飞快」（移速 ×3.2）：霜纹覆盖断了就会漏怪'
      },
      pool: ['spear', 'flame', 'frost', 'herb'], typeLimit: 3, countLimit: 5, layout: 'hedge',
      startCoins: 66, hpScale: 2.0, flow: '峰值',
      waves: [
        { mite: 6, runner: 3 },
        { spore: 4, runner: 3, brute: 1 },
        { runner: 8, spore: 4 },
        { mite: 8, spore: 6, shaman: 4 },
        { brute: 4, shaman: 3, runner: 7, mite: 6 }
      ]
    },
    {
      id: 'L5', name: '疾行', subtitle: '加速连锁',
      tip: '兽潮 + 70 耐久：天亮前必须清完，蚀根虫会边吸火边结茧，别让它贴着火堆活太久',
      rule: {
        id: 'swarm', name: '兽潮·黎明',
        maxHp: 70,
        timeLimit: 82,
        splitOnDeath: { type: 'brute', into: 'mite', count: 3, hpScale: 0.45 },
        evolve: { from: 'grub', into: 'brute', after: 8, hpScale: 0.8, freezePause: true },
        tip: '篝火只有 70 耐久，而且必须在 82 秒黎明前清完兽潮；'
          + '蚀根虫的根须从地下钻火（霜盾挡不住），活着 8 秒还会结茧羽化成石背獾——'
          + '优先点杀它，或冻住打断结茧'
      },
      pool: ['spear', 'bow', 'flame', 'herb', 'haste', 'frost'], typeLimit: 3, countLimit: 4,
      layout: 'cross',
      startCoins: 64, hpScale: 0.7, flow: '缓冲',
      waves: [
        { mite: 8, runner: 5, grub: 2 },
        { spore: 5, runner: 5, shaman: 1, grub: 2 },
        { runner: 7, mite: 5, grub: 2 },
        { brute: 2, shaman: 1, spore: 5, runner: 4, grub: 3 },
        { brute: 2, shaman: 1, runner: 5, mite: 5, grub: 3 }
      ]
    },
    {
      id: 'L6', name: '长夜', subtitle: '古树守卫',
      tip: '长夜守夜：首领三层冰甲要靠「持续霜冻」冻裂，甲没碎完长夜就在侵蚀篝火',
      rule: {
        id: 'long-night', name: '霜封长夜',
        bossDamageScale: 1.12,
        armor: { layers: 3, melt: 3, decay: 0, chillCap: 1.6, sealHeal: true },
        nightDrain: { every: 2.5, amount: 6, perLayer: 4, wardBlock: 0 },
        tip: '首领披着三层长夜冰甲：每层要累计冻结 3 秒才冻裂，解冻后进度保留；'
          + '冰甲隔绝寒意（单次冻结最多 1.6 秒），单发霜纹冻得太慢。'
          + '甲在时长夜每 2.5 秒侵蚀篝火（甲越厚越疼），而且月光草/修补都回不了血——先冻甲'
      },
      pool: ['frost', 'spear', 'bow', 'flame', 'herb', 'haste'],
      typeLimit: 5, countLimit: 6, layout: 'hedge',
      startCoins: 120, hpScale: 3.4, flow: '首领',
      waves: [
        { mite: 7, runner: 5 },
        { spore: 6, runner: 6, brute: 1 },
        { runner: 9, spore: 5 },
        { brute: 3, shaman: 2, spore: 5 },
        { brute: 2, shaman: 2, runner: 8, mite: 6 },
        { treant: 1, brute: 2, shaman: 2, runner: 5, spore: 4 }
      ]
    }
  ];

  /**
   * 守夜人巡逻：沿布局给出的巡逻环走动（见 LAYOUTS.patrol），
   * 只有「进入格子」事件会触发反应与符印充能。
   */
  var HERO = {
    speed: 5.2,         // 世界单位 / 秒（连续移动不停顿；提高基础踩格频率，减弱疾行符的独大）
    reactionTime: 0.26, // 进入格子后的反应动作时长（只影响表现）
    stepEvery: 1.0,     // 每走多少世界单位触发一次脚步（约 0.25 秒）
    reactRange: 2.2     // 与怪物的相邻判定距离（怪物在结界外也能被察觉）
  };

  // 合成时充能按比例合并（见 Sigils.mergeCharge）
  var MERGE_CHARGE_RULE = 'proportional';

  // 出售返还比例：返还 60% 投入（按 1 阶价格 × 等级估算）
  var SELL_RATIO = 0.6;
  /** 出售后多少真实秒内可以撤销（只能撤销最近一次，且仍在准备阶段） */
  var SELL_UNDO_TIME = 5;

  /**
   * 战场补给：第 1 波后商店永久关闭，金币的消耗口改成「战斗中随时可用的两次补给」。
   * 每关有次数上限 + 冷却，价格随使用次数不上涨（靠上限控制强度）。
   */
  var SUPPLIES = {
    repair: {
      id: 'repair', name: '紧急修补', short: '修补', cost: 10,
      heal: 14, cooldown: 10, limit: 3, color: '#86d36d',
      effect: '立刻修补篝火耐久（波间也能用）'
    },
    sprint: {
      id: 'sprint', name: '疾风', short: '疾风', cost: 8,
      buffTime: 4, buffScale: 1.9, cooldown: 14, limit: 3, color: '#7fc6c4',
      effect: '守夜人 4 秒内移速 ×1.9，踩格与充能更快'
    }
  };
  var SUPPLY_ORDER = ['repair', 'sprint'];

  /**
   * 波末利息：清空一波时按「当前持有金币」给利息，鼓励在补给与储蓄之间做取舍。
   * 每 20 币 +1，单波上限 3。
   */
  var INTEREST = { per: 20, cap: 3 };
  function interestOf(coins) {
    return Math.min(INTEREST.cap, Math.max(0, Math.floor((coins || 0) / INTEREST.per)));
  }

  /**
   * mock 商业化：不接真实广告网络、不发真实请求。
   * MOCK_ADS = true 时两端都只走 3 秒本地模拟（抖音不调用 createRewardedVideoAd）。
   */
  var MOCK_ADS = true;
  var MOCK_AD_SECONDS = 3;
  var AD_UNIT_ID = 'mock-adunit-0000000000';

  var AD_PLACEMENTS = {
    coins: {
      id: 'coins', label: '看广告 +12 余烬币', short: '广告 +12',
      coins: 12, limit: 2, note: '每关最多 2 次'
    },
    revive: {
      id: 'revive', label: '看广告复活篝火', short: '广告复活',
      hp: 40, limit: 1, note: '每关 1 次，复活后敌人退回森林'
    },
    double: {
      id: 'double', label: '看广告 · 下一波双倍奖励', short: '双倍奖励',
      limit: 2, note: '每关最多 2 次，只影响下一次波次结算'
    }
  };

  var MONTH_CARD = {
    id: 'mock-month',
    label: 'Mock 月卡',
    dailyCoins: 25,
    noAds: true,
    price: '¥0（Mock，不接支付）',
    note: '模拟月卡：每日领取 25 余烬币，并跳过 mock 广告等待'
  };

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
      slowResist: def.slowResist || 0,
      radius: def.radius,
      reward: def.reward,
      color: def.color,
      enrageAfter: def.enrageAfter || 0,
      wardPierce: !!def.wardPierce,
    };
  }

  /** 商店价格：固定单价（不同符印价格不同，玩家能提前算账） */
  function priceOf(type) {
    var def = SIGILS[type];
    return def ? def.price : 0;
  }

  /** 出售返还：按 1 阶价格 × 等级 × 60% 向下取整，至少 1 */
  function sellValue(type, level) {
    var price = priceOf(type);
    if (!price) return 0;
    return Math.max(1, Math.floor(price * clamp(level || 1, 1, MAX_LEVEL) * SELL_RATIO));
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
    TIME_SCALE: TIME_SCALE,
    PREP_FIRST: PREP_FIRST,
    INTERMISSION: INTERMISSION,
    SPAWN_INTERVAL: SPAWN_INTERVAL,
    HORN_COOLDOWN: HORN_COOLDOWN,
    HORN_SLOW_TIME: HORN_SLOW_TIME,
    HORN_SLOW_FACTOR: HORN_SLOW_FACTOR,
    LEAK_RADIUS: LEAK_RADIUS,
    SPAWN_CLEAR: SPAWN_CLEAR,
    SPAWN_JITTER: SPAWN_JITTER,
    SPAWN_SIDES: SPAWN_SIDES,
    spawnHalf: spawnHalf,
    spawnPoint: spawnPoint,
    KNOCKBACK: KNOCKBACK,
    CAMPFIRE_BURN_DAMAGE: CAMPFIRE_BURN_DAMAGE,
    CAMPFIRE_BURN_INTERVAL: CAMPFIRE_BURN_INTERVAL,
    BOSS_CORRUPT_HEAL: BOSS_CORRUPT_HEAL,
    BOSS_ENRAGE: BOSS_ENRAGE,
    WARD: WARD,
    SIGILS: SIGILS,
    SIGIL_ORDER: SIGIL_ORDER,
    TIERS: TIERS,
    ENEMIES: ENEMIES,
    ENEMY_ORDER: ENEMY_ORDER,
    LEVELS: LEVELS,
    LAYOUTS: LAYOUTS,
    layoutOf: layoutOf,
    worldOf: worldOf,
    validatePatrol: validatePatrol,
    HERO: HERO,
    MERGE_CHARGE_RULE: MERGE_CHARGE_RULE,
    SELL_RATIO: SELL_RATIO,
    SELL_UNDO_TIME: SELL_UNDO_TIME,
    SUPPLIES: SUPPLIES,
    SUPPLY_ORDER: SUPPLY_ORDER,
    INTEREST: INTEREST,
    interestOf: interestOf,
    MOCK_ADS: MOCK_ADS,
    MOCK_AD_SECONDS: MOCK_AD_SECONDS,
    AD_UNIT_ID: AD_UNIT_ID,
    AD_PLACEMENTS: AD_PLACEMENTS,
    MONTH_CARD: MONTH_CARD,
    COLORS: COLORS,
    clamp: clamp,
    sigilStats: sigilStats,
    enemyStats: enemyStats,
    priceOf: priceOf,
    sellValue: sellValue,
    waveComp: waveComp,
    waveSize: waveSize,
    buildWave: buildWave
  };
}));

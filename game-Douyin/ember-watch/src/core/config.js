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

  var VERSION = '2.15.0';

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

  /**
   * 节奏（v2.13）：英雄与怪物一起放慢（英雄 −11.5%、怪物 −10%），给后续「快进」留出加速余量。
   *   heroSpeed    = 守夜人巡逻速度（世界单位/秒）
   *   enemyMove    = 怪物推进速度倍率
   *   enemyAttack  = 到达结界后的冲撞间隔倍率（>1 更慢，和位移同步）
   *   enemyAnim    = 怪物走路摆动的动画时钟倍率（必须与位移同步，否则会「打滑」）
   * 英雄的走路动画来自实际位移（walk 累计），所以改速度会自动同步，不需要额外倍率。
   * 另配 PACE_TIME 把「按秒计」的战斗计时一起放宽，见下。
   */
  var PACE = { heroSpeed: 4.6, enemyMove: 0.9, enemyAttack: 1.12, enemyAnim: 0.9 };

  /**
   * 时间补偿：怪走得慢了，所有「按秒计」的战斗计时都要跟着放宽同样的比例，
   * 否则同一段路要多走几秒，限时、长夜啃火、狂暴、结茧都会平白变严。
   * 用法：Battle 里对 timeLimit / nightDrain.every / enrageAfter / evolveAfter 乘这个系数。
   */
  var PACE_TIME = 1 / PACE.enemyMove;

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
   * 符印稀有度（白 → 绿 → 蓝 → 橙 → 红 → 彩）：
   * 对标《向僵尸开炮》的装备品质（白绿蓝紫橙红彩，同色再分等）——
   * 品质不只是颜色：越高品质在「升级成长」上越强（growthBonus 直接叠加到每阶倍率），
   * 因此高稀有度符印值得为它攒钱、也值得优先合成。边框/底色/抽到提示都按稀有度着色。
   */
  var RARITIES = [
    { id: 'white', name: '白', label: '凡火', color: '#e8e2d2', bg: '#4a453a', growthBonus: 0, ring: '#d8d2c2' },
    { id: 'green', name: '绿', label: '林息', color: '#8fd177', bg: '#2f4a2c', growthBonus: 0.01, ring: '#a8e08c' },
    { id: 'blue', name: '蓝', label: '霜行', color: '#7fb6e8', bg: '#243a52', growthBonus: 0.02, ring: '#a6d0f6' },
    { id: 'orange', name: '橙', label: '炽行', color: '#eda457', bg: '#4c3220', growthBonus: 0.03, ring: '#ffc981' },
    { id: 'red', name: '红', label: '长夜', color: '#e8736a', bg: '#4d2422', growthBonus: 0.045, ring: '#ff9c92' },
    { id: 'rainbow', name: '彩', label: '黎明', color: '#c9a6ef', bg: '#3b2a4e', growthBonus: 0.06, ring: '#e3c8ff' }
  ];
  var RARITY_ORDER = ['white', 'green', 'blue', 'orange', 'red', 'rainbow'];

  /**
   * 暴击（战斗交互一）：只有单体符印（守夜矛 / 月牙弓）会暴击。
   * 对标《向僵尸开炮》的暴击宝石（第一梯队属性、按品质堆暴击率）——
   * 这里把「稀有度」接进暴击率：稀有度越高，每阶长的暴击率越多。
   * 命中「被钉住」的目标时暴击率翻倍，形成「定身 → 集火」的连携。
   */
  var CRIT = {
    types: ['spear', 'bow'],
    base: 0.07,          // 1 阶基础暴击率
    perLevel: 0.03,      // 每升 1 阶 +3%
    perRarity: 0.015,    // 稀有度每高 1 档 +1.5%
    max: 0.45,
    mult: 1.8,           // 暴击伤害倍率
    pinMul: 2            // 命中被钉住目标：暴击率 ×2
  };

  /**
   * 钉住（战斗交互二）：霜纹符命中「已经被冻住」的高威胁目标时，把它钉在原地。
   * 对标《保卫萝卜》拳套炮塔的用法（「配合减速、定身，对单体大量伤害」）——
   * 定身只对精英/首领生效：小怪照常被火环烧掉，重甲单位才吃定身，避免把杂兵钉在火环外。
   */
  var PIN = { time: 0.8, needFrozen: true, minLevel: 1, tiers: ['elite'] };

  /**
   * 连击（单体符印的定位）：守夜矛/月牙弓连续命中同一目标时伤害递增，
   * 换目标或停火 COMBO.window 秒后清零。群伤符印完全不吃，
   * 所以「点杀高血目标」是单体流的独立价值，而不是把群伤再放大一遍。
   */
  var COMBO = { types: ['spear', 'bow'], step: 0.12, cap: 0.36, window: 1.6 };

  /** 连击倍率：prevHits = 该目标已被单体符印连续命中的次数 */
  function comboMul(prevHits) {
    var hits = prevHits || 0;
    return 1 + Math.min(COMBO.cap, COMBO.step * hits);
  }

  /**
   * 守夜符池（数据驱动）：新增符印只要在这里补一条定义，即可在关卡池里引用。
   * need   = 充满需要被守夜人踩几次
   * kind   = pierce（穿刺）/ volley（连射）/ aoe（范围）/ heal（治疗）/ haste（加速）/ frost（减速）
   * rarity = 稀有度（白…彩），决定边框/底色与升级成长
   */
  var SIGILS = {
    spear: {
      id: 'spear', name: '守夜矛', short: '矛', tag: '贯穿穿刺', kind: 'pierce', need: 2, price: 6,
      rarity: 'white',
      damage: 78, growth: 2.25, range: 3.4, projectileSpeed: 9.5, pierce: 2,
      color: '#6fa8cf', dark: '#24455e', accent: '#d7efff',
      effect: '向最近的敌人掷出长矛，贯穿路径上最多 2 个目标',
      chargeTip: '守夜人踩过符印 2 次后掷矛'
    },
    bow: {
      id: 'bow', name: '月牙弓', short: '弓', tag: '高速连射', kind: 'volley', need: 2, price: 7,
      rarity: 'blue',
      damage: 18, growth: 2.25, range: 3.9, projectileSpeed: 11, shots: 3,
      color: '#d9b25f', dark: '#63491a', accent: '#fff1c4',
      effect: '连射 3 支月牙箭，优先瞄准不同的敌人',
      chargeTip: '守夜人踩过符印 2 次后连射'
    },
    flame: {
      id: 'flame', name: '不灭火种', short: '火', tag: '范围灼烧', kind: 'aoe', need: 3, price: 9,
      rarity: 'rainbow',
      damage: 72, growth: 2.25, radius: 3,
      color: '#e07a3f', dark: '#6d2a12', accent: '#ffdca4',
      effect: '以篝火为中心爆开火环，灼烧范围内的所有敌人',
      chargeTip: '守夜人踩过符印 3 次后爆开火环'
    },
    herb: {
      id: 'herb', name: '月光草', short: '草', tag: '修补篝火', kind: 'heal', need: 3, price: 7,
      rarity: 'green',
      heal: 20, growth: 1.8,
      color: '#6fbf7a', dark: '#225c31', accent: '#d9ffdc',
      effect: '向篝火注入月光，恢复篝火耐久',
      chargeTip: '守夜人踩过符印 3 次后治疗篝火'
    },
    haste: {
      id: 'haste', name: '疾行铃', short: '铃', tag: '加速守夜人', kind: 'haste', need: 4, price: 8,
      rarity: 'orange',
      buffTime: 3.6, buffScale: 1.3,
      color: '#7fc6c4', dark: '#1f4a4c', accent: '#d6fffb',
      effect: '摇响铃铛，守夜人一段时间内移速提升，踩格更快',
      chargeTip: '守夜人踩过符印 4 次后摇铃加速'
    },
    frost: {
      id: 'frost', name: '霜纹符', short: '霜', tag: '冻结减速', kind: 'frost', need: 3, price: 9,
      rarity: 'red',
      radius: 4.2, slowFactor: 0.35, slowTime: 4, damage: 60, growth: 2.25,
      color: '#7f9fe0', dark: '#243a63', accent: '#dce8ff',
      effect: '冻结结界外围，范围内的敌人短时间减速',
      chargeTip: '守夜人踩过符印 3 次后冻结外围'
    }
  };

  var SIGIL_ORDER = ['spear', 'bow', 'flame', 'herb', 'haste', 'frost'];

  /**
   * 符印羁绊（v2.15）：棋盘上同时存在指定两种符印时自动生效的被动。
   * 目的不是再叠一层数值，而是让「带什么」本身产生组合差异：
   * 单体流（矛+弓）拿到交叉火力，群伤流（火+霜）拿到霜火，续航流（草+铃）拿到守望。
   * 面板上看得到（携带页/战斗 HUD），也写进结算摘要，方便测试断言。
   */
  var SYNERGIES = [
    {
      id: 'crossfire', name: '交叉火力', pair: ['spear', 'bow'],
      color: '#ffd08a', tag: '矛 + 弓', short: '矛 +20% / 2 阶弓多 1 箭',
      effect: '守夜矛伤害 +20%；2 阶以上的月牙弓多 1 箭；连击上限 0.36 → 0.54',
      damage: 0.2, shots: 1, minLevel: 2, combo: 0.18
    },
    {
      id: 'frostfire', name: '霜火', pair: ['flame', 'frost'],
      color: '#9fd8ff', tag: '火 + 霜', short: '火环对冻住的敌人 +35%',
      effect: '火环对已被冻住的敌人伤害 +35%',
      bonusVsFrozen: 0.35
    },
    {
      id: 'vigil', name: '守望', pair: ['herb', 'haste'],
      color: '#b8e893', tag: '草 + 铃', short: '治疗 +25% / 加速 +15%',
      effect: '治疗量 +25%，加速持续时间 +15%',
      heal: 0.25, haste: 0.15
    }
  ];

  /** 传入棋盘上的符印类型数组，返回当前生效的羁绊列表（顺序固定，便于测试） */
  function synergyOf(types) {
    var have = {};
    for (var i = 0; i < (types || []).length; i++) have[types[i]] = true;
    var out = [];
    for (var s = 0; s < SYNERGIES.length; s++) {
      var def = SYNERGIES[s];
      if (have[def.pair[0]] && have[def.pair[1]]) out.push(def);
    }
    return out;
  }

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
     * 壳甲虫（v2.12 新增）：慢、肉、抗击退/减速，专门消耗单体流的爆发窗口。
     * 对它的解法是「别把矛全打在一只壳上」——用群伤或分裂点杀，或用霜纹把它定在外圈。
     */
    shieldling: {
      id: 'shieldling', name: '壳甲虫', tier: 'normal',
      hp: 66, speed: 0.5, damage: 6, attackInterval: 2.0,
      radius: 0.19, reward: 4, standoff: 0, knockResist: 0.9, slowResist: 0.45,
      color: '#93a68c'
    },
    /**
     * 游魂（v2.12 新增）：快、脆、站得远，逼玩家把射程覆盖拉满，
     * 而不是只守篝火旁边三格。
     */
    wisp: {
      id: 'wisp', name: '游魂', tier: 'normal',
      hp: 18, speed: 1.28, damage: 3, attackInterval: 1.1,
      radius: 0.12, reward: 2, standoff: 0.32, knockResist: 0, slowResist: 0.1,
      color: '#9fd8e8'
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

  var ENEMY_ORDER = ['mite', 'runner', 'spore', 'shieldling', 'wisp', 'grub', 'brute', 'shaman', 'treant'];

  /**
   * 精英词缀（v2.14）：只挂在 elite（石背獾 / 枯枝巫）身上，首领不带。
   * 每个词缀都有一条明确的解法，而不是单纯加数值：
   *   iron  铁壁：更厚、减速抗性 +0.5 → 靠单体爆发或群伤，别指望冻住
   *   swift 疾行：更快冲到结界、血更薄 → 靠减速/定身，拖住就有输出窗口
   *   regen 再生：没被冻住时每秒回 2% 血 → 必须用霜纹打断（钉住也算）
   * 出厂概率 0.75，由战斗内独立的词缀随机流决定（不影响出怪方向/波次洗牌）。
   */
  var ELITE_AFFIXES = {
    iron: {
      id: 'iron', name: '铁壁', label: '壁', color: '#cfd8e3',
      hpScale: 1.45, speedScale: 0.85, slowResist: 0.5,
      desc: '血厚、减速抗性高'
    },
    swift: {
      id: 'swift', name: '疾行', label: '疾', color: '#9fe3ff',
      hpScale: 0.8, speedScale: 1.35,
      desc: '血薄但冲得快'
    },
    regen: {
      id: 'regen', name: '再生', label: '生', color: '#a9e08a',
      hpScale: 1, speedScale: 1, regen: 0.02,
      desc: '没被冻住时持续回血'
    }
  };
  var ELITE_AFFIX_CHANCE = 0.75;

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
      patrol: [1, 5, 7, 3],
      note: '四角是石墙，只有十字四臂能放符印；守夜人斜跨空角绕场，不经过篝火格'
    },
    {
      // 原来是 4×3（格子只有 38px，图标/充能条/热区都偏小）：
      // 改成 3×3 + 两处灌木障碍，格子回到 48px，四面出怪环也能完整留在安全区内。
      id: 'hedge', name: '林障 3×3', shape: 'rect', cols: 3, rows: 3,
      campfire: 4, blocked: [0, 8],
      patrol: [1, 2, 5, 7, 6, 3],
      note: '3×3 对角两处灌木，守夜人沿外圈斜角绕行（不踏篝火）；格子与全 3×3 同样大'
    },
    {
      // 后期关卡的第二种 3×3 棋盘：只封死上排两角，留出「缺口」，
      // 可放置格是 1/3/5/6/7/8（6 格），巡逻自己绕成一个小环 + 半圈。
      id: 'gap', name: '缺口 3×3', shape: 'notch', cols: 3, rows: 3,
      campfire: 4, blocked: [0, 2],
      patrol: [1, 5, 8, 7, 6, 3],
      note: '上排两角是断崖，剩 6 个可放置格；守夜人绕下半圈，斜跨上角回到起点，不进篝火'
    },
    {
      // 后期关卡的窄棋盘：三个角被铁栅封死，只剩 5 格可放，
      // 守夜人走 U 形（1→5→7→6→3），两次斜跨空角，不经过篝火。
      id: 'gate', name: '铁栅 3×3', shape: 'gate', cols: 3, rows: 3,
      campfire: 4, blocked: [0, 2, 8],
      patrol: [1, 5, 7, 6, 3],
      note: '上排两角与右下角是铁栅（5 格可放），守夜人走 U 形'
    },
    {
      // 错位 3×3：与铁栅镜像的另一组封角，只剩 5 格，巡逻换一个方向绕
      id: 'stagger', name: '错位 3×3', shape: 'stagger', cols: 3, rows: 3,
      campfire: 4, blocked: [0, 2, 6],
      patrol: [1, 5, 8, 7, 3],
      note: '左下角被落石封死（5 格可放），守夜人从左下绕向上方'
    },
    {
      // 环廊 5×3：四角封死，中间留一圈 10 个可放置格。
      // 棋盘变宽后格子会缩水，所以把出生距离 spawnClear 收到 1.2，换回 47px 的格子。
      id: 'ring', name: '环廊 5×3', shape: 'ring', cols: 5, rows: 3,
      campfire: 7, blocked: [0, 4, 10, 14], spawnClear: 1.2,
      patrol: [1, 2, 3, 8, 9, 13, 12, 11, 6, 5],
      note: '四角断崖，中间一圈 10 格；守夜人绕整圈环廊，不经过篝火'
    },
    {
      // 窄道 3×4：竖着的走廊，比 3×3 长一排；左上/左下两处落石，只剩外圈 9 格。
      // 与 5×3 环廊一样用 spawnClear 1.2 保住 47px 的格子，但形状是「窄而长」。
      id: 'lane', name: '窄道 3×4', shape: 'lane', cols: 3, rows: 4,
      campfire: 4, blocked: [0, 9], spawnClear: 1.2,
      patrol: [1, 2, 5, 8, 11, 10, 7, 6, 3],
      note: '竖窄道：篝火在第二排中间，左上/左下被落石封死，守夜人绕外圈一整圈'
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
      // 巡逻路线永远不含篝火格：守夜人只走棋盘格，绝不踏进火里。
      // 历史数据里为了「绕到对侧」会在中间写一个 4，这里统一剔除（并配 validatePatrol 断言）。
      patrol: raw.patrol.filter(function (index) { return index !== raw.campfire; }),
      origin: { col: originCol, row: originRow },
      // 结界半径：棋盘最远格心 + 0.75，保证怪物绕在棋盘外侧
      leakRadius: maxDist + 0.75,
      // 大棋盘（5×3 环廊）用更小的进场距离，把省下的空间还给格子尺寸
      spawnClear: raw.spawnClear || SPAWN_CLEAR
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
    var lay = layoutOf(layout);
    return lay.leakRadius + (lay.spawnClear || SPAWN_CLEAR);
  }

  /**
   * 四面出怪：在结界外的方形树线上取一个出生点。
   * side = 0 上 / 1 右 / 2 下 / 3 左；不传则随机（由 rng 决定，保持确定性）。
   * 返回值里的 side 名与 distance 供渲染与测试使用。
   */
  function spawnPoint(layout, rng, side) {
    var lay = layoutOf(layout);
    var half = lay.leakRadius + (lay.spawnClear || SPAWN_CLEAR);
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

  /** 巡逻路线自检：不踏篝火、不穿障碍、相邻（含对角）、覆盖所有合法格（供测试与调试用） */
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
      if (index === lay.campfire) issues.push('踏入篝火格: ' + index);
      if (lay.blockedMap[index]) issues.push('穿过障碍: ' + index);
      covered[index] = true;
      if (i === 0) continue;
      var prev = lay.patrol[i - 1];
      var dx = Math.abs(prev % lay.cols - index % lay.cols);
      var dy = Math.abs(Math.floor(prev / lay.cols) - Math.floor(index / lay.cols));
      // 允许正交一步，也允许对角一步（十字/林障这类布局必须绕开篝火，只能斜着跨过空角）
      if (!(dx + dy === 1 || (dx === 1 && dy === 1))) issues.push('不连续: ' + prev + '→' + index);
    }
    var first = lay.patrol[0];
    var last = lay.patrol[lay.patrol.length - 1];
    var fx = Math.abs(first % lay.cols - last % lay.cols);
    var fy = Math.abs(Math.floor(first / lay.cols) - Math.floor(last / lay.cols));
    if (!(fx + fy === 1 || (fx === 1 && fy === 1))) issues.push('首尾不闭合: ' + last + '→' + first);
    // 覆盖所有可放置格（篝火格本身不是合法放置格，允许只在部分布局中穿过）
    for (var k = 0; k < lay.placeable.length; k++) {
      if (!covered[lay.placeable[k]]) issues.push('漏掉合法格: ' + lay.placeable[k]);
    }
    return issues;
  }

  /**
   * 关卡优惠（最多两项）：不是全局加强，而是「这一关专门奖励某种阵容」。
   * 数据驱动：关卡 rule.perks 里写 id，战斗里按 id 生效，UI 直接读同一份定义。
   *   bowPower  = 月牙弓伤害 +20%（弓流）
   *   critEdge  = 单体符印暴击率 +15%（矛/弓的高风险高回报）
   *   chillEdge = 单体命中附带减速（矛/弓也能拖住怪，给霜纹分流）
   */
  var PERKS = {
    bowPower: {
      id: 'bowPower', name: '弓术精研', short: '弓 +20%',
      desc: '月牙弓伤害 +20%', type: 'bow', damage: 0.2, color: '#d9b25f'
    },
    critEdge: {
      id: 'critEdge', name: '破绽洞察', short: '暴击 +15%',
      desc: '守夜矛/月牙弓暴击率 +15%', crit: 0.15, color: '#eda457'
    },
    chillEdge: {
      id: 'chillEdge', name: '霜痕附魔', short: '单体减速',
      desc: '单体符印命中额外减速 30%（2 秒）', slowFactor: 0.7, slowTime: 2,
      color: '#7f9fe0'
    }
  };
  var PERK_ORDER = ['bowPower', 'critEdge', 'chillEdge'];
  /** 每关最多两项优惠 */
  var MAX_PERKS = 2;

  /** 读本关优惠（最多两项，未知 id 忽略） */
  function perksOf(level) {
    var ids = (level && level.rule && level.rule.perks) || [];
    var out = [];
    for (var i = 0; i < ids.length && out.length < MAX_PERKS; i++) {
      var perk = PERKS[ids[i]];
      if (perk) out.push(perk);
    }
    return out;
  }

  /** 读本关抗性：返回 [{ type, name, value }]，供 UI 与测试使用 */
  function resistOf(level) {
    var table = (level && level.rule && level.rule.resist) || {};
    var out = [];
    for (var i = 0; i < SIGIL_ORDER.length; i++) {
      var type = SIGIL_ORDER[i];
      if (!table[type]) continue;
      out.push({ type: type, name: SIGILS[type].short || SIGILS[type].name, value: table[type] });
    }
    return out;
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
        perks: ['bowPower'],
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
        perks: ['critEdge'],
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
        perks: ['chillEdge'],
        tip: '这一关的怪物「没被冻住就跑得飞快」（移速 ×3.2）：霜纹覆盖断了就会漏怪'
      },
      pool: ['spear', 'flame', 'frost', 'herb'], typeLimit: 4, countLimit: 5, layout: 'hedge',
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
      tip: '兽潮 + 护送 + 70 耐久：天亮前必须清完，每波护一位提灯人回篝火，蚀根虫会边吸火边结茧',
      rule: {
        id: 'swarm', name: '兽潮·黎明',
        maxHp: 70,
        timeLimit: 82,
        herbEcho: true,
        perks: ['bowPower', 'chillEdge'],
        resist: { flame: 0.3, frost: 0.2 },
        splitOnDeath: { type: 'brute', into: 'mite', count: 3, hpScale: 0.45 },
        evolve: { from: 'grub', into: 'brute', after: 8, hpScale: 0.8, freezePause: true },
        /**
         * 「护送」（关卡方式）：每波一位提灯人从树线走向篝火，
         * 路上的怪会停下来围攻他（拦截点），他活着抵达就给篝火补耐久。
         * 群伤流靠火环清场，单体流靠这个拦截点把怪钉在射程内、靠抵达的补给续命——
         * 两条路都能过，而不是「没群伤就 0%」。
         */
        escort: {
          every: 1, startWave: 1,
          hp: 110, speed: 0.5, hold: 8, repair: 12,
          shieldPer: 8, shieldCap: 24,
          blockRadius: 0.9, hitDamageScale: 0.55, minHit: 1, lanternRange: 1.15,
          burn: 9, burnRadius: 1.6, burnTick: 0.5
        },
        tip: '篝火只有 70 耐久，82 秒天亮前必须清完兽潮；'
          + '每波一位提灯人从树线走向篝火——怪会停下来围攻他，他活着抵达会补耐久'
          + '（补满后溢出的补给凝成护罩，连穿盾根须都挡得住）。'
          + '月光草在 L5 会「月光回响」：每次开火顺手让最高阶的矛/弓白打一枪。'
          + '蚀根虫的根须穿盾，活 8 秒会结茧羽化——优先点杀或冻住打断'
      },
      pool: ['spear', 'bow', 'flame', 'herb', 'haste', 'frost'], typeLimit: 4, countLimit: 4,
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
        resist: { flame: 0.4 },
        perks: ['critEdge', 'chillEdge'],
        /**
         * 「长夜尾声」（非 DPS 过关条件）：清完最后一波不算赢，
         * 黎明时篝火必须还剩 40% 耐久。只堆伤害、让怪一路贴脸打完的构筑，
         * 天亮时火已经剩不下什么——所以这条线压的是「有没有守住」，不是「打了多少伤害」。
         */
        finishHp: 0.4,
        tip: '首领披着三层长夜冰甲：每层要累计冻结 3 秒才冻裂，解冻后进度保留；'
          + '冰甲隔绝寒意（单次冻结最多 1.6 秒），单发霜纹冻得太慢。'
          + '甲在时长夜每 2.5 秒侵蚀篝火（甲越厚越疼），月光草/修补都回不了血——先冻甲。'
          + '这一夜还要求「黎明时篝火剩 ≥40% 耐久」：清完不算赢，让怪一路贴脸打完就会天亮火灭'
      },
      pool: ['frost', 'spear', 'bow', 'flame', 'herb', 'haste'],
      typeLimit: 5, countLimit: 6, layout: 'gap',
      startCoins: 120, hpScale: 3.4, flow: '首领',
      waves: [
        { mite: 7, runner: 5 },
        { spore: 6, runner: 6, brute: 1 },
        { runner: 9, spore: 5 },
        { brute: 3, shaman: 2, spore: 5 },
        { brute: 2, shaman: 2, runner: 8, mite: 6 },
        { treant: 1, brute: 2, shaman: 2, runner: 5, spore: 4 }
      ]
    },
    {
      id: 'L7', name: '铁栅', subtitle: '祭坛与窄盘',
      tip: '铁栅只剩 5 格：把核心符印放到「余烬祭坛」上，直接以 2 阶起步',
      rule: {
        id: 'altar', name: '余烬祭坛',
        altar: { index: 5 },
        chargeChance: 0.5,
        chargeSpeed: 1.3,
        chargeDamage: 1.3,
        resist: { spear: 0.15 },
        perks: ['critEdge'],
        tip: '棋盘只剩 5 格，祭坛格（右中）上买下的符印直接是 2 阶；每 2 波会有一侧夜袭冲锋'
      },
      pool: ['spear', 'bow', 'flame', 'frost', 'herb', 'haste'],
      typeLimit: 4, countLimit: 4, layout: 'gate',
      startCoins: 60, hpScale: 5.6, flow: '升压',
      waves: [
        { mite: 12, runner: 6 },
        { spore: 8, runner: 8, mite: 6, shieldling: 3 },
        { brute: 3, shaman: 2, mite: 9 },
        { runner: 12, spore: 9, brute: 3, shieldling: 3 },
        { brute: 4, shaman: 3, mite: 12, runner: 6 }
      ]
    },
    {
      id: 'L8', name: '育巢', subtitle: '兽潮再临',
      tip: '育巢夜：蚀根虫会结茧羽化，石背獾倒下裂成苔团——先冻住或点杀，别让它们滚起来',
      rule: {
        id: 'brood', name: '育巢',
        splitOnDeath: { type: 'brute', into: 'mite', count: 2, hpScale: 0.5 },
        evolve: { from: 'grub', into: 'brute', after: 7, hpScale: 0.75, freezePause: true },
        resist: { flame: 0.35 },
        perks: ['bowPower', 'chillEdge'],
        tip: '蚀根虫 7 秒结茧羽化成石背獾，獾倒下裂 2 只苔团；抗火 35%，火环清场会越清越多'
      },
      pool: ['spear', 'bow', 'flame', 'frost', 'herb', 'haste'],
      typeLimit: 5, countLimit: 6, layout: 'hedge',
      startCoins: 84, hpScale: 6.0, flow: '升压',
      waves: [
        { mite: 11, runner: 7, grub: 1 },
        { spore: 7, runner: 8, grub: 2 },
        { brute: 3, shaman: 2, mite: 9, grub: 2 },
        { runner: 12, spore: 8, grub: 3 },
        { brute: 4, shaman: 3, grub: 3, mite: 8 },
        { brute: 5, shaman: 3, runner: 8, spore: 5, grub: 2 }
      ]
    },
    {
      id: 'L9', name: '逆风', subtitle: '上下夹击',
      tip: '逆风夜：上下两线轮流夜袭（只有同侧符印能命中），祭坛格帮你把核心提前拉起来',
      rule: {
        id: 'crosswind', name: '上下夜袭',
        spawnSides: ['top', 'bottom'],
        chargeChance: 0.6,
        chargeSpeed: 1.35,
        chargeDamage: 1.3,
        altar: { index: 8 },
        resist: { bow: 0.3, frost: 0.2 },
        perks: ['critEdge', 'chillEdge'],
        tip: '只从上下出怪，每隔两波会有一侧带冲锋（移速/伤害提升）。祭坛格（右下）买下即 2 阶'
      },
      pool: ['spear', 'bow', 'flame', 'frost', 'herb', 'haste'],
      typeLimit: 5, countLimit: 5, layout: 'gap',
      startCoins: 138, hpScale: 3.3, flow: '峰值',
      waves: [
        { mite: 9, runner: 5 },
        { spore: 6, runner: 6, brute: 1 },
        { brute: 2, shaman: 2, mite: 8, wisp: 5 },
        { runner: 10, spore: 7, shaman: 1, wisp: 5 },
        { brute: 4, shaman: 2, spore: 6, runner: 6, wisp: 7 },
        { brute: 3, shaman: 3, runner: 10, mite: 8, wisp: 8 }
      ]
    },
    {
      id: 'L10', name: '长夜尽头', subtitle: '最后的守夜',
      tip: '终夜：古树守卫带着三层冰甲压过来，黎明时篝火必须剩 30% 以上才算守住',
      rule: {
        id: 'long-night', name: '霜封长夜',
        armor: { layers: 3, melt: 3, decay: 0, chillCap: 1.6, sealHeal: true },
        nightDrain: { every: 2.5, amount: 5, perLayer: 3, wardBlock: 0 },
        resist: { flame: 0.35 },
        perks: ['bowPower', 'critEdge'],
        finishHp: 0.28,
        tip: '终夜首领披着长夜冰甲（每层累计冻结 3 秒才裂），副首领随后压上；黎明时篝火剩 ≥30% 才算赢'
      },
      pool: ['spear', 'bow', 'flame', 'frost', 'herb', 'haste'],
      typeLimit: 4, countLimit: 4, layout: 'cross',
      startCoins: 190, hpScale: 3.0, flow: '终局',
      waves: [
        { mite: 9, runner: 6 },
        { spore: 6, runner: 8, brute: 1 },
        { brute: 3, shaman: 2, mite: 8 },
        { runner: 11, spore: 7, shaman: 2 },
        { brute: 4, shaman: 3, spore: 6, runner: 7 },
        { treant: 1, brute: 2, shaman: 2, runner: 8 },
        { treant: 1, brute: 3, shaman: 2, spore: 6, runner: 6 }
      ]
    },
    {
      id: 'L11', name: '环廊', subtitle: '大棋盘',
      tip: '环廊夜：10 格大棋盘，怪从四面绕远路进场——铺满外圈，别只守篝火旁',
      rule: {
        id: 'ring', name: '环廊回响',
        chargeChance: 0.55,
        chargeSpeed: 1.35,
        chargeDamage: 1.3,
        resist: { bow: 0.25 },
        perks: ['bowPower', 'critEdge'],
        tip: '棋盘扩到 5×3、四角封死，10 个可放置格；怪从四面绕行，外圈覆盖比中心堆叠更重要'
      },
      pool: ['spear', 'bow', 'flame', 'frost', 'herb', 'haste'],
      typeLimit: 5, countLimit: 6, layout: 'ring',
      startCoins: 150, hpScale: 4.1, flow: '峰值',
      waves: [
        { mite: 12, runner: 7 },
        { spore: 8, runner: 9, wisp: 5 },
        { brute: 3, shaman: 2, mite: 10, shieldling: 2 },
        { runner: 14, spore: 9, wisp: 8 },
        { brute: 5, shaman: 3, spore: 8, runner: 8 },
        { treant: 1, brute: 4, shaman: 3, runner: 10, wisp: 8 }
      ]
    },
    {
      id: 'L12', name: '错位', subtitle: '最后一盏灯',
      tip: '错位夜：只有 5 格、祭坛在右上，落石把左下封死；这一夜只奖励精准的阵容',
      rule: {
        id: 'stagger', name: '错位夜',
        altar: { index: 5 },
        chargeChance: 0.55,
        chargeSpeed: 1.3,
        chargeDamage: 1.3,
        resist: { spear: 0.25, frost: 0.15 },
        perks: ['critEdge', 'chillEdge'],
        tip: '只有 5 格，祭坛在右上（买下即 2 阶）；抗矛 25% / 抗霜 15%，用群伤与减速补'
      },
      pool: ['spear', 'bow', 'flame', 'frost', 'herb', 'haste'],
      typeLimit: 4, countLimit: 4, layout: 'stagger',
      startCoins: 118, hpScale: 4.4, flow: '终局',
      waves: [
        { mite: 10, runner: 6, shieldling: 2 },
        { spore: 7, runner: 8, wisp: 4 },
        { brute: 3, shaman: 2, mite: 9 },
        { runner: 12, spore: 8, wisp: 6, shieldling: 2 },
        { brute: 4, shaman: 3, grub: 2, runner: 8 },
        { treant: 1, brute: 3, shaman: 2, spore: 6, runner: 8 }
      ]
    },
    {
      id: 'L13', name: '窄道', subtitle: '精英长夜',
      tip: '窄道夜：5×2 两排走廊，只有 7 格；每只精英都带词缀，先认词缀再决定用矛还是霜',
      rule: {
        id: 'lane', name: '窄道夜',
        // 本关所有精英必带词缀：把 v2.14 的新机制摆到台面上考一次
        affixChance: 1,
        chargeChance: 0.6,
        chargeSpeed: 1.35,
        chargeDamage: 1.35,
        resist: { bow: 0.2, frost: 0.15 },
        perks: ['critEdge', 'bowPower'],
        tip: '棋盘是竖向 3×4 走廊，只有外圈 9 格；怪从四面压向窄道，精英 100% 带词缀'
          + '（铁壁血厚抗减速 / 疾行冲得快 / 再生要冻住打断），'
          + '携带 4 种符印，靠暴击与弓伤补输出'
      },
      pool: ['spear', 'bow', 'flame', 'frost', 'herb', 'haste'],
      typeLimit: 4, countLimit: 5, layout: 'lane',
      startCoins: 150, hpScale: 5.2, flow: '终局',
      waves: [
        { mite: 12, runner: 8 },
        { spore: 8, runner: 10, wisp: 6 },
        { brute: 4, shaman: 3, mite: 10, shieldling: 2 },
        { runner: 14, spore: 10, wisp: 8 },
        { brute: 6, shaman: 4, spore: 8, runner: 8, grub: 2 },
        { treant: 1, brute: 5, shaman: 4, runner: 10, wisp: 8 }
      ]
    }
  ];

  /**
   * 守夜人巡逻：沿布局给出的巡逻环走动（见 LAYOUTS.patrol），
   * 只有「进入格子」事件会触发反应与符印充能。
   */
  var HERO = {
    speed: PACE.heroSpeed, // 世界单位 / 秒（v2.13 从 5.2 放到 4.5，随 PACE 统一调整）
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

  /** 稀有度查询：返回稀有度定义（含颜色、成长加成与档位 index） */
  function rarityOf(type) {
    var def = SIGILS[type];
    if (!def) return null;
    for (var i = 0; i < RARITIES.length; i++) {
      if (RARITIES[i].id === def.rarity) {
        var hit = RARITIES[i];
        return {
          id: hit.id, name: hit.name, label: hit.label, color: hit.color,
          bg: hit.bg, ring: hit.ring, growthBonus: hit.growthBonus, index: i,
          text: hit.name + '·' + hit.label
        };
      }
    }
    return null;
  }

  /** 稀有度档位（0 = 白 … 5 = 彩），用于暴击率等数值计算 */
  function rarityIndex(type) {
    var rarity = rarityOf(type);
    return rarity ? rarity.index : 0;
  }

  /** 符印实际成长倍率：基础 growth + 稀有度加成（升级越多次，稀有度差距越明显） */
  function growthOf(type) {
    var def = SIGILS[type];
    if (!def) return 1;
    var rarity = rarityOf(type);
    return def.growth + (rarity ? rarity.growthBonus : 0);
  }

  /**
   * 暴击率（只有单体符印吃暴击）：
   * 基础 + 每阶 + 稀有度档位，命中被钉住的目标再翻倍，最后封顶。
   */
  function critChance(type, level, pinned) {
    if (CRIT.types.indexOf(type) < 0) return 0;
    var lv = clamp(Math.round(level || 1), 1, MAX_LEVEL);
    var chance = CRIT.base + CRIT.perLevel * (lv - 1) + CRIT.perRarity * rarityIndex(type);
    if (pinned) chance *= CRIT.pinMul;
    return clamp(chance, 0, CRIT.max);
  }

  /** 合成后的单件属性（等级 1..MAX_LEVEL），渲染与战斗共用 */
  function sigilStats(type, level) {
    var def = SIGILS[type];
    if (!def) return null;
    var lv = clamp(Math.round(level || 1), 1, MAX_LEVEL);
    var mult = Math.pow(growthOf(type), lv - 1);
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
    PACE: PACE,
    PACE_TIME: PACE_TIME,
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
    RARITIES: RARITIES,
    RARITY_ORDER: RARITY_ORDER,
    CRIT: CRIT,
    PIN: PIN,
    COMBO: COMBO,
    comboMul: comboMul,
    PERKS: PERKS,
    PERK_ORDER: PERK_ORDER,
    MAX_PERKS: MAX_PERKS,
    perksOf: perksOf,
    resistOf: resistOf,
    SIGILS: SIGILS,
    SIGIL_ORDER: SIGIL_ORDER,
    SYNERGIES: SYNERGIES,
    synergyOf: synergyOf,
    TIERS: TIERS,
    ENEMIES: ENEMIES,
    ENEMY_ORDER: ENEMY_ORDER,
    ELITE_AFFIXES: ELITE_AFFIXES,
    ELITE_AFFIX_CHANCE: ELITE_AFFIX_CHANCE,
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
    rarityOf: rarityOf,
    rarityIndex: rarityIndex,
    growthOf: growthOf,
    critChance: critChance,
    enemyStats: enemyStats,
    priceOf: priceOf,
    sellValue: sellValue,
    waveComp: waveComp,
    waveSize: waveSize,
    buildWave: buildWave
  };
}));

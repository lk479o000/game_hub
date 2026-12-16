/**
 * 全部可调数值集中在此：兵种、克制、卡牌（含级别）、城池类型、多人地图、10 关。
 * 本轮规则重做：删除双方主城，具名城池即城池；2~5 人地图；人口填充与城池升级。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.InkSiege = root.InkSiege || {};
    root.InkSiege.Config = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var WORLD = { w: 600, h: 980 };

  var RULE = {
    duration: 180,
    baseInk: 0.8,
    startInk: 6,
    maxInk: 10,
    refreshCost: 1,
    handSize: 3,
    deployCd: 0.35,
    inkDrainRate: 3.2,
    counterStrong: 1.65,
    counterWeak: 0.62,
    sight: 150,
    absorbRadius: 44,
    cityRadius: 30,
    cityRuleRadius: 96,
    production: [9.0, 7.2, 5.76, 4.608],
    garrisonCap: [4, 6, 8, 12],
    cityHp: [420, 620, 880, 1200],
    citySiege: 3.4,
    popNeed: [3, 4, 6, 9],
    neutralBase: 3,
    finalSeconds: 30,
    finalBoost: 1.5,
    towerLife: 30,
    queueMax: 3,
    deckSize: 8,
    startCities: 2,
    startUnits: 3
  };

  /** 五兵种：墨量=血量；克制环 + 剑侠的特性抗性。 */
  var CLASSES = {
    spear: { id: 'spear', name: '枪', full: '枪兵', ink: 3.2, speed: 62, range: 26, art: 'spear' },
    cav: { id: 'cav', name: '骑', full: '骑兵', ink: 4.3, speed: 96, range: 24, art: 'cav' },
    shield: { id: 'shield', name: '盾', full: '盾兵', ink: 5.3, speed: 50, range: 24, art: 'shield' },
    bow: { id: 'bow', name: '弓', full: '弓兵', ink: 2.7, speed: 58, range: 94, art: 'bow' },
    sword: { id: 'sword', name: '剑', full: '剑侠', ink: 3.4, speed: 114, range: 24, art: 'sword' }
  };

  /** 枪克骑、骑克盾、盾克弓、弓克枪；剑侠克弓、怕枪（高机动近战的特化）。 */
  var COUNTER = { spear: 'cav', cav: 'shield', shield: 'bow', bow: 'spear' };

  function counterMultiplier(a, b) {
    if (!a || !b) return 1;
    if (COUNTER[a] === b) return RULE.counterStrong;
    if (COUNTER[b] === a) return RULE.counterWeak;
    if (a === 'sword' && b === 'bow') return 1.4;
    if (a === 'bow' && b === 'sword') return 0.72;
    if (a === 'sword' && b === 'spear') return 0.78;
    if (a === 'spear' && b === 'sword') return 1.22;
    return 1;
  }

  function counterOf(cls) {
    if (cls === 'sword') return 'spear';
    if (cls === 'spear') return 'bow';
    var keys = Object.keys(COUNTER);
    for (var i = 0; i < keys.length; i++) if (COUNTER[keys[i]] === cls) return keys[i];
    return 'spear';
  }

  /** 城池类型：决定产出兵种与全势力加成（同类型取最高）。 */
  var CITY_TYPES = {
    attack: { id: 'attack', label: '攻', title: '攻击城', desc: '全军伤害 +15%~24%', tint: '#a5352c', produce: 'sword' },
    defense: { id: 'defense', label: '守', title: '防御城', desc: '全军减伤 +15%~24%', tint: '#2c5459', produce: 'shield' },
    resource: { id: 'resource', label: '粮', title: '资源城', desc: '回墨 +0.25~0.4/秒', tint: '#8a6a24', produce: 'spear' },
    speed: { id: 'speed', label: '驿', title: '驿站', desc: '全军移速 +10%~16%', tint: '#4a6b3a', produce: 'cav' },
    archery: { id: 'archery', label: '弩', title: '弩城', desc: '城池自动放箭', tint: '#5b4a6e', produce: 'bow' },
    medic: { id: 'medic', label: '医', title: '医城', desc: '脱战部队回墨', tint: '#7a5a3a', produce: 'shield' },
    central: { id: 'central', label: '要', title: '中央大城', desc: '三系加成 + 自动放箭', tint: '#3c3a3f', produce: 'sword' }
  };

  var CARD_CAT = {
    unit: { label: '兵卡', tint: '#2f6f8f', deep: '#173d52' },
    tower: { label: '塔卡', tint: '#6b4a86', deep: '#3a2450' },
    spell: { label: '技卡', tint: '#a5352c', deep: '#5c1a15' }
  };

  /** 额外兵种：野怪/鬼兵/野猪（只在卡牌里出现，不参与常规克制环）。 */
  CLASSES.boar = { id: 'boar', name: '猪', full: '野猪', ink: 4.6, speed: 86, range: 26, art: 'boar' };
  CLASSES.ghost = { id: 'ghost', name: '鬼', full: '鬼兵', ink: 2.0, speed: 122, range: 24, art: 'ghost' };
  CLASSES.beast = { id: 'beast', name: '兽', full: '野怪', ink: 3.0, speed: 70, range: 26, art: 'beast' };

  /**
   * 卡牌：按参照包《墨战》的卡池还原为 10 塔 / 9 兵 / 15 技（共 34 家族）。
   * tiers 按级别取数组下标（只有 1~2 级的家族取最后一档），tierNames 是各级改名。
   * target: city 需选己方城池 / enemy 选区域 / ally 选区域
   * cost 由参照 t3 的价格档推演：10/20/50/100/200 -> 2/3/4/5/6（见 data/tables.json derived.cardCost）。
   */
  var CARDS = {
    /* ---- 兵卡 9 ---- */
    levy: {
      id: 'levy', cat: 'unit', cls: 'spear', name: '征兵卡', cost: 5, target: 'city',
      tiers: { count: [3, 4, 5] }, brief: '3/4/5 枪兵 · 克骑'
    },
    archer: {
      id: 'archer', cat: 'unit', cls: 'bow', name: '弓兵卡', cost: 4, target: 'city',
      tiers: { count: [2, 3, 4] }, brief: '2/3/4 弓兵 · 克枪'
    },
    guard: {
      id: 'guard', cat: 'unit', cls: 'shield', name: '护盾卡', cost: 3, target: 'city',
      tiers: { count: [2, 3, 4] }, brief: '2/3/4 盾兵 · 克弓'
    },
    wall: {
      id: 'wall', cat: 'unit', kind: 'fortify', name: '城防卡', cost: 4, target: 'city',
      tiers: { heal: [120, 180, 260] }, brief: '目标城补城墙 · 回血'
    },
    coolie: {
      id: 'coolie', cat: 'unit', cls: 'spear', name: '壮丁卡', cost: 5, target: 'city',
      tiers: { count: [4, 5, 7] }, brief: '4/5/7 壮丁 · 便宜量大'
    },
    quick: {
      id: 'quick', cat: 'unit', kind: 'summonAny', name: '速召卡', cost: 3, target: 'city',
      tiers: { count: [2, 3, 4] }, brief: '该城立刻召出本城兵种'
    },
    drill: {
      id: 'drill', cat: 'unit', kind: 'train', name: '练兵卡', cost: 3, target: 'city',
      tiers: { duration: [10, 12, 14], boost: [0.34, 0.28, 0.22] }, brief: '该城出兵加速'
    },
    elite: {
      id: 'elite', cat: 'unit', cls: 'sword', name: '雄兵卡', cost: 3, target: 'city',
      tiers: { count: [2, 3, 4] }, brief: '2/3/4 剑侠 · 高机动近战'
    },
    rider: {
      id: 'rider', cat: 'unit', cls: 'cav', name: '骑兵卡', cost: 4, target: 'city',
      tiers: { count: [2, 3, 4] }, brief: '2/3/4 骑兵 · 克盾'
    },

    /* ---- 塔卡 10 ---- */
    arrow: {
      id: 'arrow', cat: 'tower', name: '箭塔卡', cost: 3, target: 'city',
      tiers: { interval: [1.05, 0.88, 0.72], damage: [1.0, 1.35, 1.75], range: [118, 128, 140], ink: [14, 16, 18] },
      brief: '速射 · 守城'
    },
    crossbow: {
      id: 'crossbow', cat: 'tower', name: '弩塔卡', cost: 4, target: 'city',
      tiers: { interval: [1.5, 1.3, 1.1], damage: [1.6, 2.1, 2.7], range: [150, 165, 180], ink: [16, 18, 21] },
      brief: '远弩 · 单体重击'
    },
    dart: {
      id: 'dart', cat: 'tower', name: '镖塔卡', cost: 3, target: 'city',
      tiers: { interval: [0.45, 0.38, 0.30], damage: [0.5, 0.66, 0.85], range: [110, 120, 130], ink: [13, 15, 17] },
      brief: '掷镖 · 高频骚扰'
    },
    cannon: {
      id: 'cannon', cat: 'tower', name: '炮塔卡', cost: 5, target: 'city',
      tiers: { interval: [2.8, 2.4, 2.0], damage: [2.4, 3.1, 4.0], range: [176, 190, 205], ink: [20, 22, 25], splash: [52, 58, 66] },
      brief: '远投 · 溅射'
    },
    claw: {
      id: 'claw', cat: 'tower', name: '鬼爪塔卡', cost: 6, target: 'city',
      tiers: { interval: [1.9, 1.6, 1.35], damage: [2.2, 2.9, 3.7], range: [96, 104, 112], ink: [18, 20, 23] },
      brief: '鬼爪 · 近身重击'
    },
    bowup: {
      id: 'bowup', cat: 'tower', name: '升弓塔卡', cost: 3, target: 'city',
      tiers: { interval: [1.7, 1.5, 1.3], damage: [1.4, 1.8, 2.3], range: [168, 182, 196], ink: [17, 19, 22] },
      brief: '抛射 · 超远射程'
    },
    flame: {
      id: 'flame', cat: 'tower', name: '喷火塔卡', cost: 5, target: 'city',
      tiers: { interval: [0.9, 0.78, 0.66], damage: [0.9, 1.2, 1.55], range: [84, 92, 100], ink: [15, 17, 20], splash: [40, 46, 52] },
      brief: '喷火 · 近距溅射'
    },
    bolt: {
      id: 'bolt', cat: 'tower', name: '闪电塔卡', cost: 5, target: 'city',
      tiers: { interval: [2.2, 1.9, 1.6], damage: [2.0, 2.6, 3.3], range: [140, 152, 164], ink: [19, 21, 24] },
      brief: '落雷 · 高伤'
    },
    musket: {
      id: 'musket', cat: 'tower', name: '火枪塔卡', cost: 4, target: 'city',
      tiers: { interval: [1.25, 1.05, 0.88], damage: [1.3, 1.7, 2.2], range: [132, 144, 156], ink: [15, 17, 20] },
      brief: '火铳 · 中距点射'
    },
    repeater: {
      id: 'repeater', cat: 'tower', name: '连铳塔卡', cost: 6, target: 'city',
      tiers: { interval: [0.5, 0.42, 0.34], damage: [0.62, 0.82, 1.05], range: [130, 140, 152], ink: [16, 18, 21] },
      brief: '连铳 · 扫兵'
    },

    /* ---- 技卡 15 ---- */
    convert: {
      id: 'convert', cat: 'spell', kind: 'convert', name: '劝降', cost: 3, target: 'enemy',
      tiers: { radius: [90, 105, 120], count: [2, 3, 4] },
      tierNames: ['劝降', '离间计', '招降纳顺'], brief: '范围内敌兵倒戈'
    },
    reorg: {
      id: 'reorg', cat: 'spell', kind: 'reorg', name: '重组', cost: 3, target: 'city',
      tiers: { heal: [140, 200, 280], pop: [2, 3, 4] },
      tierNames: ['重组', '重组令', '重振旗鼓'], brief: '该城修城 + 补人口'
    },
    rocket: {
      id: 'rocket', cat: 'spell', kind: 'rocket', name: '火箭', cost: 3, target: 'enemy',
      tiers: { radius: [82, 92, 104], damage: [3.0, 4.2, 5.8], siege: [90, 140, 200] },
      tierNames: ['火箭', '火箭烈', '火箭狂轰'], brief: '范围伤害 · 攻城'
    },
    boar: {
      id: 'boar', cat: 'spell', kind: 'boar', name: '野猪', cost: 4, target: 'enemy',
      tiers: { count: [1, 2] },
      tierNames: ['野猪', '玉石俱焚'], brief: '放野猪冲阵'
    },
    mine: {
      id: 'mine', cat: 'spell', kind: 'mine', name: '地雷', cost: 2, target: 'enemy',
      tiers: { count: [2, 3, 4], damage: [3, 4.5, 6], radius: [46, 52, 60] },
      tierNames: ['地雷', '地雷阵', '平地惊雷'], brief: '布雷 · 踩中炸'
    },
    ghost: {
      id: 'ghost', cat: 'spell', kind: 'ghost', name: '百鬼夜行', cost: 6, target: 'enemy',
      tiers: { count: [5, 5, 5] },
      tierNames: ['百鬼夜行'], brief: '召一队鬼兵'
    },
    volley: {
      id: 'volley', cat: 'spell', kind: 'volley', name: '射手', cost: 3, target: 'ally',
      tiers: { duration: [8, 10, 12], boost: [0.45, 0.35, 0.28] },
      tierNames: ['射手', '射手营', '全军射击'], brief: '全城箭塔加速'
    },
    chain: {
      id: 'chain', cat: 'spell', kind: 'chain', name: '连营', cost: 2, target: 'enemy',
      tiers: { count: [2, 3, 4], damage: [1.5, 2, 2.6] },
      tierNames: ['连营', '连环营', '烽火连营'], brief: '各城连锁齐射'
    },
    reinforce: {
      id: 'reinforce', cat: 'spell', kind: 'reinforce', name: '援军', cost: 3, target: 'city',
      tiers: { count: [4, 5, 7] },
      tierNames: ['援军', '援军营', '天降神兵'], brief: '目标城立刻补兵'
    },
    march: {
      id: 'march', cat: 'spell', kind: 'haste', name: '行军', cost: 3, target: 'ally',
      tiers: { radius: [100, 114, 130], duration: [6, 7, 8], boost: [0.5, 0.6, 0.75] },
      tierNames: ['行军', '急行军', '神速行军'], brief: '范围友军加速'
    },
    ward: {
      id: 'ward', cat: 'spell', kind: 'ward', name: '卫兵', cost: 2, target: 'city',
      tiers: { count: [3, 4, 5], heal: [90, 140, 200] },
      tierNames: ['卫兵', '卫兵营', '卫兵满营'], brief: '该城回血 + 出卫兵'
    },
    charge: {
      id: 'charge', cat: 'spell', kind: 'charge', name: '一马当先', cost: 4, target: 'ally',
      tiers: { radius: [110, 110, 110], duration: [8, 8, 8], boost: [0.8, 0.8, 0.8], atk: [1.4, 1.4, 1.4] },
      tierNames: ['一马当先'], brief: '近战猛冲 · 提速加攻'
    },
    firepit: {
      id: 'firepit', cat: 'spell', kind: 'firepit', name: '防护火坑', cost: 4, target: 'ally',
      tiers: { radius: [80, 80, 80], damage: [2.4, 2.4, 2.4], duration: [10, 10, 10] },
      tierNames: ['防护火坑'], brief: '布火坑 · 灼烧来敌'
    },
    monster: {
      id: 'monster', cat: 'spell', kind: 'monster', name: '野怪', cost: 3, target: 'enemy',
      tiers: { count: [3, 4, 6], ink: [2.5, 3, 3.5] },
      tierNames: ['野怪', '野怪营', '野怪围城'], brief: '放野怪乱场'
    },
    vanguard: {
      id: 'vanguard', cat: 'spell', kind: 'vanguard', name: '先锋', cost: 3, target: 'city',
      tiers: { count: [3, 4, 5] },
      tierNames: ['先锋', '先锋营', '气贯长虹'], brief: '最前线的城出先锋'
    }
  };

  var CARD_IDS = [
    'levy', 'archer', 'guard', 'wall', 'coolie', 'quick', 'drill', 'elite', 'rider',
    'arrow', 'crossbow', 'dart', 'cannon', 'claw', 'bowup', 'flame', 'bolt', 'musket', 'repeater',
    'convert', 'reorg', 'rocket', 'boar', 'mine', 'ghost', 'volley', 'chain',
    'reinforce', 'march', 'ward', 'charge', 'firepit', 'monster', 'vanguard'
  ];

  var DEFAULT_DECK = [
    'levy', 'archer', 'rider', 'arrow', 'cannon', 'rocket', 'march', 'reinforce'
  ];

  /** 卡牌级别的显示名。 */
  var CARD_LEVELS = ['I', 'II', 'III'];

  /** 卡面图标：id -> art 名（render/units.js 里逐个绘制，全部自绘）。 */
  var CARD_ART = {
    levy: 'spear', archer: 'bow', guard: 'shield', wall: 'wall', coolie: 'militia',
    quick: 'conscript', drill: 'train', elite: 'sword', rider: 'scout',
    arrow: 'arrowTower', crossbow: 'crossbow', dart: 'dart', cannon: 'catapult',
    claw: 'claw', bowup: 'bowup', flame: 'fire', bolt: 'bolt', musket: 'musketTower', repeater: 'repeater',
    convert: 'convert', reorg: 'reorg', rocket: 'rocket', boar: 'boar', mine: 'snare',
    ghost: 'ghost', volley: 'rain', chain: 'chain', reinforce: 'reinforce', march: 'march',
    ward: 'ward', charge: 'charge', firepit: 'firepit', monster: 'beast', vanguard: 'vanguard'
  };

  function cardTier(cardId, level) {
    var card = CARDS[cardId];
    if (!card) return null;
    var idx = Math.max(0, Math.min(2, (level || 1) - 1));
    var out = {
      id: card.id, cat: card.cat, kind: card.kind || '', name: card.name, cost: card.cost,
      target: card.target, cls: card.cls, brief: card.brief, level: idx + 1,
      art: card.art || CARD_ART[card.id] || 'spear'
    };
    for (var key in card.tiers) {
      if (!Object.prototype.hasOwnProperty.call(card.tiers, key)) continue;
      var arr = card.tiers[key];
      out[key] = arr[Math.min(idx, arr.length - 1)];
    }
    if (card.tierNames) {
      out.tierName = card.tierNames[Math.min(idx, card.tierNames.length - 1)];
      out.fullName = out.tierName;
    } else {
      out.fullName = card.name;
    }
    return out;
  }

  /* ---------------- 地图 ---------------- */

  function city(id, name, x, y, type, level) {
    return { id: id, name: name, x: x, y: y, type: type, level: level };
  }

  /**
   * 地图：capacity 为容量；startPool 为「可被默认占领」的城池 id；
   * 每名玩家开局从 startPool 里随机抽 startCities 座（互不重复）。
   */
  var MAPS = {
    ford: {
      id: 'ford', name: '双雄·渡口', capacity: 2,
      cities: [
        city('tianshui', '天水', 0.14, 0.30, 'attack', 1),
        city('youzhou', '幽州', 0.86, 0.30, 'defense', 1),
        city('hanzhong', '汉中', 0.20, 0.62, 'resource', 1),
        city('wujun', '吴郡', 0.80, 0.62, 'speed', 1),
        city('yongchang', '永昌', 0.30, 0.84, 'medic', 0),
        city('jianning', '建宁', 0.70, 0.84, 'archery', 0),
        city('luoyang', '洛阳', 0.50, 0.47, 'central', 3)
      ],
      startPool: ['tianshui', 'youzhou', 'hanzhong', 'wujun']
    },
    pass: {
      id: 'pass', name: '双雄·关隘', capacity: 2,
      cities: [
        city('liangzhou', '凉州', 0.16, 0.24, 'defense', 1),
        city('jiaozhou', '交州', 0.84, 0.24, 'attack', 1),
        city('tianshui', '天水', 0.12, 0.56, 'resource', 1),
        city('wujun', '吴郡', 0.88, 0.56, 'archery', 1),
        city('xiangyang', '襄阳', 0.32, 0.72, 'attack', 0),
        city('xuchang', '许昌', 0.68, 0.72, 'defense', 0),
        city('hanzhong', '汉中', 0.50, 0.30, 'speed', 2),
        city('luoyang', '洛阳', 0.50, 0.54, 'central', 3)
      ],
      startPool: ['liangzhou', 'jiaozhou', 'tianshui', 'wujun']
    },
    tripod: {
      id: 'tripod', name: '三足·鼎立', capacity: 3,
      cities: [
        city('tianshui', '天水', 0.18, 0.22, 'attack', 1),
        city('youzhou', '幽州', 0.82, 0.22, 'defense', 1),
        city('yongchang', '永昌', 0.50, 0.86, 'speed', 1),
        city('hanzhong', '汉中', 0.16, 0.60, 'resource', 1),
        city('wujun', '吴郡', 0.84, 0.60, 'archery', 1),
        city('xiangyang', '襄阳', 0.34, 0.42, 'medic', 0),
        city('xuchang', '许昌', 0.66, 0.42, 'defense', 0),
        city('luoyang', '洛阳', 0.50, 0.55, 'central', 3)
      ],
      startPool: ['tianshui', 'youzhou', 'yongchang', 'hanzhong', 'wujun', 'xiangyang']
    },
    river: {
      id: 'river', name: '三足·河洛', capacity: 3,
      cities: [
        city('liangzhou', '凉州', 0.14, 0.26, 'defense', 1),
        city('jiaozhou', '交州', 0.86, 0.26, 'attack', 1),
        city('yongchang', '永昌', 0.50, 0.88, 'attack', 1),
        city('tianshui', '天水', 0.20, 0.56, 'speed', 1),
        city('wujun', '吴郡', 0.80, 0.56, 'resource', 1),
        city('hanzhong', '汉中', 0.30, 0.34, 'medic', 0),
        city('xuchang', '许昌', 0.70, 0.34, 'archery', 0),
        city('xiangyang', '襄阳', 0.36, 0.74, 'defense', 0),
        city('jianning', '建宁', 0.64, 0.74, 'attack', 0),
        city('luoyang', '洛阳', 0.50, 0.52, 'central', 3)
      ],
      startPool: ['liangzhou', 'jiaozhou', 'yongchang', 'tianshui', 'wujun', 'hanzhong']
    },
    four: {
      id: 'four', name: '四方·中原', capacity: 4,
      cities: [
        city('tianshui', '天水', 0.16, 0.20, 'attack', 1),
        city('youzhou', '幽州', 0.84, 0.20, 'defense', 1),
        city('yongchang', '永昌', 0.16, 0.80, 'resource', 1),
        city('jianning', '建宁', 0.84, 0.80, 'speed', 1),
        city('hanzhong', '汉中', 0.20, 0.50, 'medic', 0),
        city('wujun', '吴郡', 0.80, 0.50, 'archery', 0),
        city('xiangyang', '襄阳', 0.36, 0.34, 'defense', 0),
        city('xuchang', '许昌', 0.64, 0.34, 'attack', 0),
        city('liangzhou', '凉州', 0.36, 0.68, 'speed', 0),
        city('jiaozhou', '交州', 0.64, 0.68, 'resource', 0),
        city('luoyang', '洛阳', 0.50, 0.50, 'central', 3)
      ],
      startPool: ['tianshui', 'youzhou', 'yongchang', 'jianning', 'hanzhong', 'wujun', 'xiangyang', 'xuchang']
    },
    field: {
      id: 'field', name: '四方·四征', capacity: 4,
      cities: [
        city('liangzhou', '凉州', 0.12, 0.30, 'defense', 1),
        city('youzhou', '幽州', 0.88, 0.30, 'attack', 1),
        city('yongchang', '永昌', 0.12, 0.72, 'resource', 1),
        city('jiaozhou', '交州', 0.88, 0.72, 'archery', 1),
        city('tianshui', '天水', 0.30, 0.16, 'attack', 0),
        city('wujun', '吴郡', 0.70, 0.16, 'defense', 0),
        city('hanzhong', '汉中', 0.30, 0.86, 'speed', 0),
        city('jianning', '建宁', 0.70, 0.86, 'medic', 0),
        city('xiangyang', '襄阳', 0.30, 0.52, 'resource', 1),
        city('xuchang', '许昌', 0.70, 0.52, 'speed', 1),
        city('luoyang', '洛阳', 0.50, 0.48, 'central', 3)
      ],
      startPool: ['liangzhou', 'youzhou', 'yongchang', 'jiaozhou', 'tianshui', 'wujun', 'hanzhong', 'jianning']
    },
    warlords: {
      id: 'warlords', name: '五路·群雄', capacity: 5,
      cities: [
        city('tianshui', '天水', 0.14, 0.18, 'attack', 1),
        city('youzhou', '幽州', 0.86, 0.18, 'defense', 1),
        city('yongchang', '永昌', 0.10, 0.58, 'resource', 1),
        city('jianning', '建宁', 0.90, 0.58, 'archery', 1),
        city('hanzhong', '汉中', 0.50, 0.88, 'speed', 1),
        city('wujun', '吴郡', 0.26, 0.36, 'medic', 0),
        city('xuchang', '许昌', 0.74, 0.36, 'attack', 0),
        city('xiangyang', '襄阳', 0.26, 0.72, 'defense', 0),
        city('jiaozhou', '交州', 0.74, 0.72, 'resource', 0),
        city('liangzhou', '凉州', 0.50, 0.16, 'attack', 0),
        city('luoyang', '洛阳', 0.50, 0.52, 'central', 3)
      ],
      startPool: ['tianshui', 'youzhou', 'yongchang', 'jianning', 'hanzhong', 'wujun', 'xuchang', 'xiangyang', 'jiaozhou', 'liangzhou']
    },
    chase: {
      id: 'chase', name: '五路·逐鹿', capacity: 5,
      cities: [
        city('liangzhou', '凉州', 0.12, 0.30, 'defense', 1),
        city('jiaozhou', '交州', 0.88, 0.30, 'attack', 1),
        city('tianshui', '天水', 0.12, 0.70, 'attack', 1),
        city('wujun', '吴郡', 0.88, 0.70, 'defense', 1),
        city('yongchang', '永昌', 0.50, 0.90, 'resource', 1),
        city('youzhou', '幽州', 0.36, 0.20, 'speed', 0),
        city('jianning', '建宁', 0.64, 0.20, 'medic', 0),
        city('hanzhong', '汉中', 0.22, 0.50, 'archery', 0),
        city('xuchang', '许昌', 0.78, 0.50, 'resource', 0),
        city('xiangyang', '襄阳', 0.36, 0.74, 'defense', 0),
        city('luoyang', '洛阳', 0.50, 0.50, 'central', 3)
      ],
      startPool: ['liangzhou', 'jiaozhou', 'tianshui', 'wujun', 'yongchang', 'youzhou', 'jianning', 'hanzhong', 'xuchang', 'xiangyang']
    }
  };

  var MAP_IDS = Object.keys(MAPS);

  /**
   * 按人数选图：优先容量恰好的图；人数少于容量也可随机到（需求 2）。
   */
  function pickMap(players, rng) {
    var exact = MAP_IDS.filter(function (id) { return MAPS[id].capacity === players; });
    var bigger = MAP_IDS.filter(function (id) { return MAPS[id].capacity > players; });
    var pool = exact.concat(bigger);
    if (!pool.length) pool = MAP_IDS.slice();
    var r = rng ? rng.next() : Math.random();
    return MAPS[pool[Math.floor(r * pool.length) % pool.length]];
  }

  /* ---------------- 10 关（人数曲线） ---------------- */

  var LEVELS = [
    { id: 1, name: '新手关 1/3', officer: '初级军士', players: 2, aiSkill: 1, duration: 110, guide: true, tutorial: '选一队兵，点地面移动去占空城' },
    { id: 2, name: '新手关 2/3', officer: '初级军士', players: 2, aiSkill: 1, duration: 120, guide: true, tutorial: '兵走进空城会变人口，填满就归你' },
    { id: 3, name: '新手关 3/3', officer: '初级军士', players: 2, aiSkill: 2, duration: 130, guide: true, tutorial: '人口填满可升级城池，等级越高出兵越快' },
    { id: 4, name: '乡勇·壹', officer: '初级军士', players: 2, aiSkill: 3, duration: 150 },
    { id: 5, name: '乡勇·贰', officer: '中级军士', players: 3, aiSkill: 4, duration: 165 },
    { id: 6, name: '伍长', officer: '中级军士', players: 3, aiSkill: 5, duration: 180 },
    { id: 7, name: '什长', officer: '中级军士', players: 4, aiSkill: 6, duration: 180 },
    { id: 8, name: '校尉', officer: '高级军士', players: 4, aiSkill: 7, duration: 180 },
    { id: 9, name: '中郎将', officer: '高级军士', players: 5, aiSkill: 8, duration: 180 },
    { id: 10, name: '大将军', officer: '高级军士', players: 5, aiSkill: 10, duration: 180 }
  ];

  var AI_NAMES = ['墨十三', '陈仓客', '白袍小将', '断水', '青崖', '洛水书生', '铁面', '孤城', '夜不收', '踏营'];

  /** 势力颜色：0 玩家=墨黑，其余为朱红/赭黄/青绿/靛紫（全部自创配色）。 */
  var FACTION_COLORS = ['#1e1a17', '#a5352c', '#8a6a24', '#3f6b4a', '#4a4a72'];
  var FACTION_TINTS = ['#4a443d', '#c7645a', '#b89a56', '#6b9678', '#7a7aa8'];
  var FACTION_NAMES = ['我', '朱', '赭', '青', '靛'];

  var OFFICER_RANK = { 1: '乡勇', 4: '亭长', 6: '军侯', 8: '校尉', 10: '中郎将' };

  function levelById(id) {
    for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === id) return LEVELS[i];
    return LEVELS[LEVELS.length - 1];
  }

  function cardsOfCat(cat) {
    return CARD_IDS.filter(function (id) { return CARDS[id].cat === cat; });
  }

  function validateDeck(ids) {
    if (!ids || ids.length !== RULE.deckSize) return false;
    var seen = {};
    var units = 0;
    for (var i = 0; i < ids.length; i++) {
      var c = CARDS[ids[i]];
      if (!c || seen[ids[i]]) return false;
      seen[ids[i]] = true;
      if (c.cat === 'unit') units++;
    }
    return units >= 2;
  }

  return {
    WORLD: WORLD,
    RULE: RULE,
    CLASSES: CLASSES,
    COUNTER: COUNTER,
    counterMultiplier: counterMultiplier,
    counterOf: counterOf,
    CITY_TYPES: CITY_TYPES,
    CARDS: CARDS,
    CARD_IDS: CARD_IDS,
    CARD_LEVELS: CARD_LEVELS,
    CARD_ART: CARD_ART,
    DEFAULT_DECK: DEFAULT_DECK,
    cardTier: cardTier,
    CARD_CAT: CARD_CAT,
    MAPS: MAPS,
    MAP_IDS: MAP_IDS,
    pickMap: pickMap,
    LEVELS: LEVELS,
    AI_NAMES: AI_NAMES,
    FACTION_COLORS: FACTION_COLORS,
    FACTION_TINTS: FACTION_TINTS,
    FACTION_NAMES: FACTION_NAMES,
    OFFICER_RANK: OFFICER_RANK,
    levelById: levelById,
    cardsOfCat: cardsOfCat,
    validateDeck: validateDeck
  };
}));

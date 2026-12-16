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
    production: [9.0, 7.2, 5.6, 4.3],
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

  /**
   * 卡牌：tiers 是 I/II/III 三个级别（级别越高效果越好）。
   * target: city 需选己方城池 / enemy 选区域 / ally 选区域
   */
  var CARDS = {
    spear_camp: {
      id: 'spear_camp', cat: 'unit', cls: 'spear', name: '枪兵营', cost: 4, target: 'city',
      tiers: { count: [4, 5, 6] }, brief: '4/5/6 枪兵 · 克骑'
    },
    cav_camp: {
      id: 'cav_camp', cat: 'unit', cls: 'cav', name: '骑兵营', cost: 5, target: 'city',
      tiers: { count: [3, 4, 5] }, brief: '3/4/5 骑兵 · 克盾'
    },
    shield_camp: {
      id: 'shield_camp', cat: 'unit', cls: 'shield', name: '盾兵营', cost: 5, target: 'city',
      tiers: { count: [4, 5, 6] }, brief: '4/5/6 盾兵 · 克弓'
    },
    sword_camp: {
      id: 'sword_camp', cat: 'unit', cls: 'sword', name: '剑侠营', cost: 5, target: 'city',
      tiers: { count: [3, 4, 5] }, brief: '高机动近战 · 克弓怕枪'
    },
    arrow_tower: {
      id: 'arrow_tower', cat: 'tower', name: '箭塔', cost: 5, target: 'city',
      tiers: { interval: [1.05, 0.88, 0.72], damage: [1.0, 1.35, 1.75], range: [118, 128, 140], ink: [14, 16, 18] },
      brief: '速射 · 守城'
    },
    gun_tower: {
      id: 'gun_tower', cat: 'tower', name: '机枪塔', cost: 6, target: 'city',
      tiers: { interval: [0.5, 0.42, 0.34], damage: [0.62, 0.82, 1.05], range: [130, 140, 152], ink: [15, 17, 20] },
      brief: '连发 · 扫兵'
    },
    catapult_tower: {
      id: 'catapult_tower', cat: 'tower', name: '投石塔', cost: 7, target: 'city',
      tiers: { interval: [2.8, 2.4, 2.0], damage: [2.4, 3.1, 4.0], range: [176, 190, 205], ink: [20, 22, 25], splash: [52, 58, 66] },
      brief: '远投 · 溅射'
    },
    rocket: {
      id: 'rocket', cat: 'spell', name: '火箭', cost: 4, target: 'enemy',
      tiers: { radius: [82, 92, 104], damage: [3.0, 4.2, 5.8], siege: [90, 140, 200] },
      brief: '范围伤害 · 攻城'
    },
    train: {
      id: 'train', cat: 'spell', name: '练兵加速', cost: 3, target: 'city',
      tiers: { duration: [10, 12, 14], boost: [0.5, 0.42, 0.34] },
      brief: '该城出兵加速'
    },
    conscript: {
      id: 'conscript', cat: 'spell', name: '强征壮丁', cost: 3, target: 'city',
      tiers: { count: [3, 4, 6] },
      brief: '该城立刻补兵'
    },
    heal: {
      id: 'heal', cat: 'spell', name: '医疗', cost: 3, target: 'ally',
      tiers: { radius: [96, 108, 120], amount: [2.2, 3.2, 4.5] },
      brief: '范围治疗友军'
    },
    march: {
      id: 'march', cat: 'spell', name: '神速行军', cost: 3, target: 'ally',
      tiers: { radius: [100, 114, 130], duration: [6, 7, 8], boost: [0.5, 0.6, 0.75] },
      brief: '范围友军加速'
    }
  };

  var CARD_IDS = [
    'spear_camp', 'cav_camp', 'shield_camp', 'sword_camp',
    'arrow_tower', 'gun_tower', 'catapult_tower',
    'rocket', 'train', 'conscript', 'heal', 'march'
  ];

  var DEFAULT_DECK = [
    'spear_camp', 'cav_camp', 'shield_camp', 'sword_camp',
    'arrow_tower', 'gun_tower', 'rocket', 'conscript'
  ];

  /** 卡牌三个级别的显示名。 */
  var CARD_LEVELS = ['I', 'II', 'III'];

  /** 卡面图标：id -> art 名（render/units.js 里逐个绘制）。 */
  var CARD_ART = {
    spear_camp: 'spear', cav_camp: 'cav', shield_camp: 'shield', sword_camp: 'sword',
    arrow_tower: 'arrowTower', gun_tower: 'musketTower', catapult_tower: 'catapult',
    rocket: 'rocket', train: 'train', conscript: 'conscript', heal: 'heal', march: 'march'
  };

  function cardTier(cardId, level) {
    var card = CARDS[cardId];
    if (!card) return null;
    var idx = Math.max(0, Math.min(2, (level || 1) - 1));
    var out = {
      id: card.id, cat: card.cat, name: card.name, cost: card.cost, target: card.target,
      cls: card.cls, brief: card.brief, level: idx + 1, art: card.art || CARD_ART[card.id] || 'spear'
    };
    for (var key in card.tiers) {
      if (!Object.prototype.hasOwnProperty.call(card.tiers, key)) continue;
      out[key] = card.tiers[key][idx];
    }
    if (card.tiers.count) out.count = card.tiers.count[idx];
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
    { id: 1, name: '新手关 1/3', officer: '初级军士', players: 2, aiSkill: 1, duration: 110, tutorial: '选一队兵，点地面移动去占空城' },
    { id: 2, name: '新手关 2/3', officer: '初级军士', players: 2, aiSkill: 1, duration: 120, tutorial: '兵走进空城会变人口，填满就归你' },
    { id: 3, name: '新手关 3/3', officer: '初级军士', players: 2, aiSkill: 2, duration: 130, tutorial: '人口填满可升级城池，等级越高出兵越快' },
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

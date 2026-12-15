/**
 * 全部可调数值集中在此：兵种、克制、卡牌、据点类型、地图、10 关难度曲线。
 * 改数值只改这里，战斗与 AI 都从这里读。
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

  /** 战场节奏（秒）。一局 2~3 分钟。 */
  var RULE = {
    duration: 180,
    baseInk: 0.75,          // 每秒自动回墨
    startInk: 5,
    maxInk: 10,
    refreshCost: 1,         // 重整手牌
    handSize: 3,
    deployCd: 0.3,
    inkDrainRate: 3.4,      // 每对敌兵每秒互溶的墨量
    counterStrong: 1.65,    // 克制方伤害倍率
    counterWeak: 0.62,      // 被克制方伤害倍率
    captureRadius: 66,
    captureRate: 0.30,      // 每秒基础占领进度
    captureInkRate: 0.012,  // 每点墨额外进度
    coreHp: 2400,
    coreDamagePerInk: 30,   // 一个兵冲到城门后整份墨化入城门造成的伤害
    coreHitRadius: 52,
    coreTowerRange: 150,
    coreTowerInterval: 1.25,
    coreTowerDamage: 1.7,
    rankSeconds: 45,        // 每 45 秒双方同时升一阶（公平强化）
    rankInk: 0.10,          // 每阶 +10% 墨（血量）
    rankDamage: 0.08,       // 每阶 +8% 攻城伤害
    maxRank: 4,
    towerLife: 30,
    queueMax: 3,
    deckSize: 8,
    wetTime: 4.0,           // 墨雨打湿的持续时间（可被火计引爆）
    comboSteam: 1.65,       // 火计打在湿身目标上的倍率
    slowFactor: 0.52,       // 绊马索减速比例
    slowDamage: 1.18,       // 迟滞目标承受伤害倍率
    bowWetBonus: 1.12,      // 弓兵打湿身目标加成（墨雨+弓的协同）
    wallDef: 0.45,          // 铁壁给友军的防御加成
    conscriptInk: 2.3       // 征兵令召来的乡勇单兵墨量
  };

  /**
   * 兵种：ink = 单兵墨量（血量），range = 出手距离（世界单位）。
   * 数量与 cost 由卡牌决定。
   */
  var CLASSES = {
    spear: { id: 'spear', name: '枪', full: '枪兵', ink: 3.2, speed: 62, range: 26, weight: 1.0, style: 'spear' },
    cav: { id: 'cav', name: '骑', full: '骑兵', ink: 4.4, speed: 98, range: 24, weight: 1.18, style: 'horse' },
    shield: { id: 'shield', name: '盾', full: '盾兵', ink: 5.2, speed: 50, range: 24, weight: 1.45, style: 'shield' },
    bow: { id: 'bow', name: '弓', full: '弓兵', ink: 2.7, speed: 58, range: 94, weight: 0.9, style: 'bow' }
  };

  /** 兵种克制：枪克骑、骑克盾、盾克弓、弓克枪。 */
  var COUNTER = { spear: 'cav', cav: 'shield', shield: 'bow', bow: 'spear' };

  function counterMultiplier(attacker, defender) {
    if (!attacker || !defender) return 1;
    if (COUNTER[attacker] === defender) return RULE.counterStrong;
    if (COUNTER[defender] === attacker) return RULE.counterWeak;
    return 1;
  }

  function counterOf(cls) {
    var keys = Object.keys(COUNTER);
    for (var i = 0; i < keys.length; i++) if (COUNTER[keys[i]] === cls) return keys[i];
    return 'spear';
  }

  /** 据点类型：同类型只取最高加成，不同类型相乘/相加（见 battle.recomputeBuffs）。 */
  var NODE_TYPES = {
    attack: { id: 'attack', label: '攻', title: '攻击据点', desc: '全军墨刃增伤', tint: '#a5352c' },
    defense: { id: 'defense', label: '守', title: '防御据点', desc: '全军墨甲增厚', tint: '#2c5459' },
    resource: { id: 'resource', label: '粮', title: '资源据点', desc: '回墨加快', tint: '#8a6a24' },
    speed: { id: 'speed', label: '驿', title: '驿站', desc: '全军行军加速', tint: '#4a6b3a' },
    archery: { id: 'archery', label: '弩', title: '弩楼', desc: '据点自动放箭', tint: '#5b4a6e' },
    medic: { id: 'medic', label: '医', title: '医馆', desc: '脱战部队缓慢回墨', tint: '#7a5a3a' },
    central: { id: 'central', label: '要', title: '中央要塞', desc: '三系加成 + 自动放箭', tint: '#3c3a3f' }
  };

  /**
   * 卡牌：
   * unit  → 派出一支 n 人的兵队（从己方城门出发，走到落点后压向最近的非我方据点）
   * tower → 落点起一座墨塔，自动射击，30 秒后化墨
   * skill → 落点立即生效的墨法（target: enemy 只打敌 / ally 只加友军 / point 召唤）
   * combo → 与另一张牌联动的说明（战斗内按触发条件结算，见 battle.castSkill）
   */
  var CARDS = {
    spear_camp: {
      id: 'spear_camp', cat: 'unit', cls: 'spear', name: '枪兵营', cost: 4, count: 4,
      art: 'spear', brief: '枪出如林 · 克骑'
    },
    cav_camp: {
      id: 'cav_camp', cat: 'unit', cls: 'cav', name: '骑兵营', cost: 5, count: 3,
      art: 'cav', brief: '轻骑突进 · 克盾'
    },
    shield_camp: {
      id: 'shield_camp', cat: 'unit', cls: 'shield', name: '盾兵营', cost: 5, count: 4,
      art: 'shield', brief: '铁壁横推 · 克弓'
    },
    bow_camp: {
      id: 'bow_camp', cat: 'unit', cls: 'bow', name: '弓兵营', cost: 4, count: 3,
      art: 'bow', brief: '隔空落墨 · 克枪'
    },
    militia_camp: {
      id: 'militia_camp', cat: 'unit', cls: 'spear', name: '乡勇营', cost: 2, count: 5,
      art: 'militia', brief: '廉价添油 · 抢点快', ink: 2.2, speed: 0.92
    },
    scout_camp: {
      id: 'scout_camp', cat: 'unit', cls: 'cav', name: '斥候队', cost: 3, count: 2,
      art: 'scout', brief: '两骑探路 · 抢空点', ink: 2.4, speed: 1.06
    },
    arrow_tower: {
      id: 'arrow_tower', cat: 'tower', name: '箭塔', cost: 5,
      tower: { interval: 1.0, damage: 1.05, range: 116, ink: 14 },
      art: 'arrowTower', brief: '速射 · 守点'
    },
    musket_tower: {
      id: 'musket_tower', cat: 'tower', name: '机枪塔', cost: 6,
      tower: { interval: 0.48, damage: 0.62, range: 130, ink: 15 },
      art: 'musketTower', brief: '连发 · 扫残兵'
    },
    catapult_tower: {
      id: 'catapult_tower', cat: 'tower', name: '投石车', cost: 7,
      tower: { interval: 2.8, damage: 2.5, range: 178, ink: 20, splash: 52 },
      art: 'catapult', brief: '远投 · 砸一窝'
    },
    ink_rain: {
      id: 'ink_rain', cat: 'skill', name: '墨雨', cost: 4,
      skill: { kind: 'rain', target: 'enemy', radius: 92, dps: 3.4, duration: 2.6, wet: true },
      art: 'rain', brief: '泼墨 · 打湿（配火计）', combo: 'wet'
    },
    fire_oil: {
      id: 'fire_oil', cat: 'skill', name: '火计', cost: 4,
      skill: { kind: 'fire', target: 'enemy', radius: 86, burst: 3.4, dps: 1.5, duration: 3.2 },
      art: 'fire', brief: '点燃 · 湿身则蒸腾', combo: 'steam'
    },
    snare: {
      id: 'snare', cat: 'skill', name: '绊马索', cost: 3,
      skill: { kind: 'snare', target: 'enemy', radius: 94, duration: 3.4, slow: 0.52 },
      art: 'snare', brief: '迟滞 · 骑兵掉墨', combo: 'slow'
    },
    wall: {
      id: 'wall', cat: 'skill', name: '铁壁', cost: 3,
      skill: { kind: 'wall', target: 'ally', radius: 96, duration: 5, def: 0.45 },
      art: 'wall', brief: '友军增防 · 盾兵更厚', combo: 'shield'
    },
    drum: {
      id: 'drum', cat: 'skill', name: '鼓阵', cost: 3,
      skill: { kind: 'drum', target: 'ally', radius: 96, atk: 0.35, duration: 6 },
      art: 'drum', brief: '全军增伤 · 骑军提速', combo: 'cav'
    },
    conscript: {
      id: 'conscript', cat: 'skill', name: '征兵令', cost: 3,
      skill: { kind: 'conscript', target: 'point', radius: 0, count: 3 },
      art: 'conscript', brief: '就地召 3 乡勇 · 抢节奏'
    }
  };

  var CARD_IDS = [
    'spear_camp', 'cav_camp', 'shield_camp', 'bow_camp', 'militia_camp', 'scout_camp',
    'arrow_tower', 'musket_tower', 'catapult_tower',
    'ink_rain', 'fire_oil', 'snare', 'wall', 'drum', 'conscript'
  ];

  /** 新手默认卡组（8 张，可在关卡页编辑）。 */
  var DEFAULT_DECK = [
    'spear_camp', 'cav_camp', 'shield_camp', 'bow_camp',
    'arrow_tower', 'musket_tower', 'ink_rain', 'fire_oil'
  ];

  /** 协同/反制说明：README、卡组页与 AI 共用同一份定义。 */
  var COMBOS = [
    { id: 'steam', name: '蒸腾', text: '墨雨打湿 → 火计引爆，伤害 ×1.65', cards: ['ink_rain', 'fire_oil'] },
    { id: 'wetBow', name: '湿弦', text: '湿身目标被弓兵射击，伤害 +12%', cards: ['ink_rain', 'bow_camp'] },
    { id: 'slowSpear', name: '绊枪', text: '迟滞目标受伤 +18%，枪兵克骑更狠', cards: ['snare', 'spear_camp'] },
    { id: 'shieldWall', name: '铁壁', text: '铁壁 + 盾兵，盾兵额外 +15% 减伤', cards: ['wall', 'shield_camp'] },
    { id: 'cavDrum', name: '鼓骑', text: '鼓阵 + 骑兵，骑兵移速 +12%', cards: ['drum', 'cav_camp'] }
  ];

  /** 卡面分类色：兵=青、塔=紫、技=朱。 */
  var CARD_CAT = {
    unit: { label: '兵卡', tint: '#2f6f8f', deep: '#173d52' },
    tower: { label: '塔卡', tint: '#6b4a86', deep: '#3a2450' },
    skill: { label: '技卡', tint: '#a5352c', deep: '#5c1a15' }
  };

  /**
   * 地图：坐标是战场归一化坐标（0~1，y=0 在上＝敌城）。
   * buff 数值即“同类型取最高”的比较对象。
   */
  var MAPS = {
    tutorial: {
      name: '汜水关',
      nodes: [
        { id: 'gate', name: '关隘', x: 0.50, y: 0.34, type: 'attack', buff: { atk: 0.20 } }
      ]
    },
    tutorial2: {
      name: '粮道',
      nodes: [
        { id: 'gate', name: '关隘', x: 0.50, y: 0.32, type: 'attack', buff: { atk: 0.20 } },
        { id: 'mill', name: '粮仓', x: 0.20, y: 0.55, type: 'resource', buff: { ink: 0.28 } }
      ]
    },
    tutorial3: {
      name: '双墩',
      nodes: [
        { id: 'gate', name: '关隘', x: 0.50, y: 0.30, type: 'attack', buff: { atk: 0.20 } },
        { id: 'mill', name: '粮仓', x: 0.19, y: 0.55, type: 'resource', buff: { ink: 0.28 } },
        { id: 'watch', name: '望楼', x: 0.81, y: 0.52, type: 'defense', buff: { def: 0.20 } }
      ]
    },
    standard: {
      name: '中原',
      nodes: [
        { id: 'tianshui', name: '天水', x: 0.19, y: 0.24, type: 'attack', buff: { atk: 0.18 } },
        { id: 'youzhou', name: '幽州', x: 0.81, y: 0.24, type: 'defense', buff: { def: 0.18 } },
        { id: 'hanzhong', name: '汉中', x: 0.30, y: 0.40, type: 'resource', buff: { ink: 0.28 } },
        { id: 'wujun', name: '吴郡', x: 0.72, y: 0.40, type: 'attack', buff: { atk: 0.24 } },
        { id: 'luoyang', name: '洛阳', x: 0.50, y: 0.50, type: 'central', buff: { atk: 0.12, def: 0.12, ink: 0.22 } },
        { id: 'xiangyang', name: '襄阳', x: 0.28, y: 0.62, type: 'defense', buff: { def: 0.24 } },
        { id: 'xuchang', name: '许昌', x: 0.73, y: 0.62, type: 'resource', buff: { ink: 0.38 } },
        { id: 'yongchang', name: '永昌', x: 0.18, y: 0.77, type: 'medic', buff: { regen: 0.35 } },
        { id: 'jianning', name: '建宁', x: 0.84, y: 0.77, type: 'archery', buff: { arrow: 0.9 } }
      ]
    },
    wide: {
      name: '四征',
      nodes: [
        { id: 'liangzhou', name: '凉州', x: 0.12, y: 0.20, type: 'attack', buff: { atk: 0.22 } },
        { id: 'youzhou', name: '幽州', x: 0.85, y: 0.19, type: 'defense', buff: { def: 0.20 } },
        { id: 'tianshui', name: '天水', x: 0.25, y: 0.32, type: 'attack', buff: { atk: 0.16 } },
        { id: 'wujun', name: '吴郡', x: 0.75, y: 0.33, type: 'resource', buff: { ink: 0.30 } },
        { id: 'luoyang', name: '洛阳', x: 0.50, y: 0.47, type: 'central', buff: { atk: 0.12, def: 0.12, ink: 0.22 } },
        { id: 'hanzhong', name: '汉中', x: 0.17, y: 0.52, type: 'resource', buff: { ink: 0.34 } },
        { id: 'xuchang', name: '许昌', x: 0.83, y: 0.53, type: 'defense', buff: { def: 0.26 } },
        { id: 'xiangyang', name: '襄阳', x: 0.30, y: 0.68, type: 'speed', buff: { speed: 0.14 } },
        { id: 'jianning', name: '建宁', x: 0.72, y: 0.69, type: 'archery', buff: { arrow: 1.0 } },
        { id: 'yongchang', name: '永昌', x: 0.20, y: 0.82, type: 'medic', buff: { regen: 0.32 } },
        { id: 'jiaozhou', name: '交州', x: 0.81, y: 0.83, type: 'attack', buff: { atk: 0.18 } }
      ]
    }
  };

  /**
   * 10 关难度曲线：只改 AI 的“脑力”（反应、克制识别、多线、留墨），
   * 不给 AI 任何经济/数值特权。
   */
  var LEVELS = [
    { id: 1, name: '新手关 1/3', officer: '初级军士', map: 'tutorial', aiSkill: 1, duration: 100, coreHp: 1000, aiPassive: 22, aiMode: 'defend', tutorial: '点住兵牌，拖到战场上松手' },
    { id: 2, name: '新手关 2/3', officer: '初级军士', map: 'tutorial2', aiSkill: 1, duration: 110, coreHp: 1300, aiPassive: 14, aiMode: 'defend', tutorial: '占住粮仓，回墨更快' },
    { id: 3, name: '新手关 3/3', officer: '初级军士', map: 'tutorial3', aiSkill: 2, duration: 120, coreHp: 1500, aiPassive: 8, tutorial: '枪克骑、骑克盾、盾克弓、弓克枪' },
    { id: 4, name: '乡勇·壹', officer: '初级军士', map: 'standard', aiSkill: 3, duration: 150, coreHp: 1900 },
    { id: 5, name: '乡勇·贰', officer: '中级军士', map: 'standard', aiSkill: 4, duration: 165, coreHp: 2100 },
    { id: 6, name: '伍长', officer: '中级军士', map: 'wide', aiSkill: 5, duration: 180, coreHp: 2200 },
    { id: 7, name: '什长', officer: '中级军士', map: 'standard', aiSkill: 6, duration: 180, coreHp: 2300 },
    { id: 8, name: '校尉', officer: '高级军士', map: 'wide', aiSkill: 7, duration: 180, coreHp: 2400 },
    { id: 9, name: '中郎将', officer: '高级军士', map: 'standard', aiSkill: 8, duration: 180, coreHp: 2500 },
    { id: 10, name: '大将军', officer: '高级军士', map: 'wide', aiSkill: 10, duration: 180, coreHp: 2600 }
  ];

  /** AI 对手的昵称池（沿用截图里的“乡勇”阶级感，名字全部自造）。 */
  var AI_NAMES = ['墨十三', '陈仓客', '白袍小将', '断水', '青崖', '洛水书生', '铁面', '孤城', '夜不收', '踏营'];

  var OFFICER_RANK = { 1: '乡勇', 4: '亭长', 6: '军侯', 8: '校尉', 10: '中郎将' };

  function cardsOfCat(cat) {
    return CARD_IDS.filter(function (id) { return CARDS[id].cat === cat; });
  }

  /** 卡组合法性：长度 = deckSize、id 合法、无重复、至少 3 张兵卡。 */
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
    return units >= 3;
  }

  function levelById(id) {
    for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === id) return LEVELS[i];
    return LEVELS[LEVELS.length - 1];
  }

  return {
    WORLD: WORLD,
    RULE: RULE,
    CLASSES: CLASSES,
    COUNTER: COUNTER,
    counterMultiplier: counterMultiplier,
    counterOf: counterOf,
    NODE_TYPES: NODE_TYPES,
    CARDS: CARDS,
    CARD_IDS: CARD_IDS,
    DEFAULT_DECK: DEFAULT_DECK,
    COMBOS: COMBOS,
    CARD_CAT: CARD_CAT,
    cardsOfCat: cardsOfCat,
    validateDeck: validateDeck,
    MAPS: MAPS,
    LEVELS: LEVELS,
    AI_NAMES: AI_NAMES,
    OFFICER_RANK: OFFICER_RANK,
    levelById: levelById
  };
}));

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
    queueMax: 3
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
    central: { id: 'central', label: '要', title: '中央要塞', desc: '三系小加成 + 自动放箭', tint: '#3c3a3f' }
  };

  /**
   * 卡牌：
   * unit  → 派出一支 n 人的兵队（从己方城门出发，走到落点后压向最近的非我方据点）
   * tower → 落点起一座墨塔，自动射击，30 秒后化墨
   * skill → 落点立即生效的墨法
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
    arrow_tower: {
      id: 'arrow_tower', cat: 'tower', name: '箭塔', cost: 5,
      tower: { interval: 1.0, damage: 1.05, range: 116, ink: 14 },
      art: 'arrowTower', brief: '速射 · 守点'
    },
    musket_tower: {
      id: 'musket_tower', cat: 'tower', name: '火枪塔', cost: 7,
      tower: { interval: 1.6, damage: 2.3, range: 142, ink: 18 },
      art: 'musketTower', brief: '重击 · 破队'
    },
    ink_rain: {
      id: 'ink_rain', cat: 'skill', name: '墨雨', cost: 4,
      skill: { kind: 'rain', radius: 92, dps: 4.2, duration: 2.6 },
      art: 'rain', brief: '泼墨洗地'
    },
    drum: {
      id: 'drum', cat: 'skill', name: '鼓阵', cost: 3,
      skill: { kind: 'drum', radius: 96, atk: 0.35, duration: 6 },
      art: 'drum', brief: '全军增伤'
    }
  };

  var CARD_IDS = ['spear_camp', 'cav_camp', 'shield_camp', 'bow_camp', 'arrow_tower', 'musket_tower', 'ink_rain', 'drum'];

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
        { id: 'yongchang', name: '永昌', x: 0.18, y: 0.77, type: 'resource', buff: { ink: 0.28 } },
        { id: 'jianning', name: '建宁', x: 0.84, y: 0.77, type: 'defense', buff: { def: 0.18 } }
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
        { id: 'xiangyang', name: '襄阳', x: 0.30, y: 0.68, type: 'defense', buff: { def: 0.16 } },
        { id: 'jianning', name: '建宁', x: 0.72, y: 0.69, type: 'attack', buff: { atk: 0.20 } },
        { id: 'yongchang', name: '永昌', x: 0.20, y: 0.82, type: 'resource', buff: { ink: 0.26 } },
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
    CARD_CAT: CARD_CAT,
    MAPS: MAPS,
    LEVELS: LEVELS,
    AI_NAMES: AI_NAMES,
    OFFICER_RANK: OFFICER_RANK,
    levelById: levelById
  };
}));

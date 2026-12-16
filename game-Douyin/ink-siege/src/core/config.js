/**
 * 全部可调数值集中在此：兵种、克制、卡牌（含级别）、城池类型、多人地图、10 关。
 * 本轮把地图 / 卡费 / 出兵间隔改成从 data/ink-data.js 驱动：
 * 115 张参照图、1419 座城、初始归属与等级上限、预置塔全部读表，不再手写。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./dataset.js'));
  else {
    root.InkSiege = root.InkSiege || {};
    root.InkSiege.Config = factory(root.InkSiege.Dataset);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Dataset) {
  'use strict';

  var WORLD = Dataset.WORLD;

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
    absorbRadius: 34,
    cityRadius: 30,
    cityRuleRadius: 72,
    /**
     * 产兵间隔（秒/兵）：直接取参照 cityLevel.createTime（jly）× PACE(4.5)，
     * 共 5 档（城池等级 1~5），见 data/tables.json 与 docs/参照解包-schema.md。
     */
    production: [0, 1, 2, 3, 4].map(function (t) { return Dataset.productionOf(t); }),
    garrisonCap: [4, 6, 8, 12, 16],
    /**
     * 城 HP 下调到改前的 0.7：配合出兵加速，让 150 秒的单局真的能破城定胜负
     * （改前 73% 的对局打到时间到还没人被打光，见 tools/sim-levels.js）。
     */
    cityHp: [300, 440, 620, 840, 1090],
    citySiege: 3.4,
    popNeed: [3, 4, 6, 9, 13],
    neutralBase: 3,
    finalSeconds: 40,
    finalBoost: 1.8,
    /** 城池视觉半径占最近城间距的比例（0.26 → 两城连层级环之间仍留 2 成空隙）。 */
    cityGapRatio: 0.26,
    /** 城池点选热区目标（屏幕 px，直径）；密图靠整图放大保证，放大后视野可拖动。 */
    cityHotPx: 36,
    towerLife: 30,
    queueMax: 3,
    deckSize: 8,
    startCities: 2,
    startUnits: 3,
    /**
     * 投降后的「无主 NPC 城」：按原等级继续出兵，但只在领地半径内反击、不主动开拔。
     * 与真正空城（不产兵、送兵即占）区分，见 docs/参照解包-升级投降观战.md 第 4 节。
     */
    npcSpawnMul: 1.25,
    npcTerritory: 130,
    npcGarrisonCap: 4,
    npcNeedMul: 1.6,
    npcHpMul: 0.8,
    /**
     * 尺寸规范（见 docs/美术尺寸规范.md）：所有皮肤共用，只按「城池真实绘制直径」换算。
     * unitToCityDrawn = 兵实际绘制高 / 城实际绘制直径（含层级环、人口弧、城名）；
     * 兵高在渲染层再除以实测 sprite 溢出系数（size=1 的真实包围盒 / 名义 34），
     * 所以这里写 0.40 时，屏幕上量到的就是 0.40，不会因为枪/马头/墨影超出而变大。
     * 没有独立像素下限：密图城池缩到 9px，兵跟着缩到 4px。
     * 参照包实测：城池贴图 100×100（城径 50 世界格）、地雷 30×30（0.30×城），据此定道具 0.30。
     */
    unitToCityDrawn: 0.40,
    towerToCityDrawn: 0.72,
    propToCityDrawn: 0.30,
    badgePxMin: 8,
    /**
     * 地形障碍（荆棘丛）：对照参照 firepit —— 半径 40 世界单位、接触扣 5 点墨量、
     * 命中 24 次后消失、同势力豁免。我们的墨量只有参照的 1/2 量级，所以伤害按比例压到 1.9，
     * 命中节奏 0.24 秒/次（参照是逐帧判定），次数沿用 24。
     */
    hazardHit: 0.24,
    hazardDamage: 1.9,
    hazardCharges: 18,
    /** 高等级（3 级及以上）城出的兵披甲，荆棘伤害减半——反制手段之一。 */
    hazardArmorTier: 2,
    hazardArmor: 0.5,
    /** 塔可以把射程内的荆棘烧掉（每秒消耗的耐久）。 */
    hazardBurn: 7,
    /** 荆棘半径 = 城间距 × 该系数（派生规则，参照 firepit 半径 1.6 格）。 */
    hazardRadius: 0.2
  };

  /** 五兵种：墨量=血量；克制环 + 剑侠的特性抗性。speed 已按 ×1.15 校准行军节奏。 */
  var CLASSES = {
    spear: { id: 'spear', name: '枪', full: '枪兵', ink: 3.2, speed: 71, range: 26, art: 'spear' },
    cav: { id: 'cav', name: '骑', full: '骑兵', ink: 4.3, speed: 110, range: 24, art: 'cav' },
    shield: { id: 'shield', name: '盾', full: '盾兵', ink: 5.3, speed: 58, range: 24, art: 'shield' },
    bow: { id: 'bow', name: '弓', full: '弓兵', ink: 2.7, speed: 67, range: 94, art: 'bow' },
    sword: { id: 'sword', name: '剑', full: '剑侠', ink: 3.4, speed: 131, range: 24, art: 'sword' }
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
   * 三套水墨skin：只换纸色 / 墨色 / 主色 / 地貌线色，**尺寸规范完全共用一套**。
   * 尺寸表见 docs/美术尺寸规范.md，渲染层只认 Config 里的比例，不随皮肤变化。
   */
  var ART_STYLES = [
    {
      id: 'mo', name: '素墨', desc: '生宣淡墨 · 朱砂点睛',
      paper: '#f2e9d6', paperDeep: '#e3d8c0', ink: '#1b1815', inkSoft: '#4a443d',
      accent: '#a5352c', mist: '#d9cfb6', neutral: '#7d7466', rgb: '58,52,44',
      cityFill: '#f6efdf', cityInner: '#e6dcc6', label: '#3b352d', grade: '#f4ecdb'
    },
    {
      id: 'qing', name: '青绿', desc: '青绿山水 · 石绿设色',
      paper: '#e3ecdd', paperDeep: '#cddcc7', ink: '#13302b', inkSoft: '#3d5a50',
      accent: '#2f6f4f', mist: '#bcd2ba', neutral: '#6f8a7e', rgb: '32,58,50',
      cityFill: '#f1f6ea', cityInner: '#d7e3d2', label: '#243430', grade: '#eef4e6'
    },
    {
      id: 'zhe', name: '赭石', desc: '赭石浅绛 · 秋山晚照',
      paper: '#f6e6cc', paperDeep: '#e4cba4', ink: '#2a1a13', inkSoft: '#5f4234',
      accent: '#b4552a', mist: '#e2cba2', neutral: '#8a7157', rgb: '70,44,32',
      cityFill: '#fbf1dd', cityInner: '#e8d6b4', label: '#3f2c20', grade: '#f8efdb'
    }
  ];

  function artStyle(id) {
    for (var i = 0; i < ART_STYLES.length; i++) if (ART_STYLES[i].id === id) return ART_STYLES[i];
    return ART_STYLES[0];
  }

  /** 额外兵种：野怪/鬼兵/野猪（只在卡牌里出现，不参与常规克制环）。 */
  CLASSES.boar = { id: 'boar', name: '猪', full: '野猪', ink: 4.6, speed: 99, range: 26, art: 'boar' };
  CLASSES.ghost = { id: 'ghost', name: '鬼', full: '鬼兵', ink: 2.0, speed: 140, range: 24, art: 'ghost' };
  CLASSES.beast = { id: 'beast', name: '兽', full: '野怪', ink: 3.0, speed: 80, range: 26, art: 'beast' };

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

  /**
   * 卡费改为读参照 t3.price 推演出的 ink：价格 10/20/50/100/200 -> 墨 2/3/4/5/6。
   * 数据缺失时保留上面手写的兜底值，保证老存档/离线环境仍可开局。
   */
  (function applyDataCosts() {
    for (var i = 0; i < CARD_IDS.length; i++) {
      var id = CARD_IDS[i];
      var ink = Dataset.cardCostOf(id);
      if (ink === null) continue;
      CARDS[id].cost = ink;
    }
  })();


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


  /**
   * 每张卡面的「施法表现」描述：field.js 用它画特效，不再让卡落到默认圈里。
   * style: burst（环形爆点）/ beam（弹道）/ zone（范围圈）/ summon（召兵墨迹）/ build（落墨起塔）
   * 任何一个家族必须有条目——tools/audit-cards.js 与单测会遍历校验。
   */
  var CARD_FX = {
    /* 兵卡：出兵墨迹（颜色偏该兵种主色） */
    levy: { style: 'summon', r0: 8, r1: 46, color: '#1b1815', text: '征兵' },
    archer: { style: 'summon', r0: 8, r1: 40, color: '#2f6f8f', text: '弓兵' },
    guard: { style: 'summon', r0: 8, r1: 44, color: '#2c5459', text: '护盾' },
    wall: { style: 'zone', r0: 10, r1: 54, color: '#2c5459', text: '城防' },
    coolie: { style: 'summon', r0: 8, r1: 48, color: '#5a4a35', text: '壮丁' },
    quick: { style: 'summon', r0: 6, r1: 36, color: '#2f6f8f', text: '速召' },
    drill: { style: 'zone', r0: 8, r1: 42, color: '#8a6a24', text: '练兵' },
    elite: { style: 'summon', r0: 8, r1: 44, color: '#a5352c', text: '雄兵' },
    rider: { style: 'summon', r0: 9, r1: 50, color: '#4a6b3a', text: '骑兵' },
    /* 塔卡：落墨起塔 */
    arrow: { style: 'build', r0: 4, r1: 40, color: '#6b4a86', text: '箭塔' },
    crossbow: { style: 'build', r0: 4, r1: 42, color: '#6b4a86', text: '弩塔' },
    dart: { style: 'build', r0: 4, r1: 36, color: '#6b4a86', text: '镖塔' },
    cannon: { style: 'build', r0: 6, r1: 48, color: '#5c3a2a', text: '炮塔', shake: 4 },
    claw: { style: 'build', r0: 5, r1: 44, color: '#3c2a3f', text: '鬼爪塔' },
    bowup: { style: 'build', r0: 4, r1: 40, color: '#6b4a86', text: '升弓塔' },
    flame: { style: 'build', r0: 5, r1: 42, color: '#a5352c', text: '喷火塔' },
    bolt: { style: 'build', r0: 5, r1: 44, color: '#3a4a6e', text: '闪电塔' },
    musket: { style: 'build', r0: 4, r1: 40, color: '#4a443d', text: '火枪塔' },
    repeater: { style: 'build', r0: 4, r1: 40, color: '#4a443d', text: '连铳塔' },
    /* 技卡：范围圈 / 弹道 / 爆点 */
    convert: { style: 'zone', r0: 10, r1: 90, color: '#7a5a3a', text: '劝降' },
    reorg: { style: 'zone', r0: 10, r1: 70, color: '#3f7d4a', text: '重组' },
    rocket: { style: 'burst', r0: 8, r1: 84, color: '#a5352c', text: '火箭', shake: 6, drops: 10 },
    boar: { style: 'summon', r0: 8, r1: 48, color: '#5a4a35', text: '野猪' },
    mine: { style: 'zone', r0: 6, r1: 60, color: '#3a3129', text: '布雷' },
    ghost: { style: 'summon', r0: 10, r1: 60, color: '#3c3a3f', text: '百鬼夜行' },
    volley: { style: 'beam', r0: 6, r1: 70, color: '#8a6a24', text: '齐射' },
    chain: { style: 'beam', r0: 6, r1: 80, color: '#3a4a6e', text: '连锁' },
    reinforce: { style: 'summon', r0: 8, r1: 46, color: '#2f6f8f', text: '增援' },
    march: { style: 'zone', r0: 10, r1: 92, color: '#c8a45c', text: '行军' },
    ward: { style: 'zone', r0: 10, r1: 60, color: '#2c5459', text: '护盾' },
    charge: { style: 'zone', r0: 10, r1: 70, color: '#a5352c', text: '冲锋' },
    firepit: { style: 'zone', r0: 10, r1: 78, color: '#8a5a2a', text: '火坑' },
    monster: { style: 'summon', r0: 10, r1: 56, color: '#4a443d', text: '野怪' },
    vanguard: { style: 'summon', r0: 8, r1: 48, color: '#a5352c', text: '一马当先' }
  };

  /** 每张卡面的音效名（必须在 audio.js 的 RECIPES 里存在，单测会校验）。 */
  var CARD_SFX = {
    levy: 'deploy', archer: 'bow', guard: 'shield', wall: 'build', coolie: 'deploy',
    quick: 'summon', drill: 'combo', elite: 'sword', rider: 'cav',
    arrow: 'tower', crossbow: 'tower', dart: 'tower', cannon: 'cannon', claw: 'hit',
    bowup: 'tower', flame: 'flame', bolt: 'bolt', musket: 'musket', repeater: 'musket',
    convert: 'convert', reorg: 'upgrade', rocket: 'rocket', boar: 'cav', mine: 'mine',
    ghost: 'ghost', volley: 'volley', chain: 'chain', reinforce: 'summon', march: 'march',
    ward: 'shield', charge: 'charge', firepit: 'firepit', monster: 'ghost', vanguard: 'sword'
  };

  function cardFx(cardId) { return CARD_FX[cardId] || null; }
  function cardSfx(cardId) { return CARD_SFX[cardId] || null; }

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

  /* ---------------- 地图（115 张参照图，数据驱动） ---------------- */

  /**
   * MAPS 由 data/maps.json 规整而来（见 src/core/dataset.js）：
   * - cities 自带初始归属 owner(-1 中立 / 0 玩家 / 1..5 AI)、当前等级 level、等级上限 maxLevel、预置塔 towers
   * - gears 是参照的齿轮机关，暂时只做展示与统计（机制未实装）
   * - startPool 仅旧手绘图使用；数据图走固定归属，不再随机抽起始城
   */
  var MAPS = Dataset.maps;
  var MAP_IDS = Dataset.mapIds;

  function pickMap(players, rng) {
    return Dataset.pickFor(players, rng);
  }

  /** 选图页用的筛选（势力数 / 主题 / 编号前缀）。 */
  function filterMaps(opts) {
    return Dataset.filterMaps(opts);
  }

  function mapById(id) {
    return MAPS[id] || null;
  }

  /* ---------------- 10 关（人数曲线） ---------------- */

  /**
   * 10 关：每关绑定一张参照图（编号来自 data/maps.json），人数 = 该图势力数；
   * 玩家仍可在选图页换图，换图后人数跟随所选图。
   */
  var LEVELS = [
    { id: 1, name: '新手关 1/3', officer: '初级军士', players: 2, aiSkill: 1, duration: 110, guide: true, mapId: 'm106', tutorial: '选一队兵，点地面移动去占空城' },
    { id: 2, name: '新手关 2/3', officer: '初级军士', players: 2, aiSkill: 1, duration: 120, guide: true, mapId: 'm104', tutorial: '兵走进空城会变人口，填满就归你' },
    { id: 3, name: '新手关 3/3', officer: '初级军士', players: 2, aiSkill: 2, duration: 130, guide: true, mapId: 'm112', tutorial: '人口填满可升级城池，等级越高出兵越快' },
    { id: 4, name: '乡勇·壹', officer: '初级军士', players: 2, aiSkill: 3, duration: 150, mapId: 'm108' },
    { id: 5, name: '乡勇·贰', officer: '中级军士', players: 3, aiSkill: 4, duration: 165, mapId: 'm305' },
    { id: 6, name: '伍长', officer: '中级军士', players: 3, aiSkill: 5, duration: 180, mapId: 'm309' },
    { id: 7, name: '什长', officer: '中级军士', players: 4, aiSkill: 6, duration: 180, mapId: 'm406' },
    { id: 8, name: '校尉', officer: '高级军士', players: 4, aiSkill: 7, duration: 180, mapId: 'm409' },
    { id: 9, name: '中郎将', officer: '高级军士', players: 5, aiSkill: 8, duration: 180, mapId: 'm1401' },
    { id: 10, name: '大将军', officer: '高级军士', players: 6, aiSkill: 10, duration: 190, mapId: 'm605' }
  ];

  for (var li = 0; li < LEVELS.length; li++) {
    var bound = MAPS[LEVELS[li].mapId];
    if (bound) {
      LEVELS[li].mapName = bound.name;
      LEVELS[li].players = bound.capacity;
    }
  }

  var AI_NAMES = ['墨十三', '陈仓客', '白袍小将', '断水', '青崖', '洛水书生', '铁面', '孤城', '夜不收', '踏营'];

  /** 势力颜色：0 玩家=墨黑，其余为朱红/赭黄/青绿/靛紫（全部自创配色）。 */
  var FACTION_COLORS = ['#1e1a17', '#a5352c', '#8a6a24', '#3f6b4a', '#4a4a72', '#2f6a78'];
  var FACTION_TINTS = ['#4a443d', '#c7645a', '#b89a56', '#6b9678', '#7a7aa8', '#6fa3ad'];
  var FACTION_NAMES = ['我', '朱', '赭', '青', '靛', '黛'];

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
    ART_STYLES: ART_STYLES,
    artStyle: artStyle,
    CARD_LEVELS: CARD_LEVELS,
    CARD_ART: CARD_ART,
    CARD_FX: CARD_FX,
    CARD_SFX: CARD_SFX,
    cardFx: cardFx,
    cardSfx: cardSfx,
    DEFAULT_DECK: DEFAULT_DECK,
    cardTier: cardTier,
    CARD_CAT: CARD_CAT,
    MAPS: MAPS,
    MAP_IDS: MAP_IDS,
    pickMap: pickMap,
    filterMaps: filterMaps,
    mapById: mapById,
    DATASET: Dataset,
    MAP_THEMES: Dataset.themes,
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

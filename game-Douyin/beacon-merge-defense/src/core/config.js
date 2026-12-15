/*
 * 烽火·赤壁 —— 配置与数值
 * 参考拆解结论集中在这里：棋盘 7x7、征兵抽卡（费用递增）、四类汉字兵种、
 * 同类同阶合成、铲子开格、单字武将碎片、阿斗命条、8 波节奏。
 */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BMD = root.BMD || {};
    root.BMD.Config = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var VIEW = { w: 720, h: 1280 };

  // 画布分区：全部用设计坐标（720x1280），渲染时整体等比缩放
  var LAYOUT = {
    hud: { y: 16, h: 92 },
    board: { x: 60, y: 150, cols: 7, lanes: 7, cell: 90 },
    wall: { x: 8, w: 48 },
    tray: { x: 124, y: 800, h: 92, slot: 104, gap: 8, count: 5, tent: { x: 16, w: 100 } },
    action: {
      y: 900, h: 104,
      skill: { x: 74, y: 952, r: 52 },
      recruit: { x: 226, y: 904, w: 268, h: 96 },
      ad: { x: 646, y: 952, r: 48 }
    },
    upgrades: { y: 1014, h: 96, w: 156, gap: 16 },
    footer: { y: 1124, h: 120 }
  };

  // 阿斗命条：参考为 3~9；开局 5 → 6（审计：42% 的对局在第 8 波前就被零散突破磨死）
  var BASE = { hp: 6, maxHp: 9 };

  // 已解锁格：开局只有最左两列，靠铲子向右扩张
  var UNLOCK = { startCols: 2 };

  // ---- 兵种：四类基础兵（与参考的 刀/枪/弓/骑 一致） ----
  var UNITS = {
    blade: {
      key: 'blade', glyph: '刀', name: '刀盾兵', family: 'blade',
      dmg: 7.2, rate: 1.15, range: 1.05, hp: 62, blocks: true, anim: 'slash',
      color: '#2f2a24', accent: '#a8342a', desc: '近身横斩，可拦截敌军'
    },
    spear: {
      key: 'spear', glyph: '枪', name: '长枪兵', family: 'spear',
      dmg: 6.4, rate: 0.9, range: 2.1, hp: 54, blocks: true, anim: 'thrust',
      color: '#2f2a24', accent: '#2f6f8f', desc: '两格外突刺，长于压线'
    },
    bow: {
      key: 'bow', glyph: '弓', name: '弓手', family: 'bow',
      dmg: 4.8, rate: 0.72, range: 6.4, hp: 34, blocks: false, anim: 'shoot',
      color: '#2f2a24', accent: '#3f6f4a', desc: '全排抛射，不拦人但输出稳'
    },
    rider: {
      key: 'rider', glyph: '骑', name: '轻骑', family: 'rider',
      dmg: 12.5, rate: 0.66, range: 2.3, hp: 76, blocks: true, anim: 'charge',
      // 冲锋周期：每 3.5 秒（按攻击次数折算）一次冲锋，贯穿 + 击退整列敌人
      chargeCd: 3.5,
      color: '#2f2a24', accent: '#7a4b1f', desc: '首击冲锋，高攻高血'
    }
  };

  var UNIT_ORDER = ['blade', 'spear', 'bow', 'rider'];

  // 合成阶：两级同类同阶 -> 高一阶；数值成长明显（这是核心爽点）
  var LEVELS = {
    max: 5,
    names: ['新兵', '什长', '都伯', '校尉', '虎将'],
    dmgMult: [1, 2.3, 5.1, 10.6, 22],
    rateMult: [1, 1.12, 1.26, 1.42, 1.6],
    hpMult: [1, 1.9, 3.6, 6.8, 13]
  };

  // ---- 武将：单字碎片凑全名（左字+右字，落同一格合体） ----
  var HEROES = {
    zhaoyun: {
      key: 'zhaoyun', name: '赵云', chars: ['赵', '云'], type: 'spear',
      color: '#2f6f8f', hpMult: 2.6, dmgMult: 1.5,
      skill: { name: '七进七出', kind: 'lane', dmg: 22, hits: 3, cd: 7.5 }
    },
    guanyu: {
      key: 'guanyu', name: '关羽', chars: ['关', '羽'], type: 'blade',
      color: '#a8342a', hpMult: 3.0, dmgMult: 1.35,
      skill: { name: '青龙偃月', kind: 'cleave', dmg: 52, hits: 1, cd: 8 },
    },
    huangzhong: {
      key: 'huangzhong', name: '黄忠', chars: ['黄', '忠'], type: 'bow',
      color: '#7a5a22', hpMult: 2.2, dmgMult: 1.45,
      skill: { name: '乱箭齐发', kind: 'volley', dmg: 20, hits: 1, cd: 9 }
    }
  };

  // 碎片 id -> {hero, index}
  var FRAGMENTS = {};
  Object.keys(HEROES).forEach(function (hk) {
    var h = HEROES[hk];
    h.chars.forEach(function (ch, i) {
      FRAGMENTS['f_' + hk + '_' + i] = { id: 'f_' + hk + '_' + i, hero: hk, index: i, glyph: ch };
    });
  });

  // ---- 敌人 ----
  // 速度：审计发现原先步卒 30px/s 要 22 秒横穿棋盘，第 1 波近战要 27 秒才交火，
  // 前 20 秒几乎空场。整体上调约 20%，把「等待」压回 12~15 秒。
  var ENEMIES = {
    foot: {
      key: 'foot', glyph: '卒', name: '步卒', hp: 46, speed: 33, dmg: 9, rate: 1.0,
      range: 1.0, bounty: 2, color: '#5b2b22', tone: '#8d3a2b'
    },
    raider: {
      key: 'raider', glyph: '骑', name: '游骑', hp: 34, speed: 60, dmg: 7, rate: 0.75,
      range: 1.0, bounty: 2, color: '#5b2b22', tone: '#9a4a22'
    },
    archer: {
      key: 'archer', glyph: '弓', name: '弓手', hp: 42, speed: 30, dmg: 7, rate: 1.25,
      range: 2.7, bounty: 3, color: '#5b2b22', tone: '#6a4a2a', ranged: true, advance: 1.7
    },
    boss: {
      key: 'boss', glyph: '王', name: '蛮王', hp: 1100, speed: 20, dmg: 26, rate: 1.15,
      range: 1.15, bounty: 40, boss: true, color: '#3d1a14', tone: '#a8342a',
      // windup：践踏前 0.9 秒定身并显示红圈，玩家可以拖走单位闪避
      stomp: { cd: 6.5, dmg: 18, radius: 1.6, windup: 0.9 }, summon: { cd: 9, kind: 'foot', count: 2 }
    }
  };

  // ---- 8 波：难度刻意起伏（3/6 为喘息波，5/7 为压力波，8 为首领） ----
  var WAVES = [
    {
      id: 1, title: '斥候试探', scale: 1.0, firstDelay: 1.6, gap: [1.8, 2.4],
      lanes: [3], plan: [{ kind: 'foot', count: 6 }],
      reward: { gold: 20, merit: 1 }, tip: '拖动底部兵牌，拖到战场方格布阵'
    },
    {
      id: 2, title: '轻骑来袭', scale: 1.05, firstDelay: 2.6, gap: [1.9, 2.5],
      lanes: [2, 3, 4], plan: [{ kind: 'foot', count: 7 }, { kind: 'raider', count: 3 }],
      reward: { gold: 22, merit: 1 }, tip: '游骑脚程快，先用刀/骑拦在阵前'
    },
    {
      id: 3, title: '暂且休整', scale: 1.0, firstDelay: 4.0, gap: [3.0, 3.6],
      lanes: [2, 3, 4], plan: [{ kind: 'foot', count: 5 }],
      reward: { gold: 42, merit: 2, shovel: 1, fragLeft: true }, tip: '喘息之机：补给丰厚，可从容扩张'
    },
    {
      id: 4, title: '弓手压阵', scale: 1.1, firstDelay: 2.2, gap: [1.2, 1.6],
      lanes: [1, 2, 3, 4, 5], plan: [{ kind: 'foot', count: 5 }, { kind: 'archer', count: 4 }],
      reward: { gold: 24, merit: 1 }, tip: '敌弓手在远处放箭，用我方弓/枪抢先输出'
    },
    {
      id: 5, title: '三面合围', scale: 1.15, firstDelay: 2.0, gap: [1.5, 2.0],
      lanes: [1, 2, 3, 4, 5], plan: [{ kind: 'foot', count: 9 }, { kind: 'raider', count: 4 }, { kind: 'archer', count: 2 }],
      reward: { gold: 28, merit: 2 }, tip: '压力波：优先把中路升到高阶'
    },
    {
      id: 6, title: '喘息之机', scale: 1.1, firstDelay: 4.2, gap: [2.8, 3.4],
      lanes: [2, 3, 4], plan: [{ kind: 'foot', count: 6 }],
      reward: { gold: 44, merit: 2, fragRight: true }, tip: '喘息之机：升级三条方向，蓄力迎战'
    },
    {
      id: 7, title: '倾巢而出', scale: 1.25, firstDelay: 1.8, gap: [1.3, 1.8],
      lanes: [1, 2, 3, 4, 5], plan: [{ kind: 'foot', count: 10 }, { kind: 'raider', count: 6 }, { kind: 'archer', count: 4 }],
      reward: { gold: 30, merit: 2 }, tip: '决战前夜：留一次烽火给下一波'
    },
    {
      id: 8, title: '蛮王亲征', scale: 1.0, firstDelay: 2.4, gap: [2.2, 2.6],
      lanes: [3], plan: [], boss: true,
      reward: { gold: 60, merit: 4 }, tip: '首领战：红圈亮起时把兵拖开，躲过践踏再集火'
    }
  ];

  // ---- 三条升级方向（消耗军功） ----
  var UPGRADES = [
    { key: 'blade', name: '兵器', glyph: '兵', desc: '全体伤害 +15%', max: 5, cost: [1, 2, 3, 4, 5], effect: 'dmg' },
    { key: 'drill', name: '操练', glyph: '操', desc: '全体攻速 +12%', max: 5, cost: [1, 2, 3, 4, 5], effect: 'rate' },
    { key: 'wall', name: '城防', glyph: '城', desc: '命条上限 +1 并回复 1', max: 4, cost: [1, 2, 3, 4], effect: 'wall' }
  ];

  // ---- 主动技能 ----
  var SKILL = {
    key: 'beacon', name: '烽火连天', glyph: '火', cd: 30, dmg: 70,
    burn: { dps: 16, dur: 3 }, startReady: true,
    desc: '全屏灼烧，并附加 3 秒火伤'
  };

  // ---- 经济 ----
  var ECON = {
    startGold: 48,
    recruitBase: 12,
    recruitStep: 2,
    recruitDecayPerWave: 4,
    recruitMin: 12,
    shovelBounty: 0,
    meritPerKill: 0,
    meritKillsPerPoint: 12,
    adSupplyGold: 30,
    reviveHp: 3,
    winCoinBase: 60,
    winCoinPerHeart: 12
  };

  // 抽卡权重：基础兵为主，铲子/碎片稀有
  // 审计：铲子 10% 但整局只挖 1.9 格（14 格开局都填不满），把权重还给兵牌；
  // 字牌 6% 时整局只出 0.9 张、0 次合体，上调到 8% 并配合第 3/6 波的成对奖励。
  var DRAW = {
    base: 84,
    shovel: 6,
    fragment: 8,
    // 审计：32 局里机器人最高只合到 3 阶（校尉/虎将从未出现），把高阶牌的出率抬一点
    level2Chance: 0.16,
    level3Chance: 0.05,
    lateLevelUp: 0.25,
    // 征兵向「你已经在用的兵种」轻微倾斜：不改变总抽数，只降低凑不齐同兵种的挫败感
    typeBias: 0.25,
    fragmentFromWave: 2
  };

  // ---- 评级 ----
  var RATING = [
    { key: 'S', name: '虎将', min: 3900, color: '#a8342a' },
    { key: 'A', name: '校尉', min: 3300, color: '#7a5a22' },
    { key: 'B', name: '什长', min: 2500, color: '#3f6f4a' },
    { key: 'C', name: '新兵', min: 0, color: '#5a4a36' }
  ];

  var STORAGE_KEY = 'bmd.records.v1';

  return {
    VIEW: VIEW,
    LAYOUT: LAYOUT,
    BASE: BASE,
    UNLOCK: UNLOCK,
    UNITS: UNITS,
    UNIT_ORDER: UNIT_ORDER,
    LEVELS: LEVELS,
    HEROES: HEROES,
    FRAGMENTS: FRAGMENTS,
    ENEMIES: ENEMIES,
    WAVES: WAVES,
    UPGRADES: UPGRADES,
    SKILL: SKILL,
    ECON: ECON,
    DRAW: DRAW,
    RATING: RATING,
    STORAGE_KEY: STORAGE_KEY,
    STEP: 1 / 60
  };
});

/*
 * 烽火对垒 —— 配置与数值
 * 规则：docs/reference/；阵营按 tile 后缀 _0/_1。
 */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.BD = root.BD || {}; root.BD.Config = factory(); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // 设计稿对齐参考 Laya：640×1386（fixedwidth 竖屏）；规则见 docs/reference/
  var BUILD = '20260317n';
  var VIEW = { w: 640, h: 1386 };

  var LAYOUT = {
    hud: { y: 0, h: 100 },
    board: { x: 20, y: 120, cols: 10, rows: 8, cell: 60 },
    mapId: 'julu',
    tray: { x: 92, y: 1080, h: 92, slot: 88, gap: 6, count: 5, camp: { x: 12, w: 72 }, trash: true },
    action: {
      y: 1190, h: 140,
      // 教程语义：征召士兵；无「出兵」键
      recruit: { x: 24, y: 1200, w: 592, h: 88 },
      prop0: { x: 520, y: 1040, r: 36 },
      prop1: { x: 600, y: 1040, r: 36 },
      pause: { x: 40, y: 48, r: 26 }
    },
    panelFrom: 620,
    safeBottom: 48
  };

  var BASE = { hp: 8, maxHp: 12 };

  var UNITS = {
    farm: {
      key: 'farm', glyph: '农', name: '屯田', family: 'farm',
      dmg: 0, rate: 0, range: 0, hp: 40, blocks: false, role: 'economy',
      goldEvery: 20, goldAmount: 1, maxLevel: 5,
      color: '#2f2a24', accent: '#5a7a3a', desc: '每20秒+1馒头，升级产速翻倍'
    },
    blade: {
      key: 'blade', glyph: '刀', name: '刀盾', family: 'blade',
      dmg: 7, rate: 1.1, range: 1.4, hp: 70, blocks: true, role: 'melee',
      maxLevel: 5, shield: 0.22,
      color: '#2f2a24', accent: '#a8342a', desc: '前排扛线'
    },
    spear: {
      key: 'spear', glyph: '枪', name: '长枪', family: 'spear',
      dmg: 6.2, rate: 0.95, range: 2.2, hp: 58, blocks: true, role: 'melee',
      maxLevel: 5, pierce: { count: 2, mult: 0.55 },
      color: '#2f2a24', accent: '#2f6f8f', desc: '穿透一列'
    },
    bow: {
      key: 'bow', glyph: '弓', name: '弓手', family: 'bow',
      dmg: 5.5, rate: 0.85, range: 3.2, hp: 36, blocks: false, role: 'ranged',
      maxLevel: 5,
      color: '#2f2a24', accent: '#3f6f4a', desc: '远程点杀'
    },
    rider: {
      key: 'rider', glyph: '骑', name: '轻骑', family: 'rider',
      dmg: 11, rate: 0.7, range: 2.4, hp: 80, blocks: true, role: 'charge',
      maxLevel: 5, knock: 0.8,
      color: '#2f2a24', accent: '#7a4b1f', desc: '冲阵击退'
    },
    shovel: {
      key: 'shovel', glyph: '铲', name: '开荒铲', family: 'shovel',
      dmg: 0, rate: 0, range: 0, hp: 1, blocks: false, role: 'dig',
      maxLevel: 1,
      color: '#2f2a24', accent: '#8a7040', desc: '解锁相邻迷雾格'
    }
  };

  var UNIT_ORDER = ['farm', 'blade', 'spear', 'bow', 'rider'];
  var DRAW_WEIGHTS = [
    ['farm', 14], ['blade', 22], ['spear', 20], ['bow', 22], ['rider', 16], ['shovel', 6]
  ];

  var COMBAT = { crossLaneMult: 0.65, maxLaneSpread: 1 };

  var ECON = {
    startGold: 48,
    // 对齐 reference/03：初始 Ys=10，每次成功 +2，填满栏空位
    recruitBase: 10,
    recruitStep: 2,
    recruitMin: 10,
    recruitFill: 5,
    killGold: 1,
    waveClearGold: 8
  };

  // 对齐 reference/11 + 15
  var PROPS = {
    lifePill: {
      key: 'lifePill', name: '包子', glyph: '包', kind: 'active',
      effect: 'lifeGamble', plusChance: 0.55, desc: '55%阿斗+1命 / 45%-1命'
    },
    xuMingPill: {
      key: 'xuMingPill', name: '续命丹', glyph: '续', kind: 'active',
      effect: 'addLife', self: 5, foe: 3, desc: '我方阿斗+5 / 对方+3'
    },
    daBuPill: {
      key: 'daBuPill', name: '大补丸', glyph: '补', kind: 'active',
      effect: 'addLife', self: 3, foe: 0, desc: '我方阿斗+3命'
    },
    attSpeedSpell: {
      key: 'attSpeedSpell', name: '攻速符', glyph: '速', kind: 'active',
      effect: 'buffAtk', mult: 1.4, dur: 10, desc: '单位攻速+40%'
    },
    inkstone: {
      key: 'inkstone', name: '砚台', glyph: '砚', kind: 'active',
      effect: 'slowBurst', mult: 0.7, dur: 5, desc: '敌移速缓慢5秒'
    },
    silt: {
      key: 'silt', name: '淤泥', glyph: '泥', kind: 'passive',
      effect: 'slowEnemy', mult: 0.9, desc: '我方敌人移速-10%'
    },
    trashCan: {
      key: 'trashCan', name: '垃圾桶', glyph: '桶', kind: 'active',
      effect: 'trashHint', desc: '拖单位到营地：1馒头回收'
    },
    recruitBoard: {
      key: 'recruitBoard', name: '招贤榜', glyph: '贤', kind: 'passive',
      effect: 'generalBias', mult: 2, desc: '武将刷出概率x2'
    },
    bulldozer: {
      key: 'bulldozer', name: '推土车', glyph: '推', kind: 'active',
      effect: 'knockback', steps: 3, desc: '将敌人向后推'
    },
    landmine: {
      key: 'landmine', name: '地雷', glyph: '雷', kind: 'active',
      effect: 'mineKill', desc: '可炸死敌人'
    },
    trap: {
      key: 'trap', name: '陷阱', glyph: '阱', kind: 'active',
      effect: 'trapSlow', mult: 0.5, dur: 4, desc: '敌人一时爬不出'
    },
    promotionOrder: {
      key: 'promotionOrder', name: '升职令', glyph: '升', kind: 'passive',
      effect: 'recruitLv2', chance: 0.3, desc: '刷兵30%直接2级'
    },
    trainingSpell: {
      key: 'trainingSpell', name: '练兵符', glyph: '练', kind: 'active',
      effect: 'trainRandom', desc: '随机单位概率升/降1级'
    },
    upLvlSpell: {
      key: 'upLvlSpell', name: '神兵符', glyph: '神', kind: 'active',
      effect: 'upRandom', desc: '随机单位升1级'
    },
    longRange: {
      key: 'longRange', name: '御敌千里', glyph: '千里', kind: 'passive',
      effect: 'bonusRange', add: 1.5, desc: '远程范围增强'
    },
    writingBrush: {
      key: 'writingBrush', name: '毛笔', glyph: '笔', kind: 'active',
      effect: 'rewriteUnit', desc: '逆天改字：随机改兵种'
    },
    superShovel: {
      key: 'superShovel', name: '洛阳铲', glyph: '洛', kind: 'passive',
      effect: 'autoShovel', every: 60, desc: '每60秒生成铲子'
    },
    meteor: {
      key: 'meteor', name: '陨石', glyph: '陨', kind: 'passive',
      effect: 'meteorNearVip', near: 2, desc: '近阿斗的敌人被陨石消灭'
    },
    exorcismSpell: {
      key: 'exorcismSpell', name: '降妖符', glyph: '降', kind: 'passive',
      effect: 'bossFail', chance: 0.5, reflect: 0.15, desc: 'Boss施法50%失败并反噬'
    },
    allAttSpeedSpell: {
      key: 'allAttSpeedSpell', name: '攻速符(全体)', glyph: '众速', kind: 'passive',
      effect: 'globalAtk', mult: 1.1, desc: '双方攻速+10%近似'
    },
    goingHandInHand: {
      key: 'goingHandInHand', name: '齐头并进', glyph: '齐', kind: 'passive',
      effect: 'bothAtk', self: 1.5, foe: 1.3, desc: '我+50%/敌棋盘+30%攻'
    },
    goldSeeker: {
      key: 'goldSeeker', name: '摸金校尉', glyph: '金', kind: 'passive',
      effect: 'goldDig', amount: 5, desc: '铲子开荒额外馒头'
    },
    farmerBoost: {
      key: 'farmerBoost', name: '农民', glyph: '农', kind: 'active',
      effect: 'giveFarm', desc: '栏内放入1个农民'
    },
    marchPill: {
      key: 'marchPill', name: '行军丹', glyph: '行', kind: 'active',
      effect: 'staminaBonus', amount: 10, desc: '体力+10'
    }
  };

  var PROP_LOADOUT = ['meteor', 'exorcismSpell', 'superShovel', 'goldSeeker'];
  var PROP_LOADOUT_ALT = ['writingBrush', 'goingHandInHand', 'farmerBoost', 'marchPill'];

  // reference/12 + 13
  var SPAWN = {
    interval: 1.5,
    waveGap: 5.0,
    ci: [10, 11, 12, 13, 15, 16, 18, 19, 21, 24, 26, 29, 31, 35, 38, 42, 46, 51, 56, 61],
    ni: [
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      [1.1, 1.2, 1.3, 1.2, 1.3, 1.7, 2, 1, 1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      [1, 1, 1.5, 1, 1.8, 2, 1, 1, 2, 1, 1, 1.3, 1, 1, 1.4, 1, 1, 1.5, 1, 1]
    ],
    fiHp: [10, 16, 26, 41, 61, 92, 138, 200, 291, 421, 611, 886, 1285, 1863, 2701, 3917, 5680, 8235, 11941, 17315],
    fiSpeed: 50,
    gi: [3, 6, 9, 12, 15, 18],
    yi: [0.1, 0.2, 0.3, 0.5, 0.9, 1],
    xi: [
      { skillName: '摄魂', skillIntro: '使我方小兵陷入混乱，无法攻击', effect: 'confuse' },
      { skillName: '招魂', skillIntro: '做法复活死亡的小兵', effect: 'revive' },
      { skillName: '鼓舞', skillIntro: '激励身边单位，大幅提升血量和移速', effect: 'rally' },
      { skillName: '拆迁', skillIntro: '将空白地块转化为不可用', effect: 'demolish' },
      { skillName: '巫山云雨', skillIntro: '战场下雨，降低所有单位攻速', effect: 'rain' },
      { skillName: '裙下之臣', skillIntro: '魅惑最低等级小兵', effect: 'charm' },
      { skillName: '铁骑号令', skillIntro: '召唤西凉骑兵', effect: 'summonCavalry' },
      { skillName: '彻底疯狂', skillIntro: '冲阵击倒小兵', effect: 'stun' },
      { skillName: '噬目', skillIntro: '视野变暗', effect: 'fog' },
      { skillName: '一代枭雄', skillIntro: '封印最高等级小兵', effect: 'seal' }
    ],
    skillEvery: 8
  };

  var WAVES = [
    { id: 1, title: '试锋', kinds: ['foot'] },
    { id: 2, title: '压阵', kinds: ['foot', 'raider'] },
    { id: 3, title: '弓雨', kinds: ['foot', 'archer'] },
    { id: 4, title: '铁骑', kinds: ['raider', 'foot'] },
    { id: 5, title: '巫医', kinds: ['foot', 'healer', 'archer'] },
    { id: 6, title: '督军', kinds: ['elite'] },
    { id: 7, title: '烽火', kinds: ['foot', 'raider', 'archer'] },
    { id: 8, title: '蛮王', kinds: ['boss'] }
  ];

  // hpMult 相对 Fi.Ui；speed 相对 fiSpeed 比例映射到像素
  var ENEMIES = {
    foot:   { key: 'foot', glyph: '卒', hpMult: 1.0, dmg: 4, speedMul: 0.56, rate: 0.7, range: 1.1, bounty: 1 },
    raider: { key: 'raider', glyph: '骑', hpMult: 0.9, dmg: 6, speedMul: 0.8, rate: 0.85, range: 1.2, bounty: 2 },
    archer: { key: 'archer', glyph: '弓', hpMult: 0.75, dmg: 5, speedMul: 0.48, rate: 0.9, range: 2.6, bounty: 2 },
    healer: { key: 'healer', glyph: '巫', hpMult: 0.85, dmg: 2, speedMul: 0.44, rate: 0.5, range: 2.0, bounty: 2, heal: 8 },
    elite:  { key: 'elite', glyph: '督', hpMult: 2.5, dmg: 10, speedMul: 0.36, rate: 0.55, range: 1.4, bounty: 6, elite: true, armor: 0.35 },
    boss:   { key: 'boss', glyph: '王', hpMult: 4.0, dmg: 16, speedMul: 0.28, rate: 0.45, range: 1.8, bounty: 20, boss: true }
  };

  // reference/14 占位
  var GENERALS = {
    zhaoYun: { key: 'zhaoYun', glyph: '云', name: '赵云', maxLevel: 3, dmg: 14, rate: 1.0, range: 2.0, hp: 120, role: 'general' },
    zhangFei: { key: 'zhangFei', glyph: '飞', name: '张飞', maxLevel: 3, dmg: 16, rate: 0.85, range: 1.6, hp: 150, role: 'general' },
    maChao: { key: 'maChao', glyph: '超', name: '马超', maxLevel: 3, dmg: 15, rate: 0.95, range: 1.8, hp: 130, role: 'general' }
  };
  var GENERAL_ENABLED = true;
  var GENERAL_BASE_WEIGHT = 2;

  // 段位 → 地图（reference/07）
  var RANK_MAPS = [
  {
    "minStars": 0,
    "rankName": "军士",
    "mapId": "julu",
    "mapName": "巨鹿",
    "reward": 10,
    "addRound": 0,
    "rankId": 0
  },
  {
    "minStars": 10,
    "rankName": "少将",
    "mapId": "yunmeng",
    "mapName": "云梦泽",
    "reward": 50,
    "addRound": 50,
    "rankId": 10
  },
  {
    "minStars": 20,
    "rankName": "中将",
    "mapId": "hulao",
    "mapName": "虎牢关",
    "reward": 90,
    "addRound": 100,
    "rankId": 20
  },
  {
    "minStars": 30,
    "rankName": "上将",
    "mapId": "chibi",
    "mapName": "赤壁",
    "reward": 130,
    "addRound": 150,
    "rankId": 30
  }
];

  var AI = {
    thinkEvery: 1.4,
    recruitBias: 0.55,
    deployBias: 0.7,
    goldMult: 1.0
  };

  var PVP = {
    defaultUrl: 'ws://127.0.0.1:8765/pvp',
    snapshotMs: 350
  };

  var META = {
    staminaMax: 30,
    staminaCost: 1,
    staminaRecoverSec: 300,
    startCoins: 200,
    winCoins: 40,
    loseCoins: 12
  };

  var RATING = { S: 3200, A: 2600, B: 1800 };

  return {
    BUILD: BUILD, VIEW: VIEW, LAYOUT: LAYOUT, BASE: BASE,
    UNITS: UNITS, UNIT_ORDER: UNIT_ORDER, DRAW_WEIGHTS: DRAW_WEIGHTS,
    COMBAT: COMBAT, ECON: ECON, PROPS: PROPS, PROP_LOADOUT: PROP_LOADOUT,
    PROP_LOADOUT_ALT: PROP_LOADOUT_ALT,
    SPAWN: SPAWN, WAVES: WAVES, ENEMIES: ENEMIES,
    GENERALS: GENERALS, GENERAL_ENABLED: GENERAL_ENABLED, GENERAL_BASE_WEIGHT: GENERAL_BASE_WEIGHT,
    RANK_MAPS: RANK_MAPS,
    AI: AI, PVP: PVP, META: META, RATING: RATING
  };
});

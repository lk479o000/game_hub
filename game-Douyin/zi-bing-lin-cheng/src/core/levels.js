/**
 * 关卡表：12 关，难度靠四条曲线推上去
 *   1) 敌方兵符产出（出兵密度）
 *   2) 敌方兵种池与阶级解锁时间（兵的质量）
 *   3) 关隘数量与位置（推进难度）
 *   4) 战场词条：夜袭（敌速）/ 火油（周期烧前排）
 *
 * 数值不是拍脑袋：tools/sim-campaign.js 用一个固定策略的机器人逐关跑，
 * 要求 12 关都能打通、且放水（不出兵）会在第 2 关就输。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.ZiBing = root.ZiBing || {};
    root.ZiBing.Levels = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var FORT_TOWER = { interval: 2.6, dmg: 9 };

  function fort(x, hp, owner) {
    return { x: x, hp: hp, owner: owner || 'neutral', tower: FORT_TOWER };
  }

  var LEVELS = [
    {
      id: 1,
      name: '渡口',
      brief: '先把卒推过河：点兵牌再点兵道，两个卒撞上会合成士。',
      tip: '合成升级：同字同阶相撞自动合体',
      supply: { start: 6, rate: 0.76, max: 12 },
      ink: 8,
      base: { hp: 1000, tower: { interval: 2.4, dmg: 9, range: 230 } },
      enemy: {
        baseHp: 700, start: 1, rate: 0.33, max: 9, interval: 2.7,
        pool: ['zu'], tierByTime: [[0, 1]]
      },
      forts: [],
      unlock: ['zu', 'jia'],
      mods: []
    },
    {
      id: 2,
      name: '土坡',
      brief: '刀手入场。守住中路，别让敌卒顺着中间那道推到城下。',
      tip: '刀 vs 卒：刀贵但一次挥砍能砍穿两个卒',
      supply: { start: 6, rate: 0.78, max: 12 },
      ink: 9,
      base: { hp: 1000, tower: { interval: 2.4, dmg: 9, range: 230 } },
      enemy: {
        baseHp: 800, start: 2, rate: 0.38, max: 10, interval: 2.5,
        pool: ['zu'], tierByTime: [[0, 1], [28, 2]]
      },
      forts: [fort(470, 221)],
      unlock: ['zu', 'jia', 'dao'],
      mods: []
    },
    {
      id: 3,
      name: '断桥',
      brief: '弓手上墙。弓手站远了放箭，但被贴身就废，得让甲兵顶在前面。',
      tip: '甲兵 175 血、弓手 46 血：前排换后排',
      supply: { start: 7, rate: 0.80, max: 12 },
      ink: 10,
      base: { hp: 1000, tower: { interval: 2.3, dmg: 10, range: 235 } },
      enemy: {
        baseHp: 880, start: 2, rate: 0.41, max: 10, interval: 2.4,
        pool: ['zu', 'gong'], tierByTime: [[0, 1], [26, 2]]
      },
      forts: [fort(470, 238)],
      unlock: ['zu', 'jia', 'dao', 'gong'],
      mods: []
    },
    {
      id: 4,
      name: '关隘',
      brief: '关隘血厚，先集火破关再推进；破关后它会朝敌人射箭。',
      tip: '关隘每 2.6 秒射一箭，占下来就是你的箭塔',
      supply: { start: 7, rate: 0.80, max: 13 },
      ink: 10,
      base: { hp: 1000, tower: { interval: 2.3, dmg: 10, range: 235 } },
      enemy: {
        baseHp: 980, start: 2, rate: 0.44, max: 11, interval: 2.3,
        pool: ['zu', 'dao'], tierByTime: [[0, 1], [22, 2]]
      },
      forts: [fort(480, 289)],
      unlock: ['zu', 'jia', 'dao', 'gong', 'chi'],
      mods: []
    },
    {
      id: 5,
      name: '双堡',
      brief: '两座关隘接力。占下第一座才有兵符产出，撑住第二座前的那波冲锋。',
      tip: '每占一座关隘：兵符 +0.12/秒，墨 +5',
      supply: { start: 7, rate: 0.82, max: 13 },
      ink: 10,
      base: { hp: 1000, tower: { interval: 2.3, dmg: 10, range: 235 } },
      enemy: {
        baseHp: 1060, start: 3, rate: 0.48, max: 11, interval: 2.2,
        pool: ['zu', 'dao'], tierByTime: [[0, 1], [18, 2]]
      },
      forts: [fort(380, 255), fort(650, 289)],
      unlock: ['zu', 'jia', 'dao', 'gong', 'chi'],
      mods: []
    },
    {
      id: 6,
      name: '夜袭',
      brief: '夜战：敌军行军更快。将军解锁——他活着时全军加攻加血。',
      tip: '将军光环：我军攻击 +15%、生命 +10%，可叠加合成',
      supply: { start: 8, rate: 0.84, max: 14 },
      ink: 11,
      base: { hp: 1000, tower: { interval: 2.2, dmg: 11, range: 240 } },
      enemy: {
        baseHp: 1140, start: 3, rate: 0.51, max: 12, interval: 2.1,
        pool: ['zu', 'dao', 'gong'], tierByTime: [[0, 1], [16, 2]], speedMul: 1.18
      },
      forts: [fort(470, 272)],
      unlock: ['zu', 'jia', 'dao', 'gong', 'chi', 'jiang'],
      mods: ['night']
    },
    {
      id: 7,
      name: '火油',
      brief: '敌军每隔一会儿泼火油，烧你最前面的那个兵。别让单个前排站太久。',
      tip: '火油每 7 秒烧一次，26 点伤害，注意轮换前排',
      supply: { start: 8, rate: 0.86, max: 14 },
      ink: 11,
      base: { hp: 1060, tower: { interval: 2.2, dmg: 12, range: 245 } },
      enemy: {
        baseHp: 1220, start: 3, rate: 0.54, max: 12, interval: 2.1,
        pool: ['zu', 'dao', 'gong'], tierByTime: [[0, 1], [14, 2]]
      },
      forts: [fort(400, 272), fort(660, 306)],
      unlock: ['zu', 'jia', 'dao', 'gong', 'chi', 'jiang'],
      mods: ['fire']
    },
    {
      id: 8,
      name: '铁壁',
      brief: '对面换装重甲。刀的伤害打在盾上会很难看，靠弓手在后面磨。',
      tip: '甲/盾血量翻倍增长，别指望刀手正面砍穿',
      supply: { start: 8, rate: 0.88, max: 14 },
      ink: 12,
      base: { hp: 980, tower: { interval: 2.2, dmg: 11, range: 240 } },
      enemy: {
        baseHp: 1300, start: 4, rate: 0.56, max: 13, interval: 2.0,
        pool: ['zu', 'jia', 'dao'], tierByTime: [[0, 1], [26, 2], [999, 3]], hpMul: 1.0
      },
      forts: [fort(470, 306)],
      unlock: ['zu', 'jia', 'dao', 'gong', 'chi', 'jiang'],
      mods: []
    },
    {
      id: 9,
      name: '长驱',
      brief: '敌军兵符产出压过你。这时候不升级兵种，正面是打不过的。',
      tip: '墨升级：每级 +12% 攻血，最高 4 级，别攒着',
      supply: { start: 8, rate: 0.90, max: 15 },
      ink: 12,
      base: { hp: 1050, tower: { interval: 2.1, dmg: 13, range: 250 } },
      enemy: {
        baseHp: 1360, start: 4, rate: 0.62, max: 13, interval: 1.9,
        pool: ['zu', 'dao', 'gong'], tierByTime: [[0, 1], [14, 2], [999, 3]]
      },
      forts: [fort(390, 289), fort(650, 323)],
      unlock: ['zu', 'jia', 'dao', 'gong', 'chi', 'jiang'],
      mods: []
    },
    {
      id: 10,
      name: '合围',
      brief: '夜袭加双关隘。三路都得铺人，单点突破会被反包。',
      tip: '三条兵道各自结算，注意哪一路空了',
      supply: { start: 9, rate: 1.00, max: 15 },
      ink: 12,
      base: { hp: 980, tower: { interval: 2.1, dmg: 12, range: 245 } },
      enemy: {
        baseHp: 1420, start: 3, rate: 0.52, max: 14, interval: 2.15,
        pool: ['zu', 'dao', 'gong'], tierByTime: [[0, 1], [12, 2], [58, 3]], speedMul: 1.12
      },
      forts: [fort(380, 289), fort(650, 323)],
      unlock: ['zu', 'jia', 'dao', 'gong', 'chi', 'jiang'],
      mods: ['night']
    },
    {
      id: 11,
      name: '血战',
      brief: '对面开局就是二阶，30 秒后升三阶。用将军加合成顶住第一波。',
      tip: '合成到三阶：兵（步卒）/ 斧（重刃）能扛住三阶对撞',
      supply: { start: 9, rate: 0.94, max: 16 },
      ink: 13,
      base: { hp: 1020, tower: { interval: 2.1, dmg: 13, range: 250 } },
      enemy: {
        baseHp: 1480, start: 3, rate: 0.52, max: 14, interval: 2.0,
        pool: ['zu', 'dao', 'gong', 'jia'], tierByTime: [[0, 1], [20, 2], [999, 3]], hpMul: 1.0
      },
      forts: [fort(470, 323)],
      unlock: ['zu', 'jia', 'dao', 'gong', 'chi', 'jiang'],
      mods: ['fire']
    },
    {
      id: 12,
      name: '城破',
      brief: '守将亲自下场。破他主城，字兵临城。',
      tip: '敌将有 360 血，别用卒去喂，弓手集火',
      supply: { start: 9, rate: 0.96, max: 16 },
      ink: 14,
      base: { hp: 1020, tower: { interval: 2.0, dmg: 14, range: 255 } },
      enemy: {
        baseHp: 1600, start: 4, rate: 0.56, max: 15, interval: 1.95,
        pool: ['zu', 'dao', 'gong', 'jia', 'jiang'], tierByTime: [[0, 1], [18, 2], [999, 3]], hpMul: 1.0
      },
      forts: [fort(390, 289), fort(650, 323)],
      unlock: ['zu', 'jia', 'dao', 'gong', 'chi', 'jiang'],
      mods: ['night']
    },
    {
      id: 13,
      name: '夜渡',
      brief: '夜里渡河，双关隘卡住中段。斥候跑得快，先拆关再让大部队过。',
      tip: '斥候对关隘伤害 ×2.2，破关比刀斧快得多',
      supply: { start: 9, rate: 0.98, max: 16 },
      ink: 13,
      base: { hp: 1020, tower: { interval: 2.0, dmg: 13, range: 250 } },
      enemy: {
        baseHp: 1680, start: 4, rate: 0.58, max: 14, interval: 1.9,
        pool: ['zu', 'dao', 'gong'], tierByTime: [[0, 1], [16, 2], [999, 3]], speedMul: 1.2
      },
      forts: [fort(380, 289), fort(650, 323)],
      unlock: ['zu', 'jia', 'dao', 'gong', 'chi', 'jiang'],
      mods: ['night']
    },
    {
      id: 14,
      name: '连营',
      brief: '对面也学会用斥候偷关。两座关隘来回易手，别把兵全压在一路。',
      tip: '占城会给我军回血 12%，抢回来比死守划算',
      supply: { start: 9, rate: 1.0, max: 16 },
      ink: 13,
      base: { hp: 1040, tower: { interval: 2.0, dmg: 13, range: 252 } },
      enemy: {
        baseHp: 1760, start: 4, rate: 0.60, max: 14, interval: 1.9,
        pool: ['zu', 'dao', 'gong', 'chi'], tierByTime: [[0, 1], [15, 2], [70, 3]]
      },
      forts: [fort(380, 306), fort(660, 340)],
      unlock: ['zu', 'jia', 'dao', 'gong', 'chi', 'jiang'],
      mods: []
    },
    {
      id: 15,
      name: '暴雨',
      brief: '暴雨压住弓弦：远程出手变慢，火攻也点不着。这一关要靠前排硬碰。',
      tip: '暴雨：远程出手间隔 ×1.35，火油失效',
      supply: { start: 9, rate: 1.02, max: 17 },
      ink: 14,
      base: { hp: 1040, tower: { interval: 1.95, dmg: 14, range: 255 } },
      enemy: {
        baseHp: 1840, start: 4, rate: 0.62, max: 15, interval: 1.85,
        pool: ['zu', 'dao', 'gong', 'chi'], tierByTime: [[0, 1], [14, 2], [999, 3]]
      },
      forts: [fort(390, 306), fort(660, 340)],
      unlock: ['zu', 'jia', 'dao', 'gong', 'chi', 'jiang'],
      mods: ['storm']
    },
    {
      id: 16,
      name: '王城',
      brief: '三座关隘、夜袭、守将压阵。把词条与三路调度都用上，字兵临城。',
      tip: '三关隘逐个占：每占一座都会回血并加兵符产出',
      supply: { start: 10, rate: 1.04, max: 17 },
      ink: 15,
      base: { hp: 1060, tower: { interval: 1.9, dmg: 15, range: 258 } },
      enemy: {
        baseHp: 1960, start: 4, rate: 0.62, max: 16, interval: 1.8,
        pool: ['zu', 'dao', 'gong', 'jia', 'chi', 'jiang'], tierByTime: [[0, 1], [14, 2], [999, 3]]
      },
      forts: [fort(360, 306), fort(520, 323), fort(680, 340)],
      unlock: ['zu', 'jia', 'dao', 'gong', 'chi', 'jiang'],
      mods: ['night']
    }
  ];

  function get(id) {
    for (var i = 0; i < LEVELS.length; i++) {
      if (LEVELS[i].id === id) return LEVELS[i];
    }
    return null;
  }

  function count() {
    return LEVELS.length;
  }

  /** 关卡里解锁的兵种（按解锁顺序，用于底部兵牌）。 */
  function unlockOf(id) {
    var lv = get(id);
    return lv ? lv.unlock.slice() : [];
  }

  return {
    LEVELS: LEVELS,
    get: get,
    count: count,
    unlockOf: unlockOf
  };
}));

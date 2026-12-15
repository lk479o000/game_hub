/**
 * 章节 / 关卡数据。15 关 = 5 章 × 3 关：常规 → 限时挑战 → Boss。
 * 难度按「血、密度、速度、特殊比例、波次呼吸」逐关手调，不是单一倍率。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.SlapStorm = root.SlapStorm || {};
    root.SlapStorm.Levels = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var CHAPTERS = [
    { id: 1, name: '夜市入口', subtitle: '先学会拍，再学会贪', tone: '#ffb36b' },
    { id: 2, name: '霓虹后巷', subtitle: '人更多，血更厚', tone: '#7fc8ff' },
    { id: 3, name: '雨棚市场', subtitle: '喘息波里也要抢钱', tone: '#66e0c2' },
    { id: 4, name: '金库天台', subtitle: '壮汉和 Boss 一起上', tone: '#ffcf5c' },
    { id: 5, name: '巨掌竞技场', subtitle: '最后一轮，拍穿它', tone: '#ff9fbe' }
  ];

  // 波次呼吸：密度、速度、特殊比例倍率、金币倍率
  var FLOWS = {
    intro: [
      { tag: '热身', dur: 0.28, density: 0.84, speed: 0.95, special: 0.7, gold: 1.0 },
      { tag: '加压', dur: 0.40, density: 1.12, speed: 1.02, special: 1.0, gold: 1.0 },
      { tag: '收尾', dur: 0.32, density: 1.22, speed: 1.06, special: 1.15, gold: 1.0 }
    ],
    breath: [
      { tag: '试探', dur: 0.20, density: 0.86, speed: 0.97, special: 0.7, gold: 1.0 },
      { tag: '加压', dur: 0.30, density: 1.16, speed: 1.04, special: 1.1, gold: 1.0 },
      { tag: '喘息', dur: 0.20, density: 0.64, speed: 0.94, special: 0.6, gold: 1.45, rest: true },
      { tag: '爆发', dur: 0.30, density: 1.32, speed: 1.10, special: 1.35, gold: 1.0 }
    ],
    boss: [
      { tag: '试探', dur: 0.18, density: 0.80, speed: 0.95, special: 0.6, gold: 1.0 },
      { tag: '增援', dur: 0.34, density: 1.10, speed: 1.03, special: 1.1, gold: 1.0 },
      { tag: '狂暴', dur: 0.48, density: 1.24, speed: 1.12, special: 1.35, gold: 1.0 }
    ],
    siege: [
      { tag: '压制', dur: 0.30, density: 1.10, speed: 1.02, special: 1.0, gold: 1.0 },
      { tag: '喘息', dur: 0.16, density: 0.68, speed: 0.94, special: 0.6, gold: 1.5, rest: true },
      { tag: '总攻', dur: 0.54, density: 1.28, speed: 1.10, special: 1.45, gold: 1.0 }
    ]
  };

  var LEVELS = [
    // ── 第 1 章：夜市入口 ─────────────────────────────────────────
    {
      id: 1, chapter: 1, kind: 'normal', name: '开张第一掌', flow: 'intro',
      time: 40, goal: { type: 'kills', target: 16 },
      spawn: { interval: 2.0, floor: 0.62, batch: 1, hp: 1, speed: 0.95 },
      weights: { normal: 100 },
      reward: 80, first: 120,
      tip: '点按地台可以补一掌；长按蓄力，松开打出重掌。'
    },
    {
      id: 2, chapter: 1, kind: 'challenge', name: '限时·金币雨', flow: 'breath',
      time: 28, goal: { type: 'gold', target: 4200, seconds: 18 },
      spawn: { interval: 1.25, floor: 0.50, batch: 2, hp: 1, speed: 1.0 },
      weights: { normal: 100, runner: 14 },
      reward: 110, first: 160,
      tip: '限时挑战：在倒计时内赚够金币，喘息波金币 ×1.45。'
    },
    {
      id: 3, chapter: 1, kind: 'boss', name: 'BOSS·夜市巨汉', flow: 'boss',
      time: 48, goal: { type: 'boss' },
      spawn: { interval: 1.7, floor: 0.55, batch: 1, hp: 1, speed: 1.0 },
      weights: { normal: 100, runner: 10 },
      boss: { hp: 40, speed: 0.30, gold: 120, scale: 1.85 },
      reward: 160, first: 220,
      tip: 'Boss 会一路走到台前；拍空它，别让它溜掉。'
    },

    // ── 第 2 章：霓虹后巷 ─────────────────────────────────────────
    {
      id: 4, chapter: 2, kind: 'normal', name: '后巷人潮', flow: 'intro',
      time: 48, goal: { type: 'kills', target: 44 },
      spawn: { interval: 1.65, floor: 0.55, batch: 1, hp: 2, speed: 1.05 },
      weights: { normal: 100, runner: 20, rich: 6 },
      reward: 200, first: 240,
      tip: '小人开始有 2 点血，升级掌速或掌数才清得动。'
    },
    {
      id: 5, chapter: 2, kind: 'challenge', name: '限时·金主夜', flow: 'breath',
      time: 30, goal: { type: 'gold', target: 50000, seconds: 18 },
      spawn: { interval: 1.05, floor: 0.48, batch: 2, hp: 2, speed: 1.1 },
      weights: { normal: 100, runner: 18, rich: 12 },
      reward: 260, first: 300,
      tip: '金主出现率提高；优先把巴掌铺到有钱的列。'
    },
    {
      id: 6, chapter: 2, kind: 'boss', name: 'BOSS·霓虹打手', flow: 'boss',
      time: 55, goal: { type: 'boss' },
      spawn: { interval: 1.6, floor: 0.52, batch: 1, hp: 2, speed: 1.05 },
      weights: { normal: 100, runner: 16, rich: 8 },
      boss: { hp: 70, speed: 0.28, gold: 180, scale: 1.9 },
      reward: 320, first: 380,
      tip: '增援波会混入金主，先清小怪再集火 Boss。'
    },

    // ── 第 3 章：雨棚市场 ─────────────────────────────────────────
    {
      id: 7, chapter: 3, kind: 'normal', name: '雨棚围堵', flow: 'breath',
      time: 50, goal: { type: 'kills', target: 190 },
      spawn: { interval: 1.4, floor: 0.50, batch: 2, hp: 2, speed: 1.15 },
      weights: { normal: 100, runner: 24, rich: 10, tank: 6 },
      reward: 360, first: 420,
      tip: '喘息波金币 ×1.45；壮汉需要 3 掌，蓄力掌更划算。'
    },
    {
      id: 8, chapter: 3, kind: 'challenge', name: '限时·暴雨淘金', flow: 'breath',
      time: 32, goal: { type: 'gold', target: 115000, seconds: 20 },
      spawn: { interval: 0.95, floor: 0.44, batch: 2, hp: 3, speed: 1.2 },
      weights: { normal: 100, runner: 24, rich: 15, tank: 4 },
      reward: 420, first: 500,
      tip: '高压挑战：金币目标高，但喘息波依旧给双倍机会。'
    },
    {
      id: 9, chapter: 3, kind: 'boss', name: 'BOSS·雨棚力士', flow: 'boss',
      time: 60, goal: { type: 'boss' },
      spawn: { interval: 1.35, floor: 0.48, batch: 2, hp: 3, speed: 1.12 },
      weights: { normal: 100, runner: 20, rich: 10, tank: 8 },
      boss: { hp: 105, speed: 0.21, gold: 260, scale: 1.95 },
      reward: 520, first: 600,
      tip: 'Boss 血量更厚，手动重掌能明显缩短战斗。'
    },

    // ── 第 4 章：金库天台 ─────────────────────────────────────────
    {
      id: 10, chapter: 4, kind: 'normal', name: '天台清场', flow: 'siege',
      time: 55, goal: { type: 'kills', target: 230 },
      spawn: { interval: 1.15, floor: 0.42, batch: 2, hp: 3, speed: 1.3 },
      weights: { normal: 100, runner: 22, rich: 12, tank: 12 },
      reward: 620, first: 720,
      tip: '三血怪成为常态，先升掌速再升收益。'
    },
    {
      id: 11, chapter: 4, kind: 'challenge', name: '限时·金库爆仓', flow: 'breath',
      time: 35, goal: { type: 'gold', target: 275000, seconds: 22 },
      spawn: { interval: 0.85, floor: 0.40, batch: 3, hp: 3, speed: 1.35 },
      weights: { normal: 100, runner: 26, rich: 18, tank: 8 },
      reward: 760, first: 880,
      tip: '金库挑战：目标高，靠连击与喘息波滚金币。'
    },
    {
      id: 12, chapter: 4, kind: 'boss', name: 'BOSS·金库守卫', flow: 'boss',
      time: 65, goal: { type: 'boss' },
      spawn: { interval: 1.0, floor: 0.44, batch: 2, hp: 3, speed: 1.25 },
      weights: { normal: 100, runner: 22, rich: 14, tank: 10 },
      boss: { hp: 155, speed: 0.18, gold: 400, scale: 2.0 },
      reward: 900, first: 1050,
      tip: 'Boss 与壮汉同时压场；留能量给 Boss 重掌。'
    },

    // ── 第 5 章：巨掌竞技场 ───────────────────────────────────────
    {
      id: 13, chapter: 5, kind: 'normal', name: '竞技场围城', flow: 'siege',
      time: 60, goal: { type: 'kills', target: 330 },
      spawn: { interval: 0.95, floor: 0.38, batch: 3, hp: 4, speed: 1.45 },
      weights: { normal: 100, runner: 24, rich: 15, tank: 18 },
      reward: 1050, first: 1200,
      tip: '四血壮汉成片出现；六掌全开也要挑重点。'
    },
    {
      id: 14, chapter: 5, kind: 'challenge', name: '限时·最后的金币', flow: 'breath',
      time: 38, goal: { type: 'gold', target: 430000, seconds: 24 },
      spawn: { interval: 0.72, floor: 0.36, batch: 3, hp: 4, speed: 1.5 },
      weights: { normal: 100, runner: 28, rich: 22, tank: 14 },
      reward: 1300, first: 1500,
      tip: '终局挑战：金币目标极高，必须利用连击与喘息波。'
    },
    {
      id: 15, chapter: 5, kind: 'boss', name: 'BOSS·巨掌之王', flow: 'boss',
      time: 75, goal: { type: 'boss' },
      spawn: { interval: 0.85, floor: 0.40, batch: 2, hp: 4, speed: 1.4 },
      weights: { normal: 100, runner: 24, rich: 20, tank: 15 },
      boss: { hp: 185, speed: 0.14, gold: 700, scale: 2.15 },
      reward: 1600, first: 2000,
      tip: '最后一战：Boss 走到台前就失败，所有能量留给它。'
    }
  ];

  function get(index) {
    if (index < 0 || index >= LEVELS.length) return null;
    return LEVELS[index];
  }

  function chapterOf(index) {
    var level = get(index);
    if (!level) return null;
    for (var i = 0; i < CHAPTERS.length; i++) {
      if (CHAPTERS[i].id === level.chapter) return CHAPTERS[i];
    }
    return null;
  }

  function phasesFor(level) {
    var flow = FLOWS[level.flow] || FLOWS.intro;
    var out = [];
    for (var i = 0; i < flow.length; i++) {
      var p = flow[i];
      out.push({
        tag: p.tag,
        duration: level.time * p.dur,
        density: p.density,
        speed: p.speed,
        special: p.special,
        gold: p.gold,
        rest: !!p.rest
      });
    }
    return out;
  }

  // 用于曲线表和测试：不是运行时平衡的唯一标准，只是同口径压力估值。
  function difficulty(index) {
    var lv = get(index);
    if (!lv) return 0;
    var specials = 0;
    var total = 0;
    for (var key in lv.weights) {
      if (!Object.prototype.hasOwnProperty.call(lv.weights, key)) continue;
      total += lv.weights[key];
      if (key !== 'normal') specials += lv.weights[key];
    }
    var density = lv.spawn.batch / lv.spawn.interval;
    var specialRatio = total > 0 ? specials / total : 0;
    var hp = lv.spawn.hp;
    var speed = lv.spawn.speed;
    var boss = lv.boss ? (1 + lv.boss.hp / 60) : 1;
    return Math.round((hp * 0.9 + specialRatio * 2.2 + speed * 0.8 + density * 0.55) * boss * 100) / 100;
  }

  return {
    CHAPTERS: CHAPTERS,
    LEVELS: LEVELS,
    FLOWS: FLOWS,
    get: get,
    chapterOf: chapterOf,
    phasesFor: phasesFor,
    difficulty: difficulty,
    count: LEVELS.length
  };
}));

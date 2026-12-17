/**
 * 章节 / 关卡数据：60 关 = 6 章 × 10 关。
 * 每章一种新机制，除数量目标外还有硬指标：
 *   1 基础        —— 击杀 / Boss
 *   2 限时高压    —— 倒计时内达成击杀（seconds 到点即失败）
 *   3 守护牌坊    —— 小人溜过去会扣牌坊血，血空即失败
 *   4 区域限定    —— 只有高亮区域内的击杀计数
 *   5 连击锁      —— 限时内达到目标连击，断连要重攒
 *   6 Boss 护盾   —— Boss 带盾，只有重掌能快速破盾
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
    {
      id: 1, name: '夜市入口', subtitle: '先学会拍，再学会贪', tone: '#ffb36b',
      mechanic: '基础节奏：击杀目标 + 首个 Boss'
    },
    {
      id: 2, name: '霓虹后巷', subtitle: '倒计时压到脸上', tone: '#7fc8ff',
      mechanic: '限时硬指标：seconds 内必须达成击杀数'
    },
    {
      id: 3, name: '雨棚市场', subtitle: '护住牌坊，别让人溜过去', tone: '#66e0c2',
      mechanic: '守护牌坊：逃跑会扣牌坊血，血空即失败'
    },
    {
      id: 4, name: '金库天台', subtitle: '只在金库区拍才算数', tone: '#ffcf5c',
      mechanic: '区域限定：区域外的击杀不计进度'
    },
    {
      id: 5, name: '巨掌竞技场', subtitle: '连击一断，从头再攒', tone: '#ff9fbe',
      mechanic: '连击锁：限时内达到目标连击'
    },
    {
      id: 6, name: '掌心王座', subtitle: '先破盾，再谈伤害', tone: '#b795ff',
      mechanic: 'Boss 护盾：重掌破盾，破盾前不掉血'
    }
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

  // 每章 10 关的曲线参数（全部手调，避免单一倍率）。
  var TUNE = [
    {
      time: [40, 44, 48, 52, 56, 60, 64, 68, 72, 78],
      hp: [1, 1, 1, 2, 2, 2, 2, 3, 3, 4],
      interval: [2.0, 1.9, 1.8, 1.7, 1.6, 1.5, 1.4, 1.3, 1.2, 1.1],
      batch: [1, 1, 2, 2, 2, 2, 2, 3, 3, 3],
      speed: [0.95, 0.97, 1.0, 1.02, 1.04, 1.06, 1.08, 1.1, 1.12, 1.15],
      runner: [0, 0, 10, 14, 18, 20, 22, 24, 26, 28],
      rich: [0, 0, 0, 4, 6, 8, 10, 12, 14, 16],
      tank: [0, 0, 0, 0, 0, 2, 4, 6, 8, 10],
      reward: [80, 95, 115, 135, 160, 190, 225, 265, 310, 360],
      target: [16, 22, 70, 112, 199, 292, 414, 519, 555, 0],
      bossHp: [0, 0, 0, 0, 0, 0, 0, 0, 0, 160],
      bossGold: [0, 0, 0, 0, 0, 0, 0, 0, 0, 140]
    },
    {
      time: [48, 50, 52, 54, 56, 58, 60, 62, 64, 68],
      hp: [2, 2, 2, 3, 3, 3, 3, 4, 4, 4],
      interval: [1.6, 1.5, 1.45, 1.4, 1.35, 1.3, 1.25, 1.2, 1.1, 0.95],
      batch: [2, 2, 2, 2, 2, 2, 2, 3, 3, 3],
      speed: [1.0, 1.02, 1.04, 1.06, 1.08, 1.1, 1.12, 1.14, 1.16, 1.2],
      runner: [10, 14, 18, 22, 24, 26, 28, 30, 32, 34],
      rich: [0, 2, 4, 6, 8, 10, 12, 14, 16, 18],
      tank: [0, 0, 0, 2, 4, 6, 8, 10, 12, 14],
      reward: [260, 290, 325, 365, 410, 460, 515, 575, 645, 720],
      target: [386, 447, 501, 544, 600, 640, 680, 720, 800, 900],
      bossHp: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      bossGold: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    },
    {
      time: [46, 48, 50, 52, 54, 56, 58, 60, 62, 66],
      hp: [2, 2, 3, 3, 3, 4, 4, 4, 5, 5],
      interval: [1.5, 1.45, 1.4, 1.35, 1.3, 1.25, 1.2, 1.1, 1.0, 0.9],
      batch: [2, 2, 2, 2, 2, 2, 3, 3, 3, 3],
      speed: [1.02, 1.04, 1.06, 1.08, 1.1, 1.12, 1.14, 1.16, 1.18, 1.22],
      runner: [14, 18, 22, 24, 26, 28, 30, 32, 34, 36],
      rich: [2, 4, 6, 8, 10, 12, 14, 16, 18, 20],
      tank: [0, 2, 4, 6, 8, 10, 12, 14, 16, 18],
      reward: [700, 760, 830, 910, 1000, 1100, 1220, 1350, 1500, 1660],
      target: [449, 467, 488, 510, 534, 558, 584, 639, 709, 787],
      guardHp: [4, 4, 5, 5, 5, 6, 6, 7, 7, 8],
      bossHp: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      bossGold: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    },
    {
      time: [56, 58, 60, 62, 64, 66, 68, 70, 72, 76],
      hp: [3, 3, 3, 4, 4, 4, 4, 5, 5, 5],
      interval: [1.4, 1.35, 1.3, 1.25, 1.2, 1.15, 1.1, 1.0, 0.95, 0.85],
      batch: [2, 2, 2, 2, 3, 3, 3, 3, 3, 3],
      speed: [1.04, 1.06, 1.08, 1.1, 1.12, 1.14, 1.16, 1.18, 1.2, 1.24],
      runner: [18, 20, 22, 24, 26, 28, 30, 32, 34, 36],
      rich: [4, 6, 8, 10, 12, 14, 16, 18, 20, 22],
      tank: [2, 4, 6, 8, 10, 12, 14, 16, 18, 20],
      reward: [1800, 1950, 2110, 2280, 2470, 2670, 2890, 3120, 3370, 3640],
      target: [168, 177, 185, 191, 200, 208, 225, 243, 256, 288],
      bossHp: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      bossGold: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    },
    {
      time: [48, 50, 52, 54, 56, 58, 60, 62, 64, 68],
      hp: [3, 4, 4, 4, 5, 5, 5, 5, 6, 6],
      interval: [1.3, 1.25, 1.2, 1.15, 1.1, 1.05, 1.0, 0.95, 0.9, 0.82],
      batch: [2, 2, 3, 3, 3, 3, 3, 3, 3, 3],
      speed: [1.06, 1.08, 1.1, 1.12, 1.14, 1.16, 1.18, 1.2, 1.22, 1.26],
      runner: [20, 22, 24, 26, 28, 30, 32, 34, 36, 38],
      rich: [6, 8, 10, 12, 14, 16, 18, 20, 22, 24],
      tank: [4, 6, 8, 10, 12, 14, 16, 18, 20, 22],
      reward: [4500, 4900, 5330, 5800, 6310, 6870, 7470, 8130, 8850, 9630],
      target: [30, 40, 50, 60, 70, 80, 90, 95, 100, 100],
      hold: [38, 40, 42, 44, 46, 48, 50, 52, 54, 56],
      bossHp: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      bossGold: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    },
    {
      time: [50, 52, 54, 56, 58, 60, 62, 64, 66, 72],
      hp: [4, 4, 5, 5, 5, 6, 6, 6, 7, 7],
      interval: [1.25, 1.2, 1.15, 1.1, 1.05, 1.0, 0.95, 0.9, 0.85, 0.8],
      batch: [2, 2, 2, 3, 3, 3, 3, 3, 3, 3],
      speed: [1.08, 1.1, 1.12, 1.14, 1.16, 1.18, 1.2, 1.22, 1.24, 1.28],
      runner: [22, 24, 26, 28, 30, 32, 34, 36, 38, 40],
      rich: [8, 10, 12, 14, 16, 18, 20, 22, 24, 26],
      tank: [6, 8, 10, 12, 14, 16, 18, 20, 22, 24],
      reward: [11000, 11900, 12900, 14000, 15200, 16500, 17900, 19400, 21000, 22800],
      target: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      bossHp: [280, 320, 360, 400, 440, 480, 520, 560, 600, 640],
      bossShield: [16, 18, 20, 22, 25, 28, 30, 33, 36, 40],
      bossGold: [900, 1050, 1220, 1420, 1650, 1920, 2230, 2600, 3020, 3500]
    }
  ];

  var ZONES = [
    { id: 'left', name: '左侧金库', xMin: -2.2, xMax: -0.5, zMin: 0.1, zMax: 5.7 },
    { id: 'center', name: '中央金库', xMin: -0.72, xMax: 0.72, zMin: 0.1, zMax: 5.7 },
    { id: 'right', name: '右侧金库', xMin: 0.5, xMax: 2.2, zMin: 0.1, zMax: 5.7 }
  ];

  var LEVELS = [];

  function titleOf(chapter, slot) {
    var names = {
      1: ['开张第一掌', '巷口补掌', '连拍热身', '人潮初起', '掌风渐稳', '金主路过', '壮汉试手', '夜市围堵', '掌速考验', 'BOSS·夜市巨汉'],
      2: ['倒计时开跑', '十秒加压', '后巷冲刺', '霓虹追拍', '喘息抢分', '金主夜跑', '壮汉挡路', '倒计时围堵', '最后一秒', 'BOSS·霓虹打手'],
      3: ['牌坊初守', '漏网之鱼', '雨棚守夜', '护住灯楼', '围栏告急', '双线压制', '壮汉撞门', '牌坊血战', '最后一根梁', 'BOSS·雨棚力士'],
      4: ['金库左区', '金库中区', '金库右区', '前排交割', '左区加压', '中区围堵', '右区爆仓', '前排死守', '全区分账', 'BOSS·金库守卫'],
      5: ['连击起手', '别断连', '二十连', '节奏锁', '喘息也要连', '爆发连拍', '四十连', '掌心发热', '连击竞速', 'BOSS·巨掌之王'],
      6: ['护盾初现', '重掌破盾', '盾后真身', '双层护盾', '盾下增援', '破盾竞速', '王座守卫', '厚盾压迫', '最后护盾', 'BOSS·掌心王座']
    };
    return names[chapter][slot - 1];
  }

  function kindOf(chapter, slot) {
    if (chapter === 1) return slot === 10 ? 'boss' : 'normal';
    if (chapter === 2) return 'timed';
    if (chapter === 3) return 'guard';
    if (chapter === 4) return 'zone';
    if (chapter === 5) return 'combo';
    return 'boss';
  }

  function flowOf(chapter, slot) {
    if (chapter === 1) return slot === 10 ? 'boss' : (slot <= 2 ? 'intro' : 'breath');
    if (chapter === 2) return 'breath';
    if (chapter === 3 || chapter === 4) return 'siege';
    if (chapter === 5) return 'breath';
    return 'boss';
  }

  function makeLevel(chapter, slot) {
    var t = TUNE[chapter - 1];
    var index = (chapter - 1) * 10 + slot - 1;
    var id = index + 1;
    var kind = kindOf(chapter, slot);
    var weights = { normal: 100 };
    if (t.runner[slot - 1]) weights.runner = t.runner[slot - 1];
    if (t.rich[slot - 1]) weights.rich = t.rich[slot - 1];
    if (t.tank[slot - 1]) weights.tank = t.tank[slot - 1];

    var level = {
      id: id,
      chapter: chapter,
      kind: kind,
      name: titleOf(chapter, slot),
      flow: flowOf(chapter, slot),
      time: t.time[slot - 1],
      goal: { type: 'kills', target: t.target[slot - 1] },
      spawn: {
        interval: t.interval[slot - 1],
        floor: Math.max(0.32, t.interval[slot - 1] * 0.55),
        batch: t.batch[slot - 1],
        hp: t.hp[slot - 1],
        speed: t.speed[slot - 1]
      },
      weights: weights,
      reward: t.reward[slot - 1],
      first: Math.round(t.reward[slot - 1] * 1.35),
      tip: ''
    };

    if (chapter === 2) {
      level.goal = { type: 'kills', target: t.target[slot - 1], seconds: level.time - 6 };
      level.tip = '限时硬指标：' + (level.time - 6) + ' 秒内拍够 ' + t.target[slot - 1] + ' 个，时间到直接失败。';
    } else if (chapter === 3) {
      level.goal = { type: 'protect', target: t.target[slot - 1], guardHp: t.guardHp[slot - 1] };
      level.tip = '牌坊只有 ' + t.guardHp[slot - 1] + ' 点血：每溜走 1 个小人扣 1 点，Boss 溜走扣 3 点。';
    } else if (chapter === 4) {
      var zone = ZONES[slot % ZONES.length];
      level.goal = { type: 'zone', target: t.target[slot - 1], zone: zone };
      level.tip = '区域限定：只有「' + zone.name + '」高亮区内的击杀计数，区域外白拍。';
    } else if (chapter === 5) {
      level.goal = { type: 'combo', target: t.target[slot - 1], hold: t.hold[slot - 1] };
      level.tip = '连击锁：打到 ' + t.target[slot - 1] + ' 连并保持 ' + t.hold[slot - 1] + ' 秒；断连要重攒。';
    } else if (chapter === 6) {
      level.goal = { type: 'bossShield', target: t.bossHp[slot - 1] };
      level.tip = 'Boss 带 ' + t.bossShield[slot - 1] + ' 点护盾：自动掌磨盾很慢，重掌一次破 3 点。';
      level.boss = {
        hp: t.bossHp[slot - 1],
        shield: t.bossShield[slot - 1],
        speed: Math.max(0.12, 0.3 - slot * 0.012),
        gold: t.bossGold[slot - 1],
        scale: 1.85 + slot * 0.03
      };
    } else if (chapter === 1 && slot === 10) {
      level.goal = { type: 'boss' };
      level.boss = {
        hp: t.bossHp[slot - 1],
        shield: 0,
        speed: 0.3,
        gold: t.bossGold[slot - 1],
        scale: 1.85
      };
      level.tip = 'Boss 会一路走到台前；拍空它，别让它溜掉。';
    } else {
      level.tip = '先升巴掌速度与数量，再补金币收益；数值不够会明显卡关。';
    }
    return level;
  }

  for (var chapter = 1; chapter <= TUNE.length; chapter++) {
    for (var slot = 1; slot <= 10; slot++) {
      LEVELS.push(makeLevel(chapter, slot));
    }
  }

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
    var boss = 1;
    if (lv.boss) {
      boss = 1 + (lv.boss.hp + (lv.boss.shield || 0) * 2) / 70;
    }
    var goalHard = lv.goal.type === 'combo' ? 1.25 : (lv.goal.type === 'protect' ? 1.15 : 1);
    return Math.round((hp * 0.9 + specialRatio * 2.2 + speed * 0.8 + density * 0.55) * boss * goalHard * 100) / 100;
  }

  return {
    CHAPTERS: CHAPTERS,
    LEVELS: LEVELS,
    FLOWS: FLOWS,
    ZONES: ZONES,
    get: get,
    chapterOf: chapterOf,
    phasesFor: phasesFor,
    difficulty: difficulty,
    count: LEVELS.length
  };
}));

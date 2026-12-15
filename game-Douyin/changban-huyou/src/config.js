/**
 * 长坂护幼 · 全量数值与波次配置
 * 纯数据模块，不依赖 DOM / tt，可在 Node 中直接 require。
 */
(function (root, factory) {
  'use strict';
  var mod = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  root.CBH = root.CBH || {};
  root.CBH.Config = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var LOGICAL = { width: 720, height: 1280 };

  // 棋盘外框与可活动区域（顶部军情栏、底部兵营托盘之外）
  var BOARD = { left: 34, top: 150, right: 686, bottom: 898, cols: 5, rows: 5 };
  var ARENA = { left: 52, top: 168, right: 668, bottom: 878 };

  // 底部兵营托盘：4 个待合成兵符 + 征兵按钮
  var TRAY = {
    y: 914, x0: 40, slot: 106, gap: 8, count: 4,
    recruit: { x: 498, y: 914, w: 186, h: 106 }
  };

  // 工具行：威喝 / 护盾 / 突刺 + 神秘商人
  var TOOLS = {
    y: 1032, size: 100, x0: 40, gap: 14,
    shop: { x: 452, y: 1032, w: 232, h: 100 }
  };

  // 合成 / 征兵经济
  var MERGE = {
    refill: 6.5,        // 兵符自然补充间隔
    maxLevel: 3,
    recruitCost: 8,
    recruitSameBias: 0.6,   // 征兵有 60% 给「盘里已有的兵种」，让合成可控
    startCoins: 15,
    deployMinLevel: 1,      // Lv.1 就能上场；合到 Lv.2/3 才是「变强」，不是「能不能玩」
    waveBonus: 6
  };

  var TILE_KINDS = {
    qiang: { key: 'qiang', glyph: '枪', name: '枪兵', color: '#8d3a2f', weight: 30, damage: 13, range: 250, interval: 1.15, speed: 420 },
    dao: { key: 'dao', glyph: '刀', name: '刀兵', color: '#5d4a3a', weight: 30, damage: 19, range: 118, interval: 0.95, speed: 260 },
    gong: { key: 'gong', glyph: '弓', name: '弓兵', color: '#9b6a35', weight: 20, damage: 10, range: 330, interval: 1.0, speed: 480 },
    qi: { key: 'qi', glyph: '骑', name: '骑兵', color: '#3d6484', weight: 20, damage: 16, range: 150, interval: 1.3, speed: 360 }
  };

  /**
   * 兵符稀有度：白 / 绿 / 蓝 / 橙 / 红 / 彩。
   * 只作用在「兵符」这一层（掉落与军功），不动棋盘结构：
   *   stat  → 友军伤害倍率，hpStatFactor → 血量只吃一半收益（避免纯数值膨胀）
   *   score → 出阵时的一次性军功
   * 参考 Brotato 的四档稀有度（白/蓝/紫/红，按波次逐步解锁），这里扩到六档并把
   * 「颜色 + 边框」当成唯一识别手段，不做图标，保证 106px 兵符槽也能一眼读出。
   */
  var RARITY = {
    tiers: [
      { key: 'white', name: '普通', short: '白', color: '#f5edda', border: '#6b5844', text: '#4a3a2d', stat: 1.00, score: 0 },
      { key: 'green', name: '精良', short: '绿', color: '#eaf1e3', border: '#4f7a58', text: '#3d6647', stat: 1.03, score: 5 },
      { key: 'blue', name: '稀有', short: '蓝', color: '#e6eef6', border: '#37688f', text: '#2c577a', stat: 1.06, score: 11 },
      { key: 'orange', name: '史诗', short: '橙', color: '#f8eddc', border: '#b8752a', text: '#95581a', stat: 1.10, score: 20 },
      { key: 'red', name: '传说', short: '红', color: '#f7e3de', border: '#a3342a', text: '#8a2118', stat: 1.14, score: 32 },
      { key: 'rainbow', name: '无双', short: '彩', color: '#faf3e0', border: '#c8a13a', text: '#7d6118', stat: 1.18, score: 48 }
    ],
    // 每波掉落权重：越往后高阶越常见，让「颜色变好」本身成为可感知的成长
    weights: {
      1: [62, 24, 9, 4, 1, 0],
      2: [55, 26, 11, 5.4, 1.8, 0.4],
      3: [48, 27, 13, 7, 2.6, 0.6],
      4: [42, 28, 15, 9, 3.8, 1],
      5: [36, 28, 17, 11, 5.4, 1.4],
      6: [32, 27, 18, 13, 7, 2]
    },
    hpStatFactor: 0.5
  };

  /**
   * 移动状态机：idle / walk / run / sprint / turn / attack / heavy。
   * 每个状态只用「姿势 + 步伐」表达，不做补间——对标 One Finger Death Punch 的
   * 「直接切姿势」做法（该作在 44 款动作游戏里切换手感评分最高），切换零卡顿。
   */
  var MOTION = {
    turnAngle: 1.9,          // 朝向差 > 109° 才算转身，避免小抖动一直播转身
    turnTime: 0.14,          // 转身两步：0.07 收步 + 0.07 出步
    runSpeedMul: 1.12,       // 移动速度 ≥ 基础 1.12 倍 → 跑（疾步等加速）
    sprintSpeedMul: 1.5,     // 突刺 = 快跑
    walkSteps: 3,            // 走：3 步一循环
    runSteps: 2,             // 跑：2 步一循环（步频更快、幅度更大）
    stepIntervalWalk: 0.17,
    stepIntervalRun: 0.115,
    attackPose: 0.13,
    heavyPose: 0.2,
    advanceEps: 0.35         // 友军单帧位移超过这个值才算「推进」
  };

  var COMPANION = {
    damagePerLevel: 0.6,   // 伤害 = base * (1 + (level-1)*0.6)
    max: 4,
    // 出阵落到 5×5 棋盘的指定格，行号决定职责：前后排行为不同
    roleRows: { van: [0, 1], mid: [2], guard: [3, 4] },
    roleMeta: {
      van: { name: '陷阵', hint: '前压拦截，主动清猎幼兵' },
      mid: { name: '游骑', hint: '居中策应，打最近的敌人' },
      guard: { name: '守营', hint: '守在阿斗身边，可代受一次掉命' }
    },
    // 旧接口 / 机器人自动落位时，优先落在营前两翼
    autoCells: [
      { col: 1, row: 4 }, { col: 3, row: 4 }, { col: 1, row: 3 }, { col: 3, row: 3 }
    ],
    // 挡刀：守营友军在阿斗身边时代受一次掉命，随后踉跄
    guard: { radius: 225, interceptCd: 6.5, stagger: 2.2, hpCost: 30 },
    // 不同职责的前压距离：陷阵敢前出，守营只离开营地一小步
    lunge: { van: 150, mid: 26, guard: 40 },
    // 友军有独立血量：被近战敌人贴身会掉血，挡刀也要拿血换
    hp: 90,
    hpPerLevel: 35,
    contactMul: 1.6,
    regen: 1.6,          // 脱战 4s 后每秒回血
    regenDelay: 4,
    // 换位：有代价，防止无限 reposition
    move: { cost: 4, cooldown: 9 }
  };


  /**
   * 督战旗：中段（W4）起的「可读压力源」。
   * 不加敌人血量，而是在场边立一面旗：旗在时每 5.4s 朝赵云亮 1.0s 红色扇面再齐射 5 箭
   * （可闪可挡），破旗立刻停火，并让首领停手一拍。玩家因此多一个「先拔旗还是先守营」的取舍。
   */
  var BANNER = {
    hp: 150,
    score: 60,
    radius: 30,
    // 督战圈：圈内敌军伤害 +28%（走出圈或破旗即恢复）；这是「中段到首领」的主要加压手段
    aura: 170,
    dmgMul: 1.28,
    volleyCd: 5.4,
    volleyAim: 1.0,
    volleyCount: 5,
    volleySpread: 0.62,
    volleySpeed: 250,
    volleyDamage: 6,
    // 战鼓调兵：首领换阶段时若旗仍在，追加一队猎幼兵（破旗即断）
    drum: { count: 3 },
    bossCdMul: 0.85,
    bossCd: 1.2,
    waves: { 4: 1, 5: 1, 6: 2 },
    // 立旗点：战场两翼与后腰，避开波次横幅（y≈190–290）与营地格（col2,row4）
    spots: [
      { x: 104, y: 520 }, { x: 616, y: 520 }, { x: 360, y: 640 }
    ]
  };

  /**
   * 失败结算的「下次这么打」：按「谁先倒下 + 最后一击来源」给可执行动作。
   * 只写玩家下一局真的能做的事（站位/按键/选牌），不写「多练练」这类空话；
   * 每条尽量 ≤ 24 字，保证 720 宽结算面板一行放得下。
   */
  var LOSE_TIPS = {
    hp: {
      title: '赵云力竭',
      tips: [
        '血线过半就回营，伤药/回春比硬顶划算',
        '护盾留给箭雨与首领读招，别一见 CD 就交'
      ]
    },
    'hp:arrow': {
      title: '赵云被流矢磨死',
      tips: [
        '先点掉弓手，箭来时侧移，站桩最耗血',
        '护盾留在齐射前后开，能吃掉一轮箭'
      ]
    },
    'hp:charge': {
      title: '赵云被冲锋撞穿',
      tips: [
        '看到直线预警就横向走位，别正对着顶',
        '冲锋前 0.8s 是读招，够你侧移两步'
      ]
    },
    'hp:spear': {
      title: '赵云被枪兵围死',
      tips: [
        '被围住先突刺拉开，再用横扫一次扫多个',
        '重击抬枪可以打断枪兵的围攻节奏'
      ]
    },
    'hp:shield': {
      title: '赵云被盾卫磨死',
      tips: [
        '盾卫有 35% 减伤，绕背或等重击再打',
        '盾击红圈缩到一半就离开正面'
      ]
    },
    'hp:boss': {
      title: '赵云倒在都督手上',
      tips: [
        '都督读招时绕背打，正面吃横扫很亏',
        '先破督战旗：圈内敌军伤害 +28%'
      ]
    },
    adou: {
      title: '阿斗失守',
      tips: [
        '阿斗附近常留 1 名守营友军，并留一手威喝',
        '阿斗掉到 2 命时，威喝能立刻把追兵拉走'
      ]
    },
    'adou:arrow': {
      title: '阿斗倒在流矢下',
      tips: [
        '把守营友军放在阿斗正前方，箭会先打他',
        '弓手一露面就先点掉，别等箭攒成雨'
      ]
    },
    'adou:charge': {
      title: '阿斗被轻骑撞倒',
      tips: [
        '轻骑锁定一条直线，别让阿斗站在线上',
        '看到红色冲锋道就站到阿斗和骑兵之间'
      ]
    },
    'adou:spear': {
      title: '阿斗被猎幼兵追上',
      tips: [
        '猎幼兵专冲阿斗：用威喝把它们拉到自己身上',
        '营地前留一名守营友军，他能代阿斗挨一刀'
      ]
    },
    'adou:boss': {
      title: '阿斗被都督贴身',
      tips: [
        '都督贴到阿斗身边先威喝，再拉开距离',
        '别让阿斗和你站在同一条直线上'
      ]
    },
    'adou:sweep': {
      title: '阿斗被横扫波及',
      tips: [
        '都督横扫有红圈，把阿斗挡在圈外',
        '横扫前先威喝，把都督拉离营地'
      ]
    },
    'adou:slam': {
      title: '阿斗被盾击波及',
      tips: [
        '站到盾卫和阿斗中间，别让它贴到营地',
        '盾击读条 0.85s，够你回防挡一下'
      ]
    },
    'adou:shield': {
      title: '阿斗被盾卫贴身',
      tips: [
        '盾卫走得慢，提前拦在营地前',
        '突刺撞开它，别让它站到阿斗旁边'
      ]
    }
  };

  var COLORS = {
    ink: '#241c17',
    inkSoft: '#4a3a2d',
    paper: '#f2e6cd',
    paperDeep: '#e3d0aa',
    paperShade: '#cbb185',
    red: '#a3342a',
    redDeep: '#7d2119',
    gold: '#c6973f',
    goldLight: '#e8c878',
    blue: '#3d6484',
    blueDeep: '#27465f',
    white: '#f8f1de',
    jade: '#5f8068',
    hp: '#b6402f',
    hpBack: '#3a2620'
  };

  var PLAYER = {
    maxHp: 135,
    speed: 218,
    radius: 18,
    hitInvuln: 0.5,
    attack: {
      interval: 0.4,
      range: 108,
      arc: 2.25,          // 弧度，约 129°
      damage: 15,
      knockback: 90,
      // 重击：每 4 次横扫抬一次枪（0.18s 读招），打出更大伤害、更长顿帧与眩晕
      heavy: {
        every: 4,
        windup: 0.18,
        mul: 1.7,
        rangeMul: 1.12,
        arcBonus: 0.4,
        knockback: 235,
        hitStop: 0.07,
        stun: 0.4,        // 小兵眩晕时长（0.4s：够打断读招，不够把整队定住）
        bossStun: 0.3,    // 首领取「硬直」而不是完全眩晕
        armorStunMul: 0.6 // 盾卫重甲，眩晕只吃 60%
      }
    },
    dash: {
      cooldown: 6.5,
      duration: 0.2,
      speed: 1150,
      damage: 32,
      hitRadius: 46,
      invuln: 0.55
    },
    shield: {
      cooldown: 11,
      amount: 45,
      duration: 5
    },
    // 威喝：把周围敌人拉到自己身上，并让阿斗短暂无敌——护幼的主动选择
    taunt: {
      cooldown: 14,
      duration: 2.6,
      radius: 250,
      adouInvuln: 1.2
    }
  };

  var ADOU = {
    maxHearts: 5,
    radius: 13,
    // 阿斗守在棋盘底部的「营」中，不再跟随；玩家必须回防
    camp: { x: 360, y: 846 },
    hitInvuln: 1.8,
    regenInterval: 45,
    safeRadius: 88,
    fleeSpeed: 58,
    // 回防号令：阿斗掉命后的 1.6s 内赵云移速 +30%、威喝冷却立减 1.5s。
    // 这是「掉命 → 立刻能补救」的反馈，不改变掉命本身，也不动难度曲线。
    reinforce: { time: 1.6, speedMul: 1.3, tauntCut: 1.5 }
  };

  /**
   * 首局新手护航：只在「教练三步没走完」的第一次游戏里生效。
   * 前两波不出「猎幼」行为、每 4 个兵少 1 个，让第一次打开游戏的玩家
   * 有机会摸到合成与出阵；第 3 波起与正式难度完全一致。
   */
  var NOVICE = { waves: [1, 2, 3], keepRatio: 0.75, hunter: false };

  var ENEMIES = {
    spear: {
      key: 'spear',
      name: '曹枪兵',
      glyph: '枪',
      hp: 34,
      speed: 78,
      radius: 16,
      score: 2,
      color: '#8d3a2f',
      contactPlayer: 6,
      contactAdou: 1,
      contactCd: 0.95
    },
    archer: {
      key: 'archer',
      name: '曹弓手',
      glyph: '弓',
      hp: 24,
      speed: 56,
      radius: 14,
      score: 3,
      color: '#9b6a35',
      keepRange: 268,
      aimTime: 0.48,
      shootCd: 3.2,
      arrow: { speed: 285, damage: 8, life: 3.0 }
    },
    shield: {
      key: 'shield',
      name: '盾卫',
      glyph: '盾',
      hp: 105,
      speed: 36,
      radius: 24,
      score: 8,
      color: '#5d4a3a',
      armor: 0.35,
      contactPlayer: 8,
      contactAdou: 1,
      contactCd: 1.1,
      slam: { range: 82, windup: 0.85, radius: 96, damage: 16, cooldown: 2.4 }
    },
    // 轻骑：直线冲锋型，先锁定方向亮出冲锋道，再高速穿过；侧向闪避可躲
    charge: {
      key: 'charge',
      name: '曹轻骑',
      glyph: '骑',
      hp: 46,
      speed: 72,
      radius: 18,
      score: 5,
      color: '#7c4a2c',
      contactPlayer: 8,
      contactAdou: 1,
      contactCd: 1.0,
      charge: {
        range: 320,
        windup: 0.8,
        speed: 540,
        duration: 0.42,
        damage: 15,
        laneWidth: 54,
        cooldown: 3.4
      }
    },
    // 号角兵：不输出，负责把周围敌军「催」起来（速度光环），逼玩家先点掉它
    horn: {
      key: 'horn',
      name: '曹号角兵',
      glyph: '号',
      hp: 40,
      speed: 52,
      radius: 19,
      score: 7,
      color: '#7a5a2a',
      contactPlayer: 5,
      contactAdou: 1,
      contactCd: 1.2,
      aura: { radius: 128, speedMul: 1.08 }
    },
    boss: {
      key: 'boss',
      name: '曹军都督',
      glyph: '督',
      hp: 720,
      speed: 44,
      radius: 40,
      score: 120,
      color: '#5a1f1b',
      contactPlayer: 16,
      contactAdou: 1,
      contactCd: 1.25,
      patternCd: 3.4,
      sweep: { windup: 0.9, radius: 168, damage: 22, adouRadius: 100 },
      volley: { count: 10, speed: 225, damage: 7, life: 2.4 },
      charge: { speed: 500, duration: 0.6, damage: 22, radius: 58 },
      // 三阶段的名字与可躲技巧，用于阶段播报
      phases: [
        { name: '试锋', hint: '横扫：红圈缩紧前向外走' },
        { name: '怒战', hint: '环形箭：贴边绕行，别停在原地' },
        { name: '决死', hint: '冲锋：看到直线预警就向侧后闪' }
      ],
      // 阶段读招：每个阶段解锁哪些招式 + 间隔倍率（对标 Brotato 首领 50% 血「变异」后换招）
      phasePatterns: {
        1: ['sweep', 'volley', 'charge'],
        2: ['sweep', 'charge', 'volley', 'charge'],
        3: ['charge', 'sweep', 'charge', 'volley']
      },
      phaseCdMul: { 1: 1, 2: 0.92, 3: 0.8 },
      // 阶段切换的「亮相」时间：首领取这个窗口不攻击，给玩家看清阶段名与提示
      phaseStop: 0.4
    }
  };

  // 精英词缀：不是「血更厚」，而是改变一种可读的行为/抗性，头顶有字、边框换色
  var ELITES = {
    iron: {
      key: 'iron', name: '铁壁', glyph: '铁', color: '#3d6484',
      hpMul: 1.2, speedMul: 0.76, armor: 0.35, score: 1.5,
      hint: '慢但硬，普攻掉血慢，靠重击破防'
    },
    swift: {
      key: 'swift', name: '疾行', glyph: '疾', color: '#b0522a',
      hpMul: 0.78, speedMul: 1.42, armor: 0, score: 1.5,
      hint: '快但脆，优先拦截，别让它贴到营地'
    }
  };

  // 难度：只调整敌军强度与阿斗命数，不改变玩法结构
  var DIFFICULTIES = [
    {
      id: 'easy',
      name: '乡勇',
      sub: '轻松突围',
      desc: '敌军生命 -20%、伤害 -25%，出怪更宽，阿斗 6 命',
      enemyHp: 0.8,
      enemyDamage: 0.75,
      enemySpeed: 0.94,
      adouMax: 6,
      // 出怪节奏与构成（不是加血量）
      gapMul: 1,
      hunterChance: 0.2,
      waveHeal: 12,
      companionHeal: 55,
      scoreMul: 0.8,
      eliteChance: 0.08,
      ratingBonus: -6
    },
    {
      id: 'normal',
      name: '校尉',
      sub: '标准突围',
      desc: '标准强度，出怪更密、猎幼兵更多，阿斗 5 命',
      enemyHp: 1,
      enemyDamage: 1,
      enemySpeed: 1,
      adouMax: 5,
      gapMul: 0.84,
      hunterChance: 0.38,
      waveHeal: 6,
      companionHeal: 35,
      scoreMul: 1,
      eliteChance: 0.22,
      ratingBonus: 0
    },
    {
      id: 'hard',
      name: '都督',
      sub: '硬核突围',
      desc: '敌军生命 +20%、伤害 +25%，出怪最密，阿斗 4 命，军功 x1.4',
      enemyHp: 1.2,
      enemyDamage: 1.25,
      enemySpeed: 1.06,
      adouMax: 4,
      gapMul: 0.85,
      hunterChance: 0.42,
      waveHeal: 4,
      companionHeal: 25,
      scoreMul: 1.4,
      eliteChance: 0.20,
      ratingBonus: 6
    }
  ];

  // 难度追加的出怪组：只改节奏/构成，不改敌人血量
  // 基础追加（normal/hard 共用）：第 3–6 波补成簇小兵、轻骑与远程
  var EXTRA_BASE = {
    3: [{ t: 9.5, type: 'charge', count: 2, gap: 0.6 }],
    4: [{ t: 7.5, type: 'archer', count: 2, gap: 0.8 }],
    5: [
      { t: 8.0, type: 'spear', count: 6, gap: 0.28 },
      { t: 10.5, type: 'shield', count: 1 },
      { t: 12.5, type: 'charge', count: 2, gap: 0.6 },
      { t: 14.5, type: 'archer', count: 2, gap: 0.8 }
    ],
    6: [
      { t: 12.0, type: 'horn', count: 1 },
      { t: 13.0, type: 'shield', count: 2, gap: 1.2 },
      { t: 15.0, type: 'archer', count: 4, gap: 0.45 },
      { t: 18.0, type: 'charge', count: 3, gap: 0.5 },
      { t: 20.0, type: 'spear', count: 5, gap: 0.35 },
      { t: 23.0, type: 'charge', count: 2, gap: 0.6 },
      // 本轮补偿：W6 仍是最终考验——前半段补一队猎幼兵、后半段再补一队轻骑
      { t: 24.5, type: 'spear', count: 3, gap: 0.35, hunter: true },
      { t: 26.5, type: 'charge', count: 2, gap: 0.6 }
    ]
  };
  // 中段加压（仅 normal）：W3–W5 各补一组「猎幼兵小队 + 远程/轻骑」，逼玩家在营地与前线之间做取舍
  var NORMAL_MID = {
    3: [
      { t: 8.5, type: 'archer', count: 3, gap: 0.5 },
      { t: 11.5, type: 'spear', count: 5, gap: 0.3, hunter: true }
    ],
    4: [
      { t: 8.0, type: 'archer', count: 4, gap: 0.45 },
      { t: 10.0, type: 'spear', count: 6, gap: 0.3, hunter: true },
      { t: 12.0, type: 'charge', count: 2, gap: 0.6 },
      // 本轮补偿：重击/眩晕给所有路线加了一份通用保命收益，用「多一队猎幼兵」补回来（不加敌人血量）
      { t: 13.5, type: 'spear', count: 3, gap: 0.35, hunter: true }
    ],
    5: [
      { t: 15.5, type: 'spear', count: 7, gap: 0.25, hunter: true },
      { t: 17.5, type: 'charge', count: 3, gap: 0.5 }
    ]
  };
  var HARD_ADD = {
    3: [{ t: 12.0, type: 'charge', count: 1 }],
    4: [
      { t: 12.5, type: 'spear', count: 2, gap: 0.6 },
      // 本轮补偿：重击/眩晕把「生存流」托得太稳，hard 中段再补一队猎幼兵
      { t: 14.5, type: 'spear', count: 3, gap: 0.4, hunter: true }
    ],
    5: [
      { t: 16.5, type: 'spear', count: 2, gap: 0.5 },
      { t: 18.5, type: 'charge', count: 2, gap: 0.6 }
    ],
    6: [{ t: 25.0, type: 'shield', count: 1 }, { t: 26.5, type: 'spear', count: 2, gap: 0.5 }]
  };
  function mergeWaves(a, b) {
    var out = {};
    [3, 4, 5, 6].forEach(function (i) {
      out[i] = (a[i] || []).concat((b && b[i]) || []);
    });
    return out;
  }
  var WAVE_EXTRAS = {
    easy: {},
    normal: mergeWaves(EXTRA_BASE, NORMAL_MID),
    hard: mergeWaves(EXTRA_BASE, HARD_ADD)
  };

  // 六个波次：压力曲线刻意做“起伏”而非线性递增
  var WAVES = [
    {
      index: 1,
      name: '哨骑试探',
      tip: '拖动移动，赵云会自动挥枪',
      timeline: [
        { t: 0.5, type: 'spear', count: 3, gap: 0.7 },
        { t: 6.0, type: 'spear', count: 2, gap: 1.1 },
        { t: 11.0, type: 'spear', count: 3, gap: 0.8 }
      ]
    },
    {
      index: 2,
      name: '弓雨压阵',
      tip: '箭矢会优先射向阿斗，用身体挡住',
      timeline: [
        { t: 0.5, type: 'archer', count: 2, gap: 1.2 },
        { t: 3.0, type: 'spear', count: 3, gap: 0.7 },
        { t: 7.0, type: 'archer', count: 2, gap: 1.1 },
        { t: 8.0, type: 'spear', count: 2, gap: 0.9 },
        { t: 13.0, type: 'spear', count: 2, gap: 0.8 }
      ]
    },
    {
      index: 3,
      name: '重甲合击',
      tip: '盾卫蓄力有红圈；轻骑冲锋有直线，侧闪',
      timeline: [
        { t: 0.5, type: 'spear', count: 3, gap: 0.6 },
        { t: 2.0, type: 'shield', count: 1 },
        { t: 4.5, type: 'charge', count: 1 },
        { t: 5.0, type: 'archer', count: 2, gap: 1.0 },
        { t: 7.0, type: 'spear', count: 5, gap: 0.55 },
        { t: 9.0, type: 'shield', count: 1 },
        { t: 12.0, type: 'archer', count: 1, gap: 1.0 }
      ]
    },
    {
      index: 4,
      name: '断桥喘息',
      tip: '压力回落，拾取粮草恢复',
      bonusDrop: 'heal',
      timeline: [
        { t: 1.0, type: 'spear', count: 2, gap: 1.2 },
        { t: 5.0, type: 'archer', count: 2, gap: 1.5 },
        { t: 10.0, type: 'spear', count: 2, gap: 1.2 }
      ]
    },
    {
      index: 5,
      name: '四门合围',
      tip: '轻骑从四面冲阵，用威喝把敌人拉走',
      timeline: [
        { t: 0.5, type: 'spear', count: 4, gap: 0.6 },
        { t: 3.0, type: 'archer', count: 3, gap: 1.0 },
        { t: 5.0, type: 'shield', count: 2, gap: 1.0 },
        { t: 7.0, type: 'charge', count: 2, gap: 1.2 },
        { t: 8.0, type: 'spear', count: 4, gap: 0.6 },
        { t: 10.0, type: 'archer', count: 1, gap: 1.0 },
        { t: 12.0, type: 'shield', count: 2, gap: 1.0 },
        { t: 14.0, type: 'charge', count: 1 }
      ]
    },
    {
      index: 6,
      name: '都督亲征',
      boss: true,
      tip: '击败曹军都督，护阿斗突围',
      timeline: [
        { t: 1.0, type: 'boss', count: 1 },
        { t: 8.0, type: 'spear', count: 4, gap: 0.7 },
        { t: 12.0, type: 'archer', count: 3, gap: 0.9 },
        { t: 17.0, type: 'charge', count: 2, gap: 1.4 },
        { t: 20.0, type: 'spear', count: 4, gap: 0.6 }
      ]
    }
  ];

  // 局内三选一：每张牌都有明确收益 + 明确代价，三条成长方向各 3~4 张
  var UPGRADES = [
    {
      id: 'dragon', cat: 'attack', name: '龙胆', glyph: '胆',
      up: '长枪攻击 +30%',
      down: '攻击间隔 +12%',
      apply: function (s) { s.damageMul *= 1.3; s.attackSpeedMul *= 0.88; }
    },
    {
      id: 'swift', cat: 'attack', name: '疾风', glyph: '疾',
      up: '自动攻击速度 +22%',
      down: '攻击力 -6%',
      apply: function (s) { s.attackSpeedMul *= 1.22; s.damageMul *= 0.94; }
    },
    {
      id: 'reach', cat: 'attack', name: '穿云', glyph: '穿',
      up: '枪围 +22%，横扫角度更宽',
      down: '移动速度 -6%',
      apply: function (s) { s.rangeMul *= 1.22; s.arcBonus += 0.22; s.moveMul *= 0.94; }
    },
    {
      id: 'crit', cat: 'attack', name: '破军', glyph: '破',
      up: '暴击率 +20%，暴击伤害 x2',
      down: '生命上限 -15',
      apply: function (s, core) {
        s.critChance = Math.min(0.8, s.critChance + 0.2);
        s.critMul = 2;
        s.maxHp = Math.max(40, s.maxHp - 15);
        core.player.hp = Math.min(core.player.hp, s.maxHp);
      }
    },
    {
      id: 'armor', cat: 'defense', name: '铁甲', glyph: '甲',
      up: '生命上限 +30，并立刻回复 30',
      down: '移动速度 -6%',
      apply: function (s, core) {
        s.maxHp += 30;
        core.player.hp = Math.min(s.maxHp, core.player.hp + 30);
        s.moveMul *= 0.94;
      }
    },
    {
      id: 'regen', cat: 'defense', name: '回春', glyph: '春',
      up: '每秒回复 1.2 点生命',
      down: '护盾冷却 +15%',
      apply: function (s) { s.regen += 1.2; s.shieldCdMul *= 1.15; }
    },
    {
      id: 'step', cat: 'defense', name: '疾步', glyph: '步',
      up: '移动速度 +14%，突刺冷却 -15%',
      down: '生命上限 -10',
      apply: function (s, core) {
        s.moveMul *= 1.14;
        s.dashCdMul *= 0.85;
        s.maxHp = Math.max(40, s.maxHp - 10);
        core.player.hp = Math.min(core.player.hp, s.maxHp);
      }
    },
    {
      id: 'swaddle', cat: 'escort', name: '襁褓', glyph: '襁',
      up: '阿斗生命上限 +1，并回复 1 命；威喝齐射 +1 箭',
      down: '突刺冷却 +10%',
      apply: function (s, core) {
        s.adouMax += 1;
        core.adou.max = s.adouMax;
        core.adou.hearts = Math.min(core.adou.max, core.adou.hearts + 1);
        s.campVolley += 1;
        s.guardEnabled = true;
        s.dashCdMul *= 1.1;
      }
    },
    {
      id: 'ward', cat: 'escort', name: '护佑', glyph: '佑',
      up: '阿斗受击无敌 +0.8s，赵云挡箭伤害 -50%，守营挡刀硬直 -40%，挡刀回血 4',
      down: '攻击力 -8%',
      apply: function (s) { s.adouInvulnBonus += 0.8; s.blockMul *= 0.5; s.guardStaggerMul *= 0.6; s.guardEnabled = true; s.interceptHeal += 4; s.damageMul *= 0.92; }
    },
    {
      id: 'mirror', cat: 'escort', name: '护心镜', glyph: '镜',
      up: '护盾量 +40，护盾冷却 -25%，挡箭伤害 -25%',
      down: '攻击力 -8%',
      apply: function (s) { s.shieldAmount += 40; s.shieldCdMul *= 0.75; s.blockMul *= 0.75; s.guardEnabled = true; s.damageMul *= 0.92; }
    },
    {
      id: 'awe', cat: 'escort', name: '威震', glyph: '威',
      up: '阿斗周围敌人减速 30%，且光环内敌人不再扑向阿斗',
      down: '移动速度 -6%',
      apply: function (s) { s.slowAura = Math.max(s.slowAura, 0.3); s.adouAuraBreak = true; s.guardEnabled = true; s.moveMul *= 0.94; }
    }
  ];

  var UPGRADE_CATS = ['attack', 'defense', 'escort'];

  // 路线质变：同一条线累计 3 张牌 → 收尾质变。
  // 对标《Vampire Survivors》的武器进化：满级武器 + 对应被动 + 首领宝箱，条件明确、兑现集中。
  // 这里把「宝箱」换成「第 3 张牌」，让每局中段就有一次可预期的质变节点。
  var EVOLUTIONS = {
    attack: {
      id: 'evo-attack', cat: 'attack', need: 3, name: '青釭', glyph: '釭',
      title: '破阵 · 青釭', short: '破阵',
      up: '横扫溅射：命中敌人把 35% 伤害溅到 70px 内其他敌军；暴击率 +10%',
      apply: function (s) {
        s.splashMul = 0.35;
        s.splashRadius = 70;
        s.critChance = Math.min(0.85, s.critChance + 0.1);
      }
    },
    defense: {
      id: 'evo-defense', cat: 'defense', need: 3, name: '长坂壁', glyph: '壁',
      title: '铁壁 · 长坂壁', short: '铁壁',
      up: '护盾量 +30、冷却 -20%；护盾碎裂冲击波（70 伤害 / 95px）；阿斗受击无敌 +0.8s，守营友军可挡刀',
      apply: function (s) {
        s.shieldAmount += 30;
        s.shieldCdMul *= 0.8;
        s.shieldBurst = { damage: 70, radius: 95 };
        // 铁壁流也要有护幼答案：质变后阿斗挨打多 0.5s 无敌（站位靠守营时还能代挡）
        s.adouInvulnBonus += 0.8;
        s.guardEnabled = true;
      }
    },
    escort: {
      id: 'evo-escort', cat: 'escort', need: 3, name: '长坂令', glyph: '令',
      title: '护幼 · 长坂令', short: '护幼',
      up: '营地守军改双箭、射速 +60%；守营友军开火间隔 -35%；挡刀回血 5，贴身阿斗时受伤 -22%',
      apply: function (s) {
        s.campArrows += 1;
        s.campFireMul *= 0.62;
        s.companionFireMul *= 0.65;
        s.guardStaggerMul *= 0.75;
        s.interceptHeal += 5;
        s.nearAdouArmor *= 0.78;
      }
    }
  };

  var CAT_META = {
    attack: { name: '进攻', color: '#a3342a', route: '破阵' },
    defense: { name: '生存', color: '#3d6484', route: '铁壁' },
    escort: { name: '护幼', color: '#8a6a20', route: '护幼' }
  };

  // 神秘商人：局内金币消费 + 模拟广告（不接真实广告/支付）
  var SHOP = [
    {
      id: 'jinang', name: '锦囊', glyph: '囊', price: 0, ad: true,
      desc: '看模拟广告：军功 +4，阿斗回复 1 命'
    },
    {
      id: 'shangyao', name: '伤药', glyph: '药', price: 25,
      desc: '立刻回复 55 点生命'
    },
    {
      id: 'zhangu', name: '战鼓', glyph: '鼓', price: 40,
      desc: '本局长枪伤害 +12%'
    }
  ];

  var SPAWN_WARN = 0.75;

  var AUDIO = {
    volume: 0.55,
    sampleRate: 22050
  };

  function baseStats() {
    return {
      damageMul: 1,
      attackSpeedMul: 1,
      rangeMul: 1,
      arcBonus: 0,
      critChance: 0.05,
      critMul: 1.8,
      maxHp: PLAYER.maxHp,
      regen: 0,
      moveMul: 1,
      dashCdMul: 1,
      shieldAmount: 0,
      shieldCdMul: 1,
      adouMax: ADOU.maxHearts,
      adouInvulnBonus: 0,
      blockMul: 1,
      slowAura: 0,
      adouAuraBreak: false,
      campVolley: 1,        // 威喝时营地守军的齐射箭数，襁褓每张 +1
      guardStaggerMul: 1,   // 守营友军挡刀后的硬直倍率，护佑 -40%
      guardEnabled: false,  // 拿到任意护幼牌才解锁「守营挡刀」
      // 路线质变（同一条线选满 3 张）解锁的收尾能力
      splashMul: 0,         // 破阵·青釭：横扫溅射比例
      splashRadius: 0,      // 破阵·青釭：溅射半径
      shieldBurst: null,    // 铁壁·长坂壁：护盾碎裂冲击波 { damage, radius }
      campArrows: 1,        // 护幼·长坂令：营地守军每次射几箭
      campFireMul: 1,       // 护幼·长坂令：营地守军射击间隔倍率
      companionFireMul: 1,  // 护幼·长坂令：友军开火间隔倍率
      // 护主回流：守营友军每替阿斗挡下一刀，赵云回多少血（护幼流自己的续航）
      interceptHeal: 0,
      // 退守营地：赵云在阿斗身边（ADOU.safeRadius 内）时受到伤害的倍率
      nearAdouArmor: 1
    };
  }

  function expandWave(wave, diff) {
    var list = [];
    var gapMul = (diff && diff.gapMul) || 1;
    var extras = (diff && WAVE_EXTRAS[diff.id] && WAVE_EXTRAS[diff.id][wave.index]) || [];
    wave.timeline.concat(extras).forEach(function (group) {
      var gap = (group.gap || 0.8) * gapMul;
      for (var i = 0; i < group.count; i++) {
        list.push({ t: group.t + i * gap, type: group.type, hunter: !!group.hunter });
      }
    });
    list.sort(function (a, b) { return a.t - b.t; });
    return list;
  }

  /** 波次压力估值：用于测试“心流起伏”，不是战斗数值本身 */
  function wavePressure(index) {
    var wave = WAVES[index - 1];
    if (!wave) return 0;
    var weights = { spear: 51, archer: 43, shield: 270, charge: 80, boss: 2250 };
    var total = 0;
    wave.timeline.forEach(function (g) {
      total += (weights[g.type] || 0) * g.count;
    });
    return total;
  }

  /** 波次构成：开局预告面板用（按敌人类型聚合，含难度追加组） */
  function waveComposition(index, diff) {
    var wave = WAVES[index - 1];
    if (!wave) return [];
    var groups = wave.timeline.concat((diff && WAVE_EXTRAS[diff.id] && WAVE_EXTRAS[diff.id][index]) || []);
    var order = ['spear', 'archer', 'shield', 'charge', 'boss'];
    var counts = {};
    groups.forEach(function (g) { counts[g.type] = (counts[g.type] || 0) + g.count; });
    var out = [];
    order.forEach(function (type) {
      if (!counts[type]) return;
      var def = ENEMIES[type];
      out.push({ type: type, count: counts[type], name: def.name, glyph: def.glyph });
    });
    return out;
  }

  function getDifficulty(id) {
    for (var i = 0; i < DIFFICULTIES.length; i++) {
      if (DIFFICULTIES[i].id === id) return DIFFICULTIES[i];
    }
    return DIFFICULTIES[1];
  }

  function difficultyIndex(id) {
    for (var i = 0; i < DIFFICULTIES.length; i++) {
      if (DIFFICULTIES[i].id === id) return i;
    }
    return 1;
  }

  /** 失败建议：先找「原因 + 来源」的精确条目，再退回按原因分类的通用条目 */
  function loseTips(reason, source) {
    var key = source ? reason + ':' + source : reason;
    var hit = LOSE_TIPS[key] || LOSE_TIPS[reason] || LOSE_TIPS.hp;
    return { title: hit.title, tips: hit.tips.slice() };
  }

  return {
    ELITES: ELITES,
    LOGICAL: LOGICAL,
    BOARD: BOARD,
    ARENA: ARENA,
    TRAY: TRAY,
    TOOLS: TOOLS,
    MERGE: MERGE,
    TILE_KINDS: TILE_KINDS,
    RARITY: RARITY,
    MOTION: MOTION,
    BANNER: BANNER,
    COMPANION: COMPANION,
    SHOP: SHOP,
    COLORS: COLORS,
    PLAYER: PLAYER,
    ADOU: ADOU,
    ENEMIES: ENEMIES,
    WAVES: WAVES,
    UPGRADES: UPGRADES,
    EVOLUTIONS: EVOLUTIONS,
    UPGRADE_CATS: UPGRADE_CATS,
    CAT_META: CAT_META,
    DIFFICULTIES: DIFFICULTIES,
    SPAWN_WARN: SPAWN_WARN,
    AUDIO: AUDIO,
    LOSE_TIPS: LOSE_TIPS,
    NOVICE: NOVICE,
    baseStats: baseStats,
    expandWave: expandWave,
    wavePressure: wavePressure,
    waveComposition: waveComposition,
    getDifficulty: getDifficulty,
    difficultyIndex: difficultyIndex,
    loseTips: loseTips
  };
});

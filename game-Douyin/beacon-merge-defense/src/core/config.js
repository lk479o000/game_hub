/*
 * 烽火·赤壁 —— 配置与数值
 * 参考拆解结论集中在这里：棋盘 7x7、征兵抽卡（费用递增）、四类汉字兵种、
 * 同类同阶合成、铲子开格、单字武将碎片、阿斗命条、9 波节奏。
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

  // 构建标记：画面右下角显示，用来确认「开发者工具到底加载了哪一版」
  var BUILD = '20261216';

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

  // 波次之间的固定停顿：intro（横幅/清场后的静场）+ clear（清波结算到下一波）
  // 审计：原来 1.9s + 1.6s，一局 9 波共 30 秒纯等待，且第 1 波要 17.8 秒才第一次交火。
  // 压到 1.2s + 1.0s，把「等」换成「打」。
  var PACING = { intro: 1.2, clear: 1.0 };

  // ---- 兵种：四类基础兵（与参考的 刀/枪/弓/骑 一致） ----
  var UNITS = {
    blade: {
      key: 'blade', glyph: '刀', name: '刀盾兵', family: 'blade',
      // 盾：唯一带减伤的前排（竞品《保卫萝卜》的炮塔职责分工——刀=抗线，不靠数值堆）
      // 减伤 28% + 横斩相邻两路 + 受击反击 35%：越挨打输出越高，被成列敌人围攻时才值钱。
      // 射程 1.05 → 1.3 格（欧氏距离）：正好够到「同列邻路」的敌人，
      // 刀不再只能守自己那一行，但隔两路依然砍不到（1.3 < 2）。
      dmg: 7.2, rate: 1.15, range: 1.3, hp: 62, blocks: true, anim: 'slash',
      role: 'melee',
      shield: 0.28, thorns: 0.35,
      cleave: { count: 2, mult: 0.5 },
      color: '#2f2a24', accent: '#a8342a', desc: '扛线减伤，横斩邻路，挨打反击'
    },
    spear: {
      key: 'spear', glyph: '枪', name: '长枪兵', family: 'spear',
      // 突刺穿透：目标身后 3.4 格内最多 3 名排队敌人吃 55%（同《保卫萝卜》的「直线穿透」风扇塔）。
      // 配合敌人 1.05 格排队，枪是清理「一列」的廉价手段；对游骑额外 30%（枪克骑）。
      dmg: 6.4, rate: 0.95, range: 2.1, hp: 54, blocks: true, anim: 'thrust',
      role: 'melee',
      pierce: { count: 3, reach: 3.4, mult: 0.60 },
      // 突刺定身：主目标被戳中后短暂僵直（0.35s / 攻速 0.9s ≈ 四成时间定住），
      // 这是枪的第二个职责——「把这一列按在原地」，刀是扛、弓是射、骑是撞。
      // 首领免疫（否则长枪单刷践踏），精英吃满。
      stun: 0.35,
      vsKind: { raider: 1.3 },
      color: '#2f2a24', accent: '#2f6f8f', desc: '两格外突刺，一枪穿透整列，克游骑'
    },
    bow: {
      key: 'bow', glyph: '弓', name: '弓手', family: 'bow',
      // 射程 6.4 → 5.0（同行直线）→ 3.0（欧氏圆）：
      // 换成圆形射程后，5.0 会覆盖半块棋盘，弓重新变成唯一解；
      // 3.0 格 = 左右各两路、第三路只在同一列够得到，是「短弓抛射」而不是狙击。
      dmg: 5.8, rate: 0.78, range: 3.0, hp: 34, blocks: false, anim: 'shoot',
      role: 'ranged',
      color: '#2f2a24', accent: '#3f6f4a', desc: '圆形抛射邻路，不拦人但输出稳'
    },
    rider: {
      key: 'rider', glyph: '骑', name: '轻骑', family: 'rider',
      // 射程 2.3 → 2.8：正好压过敌方弓手的 2.7 站位。刀/枪都够不到的敌弓手，
      // 只有轻骑能先手踩掉——这是「禁骑」真正掉胜率的地方（64 局：禁骑 −32.8pt，禁刀/禁枪 −18.7/−17.2pt）。
      dmg: 12.5, rate: 0.66, range: 2.6, hp: 76, blocks: true, anim: 'charge',
      role: 'charge',
      // 冲锋周期：每 3.5 秒（按攻击次数折算）一次冲锋，贯穿 + 击退整列敌人
      chargeCd: 3.5,
      // 贯穿：冲锋主目标身后 reach 格内最多 count 名敌人吃 mult 伤害。
      // 这是骑兵不可替代的职责——只有它能一次打穿「一列推进」的敌人。
      pierce: { count: 4, reach: 3.0, mult: 0.75 },
      // 撞击：把目标往后顶 knock 格（首领免疫），把贴脸的敌人重新推回弓/枪射程
      knock: 1.0,
      color: '#2f2a24', accent: '#7a4b1f', desc: '先手踩弓手，冲阵贯穿一列并把敌人顶回后排'
    }
  };

  var UNIT_ORDER = ['blade', 'spear', 'bow', 'rider'];

  /*
   * 空间规则（第七轮）：
   *   —— 目标选择用欧氏距离（圆），但最多跨一路（maxLaneSpread）。
   *      只按圆算会让一个弓覆盖四五条路，7 路防守被压成 2 路，全部机器人 100% 通关；
   *      只按同行算又回到「一行打一行」。折中是「自己的路 + 左右各一路」。
   *   —— 隔路支援只打 crossLaneMult（0.75）：斜射不是主输出，是补位。
   */
  var COMBAT = {
    maxLaneSpread: 1,
    crossLaneMult: 0.70,
    // 弓手对「远程 / 治疗」目标 +50%：这是弓的职责，不是通用倍率。
    // 敌方弓手会停在 2.4 格放箭、巫医会持续奶人，只有弓（3.0 格）能稳定先手点掉它们。
    rangedHunterMult: 1.5
  };

  /*
   * 职责：汉字棋子读不出「走/跑」动作，但读得出「这个字负责什么」。
   * 战斗目标选择一律按欧氏距离（见 game._unitAttackTarget），射程以格为单位，
   * 所以职责 = 射程 + 命中方式 + 一个不可替代的动作，而不是又一个倍率。
   */
  var ROLES = {
    melee: { key: 'melee', name: '近战', desc: '贴身拦截，顺手打邻路' },
    ranged: { key: 'ranged', name: '远程', desc: '圆形抛射，不拦人' },
    charge: { key: 'charge', name: '冲锋', desc: '贯穿一列并击退' },
    support: { key: 'support', name: '辅助', desc: '光环回血，弱输出' },
    summon: { key: 'summon', name: '召唤', desc: '召出临时友军' }
  };

  /*
   * 稀有度：白 / 绿 / 蓝 / 橙 四档。
   * 为什么汉字棋子适合做稀有度、不适合做逐帧动作：
   *   兵种立绘就是一个静态汉字 + 笔触色带，能读出来的差异只有「描边 / 底色 / 字色 / 角标」，
   *   所以稀有度必须落在「牌面样式 + 一个可解释的小数值」上，而不是新动作帧。
   * mult 只作用在伤害与血量（不含攻速），平均倍率约 1.04——是「抽到橙将开心一下」，
   * 不是新的最优解；合成的稀有度规则见 rules.mergeRarity。
   */
  var RARITY = [
    { key: 'white', name: '白', weight: 60, mult: 1.00, color: '#8b8272', tile: 'rgba(250,245,230,0.98)', glow: 'rgba(139,130,114,0.5)' },
    { key: 'green', name: '绿', weight: 27, mult: 1.06, color: '#3f7a4e', tile: 'rgba(238,247,234,0.98)', glow: 'rgba(63,122,78,0.55)' },
    { key: 'blue', name: '蓝', weight: 10, mult: 1.13, color: '#2f6f9a', tile: 'rgba(231,241,250,0.98)', glow: 'rgba(47,111,154,0.6)' },
    { key: 'orange', name: '橙', weight: 3, mult: 1.22, color: '#c0762a', tile: 'rgba(253,241,224,0.98)', glow: 'rgba(192,118,42,0.72)' }
  ];

  // 合成阶：两级同类同阶 -> 高一阶；数值成长明显（这是核心爽点）
  var LEVELS = {
    max: 5,
    names: ['新兵', '什长', '都伯', '校尉', '虎将'],
    dmgMult: [1, 2.3, 5.1, 10.6, 22],
    rateMult: [1, 1.12, 1.26, 1.42, 1.6],
    hpMult: [1, 1.9, 3.6, 6.8, 13]
  };

  // ---- 武将：单字碎片凑全名（左字+右字，落同一格合体） ----
  // 每位武将都必须能回答两个问题：站多远、打什么。range 覆盖基础兵的射程，
  // role 决定它不可替代的动作（近战/远程/辅助/召唤），desc 直接写进牌面说明。
  var HEROES = {
    zhaoyun: {
      key: 'zhaoyun', name: '赵云', chars: ['赵', '云'], type: 'spear',
      role: 'melee', range: 2.1,
      color: '#2f6f8f', hpMult: 2.6, dmgMult: 1.5,
      desc: '2.1 格突刺整列，七进七出清一条路',
      skill: { name: '七进七出', kind: 'lane', dmg: 22, hits: 3, cd: 7.5 }
    },
    guanyu: {
      key: 'guanyu', name: '关羽', chars: ['关', '羽'], type: 'blade',
      role: 'melee', range: 1.5,
      color: '#a8342a', hpMult: 3.0, dmgMult: 1.35,
      desc: '1.5 格横斩三路，青龙偃月范围击晕',
      skill: { name: '青龙偃月', kind: 'cleave', dmg: 52, hits: 1, stun: 0.8, cd: 8 },
    },
    huangzhong: {
      key: 'huangzhong', name: '黄忠', chars: ['黄', '忠'], type: 'bow',
      role: 'ranged', range: 3.4,
      color: '#7a5a22', hpMult: 2.2, dmgMult: 1.45,
      desc: '3.4 格圆形抛射，比弓手多半个身位',
      skill: { name: '乱箭齐发', kind: 'volley', dmg: 20, hits: 1, cd: 9 }
    },
    // 张飞：近战爆发 + 击退。不给新系统，只是把「刀盾的横斩」换成一巴掌把敌人拍回去。
    zhangfei: {
      key: 'zhangfei', name: '张飞', chars: ['张', '飞'], type: 'blade',
      role: 'melee', range: 1.5,
      color: '#7a2a1c', hpMult: 3.6, dmgMult: 1.4,
      knock: 1.0,
      desc: '1.5 格近战，命中把敌人顶回 1 格（首领免疫）',
      skill: { name: '当阳怒吼', kind: 'cleave', dmg: 46, hits: 1, stun: 1.0, cd: 8 }
    },
    // 刘备：辅助。攻击很弱，价值是每 4 秒给 2.0 格内的残血友军回血。
    liubei: {
      key: 'liubei', name: '刘备', chars: ['刘', '备'], type: 'blade',
      role: 'support', range: 2.0,
      color: '#3f6f4a', hpMult: 2.8, dmgMult: 0.55,
      aura: { radius: 2.0, heal: 6, interval: 4, max: 3 },
      desc: '2.0 格弱攻击，每 4 秒为半径内至多 3 名友军回 6 血',
      skill: { name: '仁德', kind: 'support', heal: 18, radius: 2.6, cd: 9 }
    },
    // 曹操：召唤。每 8 秒召 1 名临时虎豹骑（14 秒后离场），本人不冲锋。
    caocao: {
      key: 'caocao', name: '曹操', chars: ['曹', '操'], type: 'rider',
      role: 'summon', range: 2.2,
      color: '#2f4f7a', hpMult: 2.2, dmgMult: 0.9,
      summon: { cd: 8, kind: 'rider', level: 1, life: 14, radius: 2 },
      desc: '2.2 格，每 8 秒召 1 名虎豹骑（存在 14 秒）',
      skill: { name: '挟天子令', kind: 'summon', count: 2, cd: 11 }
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
      key: 'foot', glyph: '卒', name: '步卒', hp: 46, speed: 40, dmg: 9, rate: 1.0,
      range: 1.0, bounty: 2, color: '#5b2b22', tone: '#8d3a2b'
    },
    raider: {
      key: 'raider', glyph: '骑', name: '游骑', hp: 34, speed: 72, dmg: 7, rate: 0.75,
      range: 1.0, bounty: 2, color: '#5b2b22', tone: '#9a4a22'
    },
    archer: {
      key: 'archer', glyph: '弓', name: '弓手', hp: 42, speed: 36, dmg: 7, rate: 1.25,
      range: 2.4, bounty: 3, color: '#5b2b22', tone: '#6a4a2a', ranged: true, advance: 1.7
    },
    // 巫医：第八轮新增的「必须优先点掉」的目标。
    // 站在队列后排，每秒给半径 2 格内的敌人回 14 血；自己很脆（60 血）。
    // 用途：让「只堆前排」的阵容吃亏，也给弓手一个只有远程够得到的目标。
    healer: {
      key: 'healer', glyph: '巫', name: '巫医', hp: 60, speed: 38, dmg: 6, rate: 1.0,
      range: 1.0, bounty: 5, color: '#2f4f3a', tone: '#4f8a5a',
      healer: { radius: 2.0, heal: 14, interval: 1.0 }
    },
    // 精英督军：第 8 波（精英波）末尾登场的单个低速单位。
    // 第 6 轮把它从「100% 清波的白送波」改成真正的取舍点：
    //   重甲 —— 弓 ×0.5、刀/骑 ×0.8、长枪 ×1.8（只有枪的尖头能破甲）；
    //   攻城 —— 放它过墙不会消失，而是每 6 秒砸掉 1 命，必须回防集火。
    // 于是选择变成：把近战（最好长枪）调去堵它，还是用弓硬磨、丢命且拿不到赏格。
    // 击杀仍掉铲子 + 军功，作为蛮王之前的补给。
    elite: {
      key: 'elite', glyph: '督', name: '督军', hp: 280, speed: 22, dmg: 16, rate: 0.9,
      range: 1.15, bounty: 14, elite: true,
      armor: { bow: 0.5, blade: 0.8, rider: 0.8, spear: 1.8 },
      // 撞墙后不消失：像蛮王一样停在城下每 6.5 秒砸掉 1 命，直到被清掉。
      // 这条是「取舍」的关键——放它过去不是掉 1 命就完事，而是必须回防。
      // 审计（第九轮）：原来 5.5 秒 + 18 速度，第 8 波要 50.3 秒、16% 的对局死在这一波；
      // 速度提到 22（少 8 秒行军）、砸墙放到 6.5 秒（给回防留窗口），血量不动，长枪仍是唯一解。
      wall: { interval: 6.5 },
      color: '#3d1a14', tone: '#b07a2a'
    },
    boss: {
      // 审计（第九轮）：第 9 波清波率 67.9%、蛮王击杀 36/53。三处过强：
      // 血量 5200、践踏 6.5 秒一次、召唤 9 秒一波；先把践踏放到 7.4 秒、召唤放到 10 秒。
      // 第二轮再补：血量 4700 → 4200、践踏伤害 18 → 14——目标是清波率回到 78~82%，
      // 而不是把首领战做成「站着挨打 45 秒」的续航考。
      key: 'boss', glyph: '王', name: '蛮王', hp: 4200, speed: 20, dmg: 26, rate: 1.15,
      range: 1.15, bounty: 40, boss: true, color: '#3d1a14', tone: '#a8342a',
      // windup：践踏前 0.9 秒定身并显示红圈，玩家可以拖走单位闪避
      stomp: { cd: 7.4, dmg: 14, radius: 1.6, windup: 0.9 }, summon: { cd: 10, kind: 'foot', count: 2 },
      // 半血暴怒（第九轮新增机制）：血到 50% 时进入暴怒——践踏更急（×0.8 冷却），
      // 但露出破绽：受到的所有伤害 ×1.25。把「躲践踏→集火」的操作收益变成看得见的数字，
      // 同时给最后 40 秒一个明确的节奏变化（播报 + 红环 + 王字变红）。
      enrage: { at: 0.5, takenMult: 1.25, stompMult: 0.8 }
    }
  };

  // ---- 9 波：难度刻意起伏（3/6 为喘息波，5/7 为压力波，8 精英，9 首领） ----
  // 每波两个新参数（0~1）：
  //   stack —— 同列推进的概率：敌人成串压上，而不是被均匀摊到每条路
  //   pack  —— 一次刷 2~3 人小队的概率：他们同时到位，前后排队
  // 重排依据（192 局）：只有把 2/5/7 从「散兵线」改成「小队成列」，
  // 轻骑的贯穿（一次打穿队列）与整列击退才有用武之地；
  // 2/5/7 同时加 0.45 以上会把胜率从 44.8% 打到 26.6%（前排被碾），所以只取 0.2。
  // 3/6 保持摊开当喘息波，4 保持全摊开（弓手全排抛射的舞台）。
  // 第 8 波是本轮新增的精英波：只有一个慢速督军 + 少量杂兵，用来把蛮王前的一波
  // 从「又一轮数值」换成「集火一个目标」，击杀奖励正好补上首领战的消耗。
  var WAVES = [
    {
      // 第 1 波是「教学波」：只有一条路、6 个步卒，且 speedMult 1.3 让它们快一点到。
      // 审计：原来首波要 17.8 秒才第一次交火、整波 25.6 秒，新手前 20 秒几乎空场。
      id: 1, title: '斥候试探', scale: 1.0, firstDelay: 1.2, gap: [1.6, 2.1], stack: 0, pack: 0,
      speedMult: 1.3,
      lanes: [3], plan: [{ kind: 'foot', count: 6 }],
      reward: { gold: 20, merit: 1 }, tip: '同兵同阶叠放＝升阶；先布阵，再合成'
    },
    {
      id: 2, title: '轻骑来袭', scale: 1.35, firstDelay: 2.6, gap: [1.9, 2.5], stack: 0, pack: 0.2,
      lanes: [2, 3, 4], plan: [{ kind: 'foot', count: 7 }, { kind: 'raider', count: 3 }],
      reward: { gold: 22, merit: 1 }, tip: '游骑会成队冲同一路，轻骑的冲锋能把整队顶回去'
    },
    {
      id: 3, title: '暂且休整', scale: 1.0, firstDelay: 4.0, gap: [3.0, 3.6], stack: 0, pack: 0,
      lanes: [2, 3, 4], plan: [{ kind: 'foot', count: 5 }],
      reward: { gold: 42, merit: 2, shovel: 1, fragLeft: true }, tip: '喘息之机：补给丰厚，可从容扩张'
    },
    {
      id: 4, title: '弓手压阵', scale: 1.4, firstDelay: 2.2, gap: [1.2, 1.6], stack: 0, pack: 0,
      lanes: [1, 2, 3, 4, 5], plan: [{ kind: 'foot', count: 5 }, { kind: 'archer', count: 4 }],
      reward: { gold: 24, merit: 1 }, tip: '这一波敌人摊得最开：我方弓手吃满射程，敌弓手只有轻骑够得到'
    },
    {
      id: 5, title: '三面合围', scale: 2.8, firstDelay: 2.0, gap: [1.6, 2.1], stack: 0, pack: 0.5,
      lanes: [1, 2, 3, 4, 5], plan: [{ kind: 'foot', count: 8 }, { kind: 'raider', count: 4 }],
      reward: { gold: 28, merit: 2 }, tip: '纯近战成队压上：等小队挤在一路再放烽火，一刀一片'
    },
    {
      id: 6, title: '喘息之机', scale: 1.1, firstDelay: 4.2, gap: [2.8, 3.4], stack: 0, pack: 0,
      lanes: [2, 3, 4], plan: [{ kind: 'foot', count: 6 }],
      reward: { gold: 44, merit: 2, fragRight: true }, tip: '喘息之机：升级三条方向，蓄力迎战'
    },
    {
      id: 7, title: '倾巢而出', scale: 3.2, firstDelay: 1.8, gap: [1.0, 1.4], stack: 0, pack: 0.2,
      lanes: [1, 2, 3, 4, 5], plan: [{ kind: 'foot', count: 10 }, { kind: 'raider', count: 6 }, { kind: 'archer', count: 4 }, { kind: 'healer', count: 1 }],
      reward: { gold: 30, merit: 2 }, tip: '决战前夜：留一次烽火给下一波'
    },
    {
      id: 8, title: '精英压阵', scale: 2.6, firstDelay: 2.2, gap: [1.7, 2.2], stack: 0, pack: 0.3,
      lanes: [2, 3, 4],
      // 督军单独走最外侧两路（玩家通常不布防）：要么抽一个近战去堵，要么放它破城掉 2 命。
      // 它排在所有杂兵之后出场，所以「先清杂兵、再并火」仍然成立。
      plan: [
        { kind: 'foot', count: 5 }, { kind: 'raider', count: 2 }, { kind: 'healer', count: 1 },
        { kind: 'elite', count: 1, last: true, lanes: [0, 6] }
      ],
      reward: { gold: 40, merit: 2 },
      tip: '两名督军绕最外两路：把近战换位过去堵，长枪破甲；放过去每 6.5 秒砸 1 命'
    },
    {
      id: 9, title: '蛮王亲征', scale: 1.0, firstDelay: 2.4, gap: [2.2, 2.6],
      lanes: [3], plan: [], boss: true,
      reward: { gold: 60, merit: 4 }, tip: '首领战：红圈亮起时把兵拖开，躲过践踏再集火'
    }
  ];

  // ---- 四条升级方向（消耗军功） ----
  // 第四条「箭术」是第九轮新增的：给弓/黄忠一条自己的成长线，
  // 而不是所有远程输出都只能吃「兵器」的通用加成。
  var UPGRADES = [
    { key: 'blade', name: '兵器', glyph: '兵', desc: '全体伤害 +15%', max: 5, cost: [1, 2, 3, 4, 5], effect: 'dmg' },
    { key: 'drill', name: '操练', glyph: '操', desc: '全体攻速 +12%', max: 5, cost: [1, 2, 3, 4, 5], effect: 'rate' },
    { key: 'archery', name: '箭术', glyph: '箭', desc: '弓射程 +0.3', max: 4, cost: [1, 2, 2, 3], effect: 'archery' },
    { key: 'wall', name: '城防', glyph: '城', desc: '命条上限 +1', max: 4, cost: [1, 2, 3, 4], effect: 'wall' }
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
    // 稀有度只在「军牌」上滚，且高阶军牌有稀有度保底（2 阶至少绿、3 阶至少蓝），
    // 所以抽到高阶牌不只是省一次合成，也是稀有度下限更高——掉落提示值得播报。
    rarityLevelFloor: [0, 1, 2],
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
    BUILD: BUILD,
    PACING: PACING,
    LAYOUT: LAYOUT,
    BASE: BASE,
    UNLOCK: UNLOCK,
    UNITS: UNITS,
    UNIT_ORDER: UNIT_ORDER,
    ROLES: ROLES,
    COMBAT: COMBAT,
    LEVELS: LEVELS,
    RARITY: RARITY,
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

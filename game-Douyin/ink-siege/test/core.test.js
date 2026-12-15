/**
 * 核心规则单测：墨相消、兵种克制、据点占领/加成、基地攻防、经济与队列、AI 公平性与难度曲线。
 * 运行：node test/core.test.js
 */
'use strict';

var Config = require('../src/core/config.js');
var Battle = require('../src/core/battle.js');
var Rng = require('../src/core/rng.js');

var passed = 0, failed = 0;

function check(name, cond, detail) {
  if (cond) { passed++; console.log('  ✓ ' + name); }
  else { failed++; console.log('  ✗ ' + name + (detail === undefined ? '' : ' | ' + JSON.stringify(detail))); }
}

function group(title) { console.log('\n[' + title + ']'); }

function makeBattle(opts) {
  opts = opts || {};
  return Battle.create({
    level: Config.levelById(opts.level || 4),
    seed: opts.seed === undefined ? 'unit' : opts.seed,
    ai: opts.ai === undefined ? false : opts.ai,
    blueAi: opts.blueAi,
    garrison: opts.garrison === undefined ? false : opts.garrison
  });
}

function unitAt(sim, side, cls, x, y, ink) {
  var proto = Config.CLASSES[cls];
  var u = {
    id: sim.nextId++,
    side: side,
    cls: cls,
    ink: ink === undefined ? proto.ink : ink,
    maxInk: ink === undefined ? proto.ink : ink,
    x: x, y: y, tx: x, ty: y,
    phase: 'order', target: null,
    speed: proto.speed, range: proto.range,
    engaged: false, flash: 0, bob: 0, born: 0
  };
  sim.units.push(u);
  return u;
}

function step(sim, seconds, dt) {
  var s = dt || 1 / 60;
  var n = Math.ceil(seconds / s);
  for (var i = 0; i < n; i++) sim.update(s);
}

/** 定身：只测战斗结算，不让兵自己跑去打据点 */
function freeze(u) { u.speed = 0; u.phase = 'assault'; u.target = 'core'; return u; }

/* ---------------- 配置与克制 ---------------- */

group('配置 / 克制关系');
check('共 10 关', Config.LEVELS.length === 10, Config.LEVELS.length);
check('关卡 id 连续 1..10', Config.LEVELS.every(function (l, i) { return l.id === i + 1; }));
check('兵种克制成环：枪克骑、骑克盾、盾克弓、弓克枪',
  Config.counterMultiplier('spear', 'cav') > 1 &&
  Config.counterMultiplier('cav', 'shield') > 1 &&
  Config.counterMultiplier('shield', 'bow') > 1 &&
  Config.counterMultiplier('bow', 'spear') > 1);
check('反向被克：骑打枪吃亏', Config.counterMultiplier('cav', 'spear') < 1);
check('同兵种无克制倍率', Config.counterMultiplier('spear', 'spear') === 1);
check('counterOf 给出正确反制兵种',
  Config.counterOf('cav') === 'spear' && Config.counterOf('shield') === 'cav' &&
  Config.counterOf('bow') === 'shield' && Config.counterOf('spear') === 'bow');
check('卡池 15 张、三系齐全', Config.CARD_IDS.length === 15 &&
  Config.cardsOfCat('unit').length === 6 &&
  Config.cardsOfCat('tower').length === 3 &&
  Config.cardsOfCat('skill').length === 6,
  { all: Config.CARD_IDS.length, unit: Config.cardsOfCat('unit').length, tower: Config.cardsOfCat('tower').length, skill: Config.cardsOfCat('skill').length });
check('默认卡组 8 张且合法', Config.DEFAULT_DECK.length === 8 && Config.validateDeck(Config.DEFAULT_DECK));
check('卡组校验：缺张/重复/兵卡不足都不通过',
  !Config.validateDeck(Config.DEFAULT_DECK.slice(0, 7)) &&
  !Config.validateDeck(Config.DEFAULT_DECK.concat(['drum'])) &&
  !Config.validateDeck(['arrow_tower', 'musket_tower', 'catapult_tower', 'ink_rain', 'fire_oil', 'snare', 'wall', 'drum']));
check('协同表覆盖 5 组且卡 id 都存在',
  Config.COMBOS.length === 5 && Config.COMBOS.every(function (c) {
    return c.cards.every(function (id) { return !!Config.CARDS[id]; });
  }));

/* ---------------- 技卡与协同 ---------------- */

group('技卡 / 协同反制');
(function () {
  var sim = makeBattle();
  var target = freeze(unitAt(sim, 'red', 'shield', 300, 500, 12));
  sim.spawnZone('blue', Config.CARDS.ink_rain, 300, 500);
  step(sim, 0.3);
  check('墨雨打湿目标', target.wet > 0, target.wet);
  var before = target.ink;
  sim.spawnZone('blue', Config.CARDS.fire_oil, 300, 500);
  var burst = before - target.ink;
  check('火计对湿身目标触发蒸腾并计次', sim.stats.combos === 1 && burst > 5, { burst: burst, combos: sim.stats.combos });
  var fx = sim.drainFx().filter(function (f) { return f.t === 'combo'; });
  check('蒸腾产生 combo 事件（HUD/音效）', fx.length === 1 && fx[0].name === '蒸腾');
})();

(function () {
  var dry = makeBattle();
  var a = freeze(unitAt(dry, 'red', 'shield', 300, 500, 12));
  dry.spawnZone('blue', Config.CARDS.fire_oil, 300, 500);
  var dryBurst = 12 - a.ink;
  var wet = makeBattle();
  var b = freeze(unitAt(wet, 'red', 'shield', 300, 500, 12));
  b.wet = 2;
  wet.spawnZone('blue', Config.CARDS.fire_oil, 300, 500);
  check('同一张火计：湿身伤害 ≈ 干身 ×1.65', Math.abs((12 - b.ink) / dryBurst - 1.65) < 0.06, { dry: dryBurst, wet: 12 - b.ink });
})();

(function () {
  var sim = makeBattle();
  var cav = freeze(unitAt(sim, 'red', 'cav', 300, 500, 8));
  sim.spawnZone('blue', Config.CARDS.snare, 300, 500);
  step(sim, 0.3);
  check('绊马索让骑兵直接掉墨并减速', cav.ink < 8 && cav.slow > 0 && cav.slowMul > 0, { ink: cav.ink, slow: cav.slow });
  var slowInk = cav.ink;
  sim.spawnZone('blue', Config.CARDS.fire_oil, 300, 500);
  var slowBurst = slowInk - cav.ink;
  var plain = makeBattle();
  var p = freeze(unitAt(plain, 'red', 'cav', 300, 500, 8));
  plain.spawnZone('blue', Config.CARDS.fire_oil, 300, 500);
  check('迟滞目标额外承受 18% 伤害', slowBurst / (8 - p.ink) > 1.1, { slow: slowBurst, plain: 8 - p.ink });
})();

(function () {
  var sim = makeBattle();
  var a = freeze(unitAt(sim, 'blue', 'shield', 300, 520, 5));
  sim.spawnZone('blue', Config.CARDS.wall, 300, 520);
  step(sim, 0.3);
  check('铁壁给友军加防（盾兵额外 15%）', a.defT > 0 && a.defMul > 0.45, { defT: a.defT, defMul: a.defMul });
  var before = a.ink;
  var foe = freeze(unitAt(sim, 'red', 'bow', 300, 560, 5));
  step(sim, 0.8);
  check('铁壁下友军掉墨更慢', a.ink > before - 2.2 && foe.ink > 0, { a: a.ink, foe: foe.ink });
})();

(function () {
  var sim = makeBattle();
  var old = sim.units.length;
  sim.sides.blue.hand[0] = 'conscript';
  sim.sides.blue.ink = 10;
  var res = sim.deployCard('blue', 'conscript', 0.5, 0.6);
  check('征兵令就地召出 3 名乡勇（不从城门走）', res.ok && sim.units.length === old + 3 &&
    Math.abs(sim.units[old].y - Config.WORLD.h * 0.6) < 40, sim.units.length - old);
  check('召来的兵直接进入压点状态', sim.units[old].phase === 'assault');
})();

(function () {
  var sim = makeBattle();
  var t1 = freeze(unitAt(sim, 'red', 'spear', 300, 500, 6));
  var t2 = freeze(unitAt(sim, 'red', 'bow', 310, 505, 6));
  var tw = sim.spawnTower('blue', Config.CARDS.catapult_tower, 300, 600);
  tw.cd = 0;
  step(sim, 0.1);
  check('投石车溅射一次打到多个目标', t1.ink < 6 && t2.ink < 6, { a: t1.ink, b: t2.ink });
})();

/* ---------------- 卡组与 AI 对等 ---------------- */

group('卡组 / AI 对等');
(function () {
  var custom = ['shield_camp', 'bow_camp', 'cav_camp', 'arrow_tower', 'catapult_tower', 'snare', 'wall', 'conscript'];
  var sim = Battle.create({ level: Config.levelById(6), seed: 'deck', ai: true, blueDeck: custom });
  check('玩家卡组按 8 张生效', sim.sides.blue.deck.length + sim.sides.blue.hand.length === 8 &&
    custom.indexOf(sim.sides.blue.hand[0]) >= 0, sim.sides.blue.hand);
  var redAll = sim.sides.red.hand.concat(sim.sides.red.deck);
  check('AI 卡组同为 8 张且全部来自同一卡池', redAll.length === 8 && redAll.every(function (id) { return !!Config.CARDS[id]; }));
  check('AI 开局墨量/回墨与玩家完全一致',
    Math.abs(sim.sides.blue.ink - sim.sides.red.ink) < 1e-9 &&
    Math.abs(sim.sides.blue.inkRate - sim.sides.red.inkRate) < 1e-9);
  var inkBefore = sim.sides.red.ink;
  sim.sides.red.ink = 0;
  check('AI 不能在墨不足时出牌', sim.deployCard('red', sim.sides.red.hand[0], 0.5, 0.5).ok === false);
  sim.sides.red.ink = inkBefore;
})();

/* ---------------- 墨相消 ---------------- */

group('墨相消（异色即散）');
(function () {
  var sim = makeBattle();
  var a = unitAt(sim, 'blue', 'spear', 300, 500);
  var b = unitAt(sim, 'red', 'spear', 300, 540);
  var firstDeath = null;
  for (var i = 0; i < 60 * 6; i++) {
    sim.update(1 / 60);
    if (firstDeath === null && (a.ink <= 0 || b.ink <= 0)) firstDeath = sim.t;
  }
  check('同墨量对撞：两边同时化开', a.ink <= 0 && b.ink <= 0, { a: a.ink, b: b.ink });
  check('对撞在 1~3 秒内结束（不是秒杀也不是磨血）', firstDeath !== null && firstDeath > 0.8 && firstDeath < 3.2, firstDeath);
})();

(function () {
  var sim = makeBattle();
  var small = unitAt(sim, 'blue', 'spear', 300, 500, 3.2);
  var big = unitAt(sim, 'red', 'spear', 300, 540, 6.4);
  step(sim, 6);
  check('墨多的活下来（相消取差值）', small.ink <= 0 && big.ink > 0, { small: small.ink, big: big.ink });
})();

(function () {
  var sim = makeBattle();
  var ev = [];
  var a = unitAt(sim, 'blue', 'spear', 300, 500);
  var b = unitAt(sim, 'red', 'spear', 300, 540);
  step(sim, 2.2);
  var fx = sim.drainFx();
  for (var i = 0; i < fx.length; i++) if (fx[i].t === 'annihilate') ev.push(fx[i]);
  check('化墨会产出特效事件（供渲染/音效）', ev.length >= 1, ev.length);
  check('事件带墨色阵营与兵种', ev.length > 0 && (ev[0].side === 'blue' || ev[0].side === 'red') && !!ev[0].cls);
  void a; void b;
})();

/* ---------------- 兵种克制 ---------------- */

group('兵种克制（枪→骑→盾→弓→枪）');
[
  ['spear', 'cav'],
  ['cav', 'shield'],
  ['shield', 'bow'],
  ['bow', 'spear']
].forEach(function (pair) {
  var sim = makeBattle();
  var mine = freeze(unitAt(sim, 'blue', pair[0], 300, 500));
  var foe = freeze(unitAt(sim, 'red', pair[1], 300, 525));
  step(sim, 7);
  check(pair[0] + ' 克 ' + pair[1] + '：克制方存活', mine.ink > 0 && foe.ink <= 0, { mine: mine.ink, foe: foe.ink });
});

(function () {
  // 同墨量下，克制方剩余墨更多
  var sim1 = makeBattle();
  var u1 = freeze(unitAt(sim1, 'blue', 'spear', 300, 500));
  var f1 = freeze(unitAt(sim1, 'red', 'cav', 300, 525));
  step(sim1, 6);
  var sim2 = makeBattle();
  var u2 = freeze(unitAt(sim2, 'blue', 'spear', 300, 500));
  var f2 = freeze(unitAt(sim2, 'red', 'spear', 300, 525));
  step(sim2, 6);
  check('克制方能留下残墨，同兵种则同归于尽',
    u1.ink > 0.5 && f1.ink <= 0 && u2.ink <= 0 && f2.ink <= 0,
    { counterSurvivor: u1.ink, mirrorBlue: u2.ink, mirrorRed: f2.ink });
})();

/* ---------------- 据点 ---------------- */

group('据点占领 / 加成');
(function () {
  var sim = makeBattle();
  var node = sim.nodes[0];
  unitAt(sim, 'blue', 'shield', node.x, node.y);
  var t0 = sim.t;
  var flipped = 0;
  for (var i = 0; i < 60 * 8; i++) {
    sim.update(1 / 60);
    if (node.owner === 'blue') { flipped = sim.t - t0; break; }
  }
  check('单队站桩可在 1.5~6 秒内拿下据点', flipped > 1.2 && flipped < 6.5, flipped);
  check('占领后据点归属己方', node.owner === 'blue');
})();

(function () {
  var sim = makeBattle();
  var node = sim.nodes[0];
  freeze(unitAt(sim, 'blue', 'shield', node.x, node.y));
  freeze(unitAt(sim, 'red', 'shield', node.x + 20, node.y + 10));
  step(sim, 5);
  check('双方都在圈内时无法占领（争夺中）', node.owner === 'neutral', { owner: node.owner, cap: node.cap });
})();

(function () {
  var sim = makeBattle();
  function own(id, side) {
    for (var i = 0; i < sim.nodes.length; i++) if (sim.nodes[i].id === id) sim.nodes[i].owner = side;
  }
  own('tianshui', 'blue');   // 攻 +18%
  own('wujun', 'blue');      // 攻 +24%
  sim.recomputeBuffs();
  check('攻击型据点同类型取最高（+24%，不是 +42%）', Math.abs(sim.sides.blue.buffs.atk - 1.24) < 1e-6, sim.sides.blue.buffs);
  own('youzhou', 'blue');    // 守 +18%
  own('xiangyang', 'blue');  // 守 +24%
  own('xuchang', 'blue');    // 墨 +0.38
  own('hanzhong', 'blue');   // 墨 +0.28
  sim.recomputeBuffs();
  check('防御型据点取最高', Math.abs(sim.sides.blue.buffs.def - 1.24) < 1e-6, sim.sides.blue.buffs.def);
  check('资源型据点取最高并加到回墨', Math.abs(sim.sides.blue.inkRate - (Config.RULE.baseInk + 0.38)) < 1e-6, sim.sides.blue.inkRate);
  check('不同类型加成可叠乘（攻/守/墨同时生效）',
    sim.sides.blue.buffs.atk > 1 && sim.sides.blue.buffs.def > 1 && sim.sides.blue.buffs.inkBonus > 0);
  check('据点数量正确统计', sim.sides.blue.nodeCount === 6, sim.sides.blue.nodeCount);
})();

(function () {
  var sim = makeBattle();
  var node = sim.nodes[0]; // attack +18
  node.owner = 'blue';
  sim.recomputeBuffs();
  var baseAtk = sim.sides.blue.buffs.atk;
  node.owner = 'red';
  sim.recomputeBuffs();
  check('据点易手后加成消失', Math.abs(baseAtk - 1.18) < 1e-6 && sim.sides.blue.buffs.atk === 1, { baseAtk: baseAtk, now: sim.sides.blue.buffs.atk });
})();

/* ---------------- 基地攻防 ---------------- */

group('基地攻防 / 胜负');
(function () {
  var sim = makeBattle();
  var core = sim.sides.red.core;
  var u = unitAt(sim, 'blue', 'shield', core.x, core.y + 10);
  var hp0 = sim.sides.red.coreHp;
  sim.update(1 / 60);
  check('兵冲进城门会把墨灌进去造成伤害', sim.sides.red.coreHp < hp0, { before: hp0, after: sim.sides.red.coreHp });
  check('灌墨的兵消失', u.dead === true);
})();

(function () {
  var sim = makeBattle();
  sim.sides.red.coreHp = 1;
  var core = sim.sides.red.core;
  unitAt(sim, 'blue', 'shield', core.x, core.y + 8);
  sim.update(1 / 60);
  sim.checkEnd();
  check('敌方城门归零 → 胜', sim.status === 'win', sim.status);
})();

(function () {
  var sim = makeBattle();
  sim.sides.blue.coreHp = 0;
  sim.checkEnd();
  check('我方城门归零 → 败', sim.status === 'lose', sim.status);
})();

(function () {
  var sim = makeBattle();
  sim.sides.blue.coreHp = sim.sides.blue.coreMax;
  sim.sides.red.coreHp = sim.sides.red.coreMax * 0.4;
  sim.t = sim.duration + 0.01;
  sim.checkEnd();
  check('时间耗尽按城门剩余比例判定', sim.status === 'win', sim.status);
})();

(function () {
  var sim = makeBattle();
  sim.sides.blue.coreHp = sim.sides.red.coreHp = 500;
  sim.t = sim.duration + 0.01;
  sim.checkEnd();
  check('比例接近时判平局', sim.status === 'draw', sim.status);
})();

(function () {
  var sim = makeBattle();
  var core = sim.sides.blue.core;
  var u = unitAt(sim, 'red', 'spear', core.x - 100, core.y);
  var hp0 = sim.sides.blue.coreHp;
  step(sim, 2.2);
  check('我方城门塔会射杀靠近的敌兵', sim.sides.blue.coreHp === hp0 && u.ink < u.maxInk, { hp0: hp0, ink: u.ink });
})();

/* ---------------- 经济 / 手牌 / 队列 ---------------- */

group('墨经济 / 手牌 / 出兵队列');
(function () {
  var sim = makeBattle();
  var ink0 = sim.sides.blue.ink;
  step(sim, 1);
  check('每秒自动回墨', Math.abs(sim.sides.blue.ink - Math.min(sim.sides.blue.maxInk, ink0 + sim.sides.blue.inkRate)) < 0.05,
    { before: ink0, after: sim.sides.blue.ink, rate: sim.sides.blue.inkRate });
})();

(function () {
  var sim = makeBattle();
  sim.sides.blue.ink = 10;
  var before = sim.sides.blue.ink;
  var ok = sim.refresh('blue');
  check('重整手牌消耗 1 墨', ok && Math.abs(sim.sides.blue.ink - (before - Config.RULE.refreshCost)) < 1e-6);
  check('手牌始终 3 张', sim.sides.blue.hand.length === 3, sim.sides.blue.hand);
})();

(function () {
  var sim = makeBattle();
  sim.sides.blue.ink = 10;
  var unitIndex = -1;
  for (var i = 0; i < sim.sides.blue.hand.length; i++) {
    if (Config.CARDS[sim.sides.blue.hand[i]].cat === 'unit') { unitIndex = i; break; }
  }
  var hand = sim.sides.blue.hand.slice();
  var card = Config.CARDS[hand[unitIndex]];
  var res = sim.deployHand('blue', unitIndex, 0.5, 0.7);
  check('出牌成功并扣墨', res.ok && Math.abs(sim.sides.blue.ink - (10 - card.cost)) < 1e-6, res);
  check('出牌位置换成牌库下一张', sim.sides.blue.hand.length === 3 && sim.sides.blue.hand[unitIndex] !== hand[unitIndex], sim.sides.blue.hand);
  check('兵牌生成对应数量的兵', sim.units.filter(function (u) { return u.side === 'blue'; }).length === card.count, sim.units.length);
})();

(function () {
  var sim = makeBattle();
  var cheapIndex = 0, cheapCost = 99;
  for (var i = 0; i < sim.sides.blue.hand.length; i++) {
    var def = Config.CARDS[sim.sides.blue.hand[i]];
    if (def.cat === 'unit' && def.cost < cheapCost) { cheapCost = def.cost; cheapIndex = i; }
  }
  var cardId = sim.sides.blue.hand[cheapIndex];
  sim.sides.blue.ink = 0;
  var res = sim.deployHand('blue', cheapIndex, 0.5, 0.8);
  check('墨不足时直接出牌失败', !res.ok && res.reason === 'ink', res);
  var q = sim.queueCard('blue', cardId, 0.5, 0.8);
  check('墨不足可进队列', q && sim.sides.blue.queue.length === 1);
  step(sim, 12);
  check('回墨后队列自动执行', sim.sides.blue.queue.length === 0 && sim.units.filter(function (u) { return u.side === 'blue'; }).length > 0,
    { queue: sim.sides.blue.queue.length, units: sim.units.length });
})();

(function () {
  var sim = makeBattle();
  sim.sides.blue.ink = 10;
  sim.queueCard('blue', sim.sides.blue.hand[0], 0.5, 0.5);
  sim.queueCard('blue', sim.sides.blue.hand[1], 0.5, 0.5);
  sim.queueCard('blue', sim.sides.blue.hand[2], 0.5, 0.5);
  var extra = sim.queueCard('blue', sim.sides.blue.hand[0], 0.5, 0.5);
  check('出兵队列上限 3 条', extra === false && sim.sides.blue.queue.length === 3);
})();

(function () {
  var sim = makeBattle();
  var tower = sim.spawnTower('blue', Config.CARDS.arrow_tower, 300, 500);
  var e = unitAt(sim, 'red', 'spear', 300, 560);
  var ink0 = e.ink;
  step(sim, 1.6);
  check('箭塔会射掉靠近敌兵的墨', e.ink < ink0, { before: ink0, after: e.ink });
  step(sim, 30);
  check('箭塔 30 秒后化墨消失', sim.towers.indexOf(tower) < 0);
})();

(function () {
  var sim = makeBattle();
  var e = freeze(unitAt(sim, 'red', 'spear', 270, 500));
  var ally = freeze(unitAt(sim, 'blue', 'spear', 330, 500));
  sim.spawnZone('blue', Config.CARDS.ink_rain, 300, 500);
  var e0 = e.ink, a0 = ally.ink;
  step(sim, 1);
  check('墨雨只洗敌方墨', e.ink < e0 && Math.abs(ally.ink - a0) < 1e-6, { enemy: e.ink, ally: ally.ink });
})();

(function () {
  var sim = makeBattle();
  var ally = unitAt(sim, 'blue', 'spear', 300, 500);
  sim.spawnZone('blue', Config.CARDS.drum, 300, 500);
  step(sim, 0.5);
  check('鼓阵给我方挂增伤 buff', ally.buffT > 0 && ally.buffMul > 1, { t: ally.buffT, mul: ally.buffMul });
})();

/* ---------------- 据点体系 ---------------- */

group('据点体系（攻/守/粮/驿/弩/医 + 中央要塞）');
(function () {
  var sim = makeBattle({ garrison: false });
  sim.nodes.forEach(function (n) { n.owner = 'neutral'; });
  sim.nodes[0].owner = 'blue'; // 攻 0.18
  sim.nodes[3].owner = 'blue'; // 攻 0.24
  sim.recomputeBuffs();
  check('同类型只取最高（攻 0.24 而非叠加 0.42）', Math.abs(sim.sides.blue.buffs.atk - 1.24) < 1e-9, sim.sides.blue.buffs.atk);
  sim.nodes[2].owner = 'blue';  // 粮 0.28
  sim.nodes[5].owner = 'blue';  // 守 0.24
  sim.recomputeBuffs();
  check('不同类并列生效：攻 ×1.24 / 守 ×1.24 / 回墨 +0.28',
    Math.abs(sim.sides.blue.buffs.atk - 1.24) < 1e-9 &&
    Math.abs(sim.sides.blue.buffs.def - 1.24) < 1e-9 &&
    Math.abs(sim.sides.blue.inkRate - (Config.RULE.baseInk + 0.28)) < 1e-9,
    sim.sides.blue.buffs);
  sim.nodes[7].owner = 'blue'; // 医 +0.35
  sim.nodes[8].owner = 'blue'; // 弩
  sim.recomputeBuffs();
  check('医馆给脱战回墨、弩楼被计入据点', sim.sides.blue.buffs.regen > 0.3 &&
    sim.nodes[8].type === 'archery', sim.sides.blue.buffs);
  check('据点类型齐全 7 种', Object.keys(Config.NODE_TYPES).length === 7, Object.keys(Config.NODE_TYPES));
  var wideTypes = {};
  Config.MAPS.wide.nodes.forEach(function (n) { wideTypes[n.type] = true; });
  check('四征图包含驿/弩/医三类新据点', wideTypes.speed && wideTypes.archery && wideTypes.medic);
})();

(function () {
  var sim = makeBattle({ garrison: true });
  var neutral = sim.units.filter(function (u) { return u.side === 'neutral'; });
  check('中立据点有守军（不进则不占）', neutral.length >= 5, neutral.length);
  var node = sim.nodes[2];
  sim.spawnSquad('blue', { cls: 'shield', count: 4 }, node.x, node.y);
  sim.units.forEach(function (u) {
    if (u.side === 'blue') { u.x = node.x; u.y = node.y; }
  });
  step(sim, 0.15);
  check('守军未清时占点进度为 0', node.owner === 'neutral' && node.cap < 0.01, { owner: node.owner, cap: node.cap });
  sim.units.forEach(function (u) {
    if (u.side === 'neutral') { u.ink = 0; u.dead = true; }
    if (u.side === 'blue') {
      u.x = node.x; u.y = node.y;
      u.tx = node.x; u.ty = node.y;
      u.phase = 'assault'; u.target = node.id;
    }
  });
  step(sim, 6);
  check('清掉守军后可以占点', node.owner === 'blue', node.owner);
})();

(function () {
  var sim = makeBattle({ garrison: false });
  sim.nodes[8].owner = 'blue'; // 弩楼
  var foe = freeze(unitAt(sim, 'red', 'spear', sim.nodes[8].x + 60, sim.nodes[8].y));
  var before = foe.ink;
  step(sim, 2);
  check('弩楼自动射掉圈内敌兵', foe.ink < before, { before: before, after: foe.ink });
})();

(function () {
  var sim = makeBattle({ garrison: false });
  sim.nodes[7].owner = 'blue'; // 医馆
  sim.recomputeBuffs();
  var ally = unitAt(sim, 'blue', 'spear', sim.nodes[7].x, sim.nodes[7].y);
  ally.ink = 1;
  step(sim, 2);
  check('医馆让脱战部队回墨', ally.ink > 1.4, ally.ink);
})();

(function () {
  var sim = makeBattle({ garrison: false, level: 6 });
  var spd = null;
  for (var i = 0; i < sim.nodes.length; i++) if (sim.nodes[i].type === 'speed') spd = sim.nodes[i];
  spd.owner = 'blue';
  sim.recomputeBuffs();
  check('驿站提升行军速度', sim.sides.blue.buffs.speed > 1.1, sim.sides.blue.buffs.speed);
  sim.sides.blue.hand[0] = 'spear_camp';
  sim.sides.blue.ink = 10;
  sim.deployCard('blue', 'spear_camp', 0.5, 0.5);
  var spawned = sim.units[sim.units.length - 1];
  check('新出兵吃到驿站移速', spawned.speed > Config.CLASSES.spear.speed + 0.5, spawned.speed);
})();

/* ---------------- 三路 / 队列 / 决战 ---------------- */

group('三路与出兵手感');
(function () {
  var sim = makeBattle({ garrison: false });
  sim.sides.blue.hand[0] = 'spear_camp';
  sim.sides.blue.ink = 10;
  sim.deployCard('blue', 'spear_camp', 0.12, 0.6);
  var u = sim.units[sim.units.length - 1];
  check('落点在左侧 → 左路', u.lane === 'left', u.lane);
  check('先走到左路集结点再前压', Math.abs(u.tx - Config.WORLD.w * 0.2) < 1 && u.stage === 1, { tx: u.tx, stage: u.stage });
  check('集结点在本方半场', u.ty > Config.WORLD.h * 0.7, u.ty);
  step(sim, 6);
  check('到位后改走落点', u.stage === 2 || u.phase === 'assault', { stage: u.stage, phase: u.phase });
  var sim2 = makeBattle({ garrison: false });
  sim2.sides.blue.hand[0] = 'cav_camp';
  sim2.sides.blue.ink = 10;
  sim2.deployCard('blue', 'cav_camp', 0.9, 0.5);
  var v = sim2.units[sim2.units.length - 1];
  check('落点在右侧 → 右路', v.lane === 'right', v.lane);
})();

(function () {
  var sim = makeBattle({ garrison: false });
  sim.sides.blue.hand[0] = 'spear_camp';
  sim.sides.blue.ink = 0;
  var res = sim.deployCard('blue', 'spear_camp', 0.5, 0.5);
  check('墨不足不出兵', res.ok === false && res.reason === 'ink');
  check('可入出兵队列', sim.queueCard('blue', 'spear_camp', 0.5, 0.5) && sim.sides.blue.queue.length === 1);
  sim.sides.blue.ink = 10;
  step(sim, 0.2);
  check('回墨后队列自动出牌', sim.sides.blue.queue.length === 0 && sim.units.length >= 4);
})();

(function () {
  var sim = makeBattle({ garrison: false });
  sim.t = sim.duration - 20;
  sim.update(1 / 60);
  check('最后 30 秒进入决战', sim.finalPhase === true);
  sim.sides.blue.ink = 0;
  var before = sim.sides.blue.ink;
  step(sim, 0.5);
  var gain = (sim.sides.blue.ink - before) / 0.5;
  check('决战回墨 +50%', gain > sim.sides.blue.inkRate * 1.4, { gain: gain, rate: sim.sides.blue.inkRate });
})();

/* ---------------- 升阶与公平 ---------------- */

group('升阶时钟与公平性');
(function () {
  var sim = makeBattle();
  sim.t = 0;
  check('开局 1 阶', sim.rank() === 1);
  sim.t = Config.RULE.rankSeconds + 0.1;
  check('45 秒后 2 阶', sim.rank() === 2);
  sim.t = Config.RULE.rankSeconds * 3 + 0.1;
  check('升阶有上限', sim.rank() === Config.RULE.maxRank, sim.rank());
  check('双方共用同一升阶时钟', sim.sides.blue.coreMax === sim.sides.red.coreMax);
})();

(function () {
  var sim = makeBattle({ ai: true });
  check('AI 与我方同初始墨', sim.sides.blue.ink === sim.sides.red.ink);
  check('AI 与我方同墨上限', sim.sides.blue.maxInk === sim.sides.red.maxInk);
  check('AI 与我方同手牌张数', sim.sides.blue.hand.length === sim.sides.red.hand.length);
  check('AI 与我方同卡池（牌库+手牌总量一致）',
    sim.sides.blue.hand.length + sim.sides.blue.deck.length === sim.sides.red.hand.length + sim.sides.red.deck.length);
  sim.nodes[0].owner = 'blue';
  sim.nodes[1].owner = 'red';
  sim.recomputeBuffs();
  check('AI 不额外获得经济加成（同据点类型同回墨）',
    Math.abs(sim.sides.blue.inkRate - sim.sides.red.inkRate) < 1e-6,
    { blue: sim.sides.blue.inkRate, red: sim.sides.red.inkRate });
  check('AI 城门血量与我方一致', sim.sides.blue.coreMax === sim.sides.red.coreMax);
})();

(function () {
  var sim = makeBattle({ ai: true, blueAi: 6, level: 7 });
  sim.ai.skill = 6;
  step(sim, 40);
  var b = sim.sides.blue, r = sim.sides.red;
  check('AI 没有免费出兵（花费 ≤ 收入 + 初始墨）',
    r.spent <= r.income + Config.RULE.startInk + 0.01, { spent: r.spent, income: r.income });
  check('双方收入口径一致（同时间、同占点）',
    Math.abs(b.income - r.income) < Math.max(4, b.income * 0.15), { blue: b.income, red: r.income });
  check('AI 出牌张数受同一套墨量约束', r.spent >= 6, r.spent);
})();

/* ---------------- 确定性 ---------------- */

group('确定性');
(function () {
  function run(seed) {
    var sim = makeBattle({ seed: seed, ai: true, level: 6 });
    sim.ai.skill = 5;
    step(sim, 40);
    return {
      t: sim.t.toFixed(3),
      blueHp: sim.sides.blue.coreHp.toFixed(2),
      redHp: sim.sides.red.coreHp.toFixed(2),
      units: sim.units.length,
      nodes: sim.nodes.map(function (n) { return n.owner; }).join(',')
    };
  }
  var a = run('same-seed');
  var b = run('same-seed');
  var c = run('other-seed');
  check('同 seed 战斗结果完全一致', JSON.stringify(a) === JSON.stringify(b), { a: a, b: b });
  check('不同 seed 产生不同战局', JSON.stringify(a) !== JSON.stringify(c));
})();

/* ---------------- AI 难度曲线 ---------------- */

group('AI 难度曲线（同等权限，只强在决策）');
(function () {
  var skills = Config.LEVELS.map(function (l) { return l.aiSkill; });
  var monotone = true;
  for (var i = 1; i < skills.length; i++) if (skills[i] < skills[i - 1]) monotone = false;
  check('10 关 AI 强度不下降', monotone, skills);
  var hpMono = true, durMono = true;
  for (var k = 3; k < Config.LEVELS.length; k++) {
    if (Config.LEVELS[k].coreHp < Config.LEVELS[k - 1].coreHp) hpMono = false;
    if (Config.LEVELS[k].duration < Config.LEVELS[k - 1].duration) durMono = false;
  }
  check('中后期关卡城门更厚', hpMono);
  check('中后期关卡时长不缩短', durMono);
  check('只有新手三关有开场宽限', Config.LEVELS.filter(function (l) { return l.aiPassive; }).length === 3);
})();

(function () {
  // 蓝方高 skill vs 红方低 skill，多 seed 统计
  var wins = 0, games = 6;
  for (var s = 1; s <= games; s++) {
    var sim = makeBattle({ level: 9, seed: 'curve-' + s, ai: true, blueAi: 9 });
    sim.ai.skill = 2;
    var guard = 0;
    while (sim.status === 'running' && guard < 60 * 200) { sim.update(1 / 60); guard++; }
    if (sim.status === 'win') wins++;
  }
  check('高决策 AI 对低决策 AI 胜率 > 50%（' + wins + '/' + games + '）', wins > games / 2, wins);
})();

/* ---------------- 边界 ---------------- */

group('边界与健壮性');
(function () {
  var sim = makeBattle();
  sim.sides.blue.ink = 10;
  var res = sim.deployHand('blue', 0, 0.5, 0.999);
  check('落点会被夹在战场内', res.ok && res.y <= Config.WORLD.h * 0.95 + 1e-6, res);
})();

(function () {
  var sim = makeBattle();
  sim.status = 'win';
  var ink = sim.sides.blue.ink;
  var ok = sim.deployHand('blue', 0, 0.5, 0.5);
  check('战斗结束后禁止出牌', !ok.ok && sim.sides.blue.ink === ink);
})();

(function () {
  var sim = makeBattle();
  sim.sides.blue.ink = 10;
  var used = 0;
  for (var i = 0; i < 12; i++) {
    sim.sides.blue.deployCd = 0;
    if (sim.deployHand('blue', 0, 0.5, 0.6).ok) used++;
  }
  var total = sim.sides.blue.hand.length + sim.sides.blue.deck.length;
  check('连续出牌不会丢牌（手牌+牌库恒为 8）', total === 8, total);
  check('连续出牌次数合理', used >= 1 && used <= 12, used);
})();

(function () {
  var rng = Rng.create('seed-fixed');
  var a = [rng.next(), rng.next(), rng.next()];
  var rng2 = Rng.create('seed-fixed');
  var b = [rng2.next(), rng2.next(), rng2.next()];
  check('随机数可复现', JSON.stringify(a) === JSON.stringify(b));
  var shuffled = Rng.create(7).shuffle([1, 2, 3, 4, 5]);
  check('洗牌不增删元素', shuffled.length === 5 && shuffled.slice().sort().join(',') === '1,2,3,4,5');
})();

console.log('\n────────────────────────');
console.log('通过 ' + passed + ' 项，失败 ' + failed + ' 项');
if (failed > 0) process.exit(1);

/**
 * 核心规则 headless 测试（无浏览器、无抖音运行时）。
 * 覆盖：主动购买/放置/出售、准备阶段、三种棋盘布局、巡逻、合成充能、
 * 第一关引导门控、mock 广告、mock 月卡、波次预览、平衡与音频。
 * 用法：node test/run-tests.js
 */
'use strict';

var path = require('path');
var Config = require(path.join(__dirname, '../src/core/config.js'));
var Rng = require(path.join(__dirname, '../src/core/rng.js'));
var Board = require(path.join(__dirname, '../src/core/board.js'));
var Sigils = require(path.join(__dirname, '../src/core/sigils.js'));
var Battle = require(path.join(__dirname, '../src/core/battle.js'));
var Tutorial = require(path.join(__dirname, '../src/core/tutorial.js'));
var Monetize = require(path.join(__dirname, '../src/core/monetize.js'));
var Talents = require(path.join(__dirname, '../src/core/talents.js'));
var Layout = require(path.join(__dirname, '../src/render/layout.js'));

var passed = 0;
var failed = 0;
var cases = [];

function test(name, fn) {
  cases.push({ name: name, fn: fn });
}

function assert(condition, message) {
  if (!condition) throw new Error(message || 'assertion failed');
}

function assertEqual(actual, expected, message) {
  if (actual !== expected) {
    throw new Error((message || 'not equal') + ' | actual=' + actual + ' expected=' + expected);
  }
}

function assertClose(actual, expected, tolerance, message) {
  if (Math.abs(actual - expected) > tolerance) {
    throw new Error((message || 'not close') + ' | actual=' + actual + ' expected=' + expected);
  }
}

/**
 * 推进模拟：参数是「模拟秒」。一个逻辑步（1/60）需要 1/60/TIME_SCALE 真实秒，
 * 这样放慢系数不会影响「几秒后该发生什么」的断言。
 */
var SIM_DT = (1 / 60) / Config.TIME_SCALE;

function advance(battle, seconds, onTick) {
  var steps = Math.round(seconds * 60);
  for (var i = 0; i < steps; i++) {
    if (onTick && i % 6 === 0) onTick(battle, i / 60);
    battle.update(SIM_DT);
    if (battle.isTerminal()) break;
  }
}

/** 推进真实时间：准备倒计时 / 波间间隔用真实秒 */
function advanceReal(battle, seconds, onTick) {
  var steps = Math.round(seconds * 60);
  for (var i = 0; i < steps; i++) {
    if (onTick && i % 6 === 0) onTick(battle, i / 60);
    battle.update(1 / 60);
    if (battle.isTerminal()) break;
  }
}

function emptyCell(battle, from) {
  var cells = battle.layout.placeable;
  for (var i = from || 0; i < cells.length; i++) {
    if (battle.board.isEmpty(cells[i])) return cells[i];
  }
  return -1;
}

/** 清空棋盘后只放一枚指定符印，方便做充能断言 */
function soloSigil(type, levelIndex) {
  var battle = new Battle({ seed: 3, levelIndex: levelIndex || 0, loadout: [type] });
  battle.board.reset();
  battle.baseHp = 50;
  var cell = battle.layout.placeable[0];
  var item = battle.board.createItem(type, 1);
  battle.board.place(cell, item);
  battle.projectiles.length = 0;
  battle.fires = 0;
  return { battle: battle, item: item, cell: cell };
}

function target(battle, x, y) {
  var e = battle.spawnEnemy('mite');
  e.x = x === undefined ? 0.2 : x;
  e.y = y === undefined ? -1.1 : y;
  e.hp = 999999;
  e.maxHp = 999999;
  return e;
}

/* ------------------------------ 配置 / 布局 ------------------------------ */

test('配置：守夜符池数据驱动（6 种，价格与充能需求有区分）', function () {
  assert(Config.SIGIL_ORDER.length >= 6, '至少 6 种守夜符，实际=' + Config.SIGIL_ORDER.length);
  var needs = {};
  var prices = {};
  Config.SIGIL_ORDER.forEach(function (type) {
    var def = Config.SIGILS[type];
    assert(def, type + ' 有定义');
    assert(def.need >= 2, type + ' 有充能需求');
    assert(def.price > 0, type + ' 有商店价格');
    assert(def.name && def.kind && def.tag, type + ' 名称/类型/标签齐全');
    assert(def.effect && def.chargeTip, type + ' 有效果与充能说明');
    needs[def.need] = true;
    prices[def.price] = true;
    var l1 = Config.sigilStats(type, 1);
    var l2 = Config.sigilStats(type, 2);
    var power1 = l1.kind === 'heal' ? l1.heal : (l1.damage || l1.buffScale || 1);
    var power2 = l2.kind === 'heal' ? l2.heal : (l2.damage || l2.buffScale || 1);
    assert(power2 > power1, type + ' 升级后强度提升');
    assert(def.chargeTip.indexOf(String(def.need)) >= 0,
      type + ' 的引导文案与充能需求一致');
  });
  assert(Object.keys(needs).length >= 3, '充能需求至少 3 种不同数值');
  assert(Object.keys(prices).length >= 3, '商店价格有区分');
  assertEqual(Config.priceOf('spear'), Config.SIGILS.spear.price, 'priceOf 一致');
});

test('布局：至少 3 种数据驱动棋盘（全 3×3 / 十字 / 林障带障碍）', function () {
  var ids = {};
  var shapes = {};
  Config.LAYOUTS.forEach(function (layout) {
    ids[layout.id] = true;
    shapes[layout.shape] = true;
    var lay = Config.layoutOf(layout.id);
    assertEqual(lay.cells.length, layout.cols * layout.rows, layout.id + ' 格数 = 行列乘积');
    assert(lay.placeable.length > 0, layout.id + ' 有可放置格');
    assert(lay.placeable.indexOf(lay.campfire) < 0, layout.id + ' 篝火不可放置');
    layout.blocked.forEach(function (cell) {
      assert(lay.passable.indexOf(cell) < 0, layout.id + ' 障碍不可通行: ' + cell);
    });
    assert(lay.leakRadius > 1, layout.id + ' 有结界半径');
    assert(lay.reachScale >= 1, layout.id + ' 有射程缩放');
  });
  assert(Object.keys(ids).length >= 3, '至少 3 套布局');
  assert(Object.keys(shapes).length >= 3, '至少 3 种形状');
  var full = Config.layoutOf('full3');
  assertEqual(full.placeable.length, 8, '全 3×3 有 8 个可放置格');
  var cross = Config.layoutOf('cross');
  assertEqual(cross.placeable.length, 4, '十字阵有 4 个可放置格');
  var hedge = Config.layoutOf('hedge');
  assertEqual(hedge.placeable.length, 6, '林障 3×3 有 6 个可放置格');
  assert(hedge.cols === 3 && hedge.rows === 3, '林障是 3×3（原来的 4×3 格子只有 38px）');
  var gap = Config.layoutOf('gap');
  assertEqual(gap.placeable.length, 6, '缺口 3×3 有 6 个可放置格');
  assertEqual(Config.validatePatrol(gap).length, 0, '缺口棋盘巡逻合法');
});

test('布局：巡逻路线连续、不穿障碍、覆盖全部合法格、首尾闭合', function () {
  Config.LAYOUTS.forEach(function (layout) {
    var lay = Config.layoutOf(layout.id);
    var issues = Config.validatePatrol(lay);
    assertEqual(issues.length, 0, layout.id + ' 巡逻合法: ' + issues.join(' / '));
    var covered = {};
    lay.patrol.forEach(function (index) { covered[index] = true; });
    lay.placeable.forEach(function (index) {
      assert(covered[index], layout.id + ' 巡逻覆盖格 ' + index);
    });
  });
});

test('英雄：只走棋盘格，任何布局/任何时刻都不会踏入篝火格', function () {
  Config.LEVELS.forEach(function (level, li) {
    var battle = new Battle({ seed: 500 + li, levelIndex: li });
    var lay = battle.layout;
    assertEqual(lay.patrol.indexOf(lay.campfire), -1, level.name + ' 巡逻不含篝火格');
    var fire = Config.worldOf(lay.campfire, lay);
    var minDist = Infinity;
    for (var i = 0; i < 60 * 90; i++) {
      battle.hero.update(1 / 60, { enemies: [], board: battle.board });
      var d = Math.hypot(battle.hero.x - fire.x, battle.hero.y - fire.y);
      if (d < minDist) minDist = d;
      assert(battle.hero.index !== lay.campfire, level.name + ' 英雄踏入了篝火格');
    }
    assert(minDist > 0.55, level.name + ' 与篝火保持安全距离: ' + minDist.toFixed(3));
  });

  // 防御：即便巡逻数据里残留篝火格（旧配置/手写数据），英雄也会跳过它
  var base = Config.layoutOf('cross');
  var polluted = {
    id: 'polluted', name: '污染', cols: base.cols, rows: base.rows, size: base.size,
    campfire: base.campfire, blocked: base.blocked, blockedMap: base.blockedMap,
    placeable: base.placeable, passable: base.passable, cells: base.cells,
    patrol: [1, 4, 5, 4, 7, 4, 3, 4], origin: base.origin,
    leakRadius: base.leakRadius, reachScale: base.reachScale
  };
  var Hero = require(path.join(__dirname, '../src/core/hero.js'));
  var hero = new Hero(polluted);
  var minD = Infinity;
  for (var j = 0; j < 60 * 30; j++) {
    hero.update(1 / 60, { enemies: [], board: null });
    assert(hero.index !== polluted.campfire, '残留篝火格也会被跳过');
    minD = Math.min(minD, Math.hypot(hero.x, hero.y));
  }
  assert(minD > 0.55, '残留数据下也不会靠近篝火: ' + minD.toFixed(3));
});

test('布局：世界坐标以篝火为原点，任何布局都能换算', function () {
  Config.LAYOUTS.forEach(function (layout) {
    var lay = Config.layoutOf(layout.id);
    var center = Config.worldOf(lay.campfire, lay);
    assertEqual(center.x, 0, layout.id + ' 篝火 x=0');
    assertEqual(center.y, 0, layout.id + ' 篝火 y=0');
    lay.placeable.forEach(function (index) {
      var p = Config.worldOf(index, lay);
      assert(typeof p.x === 'number' && typeof p.y === 'number', '坐标有效');
      assert(Math.abs(p.x % 1) < 1e-9 && Math.abs(p.y % 1) < 1e-9, '格心在整数坐标');
    });
  });
});

test('布局：所有布局的格子 ≥44px，四面出怪环完整落在安全区内', function () {
  Config.LAYOUTS.forEach(function (layout) {
    Layout.setLayout(layout.id);
    var board = Layout.board;
    assert(board.cell >= 44, layout.id + ' 格子可读（≥44px），实际=' + board.cell);
    var square = Layout.spawnSquare();
    assert(square.y >= Layout.safe.top - 1,
      layout.id + ' 出怪环不压 HUD，上沿=' + square.y.toFixed(1));
    assert(square.y + square.h <= Layout.safe.bottom,
      layout.id + ' 出怪环不压底部按钮，下沿=' + (square.y + square.h).toFixed(1));
    assert(square.x >= 0 && square.x + square.w <= Config.WIDTH,
      layout.id + ' 出怪环不越出屏幕');
  });
  Layout.setLayout('full3');
});

test('交互：战场补给与撤销按钮的点击热区 ≥36px 且不压波次预览', function () {
  Config.SUPPLY_ORDER.forEach(function (id) {
    var rect = Layout.supply[id];
    assert(rect, id + ' 有布局');
    assert(rect.h >= 36 && rect.w >= 96, id + ' 热区足够大: ' + rect.w + '×' + rect.h);
    assert(rect.y + rect.h <= Layout.preview.y - 12, id + ' 不压波次预览');
  });
  var undo = Layout.shop.undo;
  assert(undo.h >= 30 && undo.w >= 120, '撤销按钮热区足够大');
  assert(undo.y > Layout.shop.card.y + Layout.shop.card.h, '撤销按钮在卡片下方');
  assert(undo.y + undo.h <= Layout.shop.start.y, '撤销按钮不压「立即开战」');
  var toggle = Layout.shop.toggle;
  assert(toggle && toggle.h >= 36 && toggle.w >= 80, '战斗中的商店开关热区足够大');
  assert(toggle.x + toggle.w <= Layout.supply.repair.x - 4, '商店开关不压修补按钮');
  assert(toggle.y + toggle.h <= Layout.preview.y - 12, '商店开关不压波次预览');
});

test('关卡：10 关、五种布局轮换、符印池逐步解锁', function () {
  assert(Config.LEVELS.length >= 12, '至少 12 关');
  var layouts = {};
  var lastPoolSize = 0;
  Config.LEVELS.forEach(function (level, index) {
    assert(level.waves.length >= 3, '第 ' + (index + 1) + ' 关至少 3 波');
    assert(level.pool.length >= 1, '有符印池');
    assert(level.typeLimit >= 1 && level.countLimit >= level.typeLimit, '种类/数量上限合法');
    assert(level.startCoins > 0 && level.hpScale > 0, '有初始金币与血量系数');
    assert(level.layout, level.name + ' 指定布局');
    layouts[level.layout] = true;
    var lay = Config.layoutOf(level);
    assert(lay.placeable.length >= Math.min(level.countLimit, lay.placeable.length),
      level.name + ' 可放置格够用');
    assert(level.countLimit <= lay.placeable.length,
      level.name + ' 数量上限不超过可放置格: ' + level.countLimit + ' vs ' + lay.placeable.length);
    level.pool.forEach(function (type) {
      assert(Config.SIGILS[type], '池内符印合法: ' + type);
    });
    assert(level.pool.length >= lastPoolSize, '符印池只增不减');
    lastPoolSize = level.pool.length;
  });
  assert(Object.keys(layouts).length >= 7, '关卡里出现 7 种布局');
  // 后期关卡不能只是换皮：种类上限、抗性/优惠、敌人构成都要有差异
  var late = Config.LEVELS.slice(6);
  var lateLayouts = {};
  var lateRules = {};
  late.forEach(function (level) {
    lateLayouts[level.layout] = true;
    lateRules[level.rule.id] = true;
    assert(level.waves.length >= 5, level.name + ' 后期关至少 5 波');
    assert(level.rule.resist || level.rule.altar, level.name + ' 带抗性或祭坛');
  });
  assert(Object.keys(lateLayouts).length >= 4, 'L7–L10 用到 4 种不同棋盘');
  assert(Object.keys(lateRules).length >= 4, 'L7–L10 四种不同关卡规则');
  assertEqual(Config.LEVELS[0].pool.length, 1, '第一关只有 1 种符印');
  assertEqual(Config.LEVELS[0].typeLimit, 1, '第一关种类上限 1');
});

test('关卡机制：每关都有可识别的规则与说明', function () {
  var ids = {};
  Config.LEVELS.forEach(function (level, index) {
    assert(level.rule && level.rule.id, '第 ' + (index + 1) + ' 关有 rule.id');
    assert(level.rule.name && level.rule.name.length >= 2, level.name + ' 有机制名');
    assert(level.rule.tip && level.rule.tip.length >= 6, level.name + ' 有机制说明');
    ids[level.rule.id] = true;
  });
  assert(Object.keys(ids).length >= Config.LEVELS.length - 1, '机制基本不重复');
});

test('关卡机制 · 双线夜袭：L2 只从左右两侧出怪', function () {
  var level = Config.LEVELS[1];
  assertEqual(level.rule.id, 'dual-lane', 'L2 是双线夜袭');
  var battle = new Battle({ seed: 21, levelIndex: 1 });
  var sides = {};
  for (var i = 0; i < 20; i++) {
    var e = battle.spawnEnemy('mite');
    battle.enemies.pop();
    sides[e.spawnSide] = (sides[e.spawnSide] || 0) + 1;
  }
  assertEqual(Object.keys(sides).sort().join(','), 'left,right', '只有左右两侧');
  assertEqual(sides.top, undefined, '上侧不出怪');
  assertEqual(sides.bottom, undefined, '下侧不出怪');

  // 其他关仍然是四面出怪
  var l6 = new Battle({ seed: 21, levelIndex: 5 });
  var all = {};
  for (var j = 0; j < 12; j++) {
    var e2 = l6.spawnEnemy('mite');
    l6.enemies.pop();
    all[e2.spawnSide] = true;
  }
  assertEqual(Object.keys(all).length, 4, 'L6 仍是四面出怪');
});

test('关卡机制 · 空投增援：L3 每 2 波空投一枚符印（放不下则跳过）', function () {
  var battle = new Battle({ seed: 22, levelIndex: 2 });
  var before = battle.board.items().length;
  battle.startWave();
  assertEqual(battle.board.items().length, before, '第 1 波不空投');
  battle.finishWaveForTest = true;
  // 直接推进到第 2 波
  battle.wave = 2;
  battle.state = 'intermission';
  battle.spawnQueue = [];
  battle.enemies = [];
  battle.beginWave(true);
  var after = battle.board.items().length;
  assertEqual(after, before + 1, '第 2 波空投 1 枚');
  assertEqual(battle.reinforceCount, 1, '记录空投次数');
  var events = battle.drainEvents();
  assert(events.some(function (e) { return e.t === 'reinforce'; }), '发出 reinforce 事件');

  // 棋盘放满时不再空投
  var full = new Battle({ seed: 23, levelIndex: 2 });
  full.board.items().forEach(function (it) { full.board.remove(it.index); });
  var cells = full.layout.placeable;
  for (var i = 0; i < Math.min(cells.length, full.level.countLimit); i++) {
    full.board.place(cells[i], full.board.createItem('spear', 1));
  }
  full.wave = 2;
  full.state = 'intermission';
  full.beginWave(true);
  assertEqual(full.reinforceCount, 0, '满棋盘时空投跳过');
});

test('关卡机制 · 夜袭冲锋：被点名一侧的怪更快更疼，另一侧正常', function () {
  var battle = new Battle({ seed: 28, levelIndex: 1 });
  battle.chargeSide = 'left';
  var charged = battle.spawnEnemy('mite', 3);
  var normal = battle.spawnEnemy('mite', 1);
  assert(charged.charged, '左侧怪带冲锋标记');
  assert(charged.speed > normal.speed, '冲锋侧移速更高: ' + charged.speed + ' > ' + normal.speed);
  assert(charged.damage > normal.damage, '冲锋侧伤害更高: ' + charged.damage + ' > ' + normal.damage);
  assertEqual(normal.charged, false, '另一侧不受影响');
});

test('关卡机制 · 空投堵塞：满棋盘时压住 3 枚符印 8 秒，期间不充能', function () {
  var battle = new Battle({ seed: 29, levelIndex: 2 });
  var cells = battle.layout.placeable;
  for (var i = 0; i < Math.min(cells.length, battle.level.countLimit); i++) {
    battle.board.place(cells[i], battle.board.createItem('spear', 1));
  }
  battle.wave = 2;
  battle.state = 'intermission';
  battle.beginWave(true);
  var events = battle.drainEvents();
  assert(events.some(function (e) { return e.t === 'reinforceBlocked'; }), '发出堵塞事件');
  assertEqual(battle.reinforceCount, 0, '没有白送符印');
  var locked = battle.board.items().filter(function (it) { return it.item.lockTimer > 0; });
  assertEqual(locked.length, 3, '压住三枚符印（lockCount=3）');
  var index = locked[0].index;
  var beforeCharge = battle.board.at(index).charge;
  battle.onHeroEnter({ index: index });
  assertEqual(battle.board.at(index).charge, beforeCharge, '堵塞期间踩了也不充能');
  // 冻结巡逻，避免 8.4 秒里英雄自己踩到该格把充能打满/开火，干扰断言
  battle.hero.holdTimer = 999;
  advanceReal(battle, 8.4);
  assertEqual(battle.board.at(index).lockTimer, 0, '8 秒后解除');
  battle.hero.holdTimer = 0;
  battle.onHeroEnter({ index: index });
  assert(battle.board.at(index).charge > beforeCharge, '解除后恢复充能');
});

test('霜盾：霜纹符命中叠盾，冲撞时优先吸收（support 的独立生存线）', function () {
  var battle = new Battle({ seed: 31, levelIndex: 5 });
  var cell = battle.layout.placeable[0];
  battle.board.place(cell, battle.board.createItem('frost', 1));
  var foes = [];
  for (var i = 0; i < 3; i++) {
    var e = battle.spawnEnemy('mite', 0);
    e.x = 1.2 + i * 0.05;
    e.y = 0.4;
    foes.push(e);
  }
  battle.enemies = foes;
  battle.drainEvents();
  for (var c = 0; c < 3; c++) battle.onHeroEnter({ index: cell });
  var events = battle.drainEvents();
  var fire = events.filter(function (ev) { return ev.t === 'sigilFire'; })[0];
  assert(fire && fire.ward > 0, '霜纹开火叠盾: ' + (fire && fire.ward));
  assertEqual(fire.ward, 3 * (Config.WARD.perHit), '每命中 1 个敌人 +' + Config.WARD.perHit);
  assert(battle.ward <= Config.WARD.cap, '盾不超过上限');

  // 冲撞先扣盾
  var guard = battle.enemies[0];
  guard.x = 1.75;
  guard.y = 0;
  guard.state = 'attack';
  guard.atkTimer = 0;
  guard.frozen = 4;      // 冻住，避免冰爆干扰（L6 没有冰爆规则）
  var hpBefore = battle.baseHp;
  var wardBefore = battle.ward;
  battle.updateEnemies(0.02);
  assert(battle.ward < wardBefore, '盾被消耗');
  var absorbed = wardBefore - battle.ward;
  assertEqual(hpBefore - battle.baseHp, Math.max(0, guard.damage - absorbed),
    '耐久只扣「冲撞伤害 − 吸收」');
  assertEqual(battle.getSummary().wardAbsorbed, absorbed, '吸收量记入结算');
});

test('冰爆：L4 没被冻住的怪冲撞额外掉耐久', function () {
  function hit(frozen) {
    var battle = new Battle({ seed: 32, levelIndex: 3 });
    var e = battle.spawnEnemy('mite', 0);
    e.x = 1.75;
    e.y = 0;
    e.state = 'attack';
    e.atkTimer = 0;
    e.frozen = frozen;
    battle.enemies = [e];
    var before = battle.baseHp;
    battle.updateEnemies(0.02);
    return { drop: before - battle.baseHp, base: e.damage };
  }
  var rushing = hit(0);
  var chilled = hit(4);
  assertEqual(rushing.drop, rushing.base + Config.LEVELS[3].rule.chillBurst, '未冻住：冲撞 + 冰爆');
  assertEqual(chilled.drop, chilled.base, '冻住：没有冰爆');
});

test('空投堵塞：满棋盘时优先砸最高阶符印（合成后不留格代价最大）', function () {
  var battle = new Battle({ seed: 33, levelIndex: 2 });
  var cells = battle.layout.placeable;
  var strong = battle.board.createItem('spear', 2);
  battle.board.place(cells[0], strong);
  for (var i = 1; i < Math.min(cells.length, battle.level.countLimit); i++) {
    battle.board.place(cells[i], battle.board.createItem('spear', 1));
  }
  battle.wave = 2;
  battle.state = 'intermission';
  battle.beginWave(true);
  assert(strong.lockTimer > 0, '最高阶符印被压住');
});

test('箱压火头：堵塞期间篝火耐久上限下降，解除后上限恢复但血不回来', function () {
  var battle = new Battle({ seed: 34, levelIndex: 2 });
  var cells = battle.layout.placeable;
  for (var i = 0; i < Math.min(cells.length, battle.level.countLimit); i++) {
    battle.board.place(cells[i], battle.board.createItem('spear', 1));
  }
  battle.baseHp = battle.maxHp;
  battle.wave = 2;
  battle.state = 'intermission';
  battle.beginWave(true);
  battle.update(1 / 60);
  var cap = battle.maxHp - 3 * Config.LEVELS[2].rule.lockCap;
  assertEqual(battle.hpCap(), cap, '三枚被压 → 上限 -36');
  assertEqual(battle.baseHp, cap, '当前耐久被压到上限');
  assert(battle.drainEvents().some(function (e) { return e.t === 'crateSqueeze'; }), '发出箱压事件');
  // 治疗不能越过上限：直接走充能开火路径
  var herb = battle.board.createItem('herb', 3);
  battle.board.slots[0] = herb;
  battle.baseHp = cap - 10;
  var before = battle.baseHp;
  battle.fireSigil(0, herb, Config.sigilStats('herb', 3));
  assert(battle.baseHp > before, '治疗仍然生效');
  assert(battle.baseHp <= cap, '但填不过被压低的上限: ' + battle.baseHp + ' <= ' + cap);
  var healedHp = battle.baseHp;
  advanceReal(battle, 8.4);
  assertEqual(battle.hpCap(), battle.maxHp, '解除后上限恢复');
  assert(battle.baseHp <= healedHp, '解除后耐久不会自动补回上限');
});

test('霜封长夜：冻结时长累计冻裂护甲，护甲未碎时长夜持续侵蚀篝火', function () {
  var battle = new Battle({ seed: 35, levelIndex: 5 });
  battle.wave = 6;
  battle.state = 'fighting';
  var boss = battle.spawnEnemy('treant');
  boss.hp = 5000;
  boss.maxHp = 5000;
  var armor = Config.LEVELS[5].rule.armor;
  assertEqual(boss.armorLayers, 3, '首领取三层长夜冰甲');
  // 纯物理命中不推进碎甲进度（先测，此时还没冻住）
  for (var j = 0; j < 20; j++) battle.hitEnemy(boss, 10, 'spear');
  assertEqual(boss.armorMelt, 0, '纯物理打不出碎甲进度');
  // 冰甲隔绝寒意：单次冻结被压到 chillCap
  boss.frozen = 99;
  battle.step(1 / 60);
  assert(boss.frozen <= armor.chillCap + 0.001,
    '单次冻结被冰甲压到 ' + armor.chillCap + ' 秒: ' + boss.frozen.toFixed(2));
  // 持续冻结累计满 melt 秒 → 冻裂一层
  var steps = Math.ceil(armor.melt * 60) + 6;
  for (var i = 0; i < steps; i++) {
    boss.frozen = 99;     // 模拟霜纹持续覆盖（每帧被 chillCap 削到上限）
    battle.step(1 / 60);
  }
  assertEqual(boss.armorLayers, 2, '累计冻结 ' + armor.melt + ' 秒冻裂一层');
  // 解冻：进度保留（decay = 0），不会凭空继续碎甲
  for (var k = 0; k < 120; k++) battle.step(1 / 60);
  assertEqual(boss.armorLayers, 2, '解冻后不会自己继续碎甲');
  // 护甲还在：长夜侵蚀会掉耐久，且霜盾挡不住
  battle.ward = Config.WARD.cap;
  var hpBefore = battle.baseHp;
  for (var m = 0; m < 300; m++) battle.step(1 / 60);
  assert(battle.nightDrain > 0, '长夜侵蚀累计伤害: ' + battle.nightDrain);
  assert(battle.baseHp < hpBefore, '篝火耐久被侵蚀');
  assertEqual(battle.ward, Config.WARD.cap, '长夜侵蚀不吃霜盾');
  // 护甲全碎：长夜停止侵蚀
  boss.hp = 5000;
  boss.armorLayers = 0;
  var drainBefore = battle.nightDrain;
  for (var n = 0; n < 300; n++) battle.step(1 / 60);
  assertEqual(battle.nightDrain, drainBefore, '护甲全碎后长夜不再侵蚀');
});

test('霜封长夜：甲在时月光草与修补都回不了血', function () {
  var battle = new Battle({ seed: 36, levelIndex: 5 });
  battle.wave = 6;
  battle.state = 'fighting';
  var boss = battle.spawnEnemy('treant');
  boss.hp = 5000;
  battle.baseHp = 50;
  assert(battle.healSealed(), '甲在 → 治疗被封');
  var cell = battle.layout.placeable[0];
  battle.board.place(cell, battle.board.createItem('herb', 1));
  battle.drainEvents();
  for (var i = 0; i < Config.SIGILS.herb.need; i++) battle.onHeroEnter({ index: cell });
  var fire = battle.drainEvents().filter(function (e) { return e.t === 'sigilFire'; })[0];
  assert(fire && fire.kind === 'heal' && fire.sealed, '月光草被冰甲封住');
  assertEqual(battle.baseHp, 50, '没有回血');
  assertEqual(battle.supplyState('repair').reason, 'sealed', '紧急修补同样被封');
  // 甲碎光 → 治疗恢复
  boss.armorLayers = 0;
  assert(!battle.healSealed(), '甲碎后治疗解封');
});

test('关卡机制 · 兽潮分裂：石背獾倒下裂成两只苔团', function () {
  var battle = new Battle({ seed: 30, levelIndex: 4 });
  var brute = battle.spawnEnemy('brute', 0);
  brute.hp = 10;
  var before = battle.enemies.length;
  battle.hitEnemy(brute, 999, 'spear');
  var mites = battle.enemies.filter(function (e) { return e.type === 'mite'; });
  assertEqual(mites.length, 3, '裂成三只苔团');
  assert(battle.enemies.length > before, '场上敌人变多');
  var base = Config.enemyStats('mite', battle.wave, Config.LEVELS[4].hpScale).hp;
  assert(mites[0].maxHp < base, '分裂出的苔团血量更低: ' + mites[0].maxHp + ' < ' + base);
  var events = battle.drainEvents();
  assert(events.some(function (e) { return e.t === 'split'; }), '发出 split 事件');
});

test('关卡机制 · 寒霜易感：L4 没被冻住的怪跑得更快，冻住后恢复正常', function () {
  function march(levelIndex, frozen) {
    var battle = new Battle({ seed: 24, levelIndex: levelIndex });
    var enemy = battle.spawnEnemy('mite', 0);
    enemy.x = 3.2;
    enemy.y = 0;
    enemy.frozen = frozen;
    battle.enemies = [enemy];
    battle.frostTimer = frozen > 0 ? frozen : 0;
    battle.frostFactor = frozen > 0 ? 0.35 : 1;
    battle.updateEnemies(1);
    return 3.2 - enemy.x;
  }
  var l4Rush = march(3, 0);
  var l4Chilled = march(3, 3);
  var l1 = march(0, 0);
  assert(l4Rush > l1 * 1.4,
    'L4 未被冻住时明显更快: L4=' + l4Rush.toFixed(2) + ' L1=' + l1.toFixed(2));
  assert(l4Chilled < l4Rush * 0.6,
    '被霜纹命中后恢复正常（甚至更慢）: 冻结=' + l4Chilled.toFixed(2) + ' 未冻=' + l4Rush.toFixed(2));
});

test('关卡机制 · 兽潮结茧：蚀根虫活够时间羽化成石背獾，冻住则暂停', function () {
  var rule = Config.LEVELS[4].rule.evolve;
  var battle = new Battle({ seed: 37, levelIndex: 4 });
  battle.state = 'fighting';
  var grub = battle.spawnEnemy('grub');
  assertEqual(grub.evolveInto, 'brute', '蚀根虫会结茧羽化');
  // 冻住时结茧暂停（v2.13 起 evolveAfter 与怪物节奏同步放宽，取实际值）
  grub.frozen = 99;
  for (var i = 0; i < Math.ceil(grub.evolveAfter * 60); i++) {
    grub.frozen = 99;
    battle.updateEnemies(1 / 60);
  }
  assertEqual(grub.type, 'grub', '冻住时不会羽化');
  // 解冻后继续，到点变成精英石背獾
  grub.frozen = 0;
  var events = [];
  for (var k = 0; k < Math.ceil(grub.evolveAfter * 60) + 30; k++) {
    battle.updateEnemies(1 / 60);
    events = events.concat(battle.drainEvents());
  }
  assertEqual(grub.type, 'brute', '活着够久羽化成石背獾');
  assertEqual(grub.tier, 'elite', '羽化后是精英');
  var bruteHp = Config.enemyStats('brute', battle.wave, Config.LEVELS[4].hpScale).hp;
  assertEqual(grub.maxHp, Math.round(bruteHp * rule.hpScale), '按 hpScale 换成石背獾血量');
  assert(events.some(function (e) { return e.t === 'evolve'; }), '发出 evolve 事件');
  assertEqual(battle.getSummary().evolves, 1, '结算记录羽化次数');
});

test('关卡机制 · 兽潮·黎明：蚀根虫根须穿盾，天亮前没清完直接判负', function () {
  var battle = new Battle({ seed: 38, levelIndex: 4 });
  battle.state = 'fighting';
  battle.ward = Config.WARD.cap;
  var grub = battle.spawnEnemy('grub');
  grub.x = battle.layout.leakRadius;
  grub.y = 0;
  grub.state = 'attack';
  grub.atkTimer = 0;
  battle.enemies = [grub];
  var hpBefore = battle.baseHp;
  var wardBefore = battle.ward;
  battle.updateEnemies(0.02);
  assertEqual(battle.ward, wardBefore, '根须穿盾：霜盾不被消耗');
  assertEqual(hpBefore - battle.baseHp, grub.damage, '耐久照常被啃');

  // 黎明限时：到点直接失败，reason = dawn（v2.13 起限时随怪物节奏同步放宽）
  var limit = Config.LEVELS[4].rule.timeLimit * Config.PACE_TIME;
  var late = new Battle({ seed: 39, levelIndex: 4 });
  late.state = 'fighting';
  late.spawnEnemy('mite');
  late.dawnStarted = true;
  late.dawnBase = 0;
  late.elapsed = limit - 0.05;
  late.update(0.2);
  late.update(0.2);
  assertEqual(late.state, 'defeat', '天亮未清完 → 失败');
  assertEqual(late.defeatReason, 'dawn', '失败原因是天亮');
  assert(late.getSummary().defeatReason === 'dawn', '结算带上失败原因');
});

test('关卡机制 · 兽潮：L5 篝火上限 70，敌人更多更薄', function () {
  var battle = new Battle({ seed: 25, levelIndex: 4 });
  assertEqual(battle.maxHp, 70, 'L5 篝火上限 70');
  assertEqual(battle.baseHp, 70, '开局就是 70');
  var size = Config.waveSize(4, 1);
  assert(size >= 12, 'L5 第 1 波数量更多: ' + size);
  var hp = Config.enemyStats('mite', 1, Config.LEVELS[4].hpScale).hp;
  var hpL4 = Config.enemyStats('mite', 1, Config.LEVELS[3].hpScale).hp;
  assert(hp < hpL4, '兽潮的怪血量更低: ' + hp + ' < ' + hpL4);
});

test('关卡机制 · 长夜强攻：L6 首领冲撞更狠', function () {
  var battle = new Battle({ seed: 26, levelIndex: 5 });
  assertEqual(battle.level.rule.id, 'long-night', 'L6 是长夜');
  var boss = battle.spawnEnemy('treant');
  var base = Config.ENEMIES.treant.damage;
  assert(boss.damage > base, '首领冲撞被关卡机制放大: ' + boss.damage + ' > ' + base);
  var normal = new Battle({ seed: 27, levelIndex: 0 });
  var mite = normal.spawnEnemy('mite');
  assertEqual(mite.damage, Config.ENEMIES.mite.damage, '普通怪不受影响');
});

test('关卡：难度按心流曲线（L4 峰值 → L5 缓冲 → L6 首领）', function () {
  var waveCounts = Config.LEVELS.map(function (level) { return level.waves.length; });
  assert(waveCounts[0] <= waveCounts[waveCounts.length - 1], '首关波数不多于末关');
  assert(waveCounts[waveCounts.length - 1] >= 5, '末关至少 5 波');
  var last = Config.LEVELS[Config.LEVELS.length - 1].waves.slice(-1)[0];
  assert(last.treant >= 1, '最后一波有首领');
  assert(Config.LEVELS[3].hpScale > Config.LEVELS[4].hpScale,
    'L4 血量系数高于 L5（峰值 → 缓冲）');
  assert(Config.LEVELS[5].hpScale > Config.LEVELS[4].hpScale,
    'L6 首领关强度高于缓冲关');
  assert(Config.LEVELS[4].pool.length > Config.LEVELS[3].pool.length, '缓冲关提供更多解法');
});

test('随机：同种子序列一致，不同种子不同', function () {
  var a = new Rng(12345);
  var b = new Rng(12345);
  var c = new Rng(54321);
  var seqA = [];
  var seqB = [];
  for (var i = 0; i < 20; i++) { seqA.push(a.next()); seqB.push(b.next()); }
  assertEqual(seqA.join(','), seqB.join(','), '同种子一致');
  assert(seqA[0] !== c.next(), '不同种子不同');
});

/* --------------------------------- 棋盘 --------------------------------- */

test('棋盘：默认全 3×3，中心篝火不可放置', function () {
  var board = new Board();
  assertEqual(board.slots.length, 9, '9 格');
  assert(board.isCampfire(Config.CAMPFIRE_INDEX), '中心是篝火');
  assertEqual(board.items().length, 0, '初始没有道具');
  assert(!board.isEmpty(Config.CAMPFIRE_INDEX), '篝火格不可放置');
});

test('棋盘：切换布局会重建格子，障碍格不可放置/不可交换', function () {
  var board = new Board('hedge');
  assertEqual(board.slots.length, 9, '林障 3×3 共 9 格');
  assert(board.isBlocked(0) && board.isBlocked(8), '对角两处灌木是障碍');
  assert(!board.isEmpty(0), '障碍不可放置');
  assertEqual(board.place(0, board.createItem('spear', 1)), false, '放置障碍失败');
  assertEqual(board.move(0, 1).reason, 'blocked', '障碍不可移动');
  assert(board.isEmpty(1), '林障 1 号可放置');
  board.setLayout('cross');
  assertEqual(board.slots.length, 9, '切到十字阵仍是 3×3');
  assert(board.isBlocked(0) && board.isBlocked(8), '十字阵四角是障碍');
  assert(board.isEmpty(1), '十字阵 1 号可放置');
});

test('棋盘：同种同阶合成升级，源格清空', function () {
  var board = new Board();
  board.place(0, board.createItem('spear', 1));
  board.place(1, board.createItem('spear', 1));
  assert(board.canMerge(0, 1), '可合成');
  var result = board.merge(0, 1);
  assert(result.ok, '合成成功');
  assertEqual(result.level, 2, '目标升到 2 级');
  assertEqual(board.at(0), null, '源格清空');
  assertEqual(board.at(1).level, 2, '目标保留');
  assertEqual(board.items().length, 1, '道具数减少');
});

test('棋盘：不同种类 / 不同等级 / 篝火 / 满级不可合成', function () {
  var board = new Board();
  board.place(0, board.createItem('spear', 1));
  board.place(1, board.createItem('bow', 1));
  assertEqual(board.merge(0, 1).reason, 'type', '不同种类拒绝');
  board.remove(1);
  board.place(1, board.createItem('spear', 2));
  assertEqual(board.merge(0, 1).reason, 'level', '不同等级拒绝');
  board.remove(0);
  board.place(0, board.createItem('spear', Config.MAX_LEVEL));
  board.remove(1);
  board.place(1, board.createItem('spear', Config.MAX_LEVEL));
  assertEqual(board.merge(0, 1).reason, 'max', '满级拒绝');
  board.place(2, board.createItem('spear', 1));
  assertEqual(board.merge(2, Config.CAMPFIRE_INDEX).reason, 'campfire', '篝火拒绝');
});

test('棋盘：拖到空格移动，拖到道具交换', function () {
  var board = new Board();
  var a = board.createItem('flame', 1);
  board.place(0, a);
  var moveResult = board.move(0, 8);
  assert(moveResult.ok && !moveResult.swapped, '移动成功');
  assertEqual(board.at(8), a, '道具已移动');
  var b = board.createItem('herb', 1);
  board.place(0, b);
  var swapResult = board.move(8, 0);
  assert(swapResult.ok && swapResult.swapped, '交换成功');
  assertEqual(board.at(0).type, 'flame', '0 格是火种');
  assertEqual(board.at(8).type, 'herb', '8 格是月光草');
});

/* ------------------------------ 商店 / 主动购买 ------------------------------ */

test('商店：固定价格 + 出售返还 60%（至少 1 币）', function () {
  Config.SIGIL_ORDER.forEach(function (type) {
    var price = Config.priceOf(type);
    assert(price > 0, type + ' 有价格');
    var sell1 = Config.sellValue(type, 1);
    assertEqual(sell1, Math.max(1, Math.floor(price * 0.6)), type + ' 1 阶返还 60%');
    assert(sell1 < price, type + ' 出售有折损');
    assert(Config.sellValue(type, 2) > sell1, type + ' 2 阶返还更多');
  });
  assertEqual(Config.SELL_RATIO, 0.6, '返还比例写死在配置');
});

test('购买：显式类型 + 扣费 + 放到指定空格', function () {
  var battle = new Battle({ seed: 11, levelIndex: 0, loadout: ['spear'] });
  assertEqual(battle.state, 'prep', '开局先进入准备阶段');
  assertEqual(battle.board.items().length, 0, '开局不预置符印');
  var cell = battle.layout.placeable[0];
  var before = battle.coins;
  var result = battle.buy('spear', cell);
  assert(result.ok, '购买成功');
  assertEqual(result.cost, Config.priceOf('spear'), '价格来自配置');
  assertEqual(battle.coins, before - result.cost, '扣除金币');
  assertEqual(battle.board.at(cell).type, 'spear', '放到指定格');
  assertEqual(battle.bought.spear, 1, '统计购买次数');
});

test('购买：战斗中也能买（有金币 + 空格即可），不再锁商店', function () {
  var battle = new Battle({ seed: 12, levelIndex: 1, loadout: ['spear', 'bow'] });
  battle.coins = 100;
  battle.startWave();
  assertEqual(battle.state, 'fighting', '进入战斗');
  assertEqual(battle.shopOpen(), true, '战斗中商店仍开放');
  var cell = emptyCell(battle);
  var before = battle.coins;
  var result = battle.buy('spear', cell);
  assertEqual(result.ok, true, '战斗中能买');
  assertEqual(battle.board.at(cell).type, 'spear', '买到的符印放到空格');
  assertEqual(battle.coins, before - Config.priceOf('spear'), '照常扣费');
  assertEqual(battle.liveBuys, 1, '记录战斗中购买次数');
});

test('购买：数量上限 / 种类上限 / 金币不足 / 池外类型', function () {
  var battle = new Battle({ seed: 13, levelIndex: 1, loadout: ['spear', 'bow'] });
  battle.coins = 500;
  // 准备阶段数量上限 3
  assert(battle.buy('spear', emptyCell(battle)).ok, '第 1 枚');
  assert(battle.buy('spear', emptyCell(battle)).ok, '第 2 枚');
  assert(battle.buy('bow', emptyCell(battle)).ok, '第 3 枚');
  assertEqual(battle.board.items().length, 3, '数量上限 3 已经占满');
  // 满格但场上有同种 1 阶 → 允许「买下即合成」（不新增道具，不突破数量上限）
  var bowCell = battle.board.items().filter(function (entry) {
    return entry.item.type === 'bow';
  })[0].index;
  var mergedBuy = battle.buy('bow', bowCell);
  assert(mergedBuy.ok && mergedBuy.merged, '满格时同种同阶可以买下即合成');
  assertEqual(battle.board.at(bowCell).level, 2, '合成到 2 阶');
  assertEqual(battle.board.items().length, 3, '数量没有突破上限');
  // 没有同种 1 阶、也没有空格 → 数量上限拦截
  assertEqual(battle.buy('bow', emptyCell(battle)).reason, 'limitCount', '第 4 枚被数量上限拦截');

  // 第二关 typeLimit=2 / countLimit=3：商店若提供第三种，仍会被种类上限拦住
  var battle2 = new Battle({ seed: 14, levelIndex: 1, loadout: ['spear', 'bow'] });
  battle2.shopTypes = ['spear', 'bow', 'herb'];
  battle2.coins = 500;
  assert(battle2.buy('spear', emptyCell(battle2)).ok, '放矛');
  assert(battle2.buy('bow', emptyCell(battle2)).ok, '放弓（种类 2/2）');
  assertEqual(battle2.buy('herb', emptyCell(battle2)).reason, 'limitType',
    '第 3 种被种类上限拦截');
  assertEqual(battle2.buy('spear', emptyCell(battle2)).ok, true, '同种仍可继续买');
  assertEqual(battle2.board.items().length, 3, '同种购买没有新增道具（走买下即合成）');

  var battle3 = new Battle({ seed: 15, levelIndex: 0, loadout: ['spear'] });
  battle3.coins = 1;
  assertEqual(battle3.buy('spear', emptyCell(battle3)).reason, 'coins', '金币不足');
  battle3.coins = 100;
  assertEqual(battle3.buy('bow', emptyCell(battle3)).reason, 'pool', '商店不提供的类型');
});

test('购买：放到障碍/篝火会被拒绝，占用格只能同种同阶合成', function () {
  var battle = new Battle({ seed: 16, levelIndex: 4, loadout: ['frost'] });
  battle.coins = 100;
  var blocked = battle.layout.blocked[0];
  assertEqual(battle.buy('frost', blocked).reason, 'blocked', '障碍格');
  assertEqual(battle.buy('frost', battle.layout.campfire).reason, 'campfire', '篝火格');
  var cell = emptyCell(battle);
  assert(battle.buy('frost', cell).ok, '正常放置');
  var stacked = battle.buy('frost', cell);
  assert(stacked.ok && stacked.merged, '同格再买会叠成 2 阶');
  assertEqual(battle.buy('frost', cell).reason, 'level', '2 阶格不能再垫 1 阶');
  var other = new Battle({ seed: 161, levelIndex: 4, loadout: ['frost'] });
  other.coins = 100;
  other.shopTypes = ['frost', 'spear'];
  var cell2 = emptyCell(other);
  assert(other.buy('frost', cell2).ok, '放霜纹');
  assertEqual(other.buy('spear', cell2).reason, 'type', '不同种类的占用格不能买');
});

test('出售：返还金币并空出格子与种类名额', function () {
  var battle = new Battle({ seed: 17, levelIndex: 2, loadout: ['spear', 'bow'] });
  battle.coins = 100;
  assert(battle.buy('spear', emptyCell(battle)).ok, '买矛');
  assert(battle.buy('bow', emptyCell(battle)).ok, '买弓');
  var herbCell = emptyCell(battle);
  assertEqual(herbCell >= 0 && battle.buy('spear', herbCell).ok, true, '再买一枚矛');
  var coinsBefore = battle.coins;
  var refund = Config.sellValue('spear', 1);
  var sold = battle.sell(herbCell);
  assert(sold.ok, '出售成功');
  assertEqual(sold.refund, refund, '返还金额');
  assertEqual(battle.coins, coinsBefore + refund, '金币增加');
  assertEqual(battle.board.at(herbCell), null, '格子空出');
  assertEqual(battle.sold, 1, '统计出售次数');
  assertEqual(battle.refunded, refund, '累计返还');
  assert(battle.buy('spear', herbCell).ok, '出售后能重新购买');
});

test('出售：战斗阶段拒绝，空格/篝火给出明确原因', function () {
  var battle = new Battle({ seed: 18, levelIndex: 0, loadout: ['spear'] });
  battle.coins = 100;
  var cell = emptyCell(battle);
  battle.buy('spear', cell);
  battle.startWave();
  assertEqual(battle.sell(cell).reason, 'phase', '战斗中不能出售');
  battle.state = 'prep';
  assertEqual(battle.sell(battle.layout.campfire).reason, 'campfire', '篝火不能出售');
  var empty = emptyCell(battle);
  assertEqual(battle.sell(empty).reason, 'empty', '空格没有东西可卖');
});

/* ------------------------------ 准备阶段 / 波次 ------------------------------ */

test('准备阶段：30 秒真实倒计时，期间不刷怪，可随时立即开始', function () {
  var battle = new Battle({ seed: 19, levelIndex: 1, loadout: ['spear', 'bow'] });
  assertEqual(battle.state, 'prep', '初始准备阶段');
  assertEqual(Config.PREP_FIRST, 30, '第一波前准备 30 秒');
  assertEqual(battle.prepRemaining(), 30, '倒计时从 30 秒开始');
  assertEqual(battle.shopOpen(), true, '准备阶段商店开放');
  advanceReal(battle, 4);
  assertClose(battle.prepRemaining(), 26, 0.1, '倒计时按真实时间走');
  assertEqual(battle.enemies.length, 0, '准备阶段不刷怪');
  assertEqual(battle.charges, 0, '没有符印，充能数为 0');
  var started = battle.startWave();
  assert(started.ok, '可以立即开始');
  assertEqual(battle.state, 'fighting', '进入战斗');
  assert(battle.spawnQueue.length > 0, '生成刷怪队列');
  assertEqual(battle.startWave().reason, 'phase', '战斗中不能重复开始');
});

test('准备阶段：倒计时结束自动开第 1 波，商店不再关闭', function () {
  var battle = new Battle({ seed: 23, levelIndex: 1, loadout: ['spear', 'bow'] });
  var before = battle.board.items().length;
  advanceReal(battle, Config.PREP_FIRST + 0.5);
  assertEqual(battle.state, 'fighting', '倒计时结束自动进入战斗');
  assertEqual(battle.wave, 1, '自动开的是第 1 波');
  assertEqual(battle.shopClosed, false, '商店不再随第 1 波关闭');
  assertEqual(battle.shopOpen(), true, 'shopOpen 为 true');
  battle.coins = 100;
  var cell = battle.layout.placeable[0];
  var bought = battle.buy('spear', cell);
  assertEqual(bought.ok, true, '战斗阶段可以购买');
  assertEqual(battle.board.items().length, before + 1, '棋盘多了一枚符印');
  assertEqual(battle.sell(cell).reason, 'phase', '出售仍然只在准备阶段');
});

test('准备阶段：引导未完成时倒计时暂停，完成后继续', function () {
  var battle = new Battle({ seed: 24, levelIndex: 0, loadout: ['spear'] });
  battle.prepPaused = true;
  advanceReal(battle, 8);
  assertClose(battle.prepRemaining(), Config.PREP_FIRST, 0.001, '暂停期间倒计时不动');
  assertEqual(battle.state, 'prep', '仍然停在准备阶段');
  battle.prepPaused = false;
  advanceReal(battle, 2);
  assert(battle.prepRemaining() < Config.PREP_FIRST - 1.5, '取消暂停后继续走');
});

test('节奏：战斗模拟统一放慢（0.75–0.8 倍），准备倒计时仍按真实时间', function () {
  assert(Config.TIME_SCALE >= 0.75 && Config.TIME_SCALE <= 0.8,
    'TIME_SCALE 落在 0.75–0.8：' + Config.TIME_SCALE);
  var battle = new Battle({ seed: 26, levelIndex: 1, loadout: ['spear'] });
  advanceReal(battle, 1);
  assertClose(battle.elapsed, Config.TIME_SCALE, 0.05, '1 真实秒只推进 TIME_SCALE 模拟秒');
  assertClose(battle.prepRemaining(), Config.PREP_FIRST - 1, 0.05, '倒计时按真实秒减少');
  battle.startWave();
  var t0 = battle.elapsed;
  advanceReal(battle, 2);
  assertClose(battle.elapsed - t0, 2 * Config.TIME_SCALE, 0.05,
    '战斗时钟 2 真实秒只推进 2×TIME_SCALE 模拟秒');
  // 守夜人的真实移动速度也应该按同一系数放慢
  var heroStart = { x: battle.hero.x, y: battle.hero.y };
  advance(battle, 1);
  var moved = Math.hypot(battle.hero.x - heroStart.x, battle.hero.y - heroStart.y);
  assert(moved > 2, '1 模拟秒的巡逻位移符合速度设置：' + moved.toFixed(2));
});

test('波间：清空一波后进入 2.5 秒间隔并自动开下一波', function () {
  var battle = new Battle({ seed: 20, levelIndex: 0, loadout: ['spear'] });
  battle.startWave();
  battle.spawnQueue = [];
  battle.enemies = [];
  battle.step(1 / 60);
  assertEqual(battle.state, 'intermission', '清空后进入波间休息');
  assertEqual(battle.wave, 2, '波次推进到第 2 波');
  assertClose(battle.settleTimer, Config.INTERMISSION, 0.001, '间隔 2.5 秒');
  var events = battle.drainEvents();
  assert(events.some(function (e) { return e.t === 'intermission'; }), '产出 intermission 事件');
  assertEqual(battle.shopOpen(), true, '波间商店同样开放');
  battle.coins = 100;
  assertEqual(battle.buy('spear', battle.layout.placeable[0]).ok, true, '波间可以买');
  advanceReal(battle, Config.INTERMISSION - 0.4);
  assertEqual(battle.state, 'intermission', '间隔没到不开波');
  advanceReal(battle, 0.6);
  assertEqual(battle.state, 'fighting', '间隔结束自动开下一波');
  assertEqual(battle.wave, 2, '开的是第 2 波');
});

test('战斗中：可以买，也仍可拖动合成，只是不能出售', function () {
  var battle = new Battle({ seed: 25, levelIndex: 1, loadout: ['spear'] });
  var cells = battle.layout.placeable;
  var a = battle.board.createItem('spear', 1);
  var b = battle.board.createItem('spear', 1);
  battle.board.place(cells[0], a);
  battle.board.place(cells[1], b);
  battle.coins = 100;
  battle.startWave();
  advanceReal(battle, 0.2);
  assertEqual(battle.state, 'fighting', '已经开战');
  assertEqual(battle.buy('spear', cells[2]).ok, true, '战斗中能买');
  assertEqual(battle.sell(cells[0]).reason, 'phase', '战斗中不能卖');
  var merged = battle.merge(cells[0], cells[1]);
  assert(merged.ok, '战斗中仍可合成');
  assertEqual(battle.board.at(cells[1]).level, 2, '合成到 2 阶');
  var moved = battle.move(cells[1], cells[2]);
  // cells[2] 上刚买了新符印：拖动会交换位置
  assert(moved.ok, '战斗中可拖动换位');
});

test('波次预览：准备阶段显示第 1 波，波间与战斗中显示下一波', function () {
  var battle = new Battle({ seed: 21, levelIndex: 3, loadout: ['spear'] });
  var preview = battle.nextWavePreview();
  assertEqual(preview.wave, 1, '准备阶段预览第 1 波');
  assertEqual(preview.total, Config.waveSize(3, 1), '数量与关卡一致');
  var sum = preview.parts.reduce(function (acc, part) { return acc + part.count; }, 0);
  assertEqual(sum, preview.total, '构成合计等于总数');
  preview.parts.forEach(function (part) {
    assert(part.name && part.tier, '预览带名称与档位');
  });
  battle.startWave();
  assertEqual(battle.nextWavePreview().wave, 2, '战斗中预览下一波');
  battle.spawnQueue = [];
  battle.enemies = [];
  battle.step(1 / 60);
  assertEqual(battle.state, 'intermission', '进入波间');
  assertEqual(battle.nextWavePreview().wave, 2, '波间预览即将开始的第 2 波');
});

/* ------------------------------ 合成充能规则 ------------------------------ */

test('合成充能：按比例合并（平均取整），上限 need-1，绝不溢出', function () {
  assertEqual(Config.MERGE_CHARGE_RULE, 'proportional', '规则写死为按比例');
  assertEqual(Sigils.mergeCharge('spear', 0, 1), 0, '0+1 平均向下取整为 0');
  assertEqual(Sigils.mergeCharge('spear', 1, 1), 1, '1+1 → 1');
  assertEqual(Sigils.mergeCharge('flame', 2, 2), 2, '2+2 → 2（不超过 need-1）');
  assertEqual(Sigils.mergeCharge('flame', 1, 2), 1, '1+2 → 1');
  Config.SIGIL_ORDER.forEach(function (type) {
    var need = Config.SIGILS[type].need;
    for (var a = 0; a <= need; a++) {
      for (var b = 0; b <= need; b++) {
        var merged = Sigils.mergeCharge(type, a, b);
        assert(merged >= 0 && merged <= need - 1, type + ' 充能不会溢出或为负');
      }
    }
  });
});

test('合成充能：棋盘合成会写入合并后的充能', function () {
  var board = new Board();
  var a = board.createItem('flame', 1);
  var b = board.createItem('flame', 1);
  a.charge = 2;
  b.charge = 2;
  board.place(0, a);
  board.place(1, b);
  var result = board.merge(0, 1);
  assert(result.ok, '合成成功');
  assertEqual(result.charge, 2, '合成后充能 = 2');
  assert(board.at(1).charge < Config.SIGILS.flame.need, '不会直接满充');
  assertEqual(board.at(1).charge, result.charge, '棋盘状态与结果一致');
});

/* --------------------------------- 战斗 --------------------------------- */

test('充能：踩上符印格 +1，充满即开火并清空', function () {
  var setup = soloSigil('spear');
  var battle = setup.battle;
  var item = setup.item;
  battle.onHeroEnter({ index: setup.cell });
  assertEqual(item.charge, 1, '踩一次 +1');
  assertEqual(battle.projectiles.length, 0, '没充满不开火');
  target(battle);
  battle.onHeroEnter({ index: setup.cell });
  assertEqual(item.charge, 0, '充满后清空');
  assertEqual(battle.fires, 1, '只开火一次');
  assert(battle.projectiles.length > 0, '产生弹道');
});

test('充能：不同符印需求不同，恰好第 need 次开火', function () {
  var needs = {};
  Config.SIGIL_ORDER.forEach(function (type) {
    var setup = soloSigil(type);
    var battle = setup.battle;
    var item = setup.item;
    var need = Config.SIGILS[type].need;
    needs[need] = true;
    target(battle, 0.3, -1.1);
    for (var i = 0; i < need - 1; i++) battle.onHeroEnter({ index: setup.cell });
    assertEqual(item.charge, need - 1, type + ' 差一次充满');
    assertEqual(battle.fires, 0, type + ' 未充满不开火');
    battle.onHeroEnter({ index: setup.cell });
    assertEqual(battle.fires, 1, type + ' 第 ' + need + ' 次开火');
    assertEqual(item.charge, 0, type + ' 开火后清空');
  });
  assert(Object.keys(needs).length >= 3, '需求数值有区分');
});

test('充能：满充但没目标时待命，出现目标后立即开火', function () {
  var setup = soloSigil('bow');
  var battle = setup.battle;
  var item = setup.item;
  for (var i = 0; i < Config.SIGILS.bow.need + 3; i++) battle.onHeroEnter({ index: setup.cell });
  assertEqual(item.charge, Config.SIGILS.bow.need, '保持满充');
  assertEqual(battle.fires, 0, '没有目标不开火');
  target(battle);
  battle.onHeroEnter({ index: setup.cell });
  assertEqual(battle.fires, 1, '出现目标即开火');
});

test('治疗符：充满后修复篝火，满耐久时待命', function () {
  var setup = soloSigil('herb');
  var battle = setup.battle;
  battle.baseHp = battle.maxHp;
  for (var i = 0; i < Config.SIGILS.herb.need; i++) battle.onHeroEnter({ index: setup.cell });
  assertEqual(battle.fires, 0, '满耐久不浪费充能');
  battle.baseHp = 40;
  battle.onHeroEnter({ index: setup.cell });
  assert(battle.baseHp > 40, '修复篝火');
  assert(battle.baseHp <= battle.maxHp, '不超过上限');
});

test('疾行符：充满后给守夜人加速，到时恢复', function () {
  var setup = soloSigil('haste');
  var battle = setup.battle;
  var stats = Config.sigilStats('haste', 1);
  for (var i = 0; i < stats.need; i++) battle.onHeroEnter({ index: setup.cell });
  assert(battle.heroBuffTimer > 0, '获得加速 buff');
  assertClose(battle.hero.speedScale, stats.buffScale, 0.001, '移速提升');
  battle.state = 'prep';
  battle.board.reset();
  advance(battle, stats.buffTime + 0.3);
  assertEqual(battle.heroBuffTimer, 0, 'buff 到点结束');
  assertClose(battle.hero.speedScale, 1, 0.001, '移速恢复');
});

test('疾行符：加速期间踩格更快（连锁）', function () {
  function entriesIn(seconds, buffed) {
    var battle = new Battle({ seed: 8, levelIndex: 5, loadout: ['spear'] });
    if (buffed) {
      battle.heroBuffTimer = seconds;
      battle.heroBuffScale = Config.sigilStats('haste', 1).buffScale;
    }
    advance(battle, seconds);
    return battle.hero.entries;
  }
  var normal = entriesIn(2.4, false);
  var fast = entriesIn(2.4, true);
  assert(fast > normal, '加速时进入格子更多：' + fast + ' vs ' + normal);
});

test('霜纹符：冻结范围内敌人并造成伤害', function () {
  var setup = soloSigil('frost');
  var battle = setup.battle;
  var enemy = target(battle, 0.4, -1.2);
  var hpBefore = enemy.hp;
  for (var i = 0; i < Config.SIGILS.frost.need; i++) battle.onHeroEnter({ index: setup.cell });
  assert(battle.frostTimer > 0, '进入霜冻状态');
  assert(hpBefore - enemy.hp > 0, '造成伤害');
  assert(enemy.frozen > 0, '敌人被标记冻结');
});

test('怪物：至少 5 种，覆盖普通/精英/首领三档且数值不同', function () {
  assert(Config.ENEMY_ORDER.length >= 5, '至少 5 种怪物');
  var tiers = {};
  var seenHp = {};
  var seenSpeed = {};
  var seenDamage = {};
  var seenInterval = {};
  Config.ENEMY_ORDER.forEach(function (type) {
    var def = Config.ENEMIES[type];
    assert(def, type + ' 有定义');
    tiers[def.tier] = (tiers[def.tier] || 0) + 1;
    seenHp[def.hp] = true;
    seenSpeed[def.speed] = true;
    seenDamage[def.damage] = true;
    seenInterval[def.attackInterval] = true;
    var stats = Config.enemyStats(type, 1, 1);
    assert(stats.hp > 0 && stats.speed > 0 && stats.damage > 0, type + ' 基础属性有效');
  });
  assert(tiers.normal >= 2, '普通怪至少 2 种');
  assert(tiers.elite >= 2, '精英怪至少 2 种');
  assert(tiers.boss >= 1, '至少 1 个首领');
  assert(Object.keys(seenHp).length >= 5, '血量各不相同');
  assert(Object.keys(seenSpeed).length >= 5, '速度各不相同');
  assert(Object.keys(seenDamage).length >= 3, '对篝火伤害有区分');
  assert(Object.keys(seenInterval).length >= 4, '攻击间隔有区分');
});

test('出怪：四面都有，出生点不在棋盘内 / 不在 UI 下 / 进场够远', function () {
  Config.LAYOUTS.forEach(function (layoutDef) {
    var battle = new Battle({ seed: 5, levelIndex: 0, loadout: ['spear'] });
    battle.board.setLayout(layoutDef.id);
    battle.layout = Config.layoutOf(layoutDef.id);
    battle.hero.reset(battle.layout);
    Layout.setLayout(layoutDef.id);
    var sq = Layout.spawnSquare();
    assert(sq.y >= Layout.safe.top, layoutDef.id + ' 顶部出生点不压 HUD：' + sq.y.toFixed(1));
    assert(sq.y + sq.h <= Layout.safe.bottom,
      layoutDef.id + ' 底部出生点不压按钮：' + (sq.y + sq.h).toFixed(1));
    assert(sq.x >= Layout.safe.left && sq.x + sq.w <= Layout.safe.right,
      layoutDef.id + ' 左右出生点不超出屏幕');

    var sides = {};
    var minClear = 999;
    var minBoardGap = 999;
    var halfBoard = layoutDef.cols / 2;
    for (var i = 0; i < 60; i++) {
      var e = battle.spawnEnemy('mite');
      battle.enemies.pop();
      sides[e.spawnSide] = (sides[e.spawnSide] || 0) + 1;
      var ring = Math.max(Math.abs(e.x), Math.abs(e.y));
      minClear = Math.min(minClear, ring - battle.layout.leakRadius);
      minBoardGap = Math.min(minBoardGap, ring);
    }
    assertEqual(Object.keys(sides).length, 4, layoutDef.id + ' 四个方向都有出怪');
    ['top', 'right', 'bottom', 'left'].forEach(function (side) {
      assert(sides[side] >= 10, layoutDef.id + ' ' + side + ' 侧出怪数量够：' + sides[side]);
    });
    // 大棋盘（环廊）会把进场距离收窄换取格子尺寸，所以阈值按布局自身配置判断
    var clearNeed = layoutDef.spawnClear || Config.SPAWN_CLEAR;
    assert(minClear >= clearNeed - 0.01,
      layoutDef.id + ' 进场距离 ≥ ' + clearNeed + ' 格，最短=' + minClear.toFixed(2));
    assert(minBoardGap > halfBoard, layoutDef.id + ' 出生点不在棋盘内');
  });
});

test('出怪：连续 4 只怪覆盖四个方向（四面夹击），且不卡在边界', function () {
  var battle = new Battle({ seed: 77, levelIndex: 5, loadout: ['spear'] });
  for (var round = 0; round < 5; round++) {
    var sides = {};
    for (var i = 0; i < 4; i++) {
      var e = battle.spawnEnemy('runner');
      sides[e.spawnSide] = true;
    }
    assertEqual(Object.keys(sides).length, 4, '第 ' + (round + 1) + ' 组四只覆盖四边');
  }

  // 让一整波走完：所有怪物都必须离开出生环、进入结界攻击位
  battle.enemies = [];
  battle.startWave();
  advance(battle, 26, null);
  assert(battle.enemies.length > 0, '场上还有怪物');
  var stuck = battle.enemies.filter(function (enemy) {
    var d = Math.max(Math.abs(enemy.x), Math.abs(enemy.y));
    return d > battle.layout.leakRadius + 0.05 && enemy.walk < 0.5;
  });
  assertEqual(stuck.length, 0, '没有怪物卡在出生点/边界');
  var arrived = battle.enemies.filter(function (enemy) { return enemy.state === 'attack'; });
  assert(arrived.length > 0, '有怪物成功抵达结界并驻留');
});

test('怪物：抵达结界后驻留并按攻击间隔冲撞篝火', function () {
  var battle = new Battle({ seed: 8, levelIndex: 0 });
  battle.board.reset();
  battle.startWave();
  battle.spawnQueue = [];
  battle.enemies = [];
  var enemy = battle.spawnEnemy('mite');
  enemy.x = battle.layout.leakRadius - 0.01;
  enemy.y = 0;
  battle.update(SIM_DT);
  assertEqual(enemy.state, 'attack', '抵达结界后停下');
  assertEqual(battle.baseHp, 100, '首次冲撞需要等待攻击间隔');
  // v2.13 起冲撞间隔随 PACE.enemyAttack 放慢，断言用怪物实例上的实际间隔
  advance(battle, enemy.attackInterval + 0.2);
  assert(battle.baseHp < 100, '按间隔造成伤害');
  var hits = battle.campfireHits;
  advance(battle, enemy.attackInterval);
  assert(battle.campfireHits > hits, '会持续多次冲撞');
  assertEqual(battle.enemies.length, 1, '冲撞后怪物仍留在场上');
});

test('篝火耐久归零判负', function () {
  var battle = new Battle({ seed: 8, levelIndex: 0 });
  battle.board.reset();
  battle.startWave();
  battle.spawnQueue = [];
  battle.enemies = [];
  battle.baseHp = 2;
  var enemy = battle.spawnEnemy('mite');
  enemy.x = battle.layout.leakRadius - 0.01;
  enemy.y = 0;
  advance(battle, enemy.attackInterval + 0.4);
  assertEqual(battle.state, 'defeat', '篝火熄灭');
  assertEqual(battle.baseHp, 0, '血量归零');
});

test('贴脸怪物会被篝火反灼（防止永久僵持）', function () {
  var battle = new Battle({ seed: 15, levelIndex: 0 });
  battle.board.reset();
  battle.startWave();
  battle.spawnQueue = [];
  battle.enemies = [];
  var enemy = battle.spawnEnemy('mite');
  enemy.x = battle.layout.leakRadius - 0.01;
  enemy.y = 0;
  var hp0 = enemy.hp;
  advance(battle, 1.2);
  assert(enemy.hp < hp0, '站在环上的怪物持续掉血');
  advance(battle, 26);
  assert(!enemy.alive, '最终被篝火反灼击杀');
});

test('击退：普通怪被推开，首领抗性更高', function () {
  var battle = new Battle({ seed: 12, levelIndex: 0 });
  var mite = battle.spawnEnemy('mite');
  mite.x = 1.5;
  mite.y = 0;
  var miteBefore = Math.sqrt(mite.x * mite.x + mite.y * mite.y);
  battle.hitEnemy(mite, 1, 'spear');
  var mitePush = Math.sqrt(mite.x * mite.x + mite.y * mite.y) - miteBefore;

  var boss = battle.spawnEnemy('treant');
  boss.x = 1.5;
  boss.y = 0;
  var bossBefore = Math.sqrt(boss.x * boss.x + boss.y * boss.y);
  battle.hitEnemy(boss, 1, 'spear');
  var bossPush = Math.sqrt(boss.x * boss.x + boss.y * boss.y) - bossBefore;

  assert(mitePush > 0.3, '普通怪被明显推开');
  assert(bossPush < mitePush * 0.5, '首领击退抗性更高');
});

test('减速抗性：首领不会被霜纹符永久钉在森林里', function () {
  var battle = new Battle({ seed: 18, levelIndex: 5 });
  var mite = battle.spawnEnemy('mite', 0);
  var boss = battle.spawnEnemy('treant', 0);
  // 霜纹符现在是「命中谁减速谁」：手动给两只怪上同等的冻结
  mite.frozen = 4;
  mite.frozenFactor = 0.35;
  boss.frozen = 4;
  boss.frozenFactor = 0.35;
  assertEqual(mite.slowResist, 0, '普通怪没有减速抗性');
  assert(boss.slowResist > 0.5, '首领有减速抗性');
  var miteStart = mite.y;
  var bossStart = boss.y;
  battle.enemies = [mite, boss];
  battle.updateEnemies(1);
  var miteMove = Math.abs(mite.y - miteStart);
  var bossMove = Math.abs(boss.y - bossStart);
  assert(bossMove > miteMove, '同一秒内首领走得更远（减速更少）: boss=' + bossMove + ' mite=' + miteMove);
});

test('首领腐化：首领在场时篝火治疗减半', function () {
  var setup = function (withBoss) {
    var solo = soloSigil('herb', 0);
    solo.battle.baseHp = 40;
    if (withBoss) {
      var boss = solo.battle.spawnEnemy('treant');
      boss.x = 1.8;
      boss.y = 0;
      boss.hp = 99999;
      boss.maxHp = 99999;
    }
    solo.item.charge = Config.SIGILS.herb.need - 1;
    solo.battle.onHeroEnter({ index: solo.cell });
    return solo.battle.baseHp - 40;
  };
  var normal = setup(false);
  var corrupted = setup(true);
  assert(normal > 0, '没有首领时正常治疗');
  assert(corrupted > 0 && corrupted < normal, '首领在场时治疗减半: 正常=' + normal + ' 腐化=' + corrupted);
  assertClose(corrupted, Math.round(Config.SIGILS.herb.heal * Config.BOSS_CORRUPT_HEAL), 1, '按配置减半');
});

test('首领狂暴：在场过久后伤害提升并发出事件', function () {
  var battle = new Battle({ seed: 19, levelIndex: 5 });
  var boss = battle.spawnEnemy('treant');
  boss.x = 1.8;
  boss.y = 0;
  boss.hp = 99999;
  boss.maxHp = 99999;
  battle.enemies = [boss];
  var baseDamage = boss.damage;
  assertEqual(boss.enraged, false, '初始未狂暴');
  battle.updateEnemies(Config.ENEMIES.treant.enrageAfter * Config.PACE_TIME + 0.2);
  assert(boss.enraged, '超时后狂暴');
  assert(boss.damage > baseDamage, '冲撞伤害提升');
  var events = battle.drainEvents();
  assert(events.some(function (e) { return e.t === 'bossEnrage'; }), '发出 bossEnrage 事件');
});

test('号角：减速敌人并进入冷却', function () {
  var battle = new Battle({ seed: 4, levelIndex: 0 });
  var first = battle.useHorn();
  assert(first.ok, '首次可用');
  assertClose(battle.hornCooldown, Config.HORN_COOLDOWN, 0.01, '进入冷却');
  assertClose(battle.slowTimer, Config.HORN_SLOW_TIME, 0.01, '产生减速');
  assertEqual(battle.useHorn().reason, 'cooldown', '冷却中拒绝');
  advance(battle, Config.HORN_COOLDOWN + 0.5);
  assertEqual(battle.useHorn().ok, true, '冷却结束可再用');
});

test('通关：清空本关最后一波后判定胜利', function () {
  var battle = new Battle({ seed: 6, levelIndex: 2 });
  battle.wave = battle.totalWaves;
  battle.waveCleared = battle.totalWaves - 1;
  battle.state = 'fighting';
  battle.spawnQueue = [];
  battle.enemies = [];
  battle.waveTotal = 1;
  battle.step(1 / 60);
  assertEqual(battle.state, 'victory', '胜利');
  assert(battle.getScore() >= 600, '含通关奖励');
});

/* ------------------------------ 第 1 波后的金币消耗口 ------------------------------ */

test('补给：准备阶段不可用，开波后可用且扣金币', function () {
  var battle = new Battle({ seed: 11, levelIndex: 5 });
  assertEqual(battle.supplyState('repair').reason, 'phase', '准备阶段禁用补给');
  battle.coins = 60;
  battle.baseHp = 60;
  battle.startWave();
  var before = battle.coins;
  var result = battle.useSupply('repair');
  assert(result.ok, '开波后可用修补');
  assert(result.heal === Config.SUPPLIES.repair.heal, '回复量按配置');
  assertEqual(battle.coins, before - Config.SUPPLIES.repair.cost, '扣金币');
  assertEqual(battle.baseHp, 60 + Config.SUPPLIES.repair.heal, '篝火回复');
  assert(battle.supplyState('repair').reason === 'cooldown', '进入冷却');
});

test('补给：次数上限 / 冷却 / 金币不足都会被拒绝', function () {
  var battle = new Battle({ seed: 12, levelIndex: 5 });
  battle.startWave();
  battle.coins = 999;
  var def = Config.SUPPLIES.sprint;
  for (var i = 0; i < def.limit; i++) {
    battle.supplies.sprint.cd = 0;
    assert(battle.useSupply('sprint').ok, '第 ' + (i + 1) + ' 次可用');
  }
  assertEqual(battle.supplyState('sprint').reason, 'limit', '超过次数上限');
  battle.supplies.repair.cd = 0;
  battle.coins = 0;
  assertEqual(battle.supplyState('repair').reason, 'coins', '金币不足');
  battle.coins = 999;
  battle.baseHp = battle.maxHp;
  assertEqual(battle.supplyState('repair').reason, 'full', '耐久满时不需要修补');
  battle.baseHp = 40;
  battle.supplies.repair.cd = 0;
  battle.useSupply('repair');
  advanceReal(battle, Config.SUPPLIES.repair.cooldown + 0.2);
  assertEqual(battle.supplyState('repair').ok, true, '冷却结束后恢复可用');
});

test('补给：疾风让守夜人加速，计时结束恢复', function () {
  var battle = new Battle({ seed: 13, levelIndex: 5 });
  battle.startWave();
  battle.coins = 999;
  var result = battle.useSupply('sprint');
  assert(result.ok, '疾风可用');
  assertClose(battle.heroBuffScale, Config.SUPPLIES.sprint.buffScale, 0.001, '加速倍率');
  assertClose(battle.heroBuffTimer, Config.SUPPLIES.sprint.buffTime, 0.1, '持续时间');
  advance(battle, Config.SUPPLIES.sprint.buffTime + 0.3);
  assertClose(battle.heroBuffScale, 1, 0.001, '到时恢复');
});

test('补给：金币花在补给上会记入结算统计', function () {
  var battle = new Battle({ seed: 14, levelIndex: 5 });
  battle.startWave();
  battle.coins = 100;
  battle.baseHp = 50;
  battle.useSupply('repair');
  var summary = battle.getSummary();
  assertEqual(summary.supplyUses, 1, '补给使用 1 次');
  assertEqual(summary.supplies.repair, 1, '修补 1 次');
  assertEqual(summary.supplySpent, Config.SUPPLIES.repair.cost, '补给花费统计');
});

test('出售撤销：准备阶段 5 秒内可恢复，开波后失效', function () {
  var battle = new Battle({ seed: 15, levelIndex: 1 });
  var cell = battle.layout.placeable[0];
  battle.coins = 60;
  var bought = battle.buy(battle.shopTypes[0], cell);
  assert(bought.ok, '买到符印');
  var coinsAfterBuy = battle.coins;
  var sold = battle.sell(cell);
  assert(sold.ok, '出售成功');
  assert(battle.canUndoSell(), '可以撤销');
  var undo = battle.undoSell();
  assert(undo.ok, '撤销成功');
  assertEqual(battle.coins, coinsAfterBuy, '退款扣回');
  assert(battle.board.at(cell), '符印回到原位');
  assertEqual(battle.sold, 0, '出售计数回滚');
  assertEqual(battle.canUndoSell(), false, '撤销只能一次');

  battle.sell(cell);
  battle.startWave();
  assertEqual(battle.undoSell().reason, 'phase', '开波后不能再撤销');
});

test('出售撤销：窗口过期后失败', function () {
  var battle = new Battle({ seed: 16, levelIndex: 1 });
  var cell = battle.layout.placeable[0];
  battle.coins = 60;
  battle.buy(battle.shopTypes[0], cell);
  battle.sell(cell);
  advanceReal(battle, Config.SELL_UNDO_TIME + 0.3);
  assertEqual(battle.undoSell().reason, 'expired', '超过 5 秒撤销窗口');
});

test('波末利息：按持有金币结算，有单波上限', function () {
  var battle = new Battle({ seed: 17, levelIndex: 1 });
  battle.wave = 1;
  battle.coins = 100;
  var before = battle.coins;
  battle.spawnQueue = [];
  battle.enemies = [];
  battle.waveTotal = 1;
  battle.state = 'fighting';
  battle.clearWave();
  var expected = Config.interestOf(before);
  assertEqual(expected, Config.INTEREST.cap, '上限生效');
  assertEqual(battle.coins - before, 6 + 1 * 3 + expected, '波次奖励 + 利息');
  assertEqual(battle.interestEarned, expected, '利息统计');
  battle.coins = 5;
  assertEqual(Config.interestOf(battle.coins), 0, '金币少时没有利息');
});

/* ------------------------------ 巡逻 / 布局 ------------------------------ */

test('巡逻：三种布局都能连续走完所有合法格，且不穿障碍', function () {
  [0, 2, 3, 4, 5].forEach(function (levelIndex) {
    var level = Config.LEVELS[levelIndex];
    var battle = new Battle({ seed: 30 + levelIndex, levelIndex: levelIndex });
    var visited = {};
    var blockedHit = false;
    var dt = 1 / 60;
    for (var i = 0; i < 60 * 14; i++) {
      battle.update(dt);
      battle.drainEvents().forEach(function (e) {
        if (e.t !== 'heroEnter') return;
        visited[e.index] = true;
        if (battle.board.isBlocked(e.index)) blockedHit = true;
      });
    }
    assert(!blockedHit, level.name + ' 巡逻不会穿墙');
    battle.layout.placeable.forEach(function (index) {
      assert(visited[index], level.name + ' 巡逻覆盖所有合法格: ' + index);
    });
    assert(Math.abs(battle.hero.x) <= battle.layout.cols / 2 + 0.51,
      level.name + ' 主角在棋盘内');
  });
});

test('巡逻：连续移动，格心不停顿（最多 1 帧静止）', function () {
  var battle = new Battle({ seed: 31, levelIndex: 2, loadout: ['spear'] });
  var lastX = battle.hero.x;
  var lastY = battle.hero.y;
  var still = 0;
  var maxStill = 0;
  var entries = 0;
  for (var i = 0; i < 180; i++) {
    var before = battle.hero.entries;
    battle.update(1 / 60);
    entries += battle.hero.entries - before;
    var dx = battle.hero.x - lastX;
    var dy = battle.hero.y - lastY;
    if (Math.sqrt(dx * dx + dy * dy) < 1e-7) {
      still++;
      if (still > maxStill) maxStill = still;
    } else {
      still = 0;
    }
    lastX = battle.hero.x;
    lastY = battle.hero.y;
  }
  assert(maxStill <= 1, '没有格心停顿，最长静止帧=' + maxStill);
  assert(entries >= 6, '3 秒内至少进入 6 个格子，实际=' + entries);
});

test('巡逻：渲染插值 alpha 在 0..1，主角 prevX 跟随逻辑步', function () {
  var battle = new Battle({ seed: 32, levelIndex: 0, loadout: ['spear'] });
  battle.update(1 / 60);
  var hero = battle.hero;
  assert(battle.alpha >= 0 && battle.alpha < 1.0001, 'alpha 合法，实际=' + battle.alpha);
  var moved = Math.abs(hero.x - hero.prevX) + Math.abs(hero.y - hero.prevY);
  assert(moved <= 0.2, '单步位移不会跳格，实际=' + moved);
});

test('巡逻：反应优先级 怪物 > 符印 > 篝火', function () {
  var battle = new Battle({ seed: 22, levelIndex: 0, loadout: ['spear'] });
  var hero = battle.hero;
  hero.x = 1;
  hero.y = 0;
  hero.index = 5;
  var empty = hero.resolveReaction({ enemies: [], board: battle.board });
  assertEqual(empty.kind, 'campfire', '空格反应为篝火');
  battle.board.place(5, battle.board.createItem('spear', 1));
  var sigil = hero.resolveReaction({ enemies: [], board: battle.board });
  assertEqual(sigil.kind, 'sigil', '有符印时反应为符印');
  var enemy = { alive: true, id: 99, x: 1.4, y: 0, type: 'mite', tier: 'normal' };
  var monster = hero.resolveReaction({ enemies: [enemy], board: battle.board });
  assertEqual(monster.kind, 'monster', '怪物相邻优先级最高');
});

/* ------------------------------ 第一关引导 ------------------------------ */

test('引导：分步推进 买 → 放 → 开波 → 充能（合可不合）', function () {
  var state = Tutorial.create();
  assertEqual(Tutorial.current(state).id, 'buy', '从买开始');
  assertEqual(Tutorial.canStartWave(state), false, '第一枚放好前不能开波');
  assertEqual(Tutorial.advance(state, 'place').changed, false, '乱序事件不跳步');
  assertEqual(Tutorial.advance(state, 'select').changed, true, '选中商店符印 → 第 2 步');
  assertEqual(Tutorial.current(state).id, 'place', '进入放置步骤');
  assertEqual(Tutorial.canStartWave(state), false, '放置前仍不能开波');
  Tutorial.advance(state, 'place');
  assertEqual(Tutorial.current(state).id, 'start', '放好第一枚直接进入开波步骤');
  assertEqual(Tutorial.canStartWave(state), true, '放好第一枚即可开波（不强制合成）');
  assertEqual(Tutorial.advance(state, 'merge').changed, false, '合成不再是必经步骤');
  assertEqual(Tutorial.current(state).id, 'start', '合成事件不会跳步');
  Tutorial.advance(state, 'start');
  assertEqual(Tutorial.current(state).id, 'charge', '进入充能步骤');
  var done = Tutorial.advance(state, 'charge');
  assert(done.completed, '充能后引导完成');
  assertEqual(Tutorial.serialize(state), '1', '完成状态可序列化');
  assertEqual(Tutorial.shouldShow('1'), false, '只出现一次');
  assertEqual(Tutorial.shouldShow('0'), true, '未看过时出现');
});

test('引导：第一枚放置会锁定，开战前不能挪动/出售，但可以合成，开战后解锁', function () {
  var battle = new Battle({ seed: 240, levelIndex: 0, loadout: ['spear'] });
  var cell = battle.layout.placeable[0];
  var bought = battle.buy('spear', cell);
  assert(bought.ok, '第一枚买下');
  bought.item.locked = true;
  var other = battle.layout.placeable[1];
  assertEqual(battle.move(cell, other).reason, 'locked', '锁定后不能拖走');
  assertEqual(battle.sell(cell).reason, 'locked', '锁定后不能出售');
  var second = battle.buy('spear', other);
  assert(second.ok, '第二枚照常可以放');
  assert(battle.merge(other, cell).ok, '锁定只挡挪动/出售，合成（升级）仍然允许');
  assertEqual(battle.board.at(cell).level, 2, '合成为 2 阶');
  battle.startWave();
  assertEqual(battle.board.at(cell).locked, false, '开战后解锁');
});

test('引导：可以跳过，跳过等同于完成并解锁开波', function () {
  var state = Tutorial.create();
  Tutorial.skip(state);
  assertEqual(state.done, true, '已跳过');
  assertEqual(state.skipped, true, '记录跳过');
  assertEqual(Tutorial.canStartWave(state), true, '跳过也能开波');
  assertEqual(Tutorial.serialize(state), '1', '跳过会持久化');
  assertEqual(Tutorial.current(state), null, '不再显示步骤');
});

/* ------------------------------ mock 商业化 ------------------------------ */

test('mock 广告：开关与占位 adUnitId，不发真实请求', function () {
  assertEqual(Config.MOCK_ADS, true, 'MOCK_ADS 打开');
  assertEqual(Config.MOCK_AD_SECONDS, 3, '浏览器 mock 3 秒');
  assert(Config.AD_UNIT_ID.indexOf('mock-') === 0, '占位 adUnitId');
  assertEqual(Monetize.shouldPlayMock(), true, '走本地模拟');
  assertEqual(Monetize.adWaitSeconds(Monetize.createMonthCard()), 3, '普通 3 秒等待');
  var card = Monetize.createMonthCard();
  Monetize.purchase(card);
  assert(Monetize.adWaitSeconds(card) < 1, '月卡免广告只留极短提示');
});

test('mock 广告：金币奖励有次数上限并累计记录', function () {
  var battle = new Battle({ seed: 40, levelIndex: 0, loadout: ['spear'] });
  var before = battle.coins;
  var limit = Config.AD_PLACEMENTS.coins.limit;
  for (var i = 0; i < limit; i++) {
    var result = Monetize.apply(battle, 'coins');
    assert(result.ok, '第 ' + (i + 1) + ' 次广告可领');
    assertEqual(result.coins, Config.AD_PLACEMENTS.coins.coins, '奖励金币数');
  }
  assertEqual(battle.coins, before + limit * Config.AD_PLACEMENTS.coins.coins, '金币累加');
  assertEqual(battle.adUses.coins, limit, '记录使用次数');
  assertEqual(Monetize.canUse(battle, 'coins').reason, 'limit', '超出上限被拒');
  assertEqual(Monetize.apply(battle, 'coins').ok, false, '超限不发奖');
});

test('mock 广告：双倍奖励只影响下一波结算', function () {
  var battle = new Battle({ seed: 41, levelIndex: 0, loadout: ['spear'] });
  assert(Monetize.apply(battle, 'double').ok, '领取双倍');
  assertEqual(battle.doubleBonus, 1, '挂起一次双倍');
  battle.startWave();
  battle.spawnQueue = [];
  battle.enemies = [];
  var coinsBefore = battle.coins;
  battle.step(1 / 60);
  var bonus = Config.LEVELS[0].waves.length > 1 ? 6 + 1 * 3 : 0;
  assertEqual(battle.coins - coinsBefore, bonus * 2, '本次波次奖励翻倍');
  assertEqual(battle.doubleBonus, 0, '只翻倍一次');
});

test('mock 广告：复活恢复篝火并把敌人退回森林，每关一次', function () {
  var battle = new Battle({ seed: 42, levelIndex: 0, loadout: ['spear'] });
  battle.startWave();
  battle.enemies = [];
  battle.baseHp = 0;
  battle.state = 'defeat';
  var enemy = battle.spawnEnemy('mite');
  enemy.x = battle.layout.leakRadius - 0.01;
  enemy.y = 0;
  assert(Monetize.canUse(battle, 'revive').ok, '失败时可复活');
  var revived = Monetize.apply(battle, 'revive');
  assert(revived.ok, '复活成功');
  assertEqual(battle.state, 'fighting', '回到战斗');
  assertEqual(battle.baseHp, Config.AD_PLACEMENTS.revive.hp, '恢复耐久');
  assert(Math.abs(enemy.y) > battle.layout.leakRadius, '敌人退回森林');
  assertEqual(battle.revives, 1, '记录复活次数');
  assertEqual(battle.adUses.revive, 1, '记录广告次数');
  battle.state = 'defeat';
  assertEqual(Monetize.canUse(battle, 'revive').reason, 'limit', '每关只能复活一次');
});

test('mock 月卡：开通 / 每日领取 / 去广告 / 序列化', function () {
  var card = Monetize.createMonthCard();
  assertEqual(Monetize.status(card, '2026-12-14').owned, false, '默认未开通');
  assertEqual(Monetize.claim(card, '2026-12-14').reason, 'notOwned', '未开通不能领');
  assert(Monetize.purchase(card).ok, 'mock 开通（不接支付）');
  assertEqual(card.owned, true, '已开通');
  assertEqual(card.noAds, true, '开通默认免广告');
  var status = Monetize.status(card, '2026-12-14');
  assert(status.claimable, '今日可领');
  var claim = Monetize.claim(card, '2026-12-14');
  assert(claim.ok, '领取成功');
  assertEqual(claim.coins, Config.MONTH_CARD.dailyCoins, '每日金币数');
  assertEqual(Monetize.claim(card, '2026-12-14').reason, 'claimed', '同一天不能重复领');
  assert(Monetize.status(card, '2026-12-15').claimable, '次日可再领');
  var toggled = Monetize.toggleNoAds(card);
  assert(toggled.ok && toggled.noAds === false, '去广告可关闭');
  var parsed = Monetize.parseMonthCard(Monetize.serializeMonthCard(card));
  assertEqual(parsed.owned, true, '序列化保留开通');
  assertEqual(parsed.lastClaim, '2026-12-14', '序列化保留领取日期');
  assertEqual(parsed.noAds, false, '序列化保留开关');
});

/* ------------------------------ 整局 / 平衡 ------------------------------ */

test('确定性：同种子 + 同操作 = 同结果', function () {
  var bots = require(path.join(__dirname, 'bots.js'));
  function play(seed) {
    var battle = new Battle({
      seed: seed, levelIndex: 2, loadout: Sigils.defaultLoadout(Config.LEVELS[2])
    });
    var timer = 0;
    while (!battle.isTerminal() && battle.elapsed < 200) {
      timer += 1 / 30;
      if (timer >= 0.4) {
        timer = 0;
        bots.tickStrategy(bots.STRATEGIES.balanced, battle);
      }
      battle.update(1 / 30);
    }
    return battle.getSummary();
  }
  var a = play(2024);
  var b = play(2024);
  assertEqual(a.score, b.score, '分数一致');
  assertEqual(a.baseHp, b.baseHp, '血量一致');
  assertEqual(a.kills, b.kills, '击杀一致');
  assertEqual(a.waveReached, b.waveReached, '波次一致');
});

test('整局：第一关机器人可以通关（主动购买流程跑通）', function () {
  var bots = require(path.join(__dirname, 'bots.js'));
  var summary = bots.runOne('balanced', 0, 1, 300);
  assert(summary.victory, '机器人通关，实际=' + summary.waveReached + '/' + summary.totalWaves);
  assert(summary.charges > 10, '充能循环在跑，实际=' + summary.charges);
  assert(summary.fires > 5, '符印有开火，实际=' + summary.fires);
  assert(summary.spent > 0, '确实花了金币买符印');
});

test('整局：场上一枚符印都没有时必定失败', function () {
  var battle = new Battle({ seed: 1, levelIndex: 0 });
  battle.board.reset();
  var dt = 1 / 30;
  while (!battle.isTerminal() && battle.elapsed < 240) {
    if (battle.state === 'prep') battle.startWave();
    battle.update(dt);
  }
  assert(battle.state === 'defeat', '没有符印会失败，实际=' + battle.state);
});

test('平衡：首领关不同买法结果不同（群伤 / 单体 / 控制治疗 / 手生）', function () {
  var bots = require(path.join(__dirname, 'bots.js'));
  var rows = bots.report({ seeds: 6, level: 5, strategies: ['aoe', 'single', 'support', 'casual'] });
  var rates = {};
  rows.forEach(function (row) { rates[row.strategy] = row.winRate; });
  var values = Object.keys(rates).map(function (key) { return rates[key]; });
  assert(Math.max.apply(null, values) > Math.min.apply(null, values),
    '策略之间有胜率差异: ' + JSON.stringify(rates));
  assert(values.some(function (v) { return v > 0; }), '不是所有策略都 0%');
  assert(values.some(function (v) { return v < 1; }), '不是所有策略都 100%');
  // 手生（不合成、不挑选）明显低于熟练打法，但也不是必败
  assert(rates.casual < rates.aoe || rates.casual < rates.support,
    '手生打法应该更难通关: ' + JSON.stringify(rates));
});

test('平衡：第 6 关在熟练机器人手里可以通关', function () {
  var bots = require(path.join(__dirname, 'bots.js'));
  // 4 个种子太小：v2.13 放慢节奏后单次抽样很容易抽到全胜，
  // 这里用 12 个种子验证「首领关不是白送」这条统计结论。
  var rows = bots.report({ seeds: 12, level: 5, strategies: ['aoe', 'support', 'casual'] });
  var best = Math.max.apply(null, rows.map(function (r) { return r.winRate; }));
  assert(best >= 0.5, '首领关最高胜率至少 50%，实际=' + best);
  var avg = rows.reduce(function (acc, r) { return acc + r.winRate; }, 0) / rows.length;
  assert(avg < 1, '首领关不是白送，平均胜率=' + avg);
});

test('音频：清单内 WAV 均存在且格式合法', function () {
  var fs = require('fs');
  var manifest = require(path.join(__dirname, '../src/audio/manifest.js'));
  assert(manifest.files.length >= 15, '音效数量足够');
  manifest.files.forEach(function (name) {
    var file = path.join(__dirname, '../assets/audio/' + name + '.wav');
    assert(fs.existsSync(file), '存在 ' + name + '.wav');
    var buf = fs.readFileSync(file);
    assertEqual(buf.toString('ascii', 0, 4), 'RIFF', name + ' RIFF 头');
    assertEqual(buf.toString('ascii', 8, 12), 'WAVE', name + ' WAVE 头');
    assertEqual(buf.readUInt16LE(20), 1, name + ' PCM');
    assertEqual(buf.readUInt16LE(22), 1, name + ' 单声道');
    assertEqual(buf.readUInt32LE(24), manifest.sampleRate, name + ' 采样率');
    assertEqual(buf.readUInt16LE(34), 16, name + ' 16bit');
    var samples = buf.readUInt32LE(40) / 2;
    assert(samples > 400, name + ' 时长足够');
  });
});

/* --------------------------- v2.9 符印成长 / 战斗交互 / 护送 --------------------------- */

test('稀有度：白绿蓝橙红彩六档齐备，6 种符印各有品质', function () {
  assertEqual(Config.RARITIES.length, 6, '六档稀有度');
  assertEqual(Config.RARITY_ORDER.length, 6, '稀有度顺序表');
  var ids = {};
  Config.RARITIES.forEach(function (r) {
    assert(r.id && r.name && r.label && r.color && r.ring, r.id + ' 有名称/颜色');
    ids[r.id] = true;
  });
  var tiers = {};
  Config.SIGIL_ORDER.forEach(function (type) {
    var rarity = Config.rarityOf(type);
    assert(rarity, type + ' 有稀有度');
    assert(ids[rarity.id], type + ' 稀有度在表内');
    tiers[rarity.id] = true;
  });
  assert(Object.keys(tiers).length >= 5, '池里至少覆盖 5 档品质，实际=' + Object.keys(tiers).length);
});

test('稀有度：接入升级（越稀有每阶成长越高）', function () {
  // 稀有度加成直接叠加到每阶倍率：彩（火种）> 白（守夜矛）
  assert(Config.growthOf('flame') > Config.growthOf('spear'),
    '彩成长高于白：' + Config.growthOf('flame') + ' vs ' + Config.growthOf('spear'));
  var flame5 = Config.sigilStats('flame', 5).damage;
  var base5 = Math.round(Config.SIGILS.flame.damage * Math.pow(Config.SIGILS.flame.growth, 4));
  assert(flame5 > base5, '5 阶火种吃到稀有度加成: ' + flame5 + ' > ' + base5);
  assertEqual(Config.rarityIndex('flame'), 5, '彩是最高档');
  assertEqual(Config.rarityIndex('spear'), 0, '守夜矛是白档');
});

test('暴击：只有单体符印会暴击，命中被钉住目标概率翻倍', function () {
  assertEqual(Config.critChance('flame', 1, false), 0, '火种不暴击');
  assertEqual(Config.critChance('frost', 5, true), 0, '霜纹不暴击');
  var l1 = Config.critChance('spear', 1, false);
  var l3 = Config.critChance('spear', 3, false);
  var pinned = Config.critChance('spear', 1, true);
  assert(l1 > 0, '矛 1 阶有暴击率');
  assert(l3 > l1, '升级提高暴击率: ' + l3 + ' > ' + l1);
  assertClose(pinned, Math.min(Config.CRIT.max, l1 * Config.CRIT.pinMul), 1e-9,
    '钉住目标暴击率翻倍');
  assert(Config.critChance('spear', 5, true) <= Config.CRIT.max, '暴击率有上限');

  var setup = soloSigil('spear', 0);
  var battle = setup.battle;
  // 固定 rng：必定暴击（next() 返回 0）→ 检查伤害与统计
  battle.rng = { next: function () { return 0; }, int: function () { return 0; }, range: function (a) { return a; } };
  var e = target(battle, 0.2, -1.0);
  var hpBefore = e.hp;
  battle.fireSigil(setup.cell, setup.item, Config.sigilStats('spear', 1));
  for (var i = 0; i < 120 && battle.projectiles.length; i++) battle.updateProjectiles(1 / 60);
  var dealt = hpBefore - e.hp;
  assert(battle.crits >= 1, '记录到暴击次数');
  assert(dealt > Config.sigilStats('spear', 1).damage * 1.5,
    '暴击伤害高于普通伤害: ' + dealt);
});

test('连击：单体符印连续命中同一目标伤害递增并封顶', function () {
  assertClose(Config.comboMul(0), 1, 1e-9, '首击无加成');
  assert(Config.comboMul(1) > 1, '第二击有加成');
  assert(Config.comboMul(2) > Config.comboMul(1), '连击递增');
  assertClose(Config.comboMul(99), 1 + Config.COMBO.cap, 1e-9, '连击封顶');

  var setup = soloSigil('spear', 0);
  var battle = setup.battle;
  var e = target(battle, 0.2, -1.0);
  e.tier = 'normal';
  battle.hitEnemy(e, 10, 'spear', { combo: Config.comboMul(0) });
  assertEqual(e.combo, 1, '第一次命中记 1 连');
  battle.hitEnemy(e, 10, 'spear', { combo: Config.comboMul(1) });
  assertEqual(e.combo, 2, '连续命中叠加');
  battle.hitEnemy(e, 10, 'flame');
  assertEqual(e.combo, 2, '范围伤害不计连击');
  e.comboTimer = 0;
  battle.updateEnemies(1 / 60);
  assertEqual(e.combo, 0, '停火后连击清零');
});

test('钉住：霜纹对已冻结的精英定身，普通怪与首领不吃', function () {
  var setup = soloSigil('frost', 3);
  var battle = setup.battle;
  var elite = battle.spawnEnemy('brute');
  elite.x = 0.3; elite.y = -1.2; elite.hp = 99999; elite.maxHp = 99999;
  var mite = battle.spawnEnemy('mite');
  mite.x = -0.3; mite.y = -1.2; mite.hp = 99999; mite.maxHp = 99999;

  // 第一发只上冻结，不钉
  battle.fireSigil(setup.cell, setup.item, Config.sigilStats('frost', 1));
  assertEqual(elite.pin || 0, 0, '第一发不钉住');
  // 第二发对已冻结目标生效
  battle.fireSigil(setup.cell, setup.item, Config.sigilStats('frost', 1));
  assert(elite.pin > 0, '精英被钉住');
  assertEqual(mite.pin || 0, 0, '普通怪不被钉');
  assert(battle.pins >= 1, '统计到钉住次数');

  // 首领免疫定身
  var bossSetup = soloSigil('frost', 5);
  var bossBattle = bossSetup.battle;
  var boss = bossBattle.spawnEnemy('treant');
  boss.x = 0.2; boss.y = -1.2; boss.hp = 999999; boss.maxHp = 999999;
  bossBattle.fireSigil(bossSetup.cell, bossSetup.item, Config.sigilStats('frost', 1));
  bossBattle.fireSigil(bossSetup.cell, bossSetup.item, Config.sigilStats('frost', 1));
  assertEqual(boss.pin || 0, 0, '首领不吃定身');
});

test('护送：L5 每波放出提灯人，守住灯火后回篝火补耐久，溢出凝成护罩', function () {
  var battle = new Battle({ seed: 5, levelIndex: 4 });
  var rule = battle.level.rule.escort;
  assert(rule, 'L5 配置了护送');
  battle.startWave();
  assertEqual(battle.escorts.length, 1, '开波放出一位提灯人');
  assertEqual(battle.escortSpawned, 1, '统计放行数');

  var escort = battle.escorts[0];
  battle.baseHp = battle.maxHp;             // 满血：补给应该溢出成护罩
  var maxBefore = battle.maxHp;
  // 直接推进到「守灯火」阶段
  var guard = 0;
  while (escort.phase === 'walk' && guard++ < 600) battle.updateEscorts(1 / 60);
  assertEqual(escort.phase, 'hold', '走到结界边开始守灯火');
  assert(battle.lanternLit(), '守灯火时灯火是亮的');

  // 守完 → 回篝火 → 抵达
  guard = 0;
  while (battle.escorts.length && guard++ < 3000) battle.updateEscorts(1 / 60);
  assertEqual(battle.escortArrived, 1, '提灯人抵达');
  assertEqual(battle.maxHp, maxBefore, '不再抬高耐久上限');
  assert(battle.lampShield > 0, '满血送达会把补给凝成护罩: ' + battle.lampShield);
  assert(!battle.lanternLit(), '离场后灯火熄灭');
});

test('提灯护罩：连穿盾的根须也一起吸收', function () {
  var battle = new Battle({ seed: 21, levelIndex: 4 });
  battle.startWave();
  battle.lampShield = 12;
  var hpBefore = battle.baseHp;
  // 蚀根虫带 wardPierce：霜盾挡不住，护罩要挡
  var grub = battle.spawnEnemy('grub');
  grub.x = 0.2; grub.y = -1.8;
  battle.attackCampfire(grub);
  assert(battle.lampShield < 12, '护罩被消耗: ' + battle.lampShield);
  assertEqual(battle.baseHp, hpBefore, '护罩挡住时篝火不掉耐久');
  assert(battle.lampAbsorbed > 0, '统计吸收量');
});

test('月光回响（L5）：月光草开火时，最高阶的矛/弓跟着白打一枪', function () {
  var battle = new Battle({ seed: 31, levelIndex: 4 });
  var layout = battle.layout;
  // 摆一枚月光草 + 一枚 2 阶守夜矛
  var cells = layout.placeable;
  var herbCell = cells[0];
  var spearCell = cells[1];
  battle.board.place(herbCell, battle.board.createItem('herb', 1));
  battle.board.place(spearCell, battle.board.createItem('spear', 2));
  var e = battle.spawnEnemy('mite');
  e.x = 0.2; e.y = -1.4; e.hp = 9999; e.maxHp = 9999;
  var firesBefore = battle.fires;
  var fired = battle.fireSigil(herbCell, battle.board.at(herbCell), Config.sigilStats('herb', 1));
  assert(fired, '满血时月光草现在也会开火');
  assert(battle.fires > firesBefore, '回响让矛也开了一枪');
  assertEqual(battle.herbEchoes, 1, '统计到一次月光回响');
  var lastFire = null;
  for (var i = battle.events.length - 1; i >= 0; i--) {
    if (battle.events[i].t === 'sigilFire' && battle.events[i].type === 'herb') lastFire = battle.events[i];
  }
  assert(lastFire && lastFire.overcharge === spearCell, '事件里带上被回响的格子');
});

test('长夜尾声（L6）：清完但耐久不足 40% 判负', function () {
  var battle = new Battle({ seed: 41, levelIndex: 5 });
  var need = battle.level.rule.finishHp;
  assert(need > 0 && need < 1, 'L6 配了黎明耐久门槛: ' + need);
  battle.wave = battle.totalWaves;
  battle.baseHp = Math.floor(battle.maxHp * (need - 0.1));
  battle.enemies.length = 0;
  battle.spawnQueue.length = 0;
  battle.clearWave();
  assertEqual(battle.state, 'defeat', '耐久不够就天亮火灭');
  assertEqual(battle.defeatReason, 'ember', '失败原因是 ember');

  var ok = new Battle({ seed: 41, levelIndex: 5 });
  ok.wave = ok.totalWaves;
  ok.baseHp = Math.ceil(ok.maxHp * (need + 0.1));
  ok.enemies.length = 0;
  ok.spawnQueue.length = 0;
  ok.clearWave();
  assertEqual(ok.state, 'victory', '耐久达标才算守住');
});

test('护送：提灯人被围攻会掉血，倒下后这一波没有补给', function () {
  var battle = new Battle({ seed: 9, levelIndex: 4 });
  battle.startWave();
  var escort = battle.escorts[0];
  var cfg = battle.level.rule.escort;
  // 造一只贴脸的怪，直接走「围攻提灯人」分支
  var e = battle.spawnEnemy('brute');
  e.x = escort.x;
  e.y = escort.y;
  battle.holdEnemyOnEscort(e, escort, cfg, 1 / 60);
  for (var i = 0; i < 400 && escort.alive; i++) battle.holdEnemyOnEscort(e, escort, cfg, 1);
  assert(!escort.alive, '提灯人会被打死');
  assertEqual(battle.escortLost, 1, '记录损失');
  assertEqual(battle.escortArrived, 0, '倒下不算抵达');
});

test('护送：灯火照亮让单体符印射程更远，群伤符印不吃加成', function () {
  var battle = new Battle({ seed: 11, levelIndex: 4 });
  var rule = battle.level.rule.escort;
  assert(rule.lanternRange > 1, '配置了灯火射程加成');
  // 十字阵第 1 格在 (0,-1)：把目标放在正常射程之外、灯火射程之内
  var cell = battle.layout.placeable[0];
  var stats = Config.sigilStats('spear', 1);
  var normalRange = stats.range * battle.layout.reachScale;
  var litRange = normalRange * rule.lanternRange;
  var dist = (normalRange + litRange) / 2;
  battle.board.reset();
  battle.board.place(cell, battle.board.createItem('spear', 1));
  var far = target(battle, 0, -1 - dist);
  var hpBefore = far.hp;
  assertEqual(battle.fireSigil(cell, battle.board.at(cell), stats), false,
    '没有灯火时打不到射程外的目标');
  assertEqual(far.hp, hpBefore, '目标没有掉血');

  battle.escorts = [{ id: 'L1', alive: true, phase: 'hold', x: 1.7, y: 0, hp: 10, maxHp: 10 }];
  assert(battle.lanternLit(), '灯火亮起');
  assertEqual(battle.fireSigil(cell, battle.board.at(cell), stats), true,
    '灯火下能打到更远的目标');
  for (var i = 0; i < 120 && battle.projectiles.length; i++) battle.updateProjectiles(1 / 60);
  assert(far.hp < hpBefore, '远处目标进入射程');
  // 群伤（火环）不吃灯火射程加成
  assertEqual(Config.SIGILS.flame.kind, 'aoe', '火种是范围符印');
});

test('平衡：第 5 关纯单体（矛+弓）不再是 0%', function () {
  var bots = require(path.join(__dirname, 'bots.js'));
  var pure = bots.STRATEGIES.pure;
  assert(pure, '存在纯单体打法');
  var level = Config.LEVELS[4];
  var loadout = pure.loadout(level);
  assert(level.pool.indexOf('flame') < 0 || loadout.indexOf('flame') < 0, '不带群伤');
  var wins = 0;
  var seeds = 8;
  for (var s = 0; s < seeds; s++) {
    var summary = bots.runOne('pure', 4, 1000 + s * 7919);
    if (summary.victory) wins++;
  }
  assert(wins >= 1, '纯单体在 L5 至少能赢一局，实际=' + wins + '/' + seeds);
});

test('战斗中购买：有空格就能买，棋盘满时靠同种同阶，实在没有才 noRoom', function () {
  var battle = new Battle({ seed: 250, levelIndex: 1, loadout: ['spear', 'bow'] });
  battle.coins = 400;
  battle.startWave();
  var cells = battle.layout.placeable;
  for (var i = 0; i < cells.length; i++) {
    assert(battle.buy('spear', cells[i]).ok, '铺满第 ' + (i + 1) + ' 格');
  }
  assertEqual(battle.board.items().length, cells.length, '棋盘铺满');
  assertEqual(battle.firstEmptyCell(), -1, '没有空格');
  assertEqual(battle.buyBlockReason('spear'), null, '同种 1 阶在场上 → 仍允许买');
  var mergedBuy = battle.buy('spear', cells[0]);
  assert(mergedBuy.ok && mergedBuy.merged, '买下即合成');
  assertEqual(battle.mergeBuys >= 1, true, '记录买下即合成次数');
  // 把场上所有 1 阶都叠成 2 阶后：既没空格，也没有同种同阶可垫
  var guard = 0;
  while (battle.mergeTargetFor('spear') >= 0 && guard < 12) {
    guard++;
    assert(battle.buy('spear', battle.mergeTargetFor('spear')).ok, '继续同种叠阶');
  }
  var hasL1 = battle.board.items().some(function (entry) {
    return entry.item.type === 'spear' && entry.item.level === 1;
  });
  assertEqual(hasL1, false, '场上没有 1 阶矛');
  assertEqual(battle.buyBlockReason('spear'), 'noRoom', '没空格也没有同种同阶 → noRoom');
  assertEqual(battle.buy('spear', cells[0]).reason, 'level', '2 阶格不能再垫 1 阶');
});

test('战斗中购买：仍受本关符印种类上限约束', function () {
  var battle = new Battle({ seed: 251, levelIndex: 1, loadout: ['spear', 'bow'] });
  battle.shopTypes = ['spear', 'bow', 'herb'];
  battle.coins = 500;
  battle.startWave();
  assert(battle.buy('spear', battle.firstEmptyCell()).ok, '第 1 种');
  assert(battle.buy('bow', battle.firstEmptyCell()).ok, '第 2 种（2/2）');
  assertEqual(battle.buy('herb', battle.firstEmptyCell()).reason, 'limitType',
    '战斗中也不能超过种类上限');
  assertEqual(battle.typesOnBoard().length, 2, '场上只有两种');
});

test('后期关卡：种类上限 4/5，棋盘与池配置有变化', function () {
  assertEqual(Config.LEVELS[3].typeLimit, 4, 'L4 上限 4 种');
  assertEqual(Config.LEVELS[4].typeLimit, 4, 'L5 上限 4 种');
  assertEqual(Config.LEVELS[5].typeLimit, 5, 'L6 上限 5 种');
  var layouts = {};
  Config.LEVELS.slice(3).forEach(function (level) { layouts[level.layout] = true; });
  assert(Object.keys(layouts).length >= 2, '后期关卡使用不同棋盘');
  assertEqual(Config.LEVELS[5].layout, 'gap', 'L6 换成缺口棋盘');
  var gap = Config.layoutOf('gap');
  assertEqual(gap.placeable.length, 6, '缺口 3×3 有 6 个可放置格');
  assertEqual(Config.validatePatrol(gap).length, 0, '缺口棋盘巡逻合法');
  var combos = {};
  Config.LEVELS.forEach(function (level) {
    combos[level.pool.slice().sort().join(',') + '|' + level.typeLimit] = true;
  });
  assert(Object.keys(combos).length >= 4, '每关的池/种类组合不完全相同');
});

test('抗性：L5 组合抗（火 + 霜），L6 单抗火，其它伤害不受影响', function () {
  var l5 = new Battle({ seed: 301, levelIndex: 4, loadout: ['spear', 'flame', 'frost'] });
  var e = l5.spawnEnemy('mite');
  e.hp = 5000;
  e.maxHp = 5000;
  var before = e.hp;
  l5.hitEnemy(e, 100, 'flame');
  assertClose(before - e.hp, 70, 0.001, 'L5 火伤 -30%');
  var hp2 = e.hp;
  l5.hitEnemy(e, 100, 'frost');
  assertClose(hp2 - e.hp, 80, 0.001, 'L5 霜伤 -20%（组合抗性）');
  var hp3 = e.hp;
  l5.hitEnemy(e, 100, 'spear');
  assertClose(hp3 - e.hp, 100, 0.001, '同一关的矛不受影响');
  var hp4 = e.hp;
  l5.hitEnemy(e, 2, 'ember');
  assertClose(hp4 - e.hp, 2, 0.001, '篝火反灼不吃抗性');
  assert(l5.resistBlocked >= 50, '抗性削掉的伤害有统计');

  var l6 = new Battle({ seed: 302, levelIndex: 5, loadout: ['flame', 'spear'] });
  var e6 = l6.spawnEnemy('mite');
  e6.hp = 5000;
  e6.maxHp = 5000;
  var h0 = e6.hp;
  l6.hitEnemy(e6, 100, 'flame');
  assertClose(h0 - e6.hp, 60, 0.001, 'L6 火伤 -40%');
  var h2 = e6.hp;
  l6.hitEnemy(e6, 100, 'spear');
  assertClose(h2 - e6.hp, 100, 0.001, '矛不在抗性表里，照常');
});

test('优惠：弓 +20% 伤害 / 暴击 +15% / 单体命中减速，每关最多两项', function () {
  // 关掉暴击随机性，只看固定倍率
  function bowShot(levelIndex) {
    var battle = new Battle({ seed: 310 + levelIndex, levelIndex: levelIndex, loadout: ['bow'] });
    battle.shopTypes = ['bow'];
    battle.coins = 200;
    var cell = battle.layout.placeable[0];
    assert(battle.buy('bow', cell).ok, '买弓');
    var target = battle.spawnEnemy('mite');
    target.x = 1.2;
    target.y = 0;
    target.hp = 100000;
    target.maxHp = 100000;
    battle.rng.next = function () { return 1; };
    battle.fireSigil(cell, battle.board.at(cell), Config.sigilStats('bow', 1));
    assert(battle.projectiles.length > 0, '有弹道');
    return battle.projectiles[0].damage;
  }
  assertClose(bowShot(0), 18, 0.001, '无优惠关卡：基础 18');
  assertClose(bowShot(1), 18 * 1.2, 0.001, 'L2 弓 +20%');

  function spearShot(levelIndex, roll) {
    var battle = new Battle({ seed: 320 + levelIndex, levelIndex: levelIndex, loadout: ['spear'] });
    battle.shopTypes = ['spear'];
    battle.coins = 200;
    var cell = battle.layout.placeable[0];
    assert(battle.buy('spear', cell).ok, '买矛');
    var target = battle.spawnEnemy('mite');
    target.x = 1.2;
    target.y = 0;
    target.hp = 100000;
    target.maxHp = 100000;
    battle.rng.next = function () { return roll; };
    battle.fireSigil(cell, battle.board.at(cell), Config.sigilStats('spear', 1));
    return battle.projectiles[0];
  }
  assertEqual(spearShot(0, 0.2).crit, false, '没有暴击优惠：0.2 不暴击');
  var crit = spearShot(2, 0.2); // L3 critEdge
  assertEqual(crit.crit, true, 'L3 暴击 +15% 后 0.2 也暴击');
  assertClose(crit.damage, 78 * Config.CRIT.mult, 0.001, '暴击 1.8 倍');

  var slowBattle = new Battle({ seed: 330, levelIndex: 3, loadout: ['spear'] });
  var slowEnemy = slowBattle.spawnEnemy('mite');
  slowEnemy.hp = 1000;
  slowBattle.hitEnemy(slowEnemy, 10, 'spear');
  assertClose(slowEnemy.hitSlowTimer, Config.PERKS.chillEdge.slowTime, 1e-9, 'L4 单体命中挂减速');
  assertClose(slowEnemy.hitSlowFactor, Config.PERKS.chillEdge.slowFactor, 1e-9, '减速 30%');
  var plain = new Battle({ seed: 331, levelIndex: 0, loadout: ['spear'] });
  var plainEnemy = plain.spawnEnemy('mite');
  plainEnemy.hp = 1000;
  plain.hitEnemy(plainEnemy, 10, 'spear');
  assertEqual(plainEnemy.hitSlowTimer || 0, 0, '没有优惠的关卡不减速');

  Config.LEVELS.forEach(function (level) {
    var ids = (level.rule && level.rule.perks) || [];
    assert(ids.length <= Config.MAX_PERKS, level.name + ' 最多两项优惠');
    ids.forEach(function (id) { assert(Config.PERKS[id], '优惠 id 合法: ' + id); });
    assertEqual(Config.perksOf(level).length, ids.length, 'perksOf 与配置一致');
  });
  assertEqual(Config.perksOf(Config.LEVELS[5]).length, 2, 'L6 带两项优惠');
  assertEqual(Config.resistOf(Config.LEVELS[5]).length, 1, 'L6 是单抗性');
  assertEqual(Config.resistOf(Config.LEVELS[4]).length, 2, 'L5 是组合抗性');
});

test('祭坛：L7/L9 指定格上买下的符印直接 2 阶，每局一次', function () {
  var battle = new Battle({ seed: 401, levelIndex: 6, loadout: ['spear', 'frost'] });
  battle.coins = 300;
  assertEqual(battle.altarIndex, 5, 'L7 祭坛格为右中（索引 5）');
  var altarCell = battle.altarIndex;
  var first = battle.buy(battle.shopTypes[0], altarCell);
  assert(first.ok && first.altar, '祭坛格买下触发祭坛');
  assertEqual(battle.board.at(altarCell).level, 2, '直接是 2 阶');
  assertEqual(battle.altarUsed, true, '祭坛已使用');
  var other = battle.layout.placeable.filter(function (i) { return i !== altarCell; })[0];
  var second = battle.buy(battle.shopTypes[0], other);
  assert(second.ok && !second.altar, '普通格不再触发');
  assertEqual(battle.board.at(other).level, 1, '普通格是 1 阶');
  // 卖掉祭坛上的符印不会把祭坛还回来
  battle.sell(altarCell);
  var again = battle.buy(battle.shopTypes[0], altarCell);
  assert(again.ok, '祭坛格仍可放');
  assertEqual(battle.board.at(altarCell).level, 1, '祭坛用掉后不再加阶');
  // 没有祭坛的关卡
  var plain = new Battle({ seed: 402, levelIndex: 0, loadout: ['spear'] });
  assertEqual(plain.altarIndex, -1, 'L1 没有祭坛');
});

test('新敌人：壳甲虫 / 游魂 数值合法并进入 L7–L9 波次', function () {
  ['shieldling', 'wisp'].forEach(function (id) {
    var def = Config.ENEMIES[id];
    assert(def, id + ' 已定义');
    assert(def.hp > 0 && def.speed > 0 && def.attackInterval > 0, id + ' 数值合法');
    assert(Config.ENEMY_ORDER.indexOf(id) >= 0, id + ' 进入敌人顺序表');
  });
  assert(Config.ENEMIES.shieldling.knockResist > 0.8, '壳甲虫抗击退');
  assert(Config.ENEMIES.wisp.speed > 1.2, '游魂速度快');
  var used = {};
  Config.LEVELS.forEach(function (level) {
    level.waves.forEach(function (wave) {
      Object.keys(wave).forEach(function (id) { used[id] = true; });
    });
  });
  assert(used.shieldling, '壳甲虫出现在波次里');
  assert(used.wisp, '游魂出现在波次里');
  // 每关的敌人种类要有差异，不是同一套换皮
  var signatures = {};
  Config.LEVELS.forEach(function (level) {
    var ids = {};
    level.waves.forEach(function (wave) {
      Object.keys(wave).forEach(function (id) { ids[id] = true; });
    });
    signatures[Object.keys(ids).sort().join(',')] = true;
  });
  assert(Object.keys(signatures).length >= 5, '至少 5 种不同的敌人组合');
});

test('难度分布：L7–L10 构成后期压力段，规则互不相同', function () {
  var late = Config.LEVELS.slice(6);
  late.forEach(function (level, i) {
    assert(level.hpScale >= 2.6, level.name + ' 后期血量系数');
    assert(level.waves.length >= 5, level.name + ' 至少 5 波');
    assert(level.rule && level.rule.perks && level.rule.perks.length >= 1, level.name + ' 带优惠');
    // 后期压力看「怪量 × 血量系数」，单看系数会被不同波次结构误导
    var enemies = 0;
    level.waves.forEach(function (wave) {
      Object.keys(wave).forEach(function (id) { enemies += wave[id]; });
    });
    assert(enemies >= 100, level.name + ' 后期总怪量 ≥100（实际 ' + enemies + '）');
    var pressure = level.hpScale * enemies;
    if (i > 0) assert(pressure >= 250, level.name + ' 压力足够: ' + Math.round(pressure));
  });
  assertEqual(Config.LEVELS[9].rule.id, 'long-night', 'L10 是终局长夜');
  assertEqual(Config.LEVELS[9].waves.length, 7, 'L10 七波');
  assert(Config.LEVELS[9].rule.finishHp > 0, 'L10 有黎明耐久门槛');
});


test('节奏：英雄与怪物同步放慢，位移/冲撞/动画时钟一致', function () {
  assertEqual(Config.HERO.speed, Config.PACE.heroSpeed, '英雄速度来自 PACE');
  assert(Config.PACE.heroSpeed < 5.2, '英雄比 v2.12 慢');
  assert(Config.PACE.enemyMove < 1 && Config.PACE.enemyAttack > 1, '怪物推进变慢、冲撞间隔变长');
  assertEqual(Config.PACE.enemyAnim, Config.PACE.enemyMove, '走路动画时钟与位移同速（不打滑）');
  var battle = new Battle({ seed: 601, levelIndex: 0 });
  battle.coins = 100;
  battle.startWave();
  var mite = battle.spawnEnemy('mite');
  assertClose(mite.speed, Config.ENEMIES.mite.speed * Config.PACE.enemyMove, 1e-9, '怪速按 PACE 缩放');
  assertClose(mite.attackInterval, Config.ENEMIES.mite.attackInterval * Config.PACE.enemyAttack,
    1e-9, '冲撞间隔按 PACE 缩放');
  // 巡逻一圈的耗时 = 路径长度 / 速度：速度降了，单圈时间相应变长
  var lay = battle.layout;
  var lap = 0;
  for (var i = 0; i < lay.patrol.length; i++) {
    var a = Config.worldOf(lay.patrol[i], lay);
    var b = Config.worldOf(lay.patrol[(i + 1) % lay.patrol.length], lay);
    lap += Math.hypot(a.x - b.x, a.y - b.y);
  }
  var lapTime = lap / Config.HERO.speed;
  var oldLapTime = lap / 5.2;
  assert(lapTime > oldLapTime * 1.1, '单圈时间至少慢 10%（' + oldLapTime.toFixed(1) + 's → ' + lapTime.toFixed(1) + 's）');
  // 时间补偿：「按秒计」的关卡计时跟着怪物一起放宽，否则放慢会偷偷变成加难度
  assertClose(Config.PACE_TIME, 1 / Config.PACE.enemyMove, 1e-9, 'PACE_TIME 与怪物速度互补');
  var L5 = Config.LEVELS[4];
  var lateBattle = new Battle({ seed: 602, levelIndex: 4 });
  assertClose(lateBattle.dawnLeft(), L5.rule.timeLimit * Config.PACE_TIME, 0.001,
    '黎明限时按 PACE_TIME 放宽');
  var boss = lateBattle.spawnEnemy('treant');
  assertClose(boss.enrageAfter, Config.ENEMIES.treant.enrageAfter * Config.PACE_TIME, 1e-9,
    '首领狂暴计时同步放宽');
});

test('天赋：存档容错 / 印记 = 首次通关 ×2 / 升级与免费重置', function () {
  var empty = Talents.parse(null);
  assertEqual(Talents.spent(empty), 0, '空存档不花钱');
  assertEqual(Talents.available(empty, 0), 0, '没通关没有印记');
  assertEqual(Talents.spent(Talents.parse('{oops')), 0, '坏存档退回 0 级');
  assertEqual(Talents.parse({ patrol: 99 }).patrol, 3, '等级夹在 max');
  assertEqual(Talents.parse({ patrol: -2 }).patrol, 0, '负等级归零');
  assertEqual(Talents.available(empty, 3), 6, '3 关 = 6 枚印记');

  var state = Talents.empty();
  var up1 = Talents.upgrade(state, 'patrol', 3);
  assert(up1.ok && up1.cost === 1 && up1.state.patrol === 1, '第 1 级花 1 枚');
  state = up1.state;
  var up2 = Talents.upgrade(state, 'patrol', 3);
  assert(up2.ok && up2.cost === 2, '第 2 级花 2 枚');
  state = up2.state;
  assertEqual(Talents.available(state, 3), 3, '剩余 3 枚');
  var up3 = Talents.upgrade(state, 'patrol', 3);
  assert(up3.ok && up3.cost === 3, '第 3 级花 3 枚');
  state = up3.state;
  assertEqual(Talents.available(state, 3), 0, '印记刚好花完');
  assertEqual(Talents.canUpgrade(state, 'patrol', 3).reason, 'max', '满级不能再升');
  assertEqual(Talents.canUpgrade(state, 'ember', 3).reason, 'marks', '印记不足时拒绝');
  assertEqual(Talents.upgrade(state, 'ember', 3).ok, false, '失败不改状态');

  var reset = Talents.reset();
  assertEqual(Talents.spent(reset), 0, '重置返还全部印记');
  assertEqual(Talents.available(reset, 3), 6, '重置后可用印记恢复');
  assertEqual(Talents.parse(Talents.serialize(state)).patrol, 3, '序列化往返');
  assertEqual(Talents.parseCleared('["L1","L1","L2",3]').length, 2, '通关记录去重/丢弃脏数据');
});

test('天赋：加成进入战斗开局（金币/上限/巡逻速度/符印伤害）', function () {
  var none = new Battle({ seed: 11, levelIndex: 2, loadout: ['spear'] });
  var full = new Battle({
    seed: 11, levelIndex: 2, loadout: ['spear'],
    talents: { patrol: 3, ember: 3, vigil: 3, sigil: 3 }
  });
  assertEqual(full.coins - none.coins, 9, '开局金币 +3×3');
  assertEqual(full.maxHp - none.maxHp, 9, '篝火上限 +3×3');
  assertEqual(full.baseHp, full.maxHp, '开局满耐久');
  assertClose(full.talentPower, 1.03, 1e-9, '符印伤害 +1%×3');

  // 巡逻速度：同样 3 秒，满巡逻天赋走得更远
  var plain = new Battle({ seed: 12, levelIndex: 0, loadout: ['spear'] });
  var fast = new Battle({
    seed: 12, levelIndex: 0, loadout: ['spear'],
    talents: { patrol: 3 }
  });
  plain.state = 'prep';
  fast.state = 'prep';
  for (var i = 0; i < 180; i++) {
    plain.update(1 / 60);
    fast.update(1 / 60);
  }
  assert(fast.hero.walk > plain.hero.walk * 1.03,
    '巡逻天赋让同样时间走得更远: ' + fast.hero.walk.toFixed(2) + ' > ' + plain.hero.walk.toFixed(2));

  // 符印伤害：同一枚 1 阶守夜矛，带天赋的弹道伤害正好 ×1.075
  function shotDamage(talents) {
    var battle = new Battle({ seed: 13, levelIndex: 0, loadout: ['spear'], talents: talents });
    battle.board.reset();
    var cell = battle.layout.placeable[0];
    var item = battle.board.createItem('spear', 1);
    battle.board.place(cell, item);
    var enemy = battle.spawnEnemy('mite');
    enemy.x = 0.2;
    enemy.y = -1.1;
    enemy.hp = 99999;
    enemy.maxHp = 99999;
    battle.projectiles.length = 0;
    assert(battle.fireSigil(cell, item, Config.sigilStats('spear', 1)), '符印能开火');
    return battle.projectiles[0].damage;
  }
  var plainShot = shotDamage(null);
  var talentShot = shotDamage({ sigil: 3 });
  assertClose(talentShot / plainShot, 1.03, 0.002,
    '天赋伤害倍率生效: ' + talentShot.toFixed(2) + ' / ' + plainShot.toFixed(2));
});

test('精英词缀：铁壁 / 疾行 / 再生各有解法，普通怪与首领不带', function () {
  var ids = Object.keys(Config.ELITE_AFFIXES);
  assertEqual(ids.length, 3, '3 种精英词缀');
  ids.forEach(function (id) {
    var def = Config.ELITE_AFFIXES[id];
    assert(def.name && def.label && def.color, id + ' 有名字/单字/颜色');
    assert(def.hpScale > 0 && def.speedScale > 0, id + ' 有血量与速度倍率');
  });

  // 词缀是战斗内独立随机流：同种子可复现
  function spawnSet(seed, count, options) {
    var battle = new Battle({ seed: seed, levelIndex: 6, loadout: ['spear'], affixes: options });
    var out = [];
    for (var i = 0; i < count; i++) {
      var elite = battle.spawnEnemy(i % 2 === 0 ? 'brute' : 'shaman');
      out.push(elite.affix || '');
    }
    return out;
  }
  var first = spawnSet(31, 20);
  var again = spawnSet(31, 20);
  assertEqual(first.join(','), again.join(','), '同种子词缀序列一致');
  assert(first.some(function (id) { return id; }), '精英会带词缀');
  assert(first.indexOf('') >= 0, '不是每只精英都带词缀（概率 75%）');
  var off = spawnSet(31, 20, false);
  assert(off.every(function (id) { return id === ''; }), 'affixes:false 时全部不带');

  // 三种词缀的数值与解法
  var battle = new Battle({ seed: 32, levelIndex: 6, loadout: ['spear'] });
  var found = { iron: null, swift: null, regen: null };
  var plain = new Battle({ seed: 33, levelIndex: 6, loadout: ['spear'], affixes: false });
  var plainBrute = plain.spawnEnemy('brute');
  for (var i = 0; i < 400; i++) {
    var elite = battle.spawnEnemy('brute');
    if (elite.affix && !found[elite.affix]) found[elite.affix] = elite;
    if (found.iron && found.swift && found.regen) break;
  }
  assert(found.iron && found.swift && found.regen, '三种词缀都能出现');
  assertEqual(found.iron.maxHp, Math.round(plainBrute.maxHp * 1.45), '铁壁血量 ×1.45');
  assertClose(found.iron.speed / plainBrute.speed, 0.85, 1e-6, '铁壁推进 ×0.85');
  assertClose(found.iron.slowResist, Config.ENEMIES.brute.slowResist + 0.5, 1e-9,
    '铁壁减速抗性 +0.5');
  assertEqual(found.swift.maxHp, Math.round(plainBrute.maxHp * 0.8), '疾行血量 ×0.8');
  assertClose(found.swift.speed / plainBrute.speed, 1.35, 1e-6, '疾行推进 ×1.35');
  assertEqual(found.regen.regen, 0.02, '再生每秒回 2%');

  // 再生：没被冻住会回血，冻住时停
  var regenBattle = new Battle({ seed: 34, levelIndex: 6, loadout: ['spear'] });
  var regen = regenBattle.spawnEnemy('brute');
  while (regen.affix !== 'regen') regen = regenBattle.spawnEnemy('brute');
  regenBattle.enemies = [regen];
  regen.hp = regen.maxHp * 0.5;
  regenBattle.updateEnemies(1);
  assert(regen.hp > regen.maxHp * 0.51, '没被冻住时回血: ' + regen.hp.toFixed(1));
  regen.frozen = 3;
  var frozenHp = regen.hp;
  regenBattle.updateEnemies(0.5);
  assertClose(regen.hp, frozenHp, 1e-6, '冻住时不再回血');

  // 普通怪与首领不带词缀
  var normalBattle = new Battle({ seed: 35, levelIndex: 6, loadout: ['spear'] });
  var normal = normalBattle.spawnEnemy('mite');
  var boss = normalBattle.spawnEnemy('treant');
  assert(!normal.affix, '普通怪不带词缀');
  assert(!boss.affix, '首领不带词缀');
});

test('棋盘：8 种形态，环廊/窄道/错位真正进入关卡且格子仍可点', function () {
  var ids = Config.LAYOUTS.map(function (l) { return l.id; });
  ['full3', 'cross', 'hedge', 'gap', 'gate', 'stagger', 'ring', 'lane'].forEach(function (id) {
    assert(ids.indexOf(id) >= 0, '缺棋盘 ' + id);
  });
  var ring = Config.layoutOf('ring');
  assertEqual(ring.cols * ring.rows, 15, '环廊是 5×3');
  assertEqual(ring.placeable.length, 10, '环廊 10 个可放置格');
  assertEqual(Config.validatePatrol(ring).length, 0, '环廊巡逻合法（不踏火）');
  var stagger = Config.layoutOf('stagger');
  assertEqual(stagger.placeable.length, 5, '错位 5 个可放置格');
  assertEqual(Config.validatePatrol(stagger).length, 0, '错位巡逻合法（不踏火）');
  var lane = Config.layoutOf('lane');
  assertEqual(lane.cols * lane.rows, 12, '窄道是 3×4');
  assertEqual(lane.placeable.length, 9, '窄道 9 个可放置格');
  assertEqual(Config.validatePatrol(lane).length, 0, '窄道巡逻合法（不踏火）');
  assert(lane.rows > lane.cols, '窄道是竖着的走廊');
  // 大棋盘的格子尺寸：缩了但仍在 44px 以上（竖屏可点）
  Layout.setLayout('ring');
  var cell = Layout.cellRect(ring.patrol[0]);
  assert(cell.w >= 44, '环廊格子 ≥44px（实际 ' + cell.w + '）');
  Layout.setLayout('lane');
  var laneCell = Layout.cellRect(lane.patrol[0]);
  assert(laneCell.w >= 44, '窄道格子 ≥44px（实际 ' + laneCell.w + '）');
  Layout.setLayout('cross');

  assertEqual(Config.LEVELS.length, 13, '共 13 关');
  assertEqual(Config.LEVELS[10].layout, 'ring', 'L11 用环廊');
  assertEqual(Config.LEVELS[11].layout, 'stagger', 'L12 用错位');
  assert(Config.LEVELS[11].rule.altar, 'L12 带祭坛');
  assertEqual(Config.LEVELS[12].layout, 'lane', 'L13 用窄道');
  assertEqual(Config.LEVELS[12].rule.affixChance, 1, 'L13 精英 100% 带词缀');
  // 13 关里不能有两关配置完全一样
  var signatures = {};
  Config.LEVELS.forEach(function (level) {
    var sig = [level.layout, level.typeLimit, level.countLimit, level.rule.id,
      JSON.stringify(level.rule.resist || {}), (level.rule.perks || []).join('+')].join('|');
    signatures[sig] = (signatures[sig] || 0) + 1;
  });
  Object.keys(signatures).forEach(function (sig) {
    assertEqual(signatures[sig], 1, '关卡配置重复: ' + sig);
  });
});

test('失败诊断：六种输法各自给出一句人话 + 一条建议', function () {
  function defeat(levelIndex, loadout) {
    var battle = new Battle({ seed: 1, levelIndex: levelIndex, loadout: loadout });
    battle.state = 'defeat';
    return battle;
  }
  // 1) 黎明限时
  var dawn = defeat(4, ['spear', 'spear']);
  dawn.defeatReason = 'dawn';
  dawn.wave = 3;
  assertEqual(dawn.diagnose().code, 'dawn', '天亮失败 → dawn');
  // 2) 黎明耐久门槛
  var ember = defeat(5, ['spear', 'spear']);
  ember.defeatReason = 'ember';
  ember.baseHp = 20;
  var emberDiag = ember.diagnose();
  assertEqual(emberDiag.code, 'ember', '耐久不达标 → ember');
  assert(emberDiag.line.indexOf('需要') >= 0, '写清黎明耐久门槛: ' + emberDiag.line);
  // 3) 钱没花出去
  var hoard = defeat(0, ['spear', 'spear']);
  hoard.coins = 57;
  assertEqual(hoard.diagnose().code, 'hoard', '剩 57 币 → hoard');
  assert(hoard.diagnose().title.indexOf('57') >= 0, '诊断里带具体余烬数');
  // 4) 铺满但不合成（先买再判负：结束后不能再买）
  var noMerge = new Battle({ seed: 1, levelIndex: 0, loadout: ['spear', 'spear'] });
  noMerge.coins = 99;
  noMerge.buy('spear', 0);
  noMerge.buy('spear', 1);
  noMerge.coins = 0;
  noMerge.state = 'defeat';
  var noMergeDiag = noMerge.diagnose();
  assertEqual(noMergeDiag.code, 'no-merge', '两枚 1 阶可合 → no-merge');
  assertEqual(noMergeDiag.focus, 'merge', '建议方向是合成');
  // 5) 有霜纹池却没带霜纹 + 精英词缀
  var noControl = new Battle({ seed: 1, levelIndex: 3, loadout: ['spear', 'spear'] });
  noControl.coins = 0;
  noControl.buy('spear', 0);
  noControl.affixSpawns = 3;
  noControl.state = 'defeat';
  assertEqual(noControl.diagnose().code, 'no-control', 'L4 有霜纹池却没霜纹 → no-control');
  // 6) 兜底：输出不够
  var thin = defeat(0, ['spear', 'spear']);
  thin.coins = 0;
  thin.wave = 2;
  assertEqual(thin.diagnose().code, 'thin-dps', '都没命中 → thin-dps');
  // 7) 胜利也有一句复盘
  var win = new Battle({ seed: 1, levelIndex: 0, loadout: ['spear', 'spear'] });
  win.state = 'victory';
  assertEqual(win.diagnose().code, 'clear', '胜利 → clear');
  // 8) 结算摘要里带诊断（UI 直接读这一份）
  var summary = thin.getSummary();
  assert(!!summary.diagnosis, 'getSummary 带 diagnosis');
  assertEqual(summary.diagnosis.code, thin.diagnose().code, '摘要与实时诊断一致');
  assert(typeof summary.coins === 'number', '摘要带剩余金币（诊断要用）');
});

test('符印羁绊：交叉火力 / 霜火 / 守望 各自生效', function () {
  // 配置层：三对组合与「没凑齐就没有」
  assertEqual(Config.synergyOf(['spear', 'bow'])[0].id, 'crossfire', '矛+弓 → 交叉火力');
  assertEqual(Config.synergyOf(['flame', 'frost'])[0].id, 'frostfire', '火+霜 → 霜火');
  assertEqual(Config.synergyOf(['herb', 'haste'])[0].id, 'vigil', '草+铃 → 守望');
  assertEqual(Config.synergyOf(['spear', 'flame']).length, 0, '没凑齐就没有羁绊');

  function prepare(levelIndex, types) {
    var battle = new Battle({ seed: 7, levelIndex: levelIndex, loadout: types });
    battle.state = 'prep';
    battle.coins = 999;
    for (var i = 0; i < types.length; i++) {
      battle.buy(types[i], battle.firstEmptyCell());
    }
    return battle;
  }
  function itemCell(battle, type) {
    var items = battle.board.items();
    for (var i = 0; i < items.length; i++) {
      if (items[i].item.type === type) return items[i].index;
    }
    return -1;
  }
  function lineOf(battle, index, count) {
    var cell = Config.worldOf(index, battle.layout);
    var list = [];
    for (var i = 0; i < count; i++) {
      var e = battle.spawnEnemy('mite');
      e.x = cell.x + 0.3 + i * 0.25;
      e.y = cell.y + 0.1;
      list.push(e);
    }
    return list;
  }

  // 交叉火力：多贯穿 1 个目标，并把连击上限抬到 0.54（L3 的池子里同时有矛和弓）
  var solo = prepare(2, ['spear']);
  lineOf(solo, itemCell(solo, 'spear'), 4);
  solo.drainEvents();
  var soloAt = itemCell(solo, 'spear');
  solo.fireSigil(soloAt, solo.board.at(soloAt), Config.sigilStats('spear', 1));
  var soloFire = solo.drainEvents().filter(function (e) { return e.t === 'sigilFire'; })[0];
  assertEqual(soloFire.shots, 2, '单独守夜矛贯穿 2 个');
  var duo = prepare(2, ['spear', 'bow']);
  var duoAt = itemCell(duo, 'spear');
  lineOf(duo, duoAt, 4);
  duo.drainEvents();
  duo.fireSigil(duoAt, duo.board.at(duoAt), Config.sigilStats('spear', 1));
  var duoFire = duo.drainEvents().filter(function (e) { return e.t === 'sigilFire'; })[0];
  assertEqual(duoFire.shots, 2, '矛的贯穿数不变（改的是伤害）');
  assertEqual(duo.projectiles[0].synCombo, 0.18, '连击上限加成写进弹道');
  assert(Math.abs(duo.projectiles[1].damage / solo.projectiles[1].damage - 1.2) < 1e-9,
    '守夜矛伤害 +20%');

  // 月牙弓：交叉火力下多射 1 箭
  var bowSolo = prepare(2, ['bow']);
  lineOf(bowSolo, itemCell(bowSolo, 'bow'), 5);
  bowSolo.drainEvents();
  var bowAt = itemCell(bowSolo, 'bow');
  bowSolo.fireSigil(bowAt, bowSolo.board.at(bowAt), Config.sigilStats('bow', 1));
  var bowSoloFire = bowSolo.drainEvents().filter(function (e) { return e.t === 'sigilFire'; })[0];
  assertEqual(bowSoloFire.shots, 3, '单独月牙弓射 3 箭');
  // 羁绊的「多 1 箭」只对 2 阶以上生效：奖励合成，而不是白送 1 星铺场
  var bowDuo = prepare(2, ['spear', 'bow']);
  lineOf(bowDuo, itemCell(bowDuo, 'bow'), 5);
  var bowDuoAt = itemCell(bowDuo, 'bow');
  bowDuo.board.at(bowDuoAt).level = 2;
  bowDuo.drainEvents();
  bowDuo.fireSigil(bowDuoAt, bowDuo.board.at(bowDuoAt), Config.sigilStats('bow', 2));
  var bowDuoFire = bowDuo.drainEvents().filter(function (e) { return e.t === 'sigilFire'; })[0];
  assertEqual(bowDuoFire.shots, 4, '交叉火力下 2 阶月牙弓射 4 箭');
  var bowDuoLow = prepare(2, ['spear', 'bow']);
  lineOf(bowDuoLow, itemCell(bowDuoLow, 'bow'), 5);
  var bowLowAt = itemCell(bowDuoLow, 'bow');
  bowDuoLow.drainEvents();
  bowDuoLow.fireSigil(bowLowAt, bowDuoLow.board.at(bowLowAt), Config.sigilStats('bow', 1));
  assertEqual(bowDuoLow.drainEvents().filter(function (e) {
    return e.t === 'sigilFire';
  })[0].shots, 3, '1 阶月牙弓不吃额外箭（要先合成）');

  // 霜火：同样的火环，对冻住的目标多 35%（L4 的池子里有火与霜）
  function frostFireTest(withFrost) {
    var battle = prepare(3, withFrost ? ['flame', 'frost'] : ['flame']);
    var e = battle.spawnEnemy('mite');
    e.x = 0.2;
    e.y = 0.2;
    e.hp = 9999;
    e.maxHp = 9999;
    e.frozen = 5;
    var at = itemCell(battle, 'flame');
    battle.fireSigil(at, battle.board.at(at), Config.sigilStats('flame', 1));
    return 9999 - e.hp;
  }
  var plainFlame = frostFireTest(false);
  var steamFlame = frostFireTest(true);
  assert(Math.abs(steamFlame / plainFlame - 1.35) < 0.01,
    '霜火对冻结目标 ×1.35（' + plainFlame + ' → ' + steamFlame + '）');

  // 守望：治疗 +25%（L5 的池子里有草与铃）
  function healTest(withHaste) {
    var battle = prepare(4, withHaste ? ['herb', 'haste'] : ['herb']);
    battle.baseHp = 30;
    var at = itemCell(battle, 'herb');
    battle.fireSigil(at, battle.board.at(at), Config.sigilStats('herb', 1));
    return battle.baseHp - 30;
  }
  var plainHeal = healTest(false);
  var vigilHeal = healTest(true);
  assert(vigilHeal > plainHeal, '守望让治疗更多（' + plainHeal + ' → ' + vigilHeal + '）');
  assert(Math.abs(vigilHeal / plainHeal - 1.25) < 0.06, '治疗量约 +25%');

  // 结算摘要里带羁绊，UI 与测试都读这一份
  var summary = duo.getSummary();
  assert(summary.synergies.indexOf('crossfire') >= 0, 'getSummary 带 synergies');
});

cases.forEach(function (item) {
  try {
    item.fn();
    passed++;
    console.log('  ✓ ' + item.name);
  } catch (error) {
    failed++;
    console.error('  ✗ ' + item.name);
    console.error('    ' + error.message);
  }
});

console.log('\n' + passed + ' passed, ' + failed + ' failed, ' + cases.length + ' total');
process.exit(failed === 0 ? 0 : 1);

/**
 * 核心规则 headless 测试（无浏览器、无抖音运行时）。
 * 覆盖：充能循环、不同充能需求、满充攻击、加速 buff、关卡携带限制、
 * 新符印引导只出现一次、合成充能规则、怪物三档与进场路径。
 * 用法：node test/run-tests.js
 */
'use strict';

var path = require('path');
var Config = require(path.join(__dirname, '../src/core/config.js'));
var Rng = require(path.join(__dirname, '../src/core/rng.js'));
var Board = require(path.join(__dirname, '../src/core/board.js'));
var Sigils = require(path.join(__dirname, '../src/core/sigils.js'));
var Battle = require(path.join(__dirname, '../src/core/battle.js'));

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

function advance(battle, seconds, onTick) {
  var dt = 1 / 60;
  var steps = Math.round(seconds / dt);
  for (var i = 0; i < steps; i++) {
    if (onTick && i % 6 === 0) onTick(battle, i * dt);
    battle.update(dt);
    if (battle.isTerminal()) break;
  }
}

function playBot(battle, maxSeconds) {
  var dt = 1 / 30;
  var botTimer = 0;
  var elapsed = 0;
  while (!battle.isTerminal() && elapsed < (maxSeconds || 300)) {
    botTimer += dt;
    elapsed += dt;
    if (botTimer >= 0.35) {
      botTimer = 0;
      if (battle.coins >= battle.buyCost()) {
        for (var i = 0; i < 9; i++) {
          if (battle.board.isEmpty(i)) {
            battle.buy(i);
            break;
          }
        }
      }
      var pairs = battle.board.mergeablePairs();
      if (pairs.length > 0) battle.merge(pairs[0][0], pairs[0][1]);
      if (battle.hornCooldown <= 0 && battle.enemies.length >= 4) battle.useHorn();
    }
    battle.update(dt);
  }
  return battle.getSummary();
}

/** 清空棋盘后只放一枚指定符印在 0 号格，方便做充能断言 */
function soloSigil(type, levelIndex) {
  var battle = new Battle({ seed: 3, levelIndex: levelIndex || 0, loadout: [type] });
  battle.board.reset();
  battle.baseHp = 50;
  var item = battle.board.createItem(type, 1);
  battle.board.place(0, item);
  battle.projectiles.length = 0;
  battle.fires = 0;
  return { battle: battle, item: item };
}

function target(battle, x, y) {
  var e = battle.spawnEnemy('mite');
  e.x = x === undefined ? 0.2 : x;
  e.y = y === undefined ? -1.1 : y;
  e.hp = 999999;
  e.maxHp = 999999;
  return e;
}

/* ------------------------------ 配置 / 守夜符池 ------------------------------ */

test('配置：守夜符池数据驱动（6 种，充能需求有区分）', function () {
  assert(Config.SIGIL_ORDER.length >= 6, '至少 6 种守夜符，实际=' + Config.SIGIL_ORDER.length);
  var needs = {};
  Config.SIGIL_ORDER.forEach(function (type) {
    var def = Config.SIGILS[type];
    assert(def, type + ' 有定义');
    assert(def.need >= 2, type + ' 有充能需求');
    assert(def.name && def.kind && def.tag, type + ' 名称/类型/标签齐全');
    assert(def.effect && def.chargeTip, type + ' 有效果与充能说明');
    needs[def.need] = true;
    var l1 = Config.sigilStats(type, 1);
    var l2 = Config.sigilStats(type, 2);
    assert(l1.need === def.need, type + ' stats 带需求');
    var power1 = l1.kind === 'heal' ? l1.heal : (l1.damage || l1.buffScale || 1);
    var power2 = l2.kind === 'heal' ? l2.heal : (l2.damage || l2.buffScale || 1);
    assert(power2 > power1, type + ' 升级后强度提升');
  });
  assert(Object.keys(needs).length >= 3, '充能需求至少 3 种不同数值');
  Config.SIGIL_ORDER.forEach(function (type) {
    var def = Config.SIGILS[type];
    assert(def.chargeTip.indexOf(String(def.need)) >= 0,
      type + ' 的引导文案与充能需求一致: ' + def.chargeTip);
  });
});

test('关卡：6 关、符印池逐步解锁、每关波数与上限明确', function () {
  assert(Config.LEVELS.length >= 5, '至少 5 关');
  var lastPoolSize = 0;
  Config.LEVELS.forEach(function (level, index) {
    assert(level.waves.length >= 3, '第 ' + (index + 1) + ' 关至少 3 波');
    assert(level.pool.length >= 1, '有符印池');
    assert(level.typeLimit >= 1 && level.countLimit >= level.typeLimit,
      '种类/数量上限合法');
    assert(level.startCoins > 0 && level.hpScale > 0, '有初始金币与血量系数');
    level.pool.forEach(function (type) {
      assert(Config.SIGILS[type], '池内符印合法: ' + type);
    });
    assert(level.pool.length >= lastPoolSize, '符印池只增不减');
    lastPoolSize = level.pool.length;
  });
  assertEqual(Config.LEVELS[0].pool.length, 1, '第一关只有 1 种符印');
  assertEqual(Config.LEVELS[0].typeLimit, 1, '第一关种类上限 1');
  assert(Config.LEVELS[Config.LEVELS.length - 1].pool.length >= 6, '最后一关解锁全部符印');
});

test('关卡：难度按心流曲线（前段短、后段长，后段有精英/首领）', function () {
  var waveCounts = Config.LEVELS.map(function (level) { return level.waves.length; });
  assert(waveCounts[0] <= waveCounts[waveCounts.length - 1], '首关波数不多于末关');
  assert(waveCounts[waveCounts.length - 1] >= 5, '末关至少 5 波');
  var last = Config.LEVELS[Config.LEVELS.length - 1].waves.slice(-1)[0];
  assert(last.treant >= 1, '最后一波有首领');
  var eliteLevels = 0;
  Config.LEVELS.forEach(function (level) {
    var has = level.waves.some(function (comp) { return comp.brute || comp.shaman; });
    if (has) eliteLevels++;
  });
  assert(eliteLevels >= 3, '精英在后段关卡登场');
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

test('棋盘：初始化中心为篝火，其余为空', function () {
  var board = new Board();
  assertEqual(board.slots.length, 9, '9 格');
  assert(board.isCampfire(Config.CAMPFIRE_INDEX), '中心是篝火');
  assertEqual(board.items().length, 0, '初始没有道具');
  assert(!board.isEmpty(Config.CAMPFIRE_INDEX), '篝火格不可放置');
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

/* ------------------------------ 合成充能规则 ------------------------------ */

test('合成充能：按比例合并（平均取整），上限 need-1，绝不溢出', function () {
  assertEqual(Config.MERGE_CHARGE_RULE, 'proportional', '规则写死为按比例');
  assertEqual(Sigils.mergeCharge('spear', 0, 1), 0, '0+1 平均向下取整为 0');
  assertEqual(Sigils.mergeCharge('spear', 1, 1), 1, '1+1 → 1');
  assertEqual(Sigils.mergeCharge('flame', 2, 2), 2, '2+2 → 2（不超过 need-1）');
  assertEqual(Sigils.mergeCharge('flame', 1, 2), 1, '1+2 → 1');
  assertEqual(Sigils.mergeCharge('flame', 2, 1), 1, '顺序无关');
  assertEqual(Sigils.mergeCharge('flame', 3, 3), 2, '满充合并也被限制在 need-1');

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

test('开局：按关卡携带符印上场，并产出一次引导事件', function () {
  var battle = new Battle({ seed: 9, levelIndex: 1, loadout: ['spear', 'bow'] });
  assertEqual(battle.levelIndex, 1, '关卡索引');
  assertEqual(battle.totalWaves, Config.LEVELS[1].waves.length, '波数来自关卡');
  assertEqual(battle.board.items().length, 2, '携带的符印已上场');
  assertEqual(battle.coins, Config.LEVELS[1].startCoins, '初始金币来自关卡');
  var events = battle.drainEvents();
  var intros = events.filter(function (e) { return e.t === 'sigilIntro'; });
  assertEqual(intros.length, 2, '每种符印一次引导');
  assertEqual(intros[0].type, 'spear', '按携带顺序');
});

test('购买：只用本关携带的符印，受数量/种类上限限制', function () {
  var battle = new Battle({ seed: 99, levelIndex: 0 });
  assertEqual(battle.buyCost(), 6, '首购 6');
  assertEqual(battle.buy(1).reason, 'limitCount', '数量上限拦截');

  var level2 = new Battle({ seed: 99, levelIndex: 1, loadout: ['spear', 'bow'] });
  level2.coins = 200;
  level2.board.remove(0);
  level2.board.remove(2);
  var result = level2.buy(0);
  assert(result.ok, '空格可召唤');
  assertEqual(level2.coins, 200 - result.cost, '扣除金币');
  assert(['spear', 'bow'].indexOf(result.type) >= 0, '类型来自携带池');
  level2.buy(1);
  level2.buy(3);
  assertEqual(level2.buy(5).reason, 'limitCount', '数量上限 3');
});

test('购买：种类上限只统计不同种类', function () {
  var battle = new Battle({ seed: 4, levelIndex: 2, loadout: ['spear', 'bow', 'herb'] });
  battle.board.reset();
  battle.board.place(0, battle.board.createItem('spear', 1));
  battle.board.place(1, battle.board.createItem('bow', 1));
  assertEqual(battle.buyBlockReason('herb'), 'limitType', '第三种被种类上限拦住');
  assertEqual(battle.buyBlockReason('spear'), null, '已有种类仍可继续召唤');
  battle.coins = 500;
  assertEqual(battle.buy(3).ok, true, '同种仍可召唤');
  battle.board.place(5, battle.board.createItem('herb', 1));
  battle.board.place(6, battle.board.createItem('herb', 1));
  assertEqual(battle.buyBlockReason('spear'), 'limitCount', '数量上限优先拦截');
});

test('充能：踩上符印格 +1，充满即开火并清空', function () {
  var setup = soloSigil('spear');
  var battle = setup.battle;
  var item = setup.item;
  var need = Config.SIGILS.spear.need;

  battle.onHeroEnter({ index: 0 });
  assertEqual(item.charge, 1, '踩一次 +1');
  assertEqual(battle.projectiles.length, 0, '没充满不开火');

  target(battle);
  battle.onHeroEnter({ index: 0 });
  assertEqual(item.charge, 0, '充满后清空');
  assertEqual(battle.fires, 1, '只开火一次');
  assert(battle.projectiles.length > 0, '产生弹道');
});

test('充能：空格不充能、不产生开火', function () {
  var battle = new Battle({ seed: 5, levelIndex: 2, loadout: ['spear'] });
  battle.board.remove(0);
  var before = battle.charges;
  battle.onHeroEnter({ index: 0 });
  battle.onHeroEnter({ index: 1 });
  assertEqual(battle.charges, before, '空格不计充能');
  assertEqual(battle.fires, 0, '没有开火');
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

    for (var i = 0; i < need - 1; i++) battle.onHeroEnter({ index: 0 });
    assertEqual(item.charge, need - 1, type + ' 差一次充满');
    assertEqual(battle.fires, 0, type + ' 未充满不开火');
    battle.onHeroEnter({ index: 0 });
    assertEqual(battle.fires, 1, type + ' 第 ' + need + ' 次开火');
    assertEqual(item.charge, 0, type + ' 开火后清空');
  });
  assert(Object.keys(needs).length >= 3, '需求数值有区分');
});

test('充能：满充但没目标时待命，出现目标后立即开火', function () {
  var setup = soloSigil('bow');
  var battle = setup.battle;
  var item = setup.item;
  for (var i = 0; i < Config.SIGILS.bow.need + 3; i++) battle.onHeroEnter({ index: 0 });
  assertEqual(item.charge, Config.SIGILS.bow.need, '保持满充');
  assertEqual(battle.fires, 0, '没有目标不开火');
  target(battle);
  battle.onHeroEnter({ index: 0 });
  assertEqual(battle.fires, 1, '出现目标即开火');
});

test('治疗符：充满后修复篝火，满耐久时待命', function () {
  var setup = soloSigil('herb');
  var battle = setup.battle;
  battle.baseHp = battle.maxHp;
  for (var i = 0; i < Config.SIGILS.herb.need; i++) battle.onHeroEnter({ index: 0 });
  assertEqual(battle.fires, 0, '满耐久不浪费充能');
  battle.baseHp = 40;
  battle.onHeroEnter({ index: 0 });
  assert(battle.baseHp > 40, '修复篝火');
  assert(battle.baseHp <= battle.maxHp, '不超过上限');
});

test('疾行符：充满后给守夜人加速，到时恢复', function () {
  var setup = soloSigil('haste');
  var battle = setup.battle;
  var stats = Config.sigilStats('haste', 1);
  for (var i = 0; i < stats.need; i++) battle.onHeroEnter({ index: 0 });
  assert(battle.heroBuffTimer > 0, '获得加速 buff');
  assertClose(battle.hero.speedScale, stats.buffScale, 0.001, '移速提升');
  battle.state = 'prep';
  battle.phaseTimer = 999;
  // 移除符印，避免守夜人继续踩格把 buff 续上
  battle.board.reset();
  advance(battle, stats.buffTime + 0.3);
  assertEqual(battle.heroBuffTimer, 0, 'buff 到点结束');
  assertClose(battle.hero.speedScale, 1, 0.001, '移速恢复');
});

test('疾行符：加速期间踩格更快（连锁）', function () {
  function entriesIn(seconds, buffed) {
    var battle = new Battle({ seed: 8, levelIndex: 5, loadout: ['spear'] });
    battle.state = 'prep';
    battle.phaseTimer = 999;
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
  for (var i = 0; i < Config.SIGILS.frost.need; i++) battle.onHeroEnter({ index: 0 });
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
    assert(def.attackInterval > 0, type + ' 有攻击间隔');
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

test('怪物：进场路径明显变长（从森林边缘到结界）', function () {
  var battle = new Battle({ seed: 5, levelIndex: 0 });
  var minPath = 999;
  for (var i = 0; i < 40; i++) {
    var e = battle.spawnEnemy('mite');
    battle.enemies.pop();
    var dist = Math.sqrt(e.x * e.x + e.y * e.y);
    assertEqual(e.y < 0, true, '从森林边缘（上半圈）出场');
    minPath = Math.min(minPath, dist - Config.LEAK_RADIUS);
  }
  // 棋盘缩小后，直线进场距离至少 2 个世界单位（≈ 2 个格子边长）
  assert(minPath >= 2, '进场路径足够长，最短=' + minPath.toFixed(2));
  assert(Config.SPAWN_RY > Config.LEAK_RADIUS * 2.5, '出生点远离结界');
});

test('怪物：抵达结界后驻留并按攻击间隔冲撞篝火', function () {
  var battle = new Battle({ seed: 8, levelIndex: 0 });
  battle.board.reset();                 // 排除携带符印的干扰，只看驻环行为
  battle.state = 'fighting';
  battle.spawnQueue = [];
  var enemy = battle.spawnEnemy('mite');
  enemy.x = 1.6;
  enemy.y = 0;
  battle.update(1 / 60);
  assertEqual(enemy.state, 'attack', '抵达结界后停下');
  assertEqual(battle.baseHp, 100, '首次冲撞需要等待攻击间隔');
  advance(battle, Config.ENEMIES.mite.attackInterval + 0.2);
  assert(battle.baseHp < 100, '按间隔造成伤害');
  var hits = battle.campfireHits;
  advance(battle, Config.ENEMIES.mite.attackInterval);
  assert(battle.campfireHits > hits, '会持续多次冲撞');
  assertEqual(battle.enemies.length, 1, '冲撞后怪物仍留在场上');
});

test('篝火耐久归零判负', function () {
  var battle = new Battle({ seed: 8, levelIndex: 0 });
  battle.board.reset();
  battle.state = 'fighting';
  battle.spawnQueue = [];
  battle.baseHp = 2;
  var enemy = battle.spawnEnemy('mite');
  enemy.x = 1.6;
  enemy.y = 0;
  advance(battle, Config.ENEMIES.mite.attackInterval + 0.2);
  assertEqual(battle.state, 'defeat', '篝火熄灭');
  assertEqual(battle.baseHp, 0, '血量归零');
});

test('贴脸怪物会被篝火反灼（防止永久僵持）', function () {
  var battle = new Battle({ seed: 15, levelIndex: 0 });
  battle.board.reset();
  battle.state = 'fighting';
  battle.spawnQueue = [];
  var enemy = battle.spawnEnemy('mite');
  enemy.x = 1.6;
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

test('确定性：同种子 + 同操作 = 同结果', function () {
  var a = new Battle({ seed: 2024, levelIndex: 2 });
  var b = new Battle({ seed: 2024, levelIndex: 2 });
  var summaryA = playBot(a, 200);
  var summaryB = playBot(b, 200);
  assertEqual(summaryA.score, summaryB.score, '分数一致');
  assertEqual(summaryA.baseHp, summaryB.baseHp, '血量一致');
  assertEqual(summaryA.kills, summaryB.kills, '击杀一致');
  assertEqual(summaryA.waveReached, summaryB.waveReached, '波次一致');
});

test('整局模拟：第一关机器人可以通关', function () {
  var battle = new Battle({ seed: 1, levelIndex: 0 });
  var summary = playBot(battle, 300);
  assert(summary.victory, '机器人通关，实际=' + JSON.stringify(summary));
  assert(summary.charges > 10, '充能循环在跑，实际=' + summary.charges);
  assert(summary.fires > 5, '符印有开火，实际=' + summary.fires);
});

test('整局模拟：场上一枚符印都没有时必定失败', function () {
  var battle = new Battle({ seed: 1, levelIndex: 0 });
  battle.board.reset();                 // 空场：只靠篝火反灼撑不住
  advance(battle, 240);
  assert(battle.state === 'defeat', '没有符印会失败，实际=' + battle.state);
});

test('巡逻：连续移动，格心不停顿（最多 1 帧静止）', function () {
  var battle = new Battle({ seed: 31, levelIndex: 2, loadout: ['spear'] });
  battle.state = 'prep';
  battle.phaseTimer = 999;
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
  assert(entries >= 7, '3 秒内至少进入 7 个格子，实际=' + entries);
});

test('巡逻：渲染插值 alpha 在 0..1，主角 prevX 跟随逻辑步', function () {
  var battle = new Battle({ seed: 32, levelIndex: 0, loadout: ['spear'] });
  battle.state = 'prep';
  battle.phaseTimer = 999;
  battle.update(1 / 60);
  var hero = battle.hero;
  assert(battle.alpha >= 0 && battle.alpha < 1.0001, 'alpha 合法，实际=' + battle.alpha);
  var moved = Math.abs(hero.x - hero.prevX) + Math.abs(hero.y - hero.prevY);
  assert(moved <= 0.2, '单步位移不会跳格，实际=' + moved);
});

/* --------------------------- 关卡平衡 --------------------------- */

test('平衡：第 6 关在熟练机器人手里可以通关（不要把首领关做成死墙）', function () {
  var bots = require(path.join(__dirname, 'bots.js'));
  var results = [1000, 8919, 16838].map(function (seed) {
    return bots.runOne('balanced', 5, seed);
  });
  var wins = results.filter(function (r) { return r.victory; }).length;
  assert(wins >= 2, '3 个种子里至少赢 2 次，实际=' + wins);
  var avgHp = results.reduce(function (a, r) { return a + r.baseHp; }, 0) / results.length;
  assert(avgHp > 0, '通关时有剩余耐久');
});

test('平衡：难度曲线不是线性堆怪（第 4 关峰值、第 5 关缓冲）', function () {
  var level4 = Config.LEVELS[3];
  var level5 = Config.LEVELS[4];
  assert(level4.hpScale >= level5.hpScale, '峰值关血量系数不低于缓冲关');
  assert(level5.pool.length > level4.pool.length, '缓冲关提供更多解法');
  assert(Config.LEVELS.every(function (l) { return l.pool.length <= 6 && l.countLimit <= 6; }),
    '关卡池与携带上限在可控范围');
});

/* --------------------------- 巡逻 / 引导 / 存档辅助 --------------------------- */

test('巡逻：主角在棋盘内圈走动，只按进入格子触发', function () {
  var battle = new Battle({ seed: 21, levelIndex: 2 });
  battle.phaseTimer = 999;
  advance(battle, 8);
  assert(battle.hero.entries >= 3, '至少进入 3 个格子，实际=' + battle.hero.entries);
  assert(Math.abs(battle.hero.x) <= 1.001 && Math.abs(battle.hero.y) <= 1.001,
    '主角在棋盘内圈（格心）而不是棋盘外');
  var events = battle.drainEvents();
  var enters = events.filter(function (e) { return e.t === 'heroEnter'; });
  var steps = events.filter(function (e) { return e.t === 'heroStep'; });
  assert(enters.length >= 3, '有进入格子事件');
  assert(steps.length >= 1, '有脚步事件');
  assert(enters.length <= 40, '进入事件不是逐帧触发，实际=' + enters.length);
  enters.forEach(function (e) {
    assert(Config.HERO.path.indexOf(e.index) >= 0, '进入的是内圈格子');
    assert(e.reaction === 'monster' || e.reaction === 'sigil' || e.reaction === 'campfire',
      '反应类型合法');
  });
});

test('巡逻：反应优先级 怪物 > 符印 > 篝火', function () {
  var battle = new Battle({ seed: 22, levelIndex: 0 });
  var hero = battle.hero;
  hero.x = 1;
  hero.y = 0;
  hero.index = 5;
  var empty = hero.resolveReaction({ enemies: [], board: battle.board });
  assertEqual(empty.kind, 'campfire', '空格反应为篝火');

  battle.board.place(5, battle.board.createItem('spear', 1));
  var sigil = hero.resolveReaction({ enemies: [], board: battle.board });
  assertEqual(sigil.kind, 'sigil', '有符印时反应为符印');
  assertEqual(sigil.type, 'spear', '记录符印类型');

  var enemy = { alive: true, id: 99, x: 1.4, y: 0, type: 'mite', tier: 'normal' };
  var monster = hero.resolveReaction({ enemies: [enemy], board: battle.board });
  assertEqual(monster.kind, 'monster', '怪物相邻优先级最高');
  assertEqual(monster.enemyId, 99, '记录怪物 id');
});

test('引导：新符印只弹一次（已看过的类型不再入队）', function () {
  var battle = new Battle({
    seed: 2, levelIndex: 5, loadout: ['spear', 'bow', 'flame', 'herb']
  });
  var intros = battle.drainEvents().filter(function (e) { return e.t === 'sigilIntro'; });
  assertEqual(intros.length, 4, '携带 4 种 → 4 次引导');
  var seen = [];
  intros.forEach(function (e) { seen.push(e.type); });
  assertEqual(Sigils.pendingIntros(seen, ['spear', 'bow']).length, 0, '看过的类型不再引导');
  assertEqual(Sigils.pendingIntros(seen, ['haste']).length, 1, '新类型会入队');
  assertEqual(Sigils.pendingIntros([], ['spear', 'spear']).length, 1, '同类型去重');
  assertEqual(Sigils.pendingIntros([], ['bogus']).length, 1, '非法类型不会崩溃');
  assertEqual(Sigils.parseSeen('spear,bow,bogus').length, 2, '解析时过滤非法值');
  assertEqual(Sigils.serializeSeen(['spear', 'spear', 'frost']), 'spear,frost', '序列化去重');
});

test('携带：关卡池 / 种类 / 数量校验与默认携带', function () {
  var L1 = Config.LEVELS[0];
  var ok = Sigils.validateLoadout(L1, ['spear', 'spear']);
  assert(ok.ok && ok.count === 2 && ok.types === 1, '合法携带');
  assertEqual(Sigils.validateLoadout(L1, ['spear', 'spear', 'spear']).reason, 'count',
    '超过数量上限');
  assertEqual(Sigils.validateLoadout(L1, ['bow']).reason, 'pool', '不在本关池内');
  assertEqual(Sigils.validateLoadout(L1, []).reason, 'empty', '不能空手');

  var L2 = Config.LEVELS[1];
  assert(Sigils.validateLoadout(L2, ['spear', 'bow', 'spear']).ok, '两种三枚合法');
  assertEqual(Sigils.validateLoadout(L2, ['spear', 'bow', 'flame']).reason, 'pool',
    '火焰不在第二关池内');
  Config.LEVELS.forEach(function (level) {
    var loadout = Sigils.defaultLoadout(level);
    assert(Sigils.validateLoadout(level, loadout).ok,
      level.name + ' 默认携带合法: ' + loadout.join(','));
  });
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

/* -------------------------------- 执行 -------------------------------- */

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

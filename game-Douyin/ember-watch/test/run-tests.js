/**
 * 核心规则 headless 测试（无浏览器、无抖音运行时）。
 * 用法：node test/run-tests.js
 */
'use strict';

var path = require('path');
var Config = require(path.join(__dirname, '../src/core/config.js'));
var Rng = require(path.join(__dirname, '../src/core/rng.js'));
var Board = require(path.join(__dirname, '../src/core/board.js'));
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

/* ------------------------------ 配置 / 随机 ------------------------------ */

test('配置：四类守夜符与六波敌人', function () {
  assertEqual(Config.ITEM_ORDER.length, 4, '四种守夜符');
  assertEqual(Config.WAVES.length, Config.TOTAL_WAVES, '六波');
  Config.ITEM_ORDER.forEach(function (type) {
    var l1 = Config.itemStats(type, 1);
    var l2 = Config.itemStats(type, 2);
    assert(l1 && l2, type + ' 有 1/2 级属性');
    var power1 = l1.kind === 'heal' ? l1.heal : l1.damage;
    var power2 = l2.kind === 'heal' ? l2.heal : l2.damage;
    assert(power2 > power1, type + ' 升级后强度提升');
  });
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

/* --------------------------------- 战斗 --------------------------------- */

test('购买：扣费、随机类型、空格限制与余额限制', function () {
  var battle = new Battle({ seed: 99 });
  var before = battle.coins;
  var result = battle.buy(0);
  assert(result.ok, '购买成功');
  assertEqual(battle.coins, before - result.cost, '扣除金币');
  assertEqual(battle.board.at(0).level, 1, '初始 1 级');
  assert(Config.ITEM_ORDER.indexOf(result.type) >= 0, '类型合法');
  assertEqual(battle.buy(0).reason, 'occupied', '已占用拒绝');
  assertEqual(battle.buy(Config.CAMPFIRE_INDEX).reason, 'campfire', '篝火格拒绝');
  battle.coins = 0;
  assertEqual(battle.buy(1).reason, 'coins', '金币不足拒绝');
});

test('购买：价格随次数上涨且有上限', function () {
  assertEqual(Config.buyCost(0), 6, '首购 6');
  assertEqual(Config.buyCost(3), 8, '第四次 8');
  assert(Config.buyCost(100) <= 16, '价格有上限');
});

test('合成事件与等级上限', function () {
  var battle = new Battle({ seed: 5 });
  battle.board.place(0, battle.board.createItem('bow', 1));
  battle.board.place(1, battle.board.createItem('bow', 1));
  var result = battle.merge(0, 1);
  assert(result.ok && result.level === 2, '合成到 2 级');
  var events = battle.drainEvents();
  assert(events.some(function (e) { return e.t === 'merge' && e.level === 2; }), '产生 merge 事件');
  assertEqual(battle.drainEvents().length, 0, '事件被清空');
});

test('波次：准备结束后开战，敌人出场', function () {
  var battle = new Battle({ seed: 3 });
  assertEqual(battle.state, 'prep', '初始准备');
  battle.phaseTimer = 0;
  battle.update(1 / 60);
  assertEqual(battle.state, 'fighting', '进入战斗');
  assertEqual(battle.waveTotal, Config.waveSize(1), '本波总数正确');
  advance(battle, 1.2);
  assert(battle.enemies.length > 0, '已有敌人出场');
});

test('波次：一支守夜矛可以击杀苔团', function () {
  var battle = new Battle({ seed: 11 });
  battle.coins = 100;
  battle.buy(0);
  battle.board.at(0).type = 'spear';
  battle.board.at(0).cd = 0;
  battle.phaseTimer = 0;
  battle.update(1 / 60);
  advance(battle, 12);
  assert(battle.kills > 0, '至少击杀 1 个');
  assert(battle.coins > 0, '获得金币');
});

test('怪物驻留结界，按攻击间隔反复冲撞篝火', function () {
  var battle = new Battle({ seed: 8 });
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
  var battle = new Battle({ seed: 8 });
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
  var battle = new Battle({ seed: 15 });
  battle.state = 'fighting';
  battle.spawnQueue = [];
  var enemy = battle.spawnEnemy('mite');
  enemy.x = 1.6;
  enemy.y = 0;
  var hp0 = enemy.hp;
  advance(battle, 1.2);
  assert(enemy.hp < hp0, '站在环上的怪物持续掉血');
  advance(battle, 12);
  assert(!enemy.alive, '最终被篝火反灼击杀');
});

test('治疗：月光草修复篝火且不超过上限', function () {
  var battle = new Battle({ seed: 2 });
  battle.board.place(0, battle.board.createItem('herb', 1));
  battle.board.at(0).cd = 0;
  battle.baseHp = battle.maxHp - 2;
  battle.update(1 / 60);
  assert(battle.baseHp > battle.maxHp - 2, '已治疗');
  assert(battle.baseHp <= battle.maxHp, '不超过上限');
});

test('号角：减速敌人并进入冷却', function () {
  var battle = new Battle({ seed: 4 });
  var first = battle.useHorn();
  assert(first.ok, '首次可用');
  assertClose(battle.hornCooldown, Config.HORN_COOLDOWN, 0.01, '进入冷却');
  assertClose(battle.slowTimer, Config.HORN_SLOW_TIME, 0.01, '产生减速');
  assertEqual(battle.useHorn().reason, 'cooldown', '冷却中拒绝');
  advance(battle, Config.HORN_COOLDOWN + 0.5);
  assertEqual(battle.useHorn().ok, true, '冷却结束可再用');
});

test('通关：清空第六波后判定胜利', function () {
  var battle = new Battle({ seed: 6 });
  battle.wave = Config.TOTAL_WAVES;
  battle.waveCleared = Config.TOTAL_WAVES - 1;
  battle.state = 'fighting';
  battle.spawnQueue = [];
  battle.enemies = [];
  battle.waveTotal = 1;
  battle.step(1 / 60);
  assertEqual(battle.state, 'victory', '胜利');
  assert(battle.getScore() >= 600, '含通关奖励');
});

test('确定性：同种子 + 同操作 = 同结果', function () {
  var a = new Battle({ seed: 2024 });
  var b = new Battle({ seed: 2024 });
  var summaryA = playBot(a, 200);
  var summaryB = playBot(b, 200);
  assertEqual(summaryA.score, summaryB.score, '分数一致');
  assertEqual(summaryA.baseHp, summaryB.baseHp, '血量一致');
  assertEqual(summaryA.kills, summaryB.kills, '击杀一致');
  assertEqual(summaryA.waveReached, summaryB.waveReached, '波次一致');
});

test('整局模拟：主动购买+合成可以通关', function () {
  var battle = new Battle({ seed: 1 });
  var summary = playBot(battle, 300);
  assert(summary.victory, '机器人通关，实际=' + JSON.stringify(summary));
  assert(summary.kills > 20, '有击杀');
});

test('整局模拟：完全不操作必定失败', function () {
  var battle = new Battle({ seed: 1 });
  advance(battle, 180);
  assert(battle.state === 'defeat', '不操作会失败');
  assert(battle.kills <= 3, '没有防御塔时击杀只来自篝火反灼，实际=' + battle.kills);
});

test('得分：击杀 / 波次 / 剩余篝火累加', function () {
  var battle = new Battle({ seed: 1 });
  battle.kills = 10;
  battle.waveCleared = 2;
  battle.baseHp = 50;
  battle.state = 'fighting';
  assertEqual(battle.getScore(), 10 * 10 + 2 * 150 + 200, '公式正确');
});


/* ------------------------------ 怪物 / 巡逻 / 音频 ------------------------------ */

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
    var stats = Config.enemyStats(type, 1);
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

test('怪物：波次包含组合与档位升级，最后一波有首领', function () {
  Config.WAVES.forEach(function (comp, index) {
    var total = 0;
    var kinds = 0;
    for (var type in comp) {
      assert(Config.ENEMIES[type], '第 ' + (index + 1) + ' 波类型合法');
      total += comp[type];
      kinds++;
    }
    assert(total > 0, '第 ' + (index + 1) + ' 波非空');
    if (index >= 3) assert(kinds >= 4, '后段波次有组合');
  });
  var last = Config.WAVES[Config.WAVES.length - 1];
  assert(last.treant >= 1, '最后一波有首领');
  var eliteWaves = 0;
  Config.WAVES.forEach(function (comp) {
    if (comp.brute || comp.shaman) eliteWaves++;
  });
  assert(eliteWaves >= 2, '精英在后段波次登场');
  var scaled = Config.enemyStats('mite', 6);
  assert(scaled.hp > Config.ENEMIES.mite.hp, '波次提升怪物血量');
});

test('击退：普通怪被推开，首领抗性更高', function () {
  var battle = new Battle({ seed: 12 });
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

test('巡逻：主角沿外圈进入格子并产出进入事件', function () {
  var battle = new Battle({ seed: 21 });
  battle.phaseTimer = 999;
  advance(battle, 6);
  assert(battle.hero.entries >= 2, '至少进入 2 个格子');
  var events = battle.drainEvents();
  var enters = events.filter(function (e) { return e.t === 'heroEnter'; });
  var steps = events.filter(function (e) { return e.t === 'heroStep'; });
  assert(enters.length >= 2, '有进入格子事件');
  assert(steps.length >= 1, '有脚步事件');
  assert(enters.length <= 12, '进入事件不是逐帧触发，实际=' + enters.length);
  enters.forEach(function (e) {
    assert(Config.HERO.path.indexOf(e.index) >= 0, '进入的是外圈格子');
    assert(e.reaction === 'monster' || e.reaction === 'sigil' || e.reaction === 'campfire',
      '反应类型合法');
  });
  assert(Math.abs(battle.hero.x) > 1.2 || Math.abs(battle.hero.y) > 1.2,
    '主角走在棋盘外圈而不是格子里');
});

test('巡逻：反应优先级 怪物 > 符印 > 篝火', function () {
  var battle = new Battle({ seed: 22 });
  var hero = battle.hero;
  hero.x = 1.46;
  hero.y = 0;
  hero.index = 5;
  var empty = hero.resolveReaction({ enemies: [], board: battle.board });
  assertEqual(empty.kind, 'campfire', '空格反应为篝火');

  battle.board.place(5, battle.board.createItem('spear', 1));
  var sigil = hero.resolveReaction({ enemies: [], board: battle.board });
  assertEqual(sigil.kind, 'sigil', '有符印时反应为符印');
  assertEqual(sigil.type, 'spear', '记录符印类型');

  var enemy = { alive: true, id: 99, x: 1.6, y: 0, type: 'mite', tier: 'normal' };
  var monster = hero.resolveReaction({ enemies: [enemy], board: battle.board });
  assertEqual(monster.kind, 'monster', '怪物相邻优先级最高');
  assertEqual(monster.enemyId, 99, '记录怪物 id');
});

test('音频：清单内 WAV 均存在且格式合法', function () {
  var fs = require('fs');
  var manifest = require(path.join(__dirname, '../src/audio/manifest.js'));
  assert(manifest.files.length >= 12, '音效数量足够');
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

/**
 * 核心规则单测：五条升级线、刷怪/拍击节奏、金币闭环、连击暴击、离线、存档、确定性。
 * 运行：node test/core.test.js
 */
'use strict';

var assert = require('assert');
var CONFIG = require('../src/core/config.js');
var RNG = require('../src/core/rng.js');
var Economy = require('../src/core/economy.js');
var Game = require('../src/core/game.js');
var Save = require('../src/core/save.js');
var Levels = require('../src/core/levels.js');
var Geom = require('../src/render/geom.js');
var Sim = require('../tools/sim-campaign.js');

var passed = 0;
var failed = 0;
var cases = [];

function test(name, fn) {
  cases.push({ name: name, fn: fn });
}

function run() {
  for (var i = 0; i < cases.length; i++) {
    var c = cases[i];
    try {
      c.fn();
      passed++;
      console.log('  ✓ ' + c.name);
    } catch (error) {
      failed++;
      console.log('  ✗ ' + c.name + '\n    ' + (error && error.message));
    }
  }
  console.log('\n核心单测：' + passed + ' 通过 / ' + failed + ' 失败');
  if (failed) process.exit(1);
}

function fresh(seed) {
  return new Game({ seed: seed === undefined ? 20261215 : seed });
}

function clearWorld(game) {
  game.villagers = [];
  game.spawnTimer = 9999;
  for (var i = 0; i < game.palms.length; i++) {
    game.palms[i].cd = 9999;
    game.palms[i].active = false;
  }
}

function put(game, type, x, z) {
  var v = game.spawnVillager(type || 'normal');
  v.x = x;
  v.z = z;
  return v;
}

function forceSlap(game, x, z) {
  game.resolvePalm({ targetX: x, targetZ: z, lane: 0 });
}

/* ------------------------------------------------------------------ */

test('初始状态符合需求：1 掌 / 1 秒，1 小人 / 2 秒，每只 3 金币', function () {
  var g = fresh();
  assert.strictEqual(g.palmCooldown(), 1);
  assert.strictEqual(g.palmCount(), 1);
  assert.strictEqual(g.spawnInterval(), 2);
  assert.strictEqual(g.spawnBatch(), 1);
  assert.strictEqual(g.villagerGold(), 3);
  assert.strictEqual(g.gold, 0);
  assert.strictEqual(g.palms.length, 1);
});

test('RNG 同种子可复现，不同种子不同', function () {
  var a = new RNG(42);
  var b = new RNG(42);
  var c = new RNG(43);
  var sa = [];
  var sb = [];
  for (var i = 0; i < 12; i++) {
    sa.push(a.next());
    sb.push(b.next());
  }
  assert.deepStrictEqual(sa, sb);
  assert.notStrictEqual(new RNG(43).next(), new RNG(44).next());
  assert.ok(c.next() >= 0 && c.next() < 1);
});

test('五条升级线价格严格递增且满级返回 Infinity', function () {
  for (var i = 0; i < Economy.ORDER.length; i++) {
    var key = Economy.ORDER[i];
    var def = Economy.get(key);
    for (var lv = 1; lv < def.max; lv++) {
      var now = Economy.cost(key, lv);
      var next = Economy.cost(key, lv + 1);
      assert.ok(isFinite(now) && now > 0, key + ' Lv' + lv + ' 价格无效');
      assert.ok(next > now, key + ' 价格未递增：' + now + ' → ' + next);
    }
    assert.strictEqual(Economy.cost(key, def.max), Infinity);
  }
});

test('五条升级线效果方向正确且有下限/上限', function () {
  assert.ok(Economy.value('palmSpeed', 2) < Economy.value('palmSpeed', 1));
  assert.strictEqual(Economy.value('palmSpeed', 99), 0.3);
  assert.strictEqual(Economy.value('palmCount', 1), 1);
  assert.strictEqual(Economy.value('palmCount', 6), 6);
  assert.ok(Economy.value('spawnRate', 2) < Economy.value('spawnRate', 1));
  assert.strictEqual(Economy.value('spawnRate', 99), 0.35);
  assert.strictEqual(Economy.value('spawnCount', 1), 1);
  assert.strictEqual(Economy.value('spawnCount', 6), 6);
  assert.ok(Economy.value('goldValue', 2) > Economy.value('goldValue', 1));
  assert.strictEqual(Economy.value('goldValue', 25), 75);
});

test('金币不足不能购买；购买后扣款且等级 +1；满级拒绝', function () {
  var g = fresh();
  var price = g.costOf('palmSpeed');
  var bad = g.buy('palmSpeed');
  assert.strictEqual(bad.ok, false);
  assert.strictEqual(bad.reason, 'gold');
  g.debugAddGold(price);
  var good = g.buy('palmSpeed');
  assert.strictEqual(good.ok, true);
  assert.strictEqual(good.cost, price);
  assert.strictEqual(g.gold, 0);
  assert.strictEqual(g.upgrades.palmSpeed, 2);
  g.debugAddGold(9999999);
  for (var i = g.upgrades.palmCount; i < Economy.get('palmCount').max; i++) {
    assert.strictEqual(g.buy('palmCount').ok, true);
  }
  var maxed = g.buy('palmCount');
  assert.strictEqual(maxed.ok, false);
  assert.strictEqual(maxed.reason, 'max');
  assert.strictEqual(g.palms.length, Economy.get('palmCount').max);
});

test('小人按 2 秒节奏刷新（首批 0.9 秒）', function () {
  var g = fresh(7);
  var times = [];
  var last = 0;
  for (var i = 0; i < 60 * 12; i++) {
    var before = g.events.length;
    g.step(1 / 60);
    for (var j = before; j < g.events.length; j++) {
      if (g.events[j].type === 'spawn') times.push(g.time);
    }
  }
  assert.ok(times.length >= 5, '刷新次数不足：' + times.length);
  for (var k = 1; k < times.length; k++) {
    var gap = times[k] - times[k - 1];
    assert.ok(Math.abs(gap - 2) < 0.08, '刷新间隔异常：' + gap.toFixed(3));
  }
});

test('巴巴掌按 1 秒节奏落下', function () {
  var g = fresh(11);
  var times = [];
  for (var i = 0; i < 60 * 7; i++) {
    var before = g.events.length;
    g.step(1 / 60);
    for (var j = before; j < g.events.length; j++) {
      if (g.events[j].type === 'slap') times.push(g.time);
    }
  }
  assert.ok(times.length >= 5, '拍击次数不足：' + times.length);
  for (var k = 1; k < times.length; k++) {
    var gap = times[k] - times[k - 1];
    assert.ok(Math.abs(gap - 1) < 0.08, '拍击间隔异常：' + gap.toFixed(3));
  }
});

test('升级巴掌速度真的加快拍击', function () {
  var slow = fresh(3);
  var fast = fresh(3);
  fast.debugAddGold(100000);
  for (var i = 0; i < 9; i++) fast.buy('palmSpeed');
  var slowSlaps = 0;
  var fastSlaps = 0;
  for (var s = 0; s < 60 * 6; s++) {
    slow.step(1 / 60);
    fast.step(1 / 60);
    slowSlaps += countEvents(slow, 'slap');
    fastSlaps += countEvents(fast, 'slap');
  }
  assert.ok(fastSlaps > slowSlaps * 1.8, '加速无效：' + slowSlaps + ' → ' + fastSlaps);
});

test('升级巴掌数量真的多出手掌', function () {
  var g = fresh();
  assert.strictEqual(g.palms.length, 1);
  g.debugAddGold(1000000);
  g.buy('palmCount');
  assert.strictEqual(g.palms.length, 2);
  g.buy('palmCount');
  assert.strictEqual(g.palms.length, 3);
  for (var i = 0; i < 10; i++) g.buy('palmCount');
  assert.strictEqual(g.palms.length, 6);
});

test('升级刷新速度缩短出怪间隔', function () {
  var g = fresh();
  var before = g.spawnInterval();
  g.debugAddGold(1000000);
  g.buy('spawnRate');
  assert.ok(g.spawnInterval() < before, '刷新间隔没有下降');
});

test('升级刷新数量让同一批出更多小人', function () {
  var g = fresh();
  clearWorld(g);
  var made = g.spawnWave();
  assert.strictEqual(made.length, 1);
  g.debugAddGold(1000000);
  g.buy('spawnCount');
  clearWorld(g);
  made = g.spawnWave();
  assert.strictEqual(made.length, 2);
});

test('升级金币收益让每只小人更值钱', function () {
  var a = fresh(5);
  var b = fresh(5);
  b.debugAddGold(1000000);
  b.buy('goldValue');
  b.buy('goldValue');
  clearWorld(a);
  clearWorld(b);
  a.rng.chance = function () { return false; };
  b.rng.chance = function () { return false; };
  put(a, 'normal', -1.35, 2);
  put(b, 'normal', -1.35, 2);
  forceSlap(a, -1.35, 2);
  forceSlap(b, -1.35, 2);
  assert.ok(b.gold > a.gold, '收益升级无效：' + a.gold + ' vs ' + b.gold);
});

test('巴掌只拍打击区，后排小人安全', function () {
  var g = fresh(9);
  clearWorld(g);
  put(g, 'normal', -1.35, 5.2);
  var target = g.chooseTarget(g.palms[0]);
  assert.strictEqual(target.empty, true, '不应锁定后排小人');
});

test('拍扁给金币、连击增长、连击超时归零', function () {
  var g = fresh(2);
  clearWorld(g);
  g.rng.chance = function () { return false; };
  put(g, 'normal', -1.35, 1.8);
  forceSlap(g, -1.35, 1.8);
  assert.strictEqual(g.stats.kills, 1);
  assert.strictEqual(g.gold, 3);
  assert.strictEqual(g.combo, 1);
  assert.ok(Math.abs(g.comboMultiplier() - 1.015) < 1e-9);
  for (var s = 0; s < 26; s++) g.step(0.1);
  assert.strictEqual(g.combo, 0);
});

test('壮汉需要三掌，金币只在死亡时结算', function () {
  var g = fresh(4);
  clearWorld(g);
  g.rng.chance = function () { return false; };
  var v = put(g, 'tank', -1.35, 1.6);
  assert.strictEqual(v.hp, 3);
  forceSlap(g, -1.35, 1.6);
  assert.strictEqual(g.villagers.length, 1);
  assert.strictEqual(g.gold, 0);
  forceSlap(g, -1.35, 1.6);
  assert.strictEqual(g.villagers.length, 1);
  assert.strictEqual(g.gold, 0);
  forceSlap(g, -1.35, 1.6);
  assert.strictEqual(g.villagers.length, 0);
  assert.ok(g.gold >= 9);
});

test('暴击 8 倍且只由概率决定', function () {
  var g = fresh(8);
  clearWorld(g);
  g.rng.chance = function () { return true; };
  put(g, 'normal', -1.35, 1.8);
  forceSlap(g, -1.35, 1.8);
  assert.strictEqual(g.stats.crits, 1);
  assert.strictEqual(g.gold, 24);
});

test('连击上限 100，倍率 2.5 倍封顶', function () {
  var g = fresh(6);
  clearWorld(g);
  g.combo = 100;
  assert.ok(Math.abs(g.comboMultiplier() - 2.5) < 1e-9);
  g.rng.chance = function () { return false; };
  put(g, 'normal', -1.35, 1.8);
  forceSlap(g, -1.35, 1.8);
  assert.strictEqual(g.combo, 100);
});

test('成就按击杀人头解锁并永久加成', function () {
  var g = fresh();
  clearWorld(g);
  g.stats.kills = 25;
  g.checkAchievements();
  assert.strictEqual(g.achievements.kills25, true);
  assert.ok(Math.abs(g.achievementBonus() - 0.05) < 1e-9);
  var events = g.drainEvents().filter(function (e) { return e.type === 'achievement'; });
  assert.strictEqual(events.length, 1);
});

test('离线收益 1 小时有收益，2 小时封顶，回拨时间无收益', function () {
  var g = fresh();
  var now = 1700000000000;
  var one = g.computeOffline(now - 3600 * 1000, now);
  assert.ok(one && one.gold > 0);
  assert.strictEqual(one.capped, false);
  var ten = g.computeOffline(now - 10 * 3600 * 1000, now);
  assert.ok(ten && ten.capped);
  assert.strictEqual(ten.cappedSeconds, CONFIG.offline.capSeconds);
  assert.ok(ten.gold >= one.gold * 2);
  assert.strictEqual(g.computeOffline(now - 30 * 1000, now), null);
  assert.strictEqual(g.computeOffline(now + 5000, now), null);
});

test('离线收益随升级提高', function () {
  var a = fresh();
  var b = fresh();
  b.debugAddGold(1000000);
  for (var i = 0; i < 5; i++) {
    b.buy('goldValue');
    b.buy('spawnRate');
    b.buy('palmSpeed');
  }
  var now = 1700000000000;
  var ra = a.computeOffline(now - 3600 * 1000, now);
  var rb = b.computeOffline(now - 3600 * 1000, now);
  assert.ok(rb.gold > ra.gold * 1.5, '离线收益未随升级增长');
});

test('存档序列化 / 读取保持进度，坏档安全降级', function () {
  var g = fresh(12);
  g.debugAddGold(12345);
  g.buy('spawnRate');
  g.buy('goldValue');
  g.stats.kills = 33;
  g.stats.totalGold = 777;
  g.achievements.kills25 = true;
  g.stats.bestCombo = 17;
  var data = g.serialize(1700000000000);
  assert.strictEqual(data.v, 4);
  var h = fresh(99);
  h.loadObject(data);
  assert.strictEqual(h.gold, g.gold);
  assert.deepStrictEqual(h.upgrades, g.upgrades);
  assert.strictEqual(h.stats.kills, 33);
  assert.strictEqual(h.achievements.kills25, true);
  assert.strictEqual(h.stats.bestCombo, 17);
  assert.strictEqual(h.palms.length, h.palmCount());

  var weird = fresh();
  weird.loadObject({ v: 1, gold: 'oops', upgrades: { palmSpeed: 999 }, kills: -4, achievements: 'x' });
  assert.strictEqual(weird.gold, 0);
  assert.strictEqual(weird.upgrades.palmSpeed, Economy.get('palmSpeed').max);
  assert.strictEqual(weird.stats.kills, 0);
});

test('Save 读写与非法 JSON 容错', function () {
  var store = {};
  var storage = {
    get: function (k) { return store[k] === undefined ? null : store[k]; },
    set: function (k, v) { store[k] = v; },
    remove: function (k) { delete store[k]; }
  };
  var g = fresh();
  g.debugAddGold(88);
  assert.strictEqual(Save.write(storage, g.serialize(1)), true);
  var data = Save.read(storage);
  assert.ok(data && data.gold === 88);
  store[CONFIG.saveKey] = '{bad json';
  assert.strictEqual(Save.read(storage), null);
  assert.strictEqual(Save.clear(storage), true);
  assert.strictEqual(Save.read(storage), null);
});

test('确定性：同种子 + 同操作 = 同快照', function () {
  function run(seed) {
    var g = fresh(seed);
    for (var i = 0; i < 60 * 90; i++) {
      g.step(1 / 60);
      if (i % 120 === 0) {
        var keys = ['spawnRate', 'goldValue', 'palmSpeed', 'spawnCount'];
        for (var k = 0; k < keys.length; k++) {
          if (g.buy(keys[k]).ok) break;
        }
      }
    }
    return { gold: g.gold, kills: g.stats.kills, ups: g.upgrades, escaped: g.stats.escaped };
  }
  assert.deepStrictEqual(run(77), run(77));
});

test('大数字格式化覆盖万 / 亿 / 兆', function () {
  assert.strictEqual(Economy.formatNumber(9999), '9999');
  assert.strictEqual(Economy.formatNumber(12000), '1.2万');
  assert.strictEqual(Economy.formatNumber(123456789), '1.23亿');
  assert.strictEqual(Economy.formatNumber(1.2e12), '1.2兆');
  assert.strictEqual(Economy.formatNumber(0), '0');
});

test('经济闭环：5 分钟机器人能滚起五条升级线且不崩', function () {
  var g = fresh(21);
  var keys = ['spawnRate', 'goldValue', 'palmSpeed', 'spawnCount', 'palmCount'];
  var nextBuy = 0;
  for (var i = 0; i < 60 * 300; i++) {
    g.step(1 / 60);
    if (g.time >= nextBuy) {
      nextBuy = g.time + 0.35;
      var best = null;
      var bestCost = Infinity;
      for (var k = 0; k < keys.length; k++) {
        var c = g.costOf(keys[k]);
        if (g.gold >= c && c < bestCost) {
          bestCost = c;
          best = keys[k];
        }
      }
      if (best) g.buy(best);
    }
  }
  assert.ok(g.gold > 0);
  assert.ok(g.stats.kills > 100, '击杀太少：' + g.stats.kills);
  assert.ok(g.stats.escaped < g.stats.kills, '逃逸比例失衡');
  assert.ok(g.villagers.length <= CONFIG.villager.maxAlive);
  assert.strictEqual(g.palms.length, g.palmCount());
  for (var u = 0; u < keys.length; u++) {
    assert.ok(g.upgrades[keys[u]] > 1, keys[u] + ' 从未被升级');
  }
  assert.ok(g.palms.length >= 2, '巴掌数量没有滚起来');
  assert.ok(g.spawnBatch() >= 2, '刷新数量没有滚起来');
  assert.ok(g.villagerGold() > 3, '金币收益没有滚起来');
  assert.ok(g.palmCooldown() < 1, '巴掌速度没有滚起来');
  assert.ok(g.spawnInterval() < 2, '刷新速度没有滚起来');
});

test('五条升级线覆盖用户 8 条需求', function () {
  var names = Economy.ORDER.map(function (k) { return Economy.get(k).name; });
  assert.deepStrictEqual(names, ['巴巴掌速度', '巴巴掌数量', '小人刷新速度', '小人刷新数量', '小人金币收益']);
  assert.strictEqual(CONFIG.base.palmCooldown, 1);
  assert.strictEqual(CONFIG.base.spawnInterval, 2);
});

/* ------------------------------------------------------------------ *
 * 关卡 / 章节 / Boss / 限时挑战
 * ------------------------------------------------------------------ */

test('15 关战役配置完整：5 章 × 3 关，目标 / 时限 / 奖励齐全', function () {
  assert.strictEqual(Levels.count, 15);
  assert.strictEqual(Levels.CHAPTERS.length, 5);
  assert.strictEqual(Levels.get(-1), null);
  assert.strictEqual(Levels.get(15), null);
  for (var i = 0; i < Levels.count; i++) {
    var lv = Levels.get(i);
    assert.strictEqual(lv.id, i + 1);
    assert.strictEqual(lv.chapter, Math.floor(i / 3) + 1);
    assert.ok(['normal', 'challenge', 'boss'].indexOf(lv.kind) >= 0);
    assert.strictEqual(lv.kind, ['normal', 'challenge', 'boss'][i % 3], '关卡类型节奏应为常规/限时/Boss');
    assert.ok(lv.time >= 25 && lv.time <= 80, '关卡时长异常：' + lv.time);
    assert.ok(lv.reward > 0 && lv.first > 0);
    assert.ok(lv.spawn.interval > 0 && lv.spawn.floor > 0);
    assert.ok(lv.spawn.batch >= 1 && lv.spawn.hp >= 1 && lv.spawn.speed > 0);
    var weights = 0;
    for (var key in lv.weights) weights += lv.weights[key];
    assert.ok(weights > 0);
    if (lv.kind === 'boss') {
      assert.ok(lv.boss && lv.boss.hp > 0 && lv.boss.speed > 0 && lv.boss.scale >= 1.8);
    } else {
      assert.strictEqual(lv.boss, undefined);
    }
    if (lv.kind === 'challenge') {
      assert.strictEqual(lv.goal.type, 'gold');
      assert.ok(lv.goal.seconds > 0 && lv.goal.target > 0);
    }
    var phases = Levels.phasesFor(lv);
    assert.strictEqual(phases.length, Levels.FLOWS[lv.flow].length);
    var total = 0;
    for (var p = 0; p < phases.length; p++) total += phases[p].duration;
    assert.ok(Math.abs(total - lv.time) < 1e-6, '波次时长之和应等于关卡时长');
    assert.ok(Levels.chapterOf(i) && Levels.chapterOf(i).id === lv.chapter);
  }
});

test('难度曲线：血量 / 密度 / 速度 / 特殊比例整体逐章上升', function () {
  var kinds = ['normal', 'challenge', 'boss'];
  for (var k = 0; k < kinds.length; k++) {
    var prevHp = 0;
    var prevInterval = Infinity;
    var prevSpeed = 0;
    for (var c = 0; c < 5; c++) {
      var lv = Levels.get(c * 3 + k);
      assert.ok(lv.spawn.hp >= prevHp, lv.id + ' 血量不应回退');
      assert.ok(lv.spawn.interval <= prevInterval, lv.id + ' 刷新间隔不应变长');
      assert.ok(lv.spawn.speed >= prevSpeed, lv.id + ' 速度不应变慢');
      prevHp = lv.spawn.hp;
      prevInterval = lv.spawn.interval;
      prevSpeed = lv.spawn.speed;
    }
  }
  var chapterSpecial = [];
  for (var ch = 0; ch < 5; ch++) {
    var specialSum = 0;
    for (var n = 0; n < 3; n++) {
      var level = Levels.get(ch * 3 + n);
      var total = 0;
      var special = 0;
      for (var key in level.weights) {
        total += level.weights[key];
        if (key !== 'normal') special += level.weights[key];
      }
      specialSum += special / total;
    }
    chapterSpecial.push(specialSum / 3);
  }
  for (var i = 1; i < chapterSpecial.length; i++) {
    assert.ok(chapterSpecial[i] > chapterSpecial[i - 1],
      '特殊小人比例应逐章上升：' + chapterSpecial.map(function (v) { return v.toFixed(3); }).join(' → '));
  }
  assert.ok(Levels.difficulty(14) > Levels.difficulty(0) * 5, '末关难度应显著高于首关');
});

test('未解锁关卡不能开始；解锁后可开始并进入 playing', function () {
  var g = fresh();
  assert.strictEqual(g.startLevel(0).ok, true);
  assert.strictEqual(g.mode, 'level');
  assert.strictEqual(g.levelState, 'playing');
  assert.strictEqual(g.levelDuration, Levels.get(0).time);
  assert.ok(g.palms.length >= 1);
  var locked = fresh().startLevel(1);
  assert.strictEqual(locked.ok, false);
  assert.strictEqual(locked.reason, 'locked');
});

test('击杀目标达成后通关：星级 / 首通奖励 / 解锁下一关', function () {
  var g = fresh(31);
  g.startLevel(0);
  g.levelBestCombo = 10;
  g.levelTime = 2;
  g.villagers = [];
  g.spawnTimer = 9999;
  g.goalProgress = Levels.get(0).goal.target - 1;
  g.rng.chance = function () { return false; };
  put(g, 'normal', 0, 1.8);
  forceSlap(g, 0, 1.8);
  assert.strictEqual(g.levelState, 'cleared');
  var clear = g.lastClear;
  assert.strictEqual(clear.stars, 3);
  assert.strictEqual(clear.first, true);
  assert.strictEqual(clear.reward, Math.round(80 * 1.3) + 120);
  assert.strictEqual(g.progress.unlocked, 2);
  assert.strictEqual(g.progress.cleared[1].stars, 3);
  assert.strictEqual(g.starsTotal(), 3);
  var events = g.drainEvents().filter(function (e) { return e.type === 'levelClear'; });
  assert.strictEqual(events.length, 1);
  assert.strictEqual(events[0].reward, clear.reward);
});

test('重复通关只给 25% 奖励，星级取历史最好', function () {
  var g = fresh(32);
  g.progress.unlocked = 15;
  g.startLevel(0);
  g.villagers = [];
  g.spawnTimer = 9999;
  g.levelBestCombo = 10;
  g.levelTime = 2;
  g.goalProgress = 15;
  g.rng.chance = function () { return false; };
  put(g, 'normal', 0, 1.8);
  forceSlap(g, 0, 1.8);
  var firstReward = g.lastClear.reward;
  g.startLevel(0);
  g.villagers = [];
  g.spawnTimer = 9999;
  g.levelBestCombo = 1;
  g.levelTime = Levels.get(0).time * 0.5;
  g.goalProgress = 15;
  put(g, 'normal', 0, 1.8);
  forceSlap(g, 0, 1.8);
  assert.strictEqual(g.lastClear.first, false);
  assert.strictEqual(g.lastClear.reward, Math.round(80 * 0.25));
  assert.ok(g.lastClear.reward < firstReward);
  assert.strictEqual(g.progress.cleared[1].stars, 3);
});

test('Boss 关：击败 Boss 即通关并记录 Boss 成就进度', function () {
  var g = fresh(33);
  g.progress.unlocked = 15;
  g.startLevel(2);
  var boss = g.boss;
  assert.ok(boss && boss.isBoss && boss.maxHp === Levels.get(2).boss.hp);
  boss.hp = 1;
  g.damageAt(boss.x, boss.z, 2, 2, 5);
  assert.strictEqual(g.levelState, 'cleared');
  assert.strictEqual(g.boss, null);
  assert.strictEqual(g.stats.bosses, 1);
  assert.ok(g.lastClear.reward > 0);
});

test('Boss 走到台前判负，事件 reason=bossEscaped', function () {
  var g = fresh(34);
  g.progress.unlocked = 15;
  g.startLevel(2);
  g.boss.z = 0.05;
  g.step(0.1);
  assert.strictEqual(g.levelState, 'failed');
  var events = g.drainEvents().filter(function (e) { return e.type === 'levelFail'; });
  assert.strictEqual(events.length, 1);
  assert.strictEqual(events[0].reason, 'bossEscaped');
});

test('限时关超时失败；动态目标有 1.5 倍上限', function () {
  var g = fresh(35);
  g.progress.unlocked = 15;
  g.stats.lastRate = 100000;
  g.startLevel(1);
  assert.strictEqual(g.goalTarget(), Math.round(Levels.get(1).goal.target * 1.5));

  var h = fresh(36);
  h.progress.unlocked = 15;
  h.stats.lastRate = 1;
  h.startLevel(1);
  assert.strictEqual(h.goalTarget(), Levels.get(1).goal.target);

  h.villagers = [];
  h.levelTime = h.levelDuration - 0.01;
  h.step(0.02);
  assert.strictEqual(h.levelState, 'failed');
  var events = h.drainEvents().filter(function (e) { return e.type === 'levelFail'; });
  assert.strictEqual(events[0].reason, 'timeout');
});

test('关卡按波次推进，阶段事件覆盖全部波次', function () {
  var g = fresh(37);
  g.progress.unlocked = 15;
  g.startLevel(6);
  var phases = Levels.phasesFor(Levels.get(6));
  var seen = [];
  for (var i = 0; i < 60 * 60 && g.levelState === 'playing'; i++) {
    g.step(1 / 60);
    var events = g.drainEvents();
    for (var j = 0; j < events.length; j++) {
      if (events[j].type === 'phase') seen.push(events[j].index);
    }
  }
  assert.ok(seen.length >= phases.length - 1, '波次事件不足：' + seen.length);
  assert.ok(seen.indexOf(phases.length - 1) >= 0, '未进入最后一波');
});

test('手动补掌：轻掌 1 格 / 重掌 2 格，重掌范围与伤害更高', function () {
  function make() {
    var g = fresh(38);
    g.progress.unlocked = 15;
    g.startLevel(0);
    g.villagers = [];
    g.spawnTimer = 9999;
    g.rng.chance = function () { return false; };
    put(g, 'normal', 0, 2);
    put(g, 'normal', 1.2, 2);
    return g;
  }
  var light = make();
  assert.strictEqual(light.manualEnergy, CONFIG.manual.maxEnergy);
  var lr = light.manualSlap(0, 2, 1);
  assert.strictEqual(lr.ok, true);
  assert.strictEqual(light.manualEnergy, CONFIG.manual.maxEnergy - CONFIG.manual.lightCost);
  assert.strictEqual(lr.hits, 1, '轻掌只应打到近处 1 只');
  assert.strictEqual(light.villagers.length, 1);

  var heavy = make();
  var hr = heavy.manualSlap(0, 2, 2);
  assert.strictEqual(hr.ok, true);
  assert.strictEqual(heavy.manualEnergy, CONFIG.manual.maxEnergy - CONFIG.manual.heavyCost);
  assert.strictEqual(hr.hits, 2, '重掌应覆盖两只');
  assert.strictEqual(heavy.villagers.length, 0);
  assert.ok(hr.gold > 0);

  assert.strictEqual(heavy.manualSlap(0, 2, 2).reason, 'energy');
  var before = heavy.manualEnergy;
  for (var i = 0; i < 60; i++) heavy.step(1 / 60);
  assert.ok(heavy.manualEnergy > before, '掌力应随时间恢复');
  assert.ok(heavy.manualEnergy <= CONFIG.manual.maxEnergy);
});

test('Boss 关手动重掌能有效削减 Boss 血量', function () {
  var g = fresh(39);
  g.progress.unlocked = 15;
  g.startLevel(2);
  var boss = g.boss;
  var before = boss.hp;
  var result = g.manualSlap(boss.x, boss.z, 2);
  assert.strictEqual(result.ok, true);
  assert.strictEqual(boss.hp, before - CONFIG.manual.heavyDamage);
});

test('Boss 进入打击区后自动掌优先集火，不被小怪分散', function () {
  var g = fresh(55);
  g.progress.unlocked = 3;
  g.startLevel(2);
  var boss = g.boss;
  g.spawnTimer = 1e9;
  g.villagers = [boss];
  for (var i = 0; i < g.palms.length; i++) {
    g.palms[i].cd = 9999;
    g.palms[i].active = false;
  }
  for (var c = 0; c < 6; c++) put(g, 'normal', -1.35, 2 + c * 0.1);
  boss.z = 3.0;
  var palm = g.palms[0];
  g.startPalmSwing(palm);
  assert.strictEqual(palm.lane, boss.lane, 'Boss 在打击区时应锁定 Boss 列');
  assert.strictEqual(palm.targetX, boss.x);
  assert.strictEqual(palm.targetZ, boss.z);

  boss.z = 5.2;
  g.startPalmSwing(palm);
  assert.strictEqual(palm.lane, 0, 'Boss 还没进打击区时先去清最密的小怪列');
});

test('存档 v4 保留关卡 / 成就 / 皮肤 / 新手任务 / 星途；v1/v2 老档安全迁移', function () {
  var g = fresh(40);
  g.progress.unlocked = 4;
  g.progress.cleared[1] = { stars: 3, bestTime: 12 };
  g.progress.cleared[2] = { stars: 3, bestTime: 20 };
  g.progress.cleared[3] = { stars: 3, bestTime: 30 };
  g.stats.stars = g.starsTotal();
  g.stats.clears = 3;
  g.stats.bosses = 1;
  g.stats.challenges = 1;
  g.achievements = { kills25: true, clear1: true };
  g.skin = 'iron';
  g.tutorial = { light: true, heavy: true, clear1: true };
  g.starClaims = { 8: true };
  var data = g.serialize(1700000000000);
  assert.strictEqual(data.v, 4);
  assert.strictEqual(data.progress.unlocked, 4);
  assert.strictEqual(data.currentLevel, 3);
  assert.deepStrictEqual(data.tutorial, ['light', 'heavy', 'clear1']);
  assert.deepStrictEqual(data.starClaims, [8]);

  var h = fresh(41);
  h.loadObject(data);
  assert.strictEqual(h.progress.unlocked, 4);
  assert.strictEqual(h.progress.cleared[1].stars, 3);
  assert.strictEqual(h.starsTotal(), 9);
  assert.strictEqual(h.skin, 'iron');
  assert.strictEqual(h.achievements.kills25, true);
  assert.strictEqual(h.tutorialStatus().complete, true);
  assert.strictEqual(h.starRoadStatus().list[0].claimed, true, 'v4 存档保留星途领取状态');

  var old = fresh(42);
  old.loadObject({ v: 1, gold: 500, kills: 30, upgrades: { palmSpeed: 3 }, achievements: ['kills25'] });
  assert.strictEqual(old.gold, 500);
  assert.strictEqual(old.progress.unlocked, 1, 'v1 老档从第 1 关开始');
  assert.strictEqual(old.skin, CONFIG.skins[0].id, '未达星星要求不能装备高级皮肤');
  assert.strictEqual(old.palms.length, old.palmCount());
});

test('成就覆盖击杀 / 通关 / Boss / 限时 / 星级，全部加成叠加', function () {
  var g = fresh(43);
  g.stats.kills = 800;
  g.stats.clears = 15;
  g.stats.bosses = 5;
  g.stats.challenges = 5;
  for (var i = 1; i <= 15; i++) g.progress.cleared[i] = { stars: 3, bestTime: 10 };
  g.checkAchievements();
  assert.strictEqual(Object.keys(g.achievements).length, CONFIG.achievements.length);
  var bonus = 0;
  for (var a = 0; a < CONFIG.achievements.length; a++) bonus += CONFIG.achievements[a].bonus;
  assert.ok(Math.abs(g.achievementBonus() - bonus) < 1e-9);
  assert.strictEqual(g.starsTotal(), 45);
  assert.deepStrictEqual(g.unlockedSkins(), ['peach', 'iron', 'lava']);
});

test('战役机器人：熟练玩家 15 关全通 45 星，纯放置第 2 关就卡住', function () {
  var high = Sim.runCampaign(20261215, 'high');
  assert.strictEqual(high.cleared, 15, '熟练机器人未全通：' + high.cleared);
  assert.strictEqual(high.stars, 45, '熟练机器人星星不足：' + high.stars);
  var idle = Sim.runCampaign(20261215, 'idle');
  assert.ok(idle.cleared <= 1, '纯放置不应轻松通关：' + idle.cleared);
  var total = 0;
  for (var i = 0; i < high.rows.length; i++) total += high.rows[i].time;
  assert.ok(total > 300 && total < 480, '15 关总时长应在 5–8 分钟：' + total.toFixed(1));
});

test('四种手机尺寸 + 桌面 9:16：面板 / 热区 / 安全区都不越界', function () {
  var cases = [
    { w: 320, h: 568, top: 0, bottom: 0, name: '320×568' },
    { w: 375, h: 667, top: 20, bottom: 0, name: '375×667' },
    { w: 390, h: 844, top: 47, bottom: 34, name: '390×844' },
    { w: 430, h: 932, top: 59, bottom: 34, name: '430×932' },
    { w: 430, h: 764, top: 0, bottom: 0, name: '桌面 9:16' }
  ];
  for (var i = 0; i < cases.length; i++) {
    var c = cases[i];
    var layout = Geom.makeLayout({ width: c.w, height: c.h, safeTop: c.top, safeBottom: c.bottom });
    var p = layout.panel;
    var a = layout.hud.actions;
    var actionsLeft = c.w - a.right - (a.count * a.size + (a.count - 1) * a.gap);
    var lastRowBottom = p.firstRowY + 4 * (p.rowH + p.gap) + p.rowH;
    assert.ok(p.y >= c.top, c.name + ' 面板进入顶部安全区');
    assert.ok(p.y + p.h <= c.h - c.bottom + 0.01, c.name + ' 面板越过底部安全区');
    assert.ok(lastRowBottom <= p.y + p.h + 0.01, c.name + ' 升级行溢出面板');
    assert.ok(layout.arena.y >= c.top + 100, c.name + ' 竞技场进入顶部 HUD');
    assert.ok(layout.arena.h >= 150, c.name + ' 竞技场过矮：' + layout.arena.h);
    assert.ok(a.size >= 44 && p.rowH >= 44, c.name + ' 热区不足 44px');
    assert.ok(layout.hud.gold.x + layout.hud.gold.w <= actionsLeft + 0.5,
      c.name + ' 金币栏与右上按钮重叠');
    assert.ok(layout.hud.level.w > 0 && layout.hud.combo.y > layout.hud.level.y);
    assert.ok(layout.camera.project(0, 0, 0).y > layout.arena.y);
  }
});


test('首页演示场景只播表现，不产生金币 / 击杀 / 成就', function () {
  var g = fresh();
  g.demo = true;
  clearWorld(g);
  put(g, 'normal', 0, 2.2);
  forceSlap(g, 0, 2.2);
  assert.strictEqual(g.gold, 0, '首页演示不应加金币');
  assert.strictEqual(g.stats.kills, 0, '首页演示不应累计击杀');
  var events = g.drainEvents();
  var kill = events.filter(function (e) { return e.type === 'kill'; })[0];
  assert.ok(kill && kill.demo === true, '首页演示仍应发出击杀表现事件');
  g.demo = false;
  put(g, 'normal', 0, 2.2);
  forceSlap(g, 0, 2.2);
  assert.ok(g.gold > 0 && g.stats.kills === 1, '退出演示后恢复经济');
});


test('每日登录：7 天循环 / 断签重置 / 重复领取被拒绝', function () {
  var g = fresh();
  var day1 = new Date(2026, 11, 16, 9, 5, 0).getTime();
  var s1 = g.dailyStatus(day1);
  assert.strictEqual(s1.claimable, true);
  assert.strictEqual(s1.streak, 1);
  assert.strictEqual(s1.reward, CONFIG.daily.rewards[0]);
  var c1 = g.claimDaily(day1);
  assert.strictEqual(c1.ok, true);
  assert.strictEqual(g.gold, CONFIG.daily.rewards[0]);
  assert.strictEqual(g.dailyStatus(day1).claimable, false);
  assert.strictEqual(g.claimDaily(day1).ok, false, '同一天不能重复领取');

  var day2 = new Date(2026, 11, 17, 8, 0, 0).getTime();
  var s2 = g.dailyStatus(day2);
  assert.strictEqual(s2.streak, 2);
  assert.strictEqual(s2.reward, CONFIG.daily.rewards[1]);
  g.claimDaily(day2);
  assert.strictEqual(g.dailyStatus(day1).claimable, false, '本地时钟回拨不能重复领取');
  assert.strictEqual(g.claimDaily(day1).ok, false);

  var day5 = new Date(2026, 11, 20, 8, 0, 0).getTime();
  var s5 = g.dailyStatus(day5);
  assert.strictEqual(s5.streak, 1, '断签后从第 1 天重新开始');
  assert.strictEqual(s5.claimable, true);
});

test('每日奖励跨天保存：v4 存档保留签到与试用皮肤', function () {
  var g = fresh();
  var day = new Date(2026, 11, 16, 12, 0, 0).getTime();
  g.claimDaily(day);
  g.grantSkinTrial('lava');
  assert.strictEqual(g.skinDef().id, 'lava');
  var data = g.serialize(day);
  assert.strictEqual(data.v, 4);
  assert.strictEqual(data.daily.streak, 1);
  assert.strictEqual(data.trialSkin, 'lava');

  var h = fresh();
  h.loadObject(data);
  assert.strictEqual(h.daily.streak, 1);
  assert.strictEqual(h.daily.lastDay, '2026-12-16');
  assert.strictEqual(h.trialSkin, 'lava');
  assert.strictEqual(h.skinDef().id, 'lava');
  h.startLevel(0);
  h.levelState = 'playing';
  h.failLevel('timeout');
  assert.strictEqual(h.trialSkin, null, '关卡结束后试用皮肤失效');
});

test('广告金币发放进入总收益，且不会重复计数成就金币', function () {
  var g = fresh();
  var before = g.stats.totalGold;
  g.grantGold(500, 'adDouble');
  assert.strictEqual(g.gold, 500);
  assert.strictEqual(g.stats.totalGold, before + 500);
  var events = g.drainEvents();
  assert.ok(events.some(function (e) { return e.type === 'grant' && e.amount === 500; }));
  assert.strictEqual(g.grantGold(0), 0);
});

test('失败结算携带 Boss 剩余血量，供“差一点”对比', function () {
  var g = fresh();
  g.progress.unlocked = 3;
  g.startLevel(2);
  assert.ok(g.boss);
  g.boss.hp = Math.max(1, g.boss.hp - 6);
  var hp = g.boss.hp;
  g.failLevel('timeout');
  var events = g.drainEvents();
  var fail = events.filter(function (e) { return e.type === 'levelFail'; })[0];
  assert.ok(fail);
  assert.strictEqual(fail.bossMaxHp, Levels.get(2).boss.hp);
  assert.ok(fail.bossHp > 0 && fail.bossHp <= hp);
});


test('新手 3 步任务：轻掌 / 重掌 / 首通即时发金币，演示态不计数', function () {
  var g = fresh(50);
  g.startLevel(0);
  clearWorld(g);
  var v1 = put(g, 'normal', 0, 2.2);
  var before = g.gold;
  g.manualSlap(v1.x, v1.z, 1);
  assert.strictEqual(g.tutorial.light, true, '轻掌应完成第 1 步');
  assert.ok(g.gold >= before + CONFIG.tutorial[0].reward, '轻掌奖励未到账');

  clearWorld(g);
  var v2 = put(g, 'normal', 0, 2.2);
  var beforeHeavy = g.gold;
  g.manualSlap(v2.x, v2.z, 2);
  assert.strictEqual(g.tutorial.heavy, true, '重掌应完成第 2 步');
  assert.ok(g.gold >= beforeHeavy + CONFIG.tutorial[1].reward, '重掌奖励未到账');

  g.goalProgress = 15;
  g.levelTime = 8;
  var v3 = put(g, 'normal', 0, 2.2);
  var idx = g.villagers.indexOf(v3);
  var beforeClear = g.gold;
  g.killVillager(v3, idx, {});
  assert.strictEqual(g.tutorial.clear1, true, '首通应完成第 3 步');
  assert.strictEqual(g.lastClear.tutorial.id, 'clear1');
  assert.ok(g.gold >= beforeClear + CONFIG.tutorial[2].reward, '首通奖励未到账');
  var status = g.tutorialStatus();
  assert.strictEqual(status.complete, true);
  assert.strictEqual(status.done, 3);
  var total = 0;
  for (var i = 0; i < CONFIG.tutorial.length; i++) total += CONFIG.tutorial[i].reward;
  assert.strictEqual(total, 500, '新手 3 步一次性奖励合计应可量化');

  // 演示态（首页动态场景）不推进任务、不发金币
  var demo = fresh(51);
  demo.demo = true;
  var beforeDemo = demo.gold;
  assert.strictEqual(demo.markTutorial('light'), null);
  assert.strictEqual(demo.gold, beforeDemo);
  assert.strictEqual(demo.tutorialStatus().done, 0);
});

test('星途里程碑：按星星领取一次性金币，未达标与重复领取被拒绝', function () {
  var g = fresh(52);
  g.progress.cleared[1] = { stars: 3, bestTime: 10 };
  g.progress.cleared[2] = { stars: 3, bestTime: 10 };
  g.progress.cleared[3] = { stars: 3, bestTime: 10 };
  g.stats.stars = g.starsTotal();
  assert.strictEqual(g.starsTotal(), 9);
  var road = g.starRoadStatus();
  assert.strictEqual(road.claimable, 1, '9 星应只解锁 8 星一档');
  assert.strictEqual(road.next.stars, 8, '下一档应是最早未领取的 8 星');

  var before = g.gold;
  var first = g.claimStarReward(8);
  assert.strictEqual(first.ok, true);
  assert.strictEqual(first.gold, CONFIG.starRoad[0].gold);
  assert.strictEqual(g.gold, before + CONFIG.starRoad[0].gold);
  assert.strictEqual(g.claimStarReward(8).ok, false, '同一档不能重复领取');
  assert.strictEqual(g.starRoadStatus().next.stars, 16, '领完 8 星后下一档是 16 星');
  var locked = g.claimStarReward(16);
  assert.strictEqual(locked.ok, false);
  assert.strictEqual(locked.reason, 'locked');

  var events = g.drainEvents();
  assert.ok(events.some(function (e) { return e.type === 'starRoad' && e.gold === CONFIG.starRoad[0].gold; }));

  var h = fresh(53);
  h.loadObject(g.serialize(1700000000000));
  assert.strictEqual(h.starRoadStatus().list[0].claimed, true, '星途领取状态应写入存档');
  assert.strictEqual(h.starRoadStatus().claimable, 0);
});

test('升级推荐：优先可买，其次最接近购买；不改变价格与购买规则', function () {
  var up = Economy.freshUpgrades();
  var poor = Economy.recommend(up, 0);
  assert.strictEqual(poor.key, 'goldValue', '全部买不起时推荐最便宜的 16 金币收益');
  assert.strictEqual(poor.can, false);
  assert.strictEqual(poor.gap, 16);

  up.goldValue = Economy.get('goldValue').max;
  var near = Economy.recommend(up, 10);
  assert.strictEqual(near.key, 'spawnRate');
  assert.strictEqual(near.gap, 20, '缺口应等于价格减金币');
  var ok = Economy.recommend(up, 35);
  assert.strictEqual(ok.key, 'spawnRate');
  assert.strictEqual(ok.can, true, '金币足够时应标记可买');
  assert.strictEqual(Economy.cost('spawnRate', 1), 30, '推荐不应改动价格表');

  var empty = Economy.recommend({ palmSpeed: 12, palmCount: 6, spawnRate: 18, spawnCount: 6, goldValue: 25 }, 99999);
  assert.strictEqual(empty, null, '全部满级时没有推荐');
});

test('连击里程碑：10 / 25 / 50 各触发一次表现事件，不改金币公式', function () {
  var g = fresh(54);
  clearWorld(g);
  var milestones = [];
  for (var i = 0; i < 55; i++) {
    var v = put(g, 'normal', 0, 2.2);
    g.killVillager(v, g.villagers.indexOf(v), {});
  }
  var events = g.drainEvents();
  for (var e = 0; e < events.length; e++) {
    if (events[e].type === 'comboMilestone') milestones.push(events[e].combo);
  }
  assert.deepStrictEqual(milestones, [10, 25, 50]);
  assert.strictEqual(g.combo, 55);
  assert.ok(Math.abs(g.comboMultiplier() - (1 + 55 * CONFIG.combo.perStack)) < 1e-9,
    '里程碑不应额外叠加金币倍率');
});


function countEvents(game, type) {
  var n = 0;
  var events = game.drainEvents();
  for (var i = 0; i < events.length; i++) if (events[i].type === type) n++;
  return n;
}

run();

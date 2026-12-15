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
  assert.strictEqual(data.v, 1);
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

function countEvents(game, type) {
  var n = 0;
  var events = game.drainEvents();
  for (var i = 0; i < events.length; i++) if (events[i].type === type) n++;
  return n;
}

run();

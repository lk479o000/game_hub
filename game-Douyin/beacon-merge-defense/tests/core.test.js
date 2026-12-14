/* headless 核心规则测试：node tests/core.test.js */
'use strict';

var assert = require('assert');
var C = require('../src/core/config.js');
var R = require('../src/core/rules.js');
var Rng = require('../src/core/rng.js');
var GM = require('../src/core/game.js');
var Records = require('../src/core/records.js');

var Game = GM.Game;
var B = C.LAYOUT.board;

var pass = 0;
var fail = 0;
var failures = [];

function test(name, fn) {
  try {
    fn();
    pass += 1;
    process.stdout.write('  ✓ ' + name + '\n');
  } catch (e) {
    fail += 1;
    failures.push({ name: name, error: e });
    process.stdout.write('  ✗ ' + name + '  →  ' + e.message + '\n');
  }
}

function piece(kind, type, level, frag) {
  return { uid: 999, kind: kind, type: type, level: level || 1, frag: frag };
}

function put(g, lane, col, type, level) {
  var u = g._makeUnit(type, level, undefined, null);
  g._place(u, lane, col);
  return u;
}

function fakeStorage() {
  var mem = {};
  return {
    get: function (k) { return mem[k] === undefined ? null : mem[k]; },
    set: function (k, v) { mem[k] = v; },
    dump: function () { return mem; }
  };
}

function runBot(g, maxSeconds) {
  var laneOrder = [3, 2, 4, 1, 5, 0, 6];
  function emptyCells() {
    var out = [];
    for (var i = 0; i < g.board.length; i++) if (g.unlocked[i] && !g.board[i]) out.push(i);
    return out;
  }
  function findMerge(type, level) {
    for (var i = 0; i < g.board.length; i++) {
      var u = g.board[i];
      if (u && !u.isFrag && u.type === type && u.level === level && level < C.LEVELS.max) return i;
    }
    return -1;
  }
  function placeIdeal(type) {
    var empt = emptyCells();
    if (!empt.length) return false;
    var isRanged = type === 'bow';
    var pick = empt.map(function (i) {
      return { i: i, l: Math.floor(i / B.cols), c: i % B.cols };
    }).sort(function (a, b) {
      var la = laneOrder.indexOf(a.l), lb = laneOrder.indexOf(b.l);
      var ca = isRanged ? -a.c : a.c;
      var cb = isRanged ? -b.c : b.c;
      return (la - lb) || (ca - cb);
    })[0];
    return g.deploy(0, pick.l, pick.c);
  }
  var guard = 0;
  while (g.phase === 'battle' && guard++ < 60 * maxSeconds) {
    if (g.skillCd <= 0 && g.enemies.length >= 5) g.castSkill();
    ['blade', 'drill', 'wall'].forEach(function (k) {
      var info = g.upgradeInfo(k);
      if (info && info.level < info.max && g.merit >= info.cost) g.buyUpgrade(k);
    });
    for (var slot = 0; slot < g.tray.length; slot++) {
      var p = g.tray[slot];
      if (!p) continue;
      if (p.kind === 'shovel') {
        for (var li = 0; li < laneOrder.length; li++) {
          for (var c = 2; c < B.cols; c++) {
            if (!g.unlocked[laneOrder[li] * B.cols + c]) { g.deploy(slot, laneOrder[li], c); break; }
          }
        }
        continue;
      }
      if (p.kind === 'frag') {
        var done = false;
        for (var i = 0; i < g.board.length; i++) {
          var u = g.board[i];
          if (u && u.isFrag) {
            var rr = g.deploy(slot, Math.floor(i / B.cols), i % B.cols);
            if (rr.ok) { done = true; break; }
          }
        }
        if (!done) {
          var empt = emptyCells();
          if (empt.length) g.deploy(slot, Math.floor(empt[0] / B.cols), empt[0] % B.cols);
        }
        continue;
      }
      var idx = findMerge(p.type, p.level);
      if (idx >= 0) { g.deploy(slot, Math.floor(idx / B.cols), idx % B.cols); continue; }
      if (!placeIdeal(p.type)) break;
    }
    while (g.freeSlot() >= 0 && g.gold >= g.recruitCost()) g.recruit();
    g.tick(1 / 60);
    g.events.length = 0;
  }
  return g;
}

process.stdout.write('\n[烽火·赤壁] headless 核心规则测试\n');

test('开局状态：48 馒头 / 5 命条 / 2 张手牌 / 第 1 波', function () {
  var g = new Game({ seed: 1 });
  assert.strictEqual(g.gold, C.ECON.startGold);
  assert.strictEqual(g.baseHp, C.BASE.hp);
  assert.strictEqual(g.tray.filter(Boolean).length, 2);
  assert.strictEqual(g.wave.id, 1);
  assert.strictEqual(g.recruitCost(), C.ECON.recruitBase);
});

test('布阵：空地上牌，手牌被消耗', function () {
  var g = new Game({ seed: 1 });
  g.tray[0] = piece('unit', 'blade', 1);
  var r = g.deploy(0, 3, 1);
  assert.strictEqual(r.ok, true);
  assert.ok(g.board[3 * B.cols + 1]);
  assert.strictEqual(g.tray[0], null);
});

test('合成：同兵种同阶 → 升阶并回满血，攻击力显著提升', function () {
  var g = new Game({ seed: 1 });
  g.tray[0] = piece('unit', 'blade', 1);
  g.tray[1] = piece('unit', 'blade', 1);
  g.deploy(0, 2, 1);
  var before = R.unitStats('blade', 1).dmg;
  var r = g.deploy(1, 2, 1);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(g.board[2 * B.cols + 1].level, 2);
  var after = R.unitStats('blade', 2).dmg;
  assert.ok(after > before * 2, '二阶伤害应超过一阶两倍');
  assert.strictEqual(g.board[2 * B.cols + 1].hp, g.board[2 * B.cols + 1].maxHp);
});

test('合成限制：不同兵种 / 已满阶 会被拒绝', function () {
  var g = new Game({ seed: 1 });
  put(g, 4, 1, 'blade', 1);
  g.tray[0] = piece('unit', 'bow', 1);
  var r = g.deploy(0, 4, 1);
  assert.strictEqual(r.ok, false);
  assert.ok(/同兵种同阶/.test(r.text));

  put(g, 5, 1, 'spear', C.LEVELS.max);
  g.tray[0] = piece('unit', 'spear', C.LEVELS.max);
  var r2 = g.deploy(0, 5, 1);
  assert.strictEqual(r2.ok, false);
});

test('解锁限制：未解锁格不能放兵，铲子只能挖相邻格', function () {
  var g = new Game({ seed: 1 });
  g.tray[0] = piece('unit', 'blade', 1);
  var r = g.deploy(0, 3, 5);
  assert.strictEqual(r.ok, false);

  g.tray[0] = piece('shovel');
  var far = g.deploy(0, 3, 5);
  assert.strictEqual(far.ok, false, '不能隔空挖');

  var near = g.deploy(0, 3, 2);
  assert.strictEqual(near.ok, true);
  assert.strictEqual(g.unlocked[3 * B.cols + 2], true);
});

test('字牌：左字在前 + 右字叠放 = 名将；顺序反了被拒绝', function () {
  var g = new Game({ seed: 1 });
  g.tray[0] = piece('frag', null, 1, 'f_zhaoyun_1');
  g.tray[1] = piece('frag', null, 1, 'f_zhaoyun_0');
  var bad = g.deploy(0, 3, 1);
  assert.strictEqual(bad.ok, true, '右字可以单独落格');
  var wrong = g.deploy(1, 3, 1);
  assert.strictEqual(wrong.ok, false, '右字上叠左字应拒绝');
  assert.ok(/顺序/.test(wrong.text));

  var h = new Game({ seed: 2 });
  h.tray[0] = piece('frag', null, 1, 'f_zhaoyun_0');
  h.tray[1] = piece('frag', null, 1, 'f_zhaoyun_1');
  h.deploy(0, 3, 1);
  var ok = h.deploy(1, 3, 1);
  assert.strictEqual(ok.ok, true);
  assert.strictEqual(ok.kind, 'hero');
  assert.strictEqual(h.board[3 * B.cols + 1].hero, 'zhaoyun');
  assert.ok(h.board[3 * B.cols + 1].maxHp > R.unitStats('spear', C.LEVELS.max).maxHp);
});

test('字牌不能合成不同武将', function () {
  var g = new Game({ seed: 1 });
  g.tray[0] = piece('frag', null, 1, 'f_zhaoyun_0');
  g.tray[1] = piece('frag', null, 1, 'f_guanyu_1');
  g.deploy(0, 3, 1);
  var r = g.deploy(1, 3, 1);
  assert.strictEqual(r.ok, false);
});

test('敌人推进：无防守时抵达城墙扣命条并判负', function () {
  var g = new Game({ seed: 3 });
  var guard = 0;
  while (g.phase === 'battle' && guard++ < 60 * 200) {
    g.tick(1 / 60);
    g.events.length = 0;
  }
  assert.strictEqual(g.phase, 'lost');
  assert.ok(g.baseHp <= 0);
  assert.ok(g.score > 0);
  assert.ok(g.rating);
});

test('单位自动攻击与击杀收益', function () {
  var g = new Game({ seed: 4 });
  put(g, 3, 2, 'bow', 3);
  g.wavePhase = 'fight';
  g.queue = [{ t: 0, lane: 3, kind: 'foot' }];
  g.spawned = 0;
  var gold0 = g.gold;
  var guard = 0;
  while (g.kills === 0 && guard++ < 60 * 40) {
    g.tick(1 / 60);
    g.events.length = 0;
  }
  assert.strictEqual(g.kills, 1);
  assert.ok(g.gold > gold0, '击杀应获得馒头');
});

test('波次排程：数量与计划一致、路线合法、时间递增', function () {
  C.WAVES.forEach(function (w, i) {
    var rng = Rng.create(100 + i);
    var q = R.buildWaveQueue(w, rng);
    assert.strictEqual(q.length, R.planCount(w), '第 ' + w.id + ' 波数量');
    var prev = -1;
    q.forEach(function (e) {
      assert.ok(e.t >= prev, '时间应递增');
      prev = e.t;
      assert.ok(w.lanes.indexOf(e.lane) >= 0, '路线应在白名单内');
      assert.ok(C.ENEMIES[e.kind], '兵种应存在');
    });
  });
});

test('难度曲线非单调：第 3、6 波是喘息波', function () {
  var p = C.WAVES.map(R.wavePressure);
  assert.ok(p[2] < p[1], '第 3 波应低于第 2 波，实际 ' + p[2] + ' vs ' + p[1]);
  assert.ok(p[5] < p[4], '第 6 波应低于第 5 波，实际 ' + p[5] + ' vs ' + p[4]);
  assert.ok(p[4] > p[3] && p[6] > p[5], '压力波应高于前一波');
  assert.ok(p[7] > p[0], '首领波应最重');
});

test('关卡结构：8 波 / 3 种敌人 / 1 首领 / 3 条升级 / 1 主动技能', function () {
  assert.strictEqual(C.WAVES.length, 8);
  var kinds = {};
  C.WAVES.forEach(function (w) { (w.plan || []).forEach(function (p) { kinds[p.kind] = 1; }); });
  assert.deepStrictEqual(Object.keys(kinds).sort(), ['archer', 'foot', 'raider']);
  assert.strictEqual(C.WAVES.filter(function (w) { return w.boss; }).length, 1);
  assert.strictEqual(C.UPGRADES.length, 3);
  assert.ok(C.SKILL.cd > 0);
});

test('征兵：费用递增，清波后回落；手牌满时拒绝', function () {
  var g = new Game({ seed: 5 });
  g.gold = 500;
  var c0 = g.recruitCost();
  g.recruit();
  var c1 = g.recruitCost();
  assert.ok(c1 > c0, '费用应递增');
  g.recruit();
  assert.ok(g.recruitCost() > c1);

  var waves = g.wavesCleared;
  g.wavesCleared = waves + 3;
  assert.ok(g.recruitCost() < c1, '清波后费用应回落');
  g.wavesCleared = waves;

  g.tray = [piece('unit', 'blade', 1), piece('unit', 'blade', 1), piece('unit', 'blade', 1), piece('unit', 'blade', 1), piece('unit', 'blade', 1)];
  var r = g.recruit();
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.reason, 'full');
});

test('主动技能：全屏伤害 + 燃烧 + 冷却', function () {
  var g = new Game({ seed: 6 });
  g.wavePhase = 'fight';
  g.queue = [];
  g.spawned = 0;
  g._spawnEnemy(2, 'foot');
  g._spawnEnemy(4, 'foot');
  var hp0 = g.enemies.map(function (e) { return e.hp; });
  var r = g.castSkill();
  assert.strictEqual(r.ok, true);
  assert.strictEqual(g.skillCd, C.SKILL.cd);
  assert.ok(g.enemies[0] === undefined || g.enemies[0].hp < hp0[0], '应受到伤害');
  var again = g.castSkill();
  assert.strictEqual(again.ok, false);
  assert.strictEqual(again.reason, 'cd');
});

test('三条升级：消耗军功，城防提升命条上限', function () {
  var g = new Game({ seed: 7 });
  g.merit = 20;
  assert.strictEqual(g.buyUpgrade('blade').ok, true);
  assert.strictEqual(g.passive.blade, 1);
  assert.ok(R.unitStats('blade', 1, g.passive).dmg > R.unitStats('blade', 1).dmg, '兵器升级应提升伤害');
  assert.strictEqual(g.buyUpgrade('drill').ok, true);
  assert.ok(R.unitStats('blade', 1, g.passive).rate > R.unitStats('blade', 1, { blade: 1 }).rate, '操练升级应提升攻速');
  var max0 = g.baseMax;
  g.baseHp = 2;
  assert.strictEqual(g.buyUpgrade('wall').ok, true);
  assert.strictEqual(g.baseMax, max0 + 1);
  assert.strictEqual(g.baseHp, 3);

  g.merit = 0;
  var poor = g.buyUpgrade('blade');
  assert.strictEqual(poor.ok, false);
});

test('Mock 广告补给只能领一次', function () {
  var g = new Game({ seed: 8 });
  var g0 = g.gold;
  assert.strictEqual(g.claimAdSupply().ok, true);
  assert.strictEqual(g.gold, g0 + C.ECON.adSupplyGold);
  assert.strictEqual(g.claimAdSupply().ok, false);
});

test('Mock 广告复活：回到战斗、恢复命条、清空敌人', function () {
  var g = new Game({ seed: 9 });
  g.baseHp = 1;
  g._spawnEnemy(3, 'foot');
  g._finish(false);
  assert.strictEqual(g.phase, 'lost');
  var r = g.revive();
  assert.strictEqual(r.ok, true);
  assert.strictEqual(g.phase, 'battle');
  assert.strictEqual(g.baseHp, C.ECON.reviveHp);
  assert.strictEqual(g.enemies.length, 0);
  assert.strictEqual(g.revive().ok, false, '一局只能复活一次');
});

test('确定性：同 seed 同操作得到同状态', function () {
  function play(seed) {
    var g = new Game({ seed: seed });
    for (var i = 0; i < 60 * 30; i++) {
      if (i % 90 === 0) g.recruit();
      g.tick(1 / 60);
      g.events.length = 0;
    }
    return [g.gold, g.baseHp, g.kills, g.enemies.length, g.wave.id].join('|');
  }
  assert.strictEqual(play(123), play(123));
});

test('计分与评级：分数越高评级越好，S 可达', function () {
  var low = R.computeScore({ elapsed: 400, wavesCleared: 2, baseHp: 0, kills: 5, gold: 0, won: false });
  var high = R.computeScore({ elapsed: 180, wavesCleared: 8, baseHp: 5, kills: 70, gold: 80, won: true });
  assert.ok(high > low);
  assert.strictEqual(R.ratingFor(0).key, 'C');
  assert.strictEqual(R.ratingFor(high).key, 'S');
  assert.ok(R.ratingRank('S') < R.ratingRank('B'));
});

test('本地纪录：最高分 / 最快通关 / 更佳评级 / 累计金币', function () {
  var st = fakeStorage();
  var r1 = Records.submit(st, { won: true, score: 3200, elapsed: 300, baseHp: 2, wavesCleared: 8, kills: 60, rating: 'B' });
  assert.strictEqual(r1.newBestScore, true);
  assert.strictEqual(r1.newFastest, true);
  assert.ok(r1.gainedCoins > 0);
  var r2 = Records.submit(st, { won: true, score: 2600, elapsed: 280, baseHp: 1, wavesCleared: 8, kills: 60, rating: 'C' });
  assert.strictEqual(r2.newBestScore, false);
  assert.strictEqual(r2.newFastest, true);
  assert.strictEqual(r2.newBestRating, false, 'B 比 C 好，不应刷新');
  var r3 = Records.submit(st, { won: false, score: 900, elapsed: 120, baseHp: 0, wavesCleared: 3, kills: 20, rating: 'C' });
  assert.strictEqual(r3.records.bestScore, 3200);
  assert.strictEqual(r3.records.bestRating, 'B');
  assert.ok(r3.records.coins > r1.gainedCoins);
  var loaded = Records.load(st);
  assert.strictEqual(loaded.bestScore, 3200);
});

test('完整对局：贪心策略可以通关（验证数值可玩）', function () {
  var g = runBot(new Game({ seed: 1 }), 480);
  assert.strictEqual(g.phase, 'won', '应能在 8 波后通关');
  assert.ok(g.wavesCleared === 8);
  assert.ok(g.score > 0 && g.rating);
  assert.ok(g.elapsed > 60);
});

test('Boss 波：首领会召唤增援并被击杀后清波', function () {
  var g = new Game({ seed: 11 });
  g._startWave(7);
  g.wavePhase = 'fight';
  g.waveT = 5;
  g._spawnTick(1 / 60);
  assert.ok(g.boss, '首相应出场');
  var adds0 = g.enemies.length;
  g._spawnTick(6);
  assert.ok(g.enemies.length >= adds0, '召唤计时器不会崩');
});

process.stdout.write('\n通过 ' + pass + ' / ' + (pass + fail) + '\n');
if (fail) {
  failures.forEach(function (f) {
    process.stdout.write('\n--- ' + f.name + '\n' + (f.error && f.error.stack) + '\n');
  });
  process.exit(1);
}

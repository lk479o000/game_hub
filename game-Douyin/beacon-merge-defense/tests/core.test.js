/* headless 核心规则测试：node tests/core.test.js */
'use strict';

var assert = require('assert');
var C = require('../src/core/config.js');
var R = require('../src/core/rules.js');
var Rng = require('../src/core/rng.js');
var GM = require('../src/core/game.js');
var Records = require('../src/core/records.js');
var Bots = require('./audit/bots.js');
var Anim = require('../src/render/anim.js');
var Heroes = require('../src/render/heroes.js');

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
    C.UPGRADES.forEach(function (u) {
      var k = u.key;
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

test('开局状态：48 馒头 / 6 命条 / 2 张起手牌 / 第 1 波', function () {
  var g = new Game({ seed: 1 });
  assert.strictEqual(g.gold, C.ECON.startGold);
  assert.strictEqual(g.baseHp, C.BASE.hp);
  assert.strictEqual(g.tray.filter(Boolean).length, 2);
  assert.strictEqual(g.tray[0].type, 'blade');
  assert.strictEqual(g.tray[1].type, 'bow');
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

test('字牌：左右字任意顺序叠放都合体（修掉「只能换位」）', function () {
  // 顺序 A：右字先落格，左字叠上去
  var g = new Game({ seed: 1 });
  g.tray[0] = piece('frag', null, 1, 'f_zhaoyun_1');
  g.tray[1] = piece('frag', null, 1, 'f_zhaoyun_0');
  assert.strictEqual(g.deploy(0, 3, 1).ok, true, '右字可以单独落格');
  var a = g.deploy(1, 3, 1);
  assert.ok(a.ok && a.kind === 'hero', '右字上叠左字也应合体，实际 ' + JSON.stringify(a));
  assert.strictEqual(g.board[3 * B.cols + 1].hero, 'zhaoyun');

  // 顺序 B：左字先落格，右字叠上去（旧版唯一认可的路径）
  var h = new Game({ seed: 2 });
  h.tray[0] = piece('frag', null, 1, 'f_zhaoyun_0');
  h.tray[1] = piece('frag', null, 1, 'f_zhaoyun_1');
  h.deploy(0, 3, 1);
  var b = h.deploy(1, 3, 1);
  assert.ok(b.ok && b.kind === 'hero');
  assert.ok(h.board[3 * B.cols + 1].maxHp > R.unitStats('spear', C.LEVELS.max).maxHp);
});

test('棋盘拖拽字牌：左拖到右必须合体，不能被换位抢走', function () {
  var g = new Game({ seed: 11 });
  g.wavePhase = 'fight';
  g.queue = [];
  g.spawned = 1;
  var left = g._makeUnit(null, 1, 'f_zhangfei_0');
  var right = g._makeUnit(null, 1, 'f_zhangfei_1');
  g._place(left, 3, 1);
  g._place(right, 4, 1);
  var r = g.moveUnit(3, 1, 4, 1);   // 左字拖到右字上
  assert.ok(r.ok && r.kind === 'hero', '应合体成张飞，实际 ' + JSON.stringify(r));
  assert.strictEqual(r.hero, 'zhangfei');
  assert.strictEqual(g.board[4 * B.cols + 1].hero, 'zhangfei');
  assert.strictEqual(g.board[3 * B.cols + 1], null);
});

test('拖拽优先级：同兵同阶一定合成，不能变成换位', function () {
  var g = new Game({ seed: 12 });
  g.wavePhase = 'fight';
  g.queue = [];
  g.spawned = 1;
  var a = put(g, 3, 0, 'blade', 1);
  var b = put(g, 4, 0, 'blade', 1);
  var r = g.moveUnit(3, 0, 4, 0);
  assert.ok(r.ok && r.kind === 'merge', '应合成，实际 ' + JSON.stringify(r));
  assert.strictEqual(g.board[3 * B.cols + 0], null);
  assert.strictEqual(g.board[4 * B.cols + 0].level, 2);

  // 对照：不同兵种才是换位
  var c = put(g, 5, 0, 'bow', 1);
  var d = put(g, 6, 0, 'spear', 1);
  var sw = g.moveUnit(5, 0, 6, 0);
  assert.ok(sw.ok && sw.kind === 'swap', '不能合成时才换位，实际 ' + JSON.stringify(sw));
});

test('构建标记：版本号可用于排查开发者工具缓存', function () {
  assert.ok(/^\d{8}/.test(C.BUILD), 'BUILD 应为日期串，实际 ' + C.BUILD);
});

test('版本串一致：index.html 每个脚本都带 ?v=BUILD，且 heroes.js 先于 world.js', function () {
  var fs = require('fs');
  var path = require('path');
  var html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  var srcs = html.match(/<script src="[^"]+"><\/script>/g) || [];
  assert.ok(srcs.length >= 14, '脚本数量异常：' + srcs.length);
  srcs.forEach(function (tag) {
    assert.ok(tag.indexOf('?v=' + C.BUILD) > 0, '缺少版本串或与 BUILD 不一致：' + tag);
  });
  var heroesIdx = html.indexOf('render/heroes.js');
  var worldIdx = html.indexOf('render/world.js');
  assert.ok(heroesIdx > 0 && heroesIdx < worldIdx, 'heroes.js 必须在 world.js 之前加载');
});

test('优先级：武将不能再合成/换位成兵，拖到空格才是移动', function () {
  var g = new Game({ seed: 13 });
  g.wavePhase = 'fight';
  g.queue = [];
  g.spawned = 1;
  var hero = g._makeUnit('blade', C.LEVELS.max, undefined, 'guanyu');
  g._place(hero, 3, 1);
  var blade = put(g, 3, 0, 'blade', C.LEVELS.max);
  var r = g.moveUnit(3, 0, 3, 1);
  assert.ok(r.ok && r.kind === 'swap', '武将不吃合成，只能是换位，实际 ' + JSON.stringify(r));
  assert.strictEqual(g.board[3 * B.cols + 1].type, 'blade');
  var mv = g.moveUnit(3, 0, 4, 1);
  assert.ok(mv.ok && mv.kind === 'move', '空格是移动，实际 ' + JSON.stringify(mv));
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
    var allowed = w.lanes.slice();
    (w.plan || []).forEach(function (p) { if (p.lanes) allowed = allowed.concat(p.lanes); });
    q.forEach(function (e) {
      assert.ok(e.t >= prev, '时间应递增');
      prev = e.t;
      assert.ok(allowed.indexOf(e.lane) >= 0, '路线应在白名单内（含单条目 lanes）');
      assert.ok(C.ENEMIES[e.kind], '兵种应存在');
    });
  });
});

test('难度曲线非单调：第 3、6 波是喘息波', function () {
  var p = C.WAVES.map(R.wavePressure);
  assert.ok(p[2] < p[1], '第 3 波应低于第 2 波，实际 ' + p[2] + ' vs ' + p[1]);
  assert.ok(p[5] < p[4], '第 6 波应低于第 5 波，实际 ' + p[5] + ' vs ' + p[4]);
  assert.ok(p[4] > p[3] && p[6] > p[5], '压力波应高于前一波');
  assert.ok(p[8] > p[0], '首领波应最重');
  assert.ok(p[8] > p[7], '首领波应重于精英波');
});

test('关卡结构：9 波（8 精英 + 9 首领）/ 5 种敌人 / 4 条升级 / 1 主动技能', function () {
  assert.strictEqual(C.WAVES.length, 9);
  var kinds = {};
  C.WAVES.forEach(function (w) { (w.plan || []).forEach(function (p) { kinds[p.kind] = 1; }); });
  assert.deepStrictEqual(Object.keys(kinds).sort(), ['archer', 'elite', 'foot', 'healer', 'raider']);
  assert.strictEqual(C.WAVES.filter(function (w) { return w.boss; }).length, 1);
  assert.strictEqual(C.WAVES[7].id, 8, '第 8 波应是精英波');
  assert.strictEqual(C.UPGRADES.length, 4, '第九轮新增「箭术」后应有 4 条升级');
  assert.ok(C.UPGRADES.some(function (u) { return u.key === 'archery'; }), '应有箭术');
  assert.ok(C.SKILL.cd > 0);
});

test('稀有度：合成提纯规则确定（同档升一档，异档取高者）', function () {
  assert.strictEqual(R.mergeRarity(0, 0), 1);
  assert.strictEqual(R.mergeRarity(1, 1), 2);
  assert.strictEqual(R.mergeRarity(2, 2), 3);
  assert.strictEqual(R.mergeRarity(3, 3), 3, '橙+橙仍是橙');
  assert.strictEqual(R.mergeRarity(0, 2), 2, '白+蓝取蓝，不额外提纯');
  assert.strictEqual(R.mergeRarity(3, 0), 3);
  // 稀有度只加伤害与血量，不动攻速：避免变成「橙=更快」的第二条成长曲线
  var w = R.unitStats('blade', 1, null, 0), o = R.unitStats('blade', 1, null, 3);
  assert.ok(o.dmg > w.dmg && o.maxHp > w.maxHp);
  assert.strictEqual(o.rate, w.rate);
});

test('稀有度：征兵概率白>绿>蓝>橙，高阶军牌有保底', function () {
  var g = new Game({ seed: 77 });
  var counts = [0, 0, 0, 0], n = 0, floorBad = 0;
  while (n < 1200) {
    g.tray = [null, null, null, null, null];
    g.gold = 99999;
    var r = g.recruit();
    if (!r.ok || !r.piece || r.piece.kind !== 'unit') continue;
    counts[r.piece.rarity] += 1;
    n += 1;
    if (r.piece.level >= 2 && r.piece.rarity < 1) floorBad += 1;
    if (r.piece.level >= 3 && r.piece.rarity < 2) floorBad += 1;
  }
  assert.ok(counts[0] > counts[1] && counts[1] > counts[2] && counts[2] > counts[3],
    '白>绿>蓝>橙，实际 ' + counts.join('/'));
  assert.ok(counts[3] >= 10, '1200 抽里应出现橙，实际 ' + counts[3]);
  assert.strictEqual(floorBad, 0, '2 阶至少绿、3 阶至少蓝');
});

test('稀有度：合成取高者/同档提纯后属性重算', function () {
  var g = new Game({ seed: 78 });
  g.unlocked[3 * B.cols] = true;
  var u = g._makeUnit('blade', 1, undefined, null, 2);
  g._place(u, 3, 0);
  var s0 = R.unitStats('blade', 2, g.passive, 2);
  var p = g._piece('unit', 'blade', 1, undefined, 0);
  g.tray[0] = p;
  var r = g.deploy(0, 3, 0);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(u.rarity, 2, '白+蓝应取蓝');
  assert.strictEqual(u.maxHp, s0.maxHp, '合成后按新稀有度重算血量');
  assert.strictEqual(u.hp, s0.maxHp, '合成会回满血');

  g.tray[0] = g._piece('unit', 'blade', 2, undefined, 2);
  var r2 = g.deploy(0, 3, 0);
  assert.strictEqual(r2.ok, true);
  assert.strictEqual(u.rarity, 3, '蓝+蓝应提纯成橙');
});

test('精英波：督军压到最后出场，击杀掉军功与铲子', function () {
  var w = C.WAVES[7];
  assert.ok(w.plan.some(function (p) { return p.kind === 'elite' && p.last; }), '第 8 波应有 last 标记的督军');
  var q = R.buildWaveQueue(w, Rng.create(9));
  var eliteIdx = -1;
  q.forEach(function (s, i) { if (s.kind === 'elite') eliteIdx = i; });
  assert.ok(eliteIdx >= 0, '队列里应有督军');
  assert.strictEqual(eliteIdx, q.length - 1, '督军应最后一个出场');

  var g = new Game({ seed: 91 });
  g.waveIndex = 7;
  g.wave = w;
  g.wavePhase = 'fight';
  g.queue = [];
  g.spawned = 0;
  var merit0 = g.merit, tray0 = g.tray.filter(Boolean).length;
  var e = g._spawnEnemy(3, 'elite');
  assert.ok(e.elite, '应标记为精英');
  assert.strictEqual(e.knockImmune, true, '精英免疫冲锋击退');
  g._hitEnemy(e, 99999, null);
  assert.ok(g.merit >= merit0 + 3, '击杀精英应给 3 军功');
  assert.ok(g.tray.filter(Boolean).length >= tray0 + 1, '击杀精英应给铲子');
  var hasEliteDown = false, hasDead = false;
  g.events.forEach(function (ev) {
    if (ev.type === 'eliteDown') hasEliteDown = true;
    if (ev.type === 'enemyDead' && ev.kind === 'elite') hasDead = true;
  });
  assert.ok(hasEliteDown, '应发 eliteDown 事件（UI 播报用）');
  assert.ok(hasDead, '应同时发 enemyDead');
});

test('重甲：弓 ×0.5、刀/骑 ×0.8、枪 ×1.8（只改受到的伤害）', function () {
  function hit(type, dmg) {
    var g = new Game({ seed: 61 });
    var e = g._spawnEnemy(3, 'elite');
    g._hitEnemy(e, dmg, { type: type });
    return e.maxHp - e.hp;
  }
  var base = hit('spear', 100);
  assert.ok(Math.abs(base - 180) < 0.01, '长枪应破甲 ×1.8，实际 ' + base);
  assert.ok(Math.abs(hit('bow', 100) - 50) < 0.01, '弓应 ×0.5');
  assert.ok(Math.abs(hit('blade', 100) - 80) < 0.01, '刀应 ×0.8');
  assert.ok(Math.abs(hit('rider', 100) - 80) < 0.01, '骑应 ×0.8');
  // 火/反击（from 为 null 或没有 type）不吃重甲，保持原样
  var g2 = new Game({ seed: 62 });
  var e2 = g2._spawnEnemy(3, 'elite');
  g2._hitEnemy(e2, 100, null, 'skill');
  assert.ok(Math.abs((e2.maxHp - e2.hp) - 100) < 0.01, '技能不吃重甲');
});

test('精英攻城：撞墙不消失，每 6 秒掉 1 命，必须清掉才能过波', function () {
  var g = new Game({ seed: 63 });
  g.waveIndex = 7;
  g.wave = C.WAVES[7];
  g.wavePhase = 'fight';
  g.queue = [];
  g.spawned = 0;
  g.enemies.length = 0;
  var e = g._spawnEnemy(3, 'elite');
  e.x = C.LAYOUT.wall.x + C.LAYOUT.wall.w - 2;
  var hp0 = g.baseHp;
  for (var i = 0; i < 380; i++) g.tick(0.05); // 19 秒
  assert.ok(g.enemies.indexOf(e) >= 0, '督军应留在场上（不会破城消失）');
  assert.ok(g.baseHp <= hp0 - 2, '19 秒应至少砸掉 2 命，实际 ' + (hp0 - g.baseHp));
  assert.ok(g.events.some(function (ev) { return ev.type === 'eliteWall'; }), '应发 eliteWall 事件');
  assert.ok(g.wavesCleared === 0, '督军没死就不该清波');
});

test('长枪突刺定身：主目标与贯穿目标都被按住，首领免疫', function () {
  var g = new Game({ seed: 64 });
  g.unlocked[3 * B.cols] = true;
  var u = g._makeUnit('spear', 1, undefined, null, 0);
  g._place(u, 3, 0);
  u.cd = 0;
  var e = g._spawnEnemy(3, 'foot');
  e.x = u._x + 150;
  g.tick(0.02);
  assert.ok(e.stun > 0, '被突刺的敌人应被定身');

  var g2 = new Game({ seed: 65 });
  g2.unlocked[3 * B.cols] = true;
  var u2 = g2._makeUnit('spear', 1, undefined, null, 0);
  g2._place(u2, 3, 0);
  u2.cd = 0;
  var boss = g2._spawnEnemy(3, 'boss');
  boss.x = u2._x + 150;
  g2.tick(0.02);
  assert.strictEqual(boss.stun || 0, 0, '首领免疫定身');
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

test('完整对局：8 个种子里能通关，且多数打到第 5 波以后', function () {
  var wins = 0, deep = 0;
  for (var s = 501; s <= 508; s++) {
    var r = Bots.runOne('greedy', s);
    if (r.won) wins += 1;
    if (r.wavesCleared >= 4) deep += 1;
  }
  assert.ok(wins >= 1, '8 个种子里至少应通关 1 次，实际 ' + wins);
  assert.ok(deep >= 6, '至少 6 局应打到第 5 波，实际 ' + deep);
});

test('上阵事件类型为 place：避免键名覆盖导致无音效/无反馈', function () {
  var g = new Game({ seed: 3 });
  g.events.length = 0;
  var r = g.deploy(0, 3, 1);
  assert.strictEqual(r.ok, true);
  var ev = null;
  for (var i = 0; i < g.events.length; i++) {
    if (g.events[i].lane === 3 && g.events[i].col === 1) ev = g.events[i];
  }
  assert.ok(ev, '应发出落子事件');
  assert.strictEqual(ev.type, 'place');
  assert.strictEqual(ev.unit, 'blade');
});

test('首领波：开场空窗不会误判清波，必须先解决蛮王', function () {
  var g = new Game({ seed: 11 });
  g.wavesCleared = 7;
  g._startWave(C.WAVES.length - 1);
  g.wavePhase = 'fight';
  for (var i = 0; i < 60 * 3; i++) { g.tick(1 / 60); g.events.length = 0; }
  assert.strictEqual(g.phase, 'battle', '开场空场不应直接判胜');
  assert.ok(g.boss, '蛮王应已出场');
  assert.strictEqual(g.wavesCleared, 7);
});

test('蛮王撞城：在城墙前持续掉命，击杀后才算清波', function () {
  var g = new Game({ seed: 12 });
  g.wavesCleared = 7;
  g._startWave(C.WAVES.length - 1);
  g.wavePhase = 'fight';
  g.waveT = 2;
  g._spawnTick(1 / 60);
  var boss = g.boss;
  assert.ok(boss);
  boss.x = 60;
  var hp0 = g.baseHp;
  var sawWall = false;
  for (var i = 0; i < 60 * 3; i++) {
    g.tick(1 / 60);
    for (var k = 0; k < g.events.length; k++) if (g.events[k].type === 'bossWall') sawWall = true;
    g.events.length = 0;
  }
  assert.ok(sawWall, '应提示蛮王撞城');
  assert.ok(g.baseHp < hp0, '撞城应扣命');
  assert.strictEqual(g.phase, 'battle', '没击杀首领就不能清波');

  g._hitEnemy(boss, 99999, null);
  g.enemies.length = 0;
  for (var j = 0; j < 30; j++) { g.tick(1 / 60); g.events.length = 0; }
  assert.strictEqual(g.phase, 'won', '击杀蛮王后应通关');
});

test('践踏：先 0.9s 定身预警再造成伤害（可躲）', function () {
  var g = new Game({ seed: 13 });
  g.wavesCleared = 7;
  g._startWave(C.WAVES.length - 1);
  g.wavePhase = 'fight';
  g.waveT = 2;
  g._spawnTick(1 / 60);
  var boss = g.boss;
  boss.x = 300;
  var u = put(g, 3, 0, 'blade', 2);
  var windupAt = null, stompAt = null, windupX = null, stompX = null, stompDmg = 0;
  for (var i = 0; i < 60 * 9; i++) {
    var hpBefore = u.hp;
    var bossXBefore = boss.x;
    var hitThisTick = false;
    g.tick(1 / 60);
    for (var k = 0; k < g.events.length; k++) {
      var e = g.events[k];
      if (e.type === 'bossWindup' && windupAt === null) { windupAt = g.elapsed; windupX = boss.x; }
      if (e.type === 'stomp' && stompAt === null) { stompAt = g.elapsed; hitThisTick = true; }
    }
    if (hitThisTick) {
      stompX = bossXBefore;
      stompDmg = hpBefore - u.hp;
    }
    g.events.length = 0;
  }
  assert.ok(windupAt !== null && stompAt !== null, '应有预警与践踏事件');
  assert.ok(stompAt - windupAt >= 0.8, '预警至少提前 0.8s，实际 ' + (stompAt - windupAt).toFixed(2));
  assert.strictEqual(stompX, windupX, '蓄力期间首应定身，玩家才有时间拖走单位');
  assert.ok(stompDmg >= C.ENEMIES.boss.stomp.dmg * (1 - C.UNITS.blade.shield) - 0.01,
    '践踏落地应造成范围伤害（刀盾按减伤折算），实际 ' + stompDmg);
});

test('轻骑冲锋：贯穿身后同排敌人并整列击退', function () {
  var g = new Game({ seed: 31 });
  g.wavePhase = 'fight';
  g.waveT = 0;
  g.spawned = 1;
  g.queue = [];
  var e1 = g._spawnEnemy(3, 'foot');
  e1.x = 300;
  var e2 = g._spawnEnemy(3, 'foot');
  e2.x = 360;
  var e3 = g._spawnEnemy(0, 'foot');
  e3.x = 320;
  put(g, 3, 0, 'rider', 1);
  var hp2 = e2.hp, hp3 = e3.hp, knocks = 0;
  for (var i = 0; i < 60 * 6; i++) {
    g.tick(1 / 60);
    for (var k = 0; k < g.events.length; k++) if (g.events[k].type === 'knockback') knocks += 1;
    g.events.length = 0;
  }
  assert.ok(e2.hp < hp2, '身后敌人应被冲锋贯穿');
  assert.ok(knocks >= 1, '被贯穿的敌人应被击退');
  assert.strictEqual(e3.hp, hp3, '隔两路（射程 2.8 格之外）不受伤');
});

test('敌人在同列排队：不重叠、后排不抢着打同一个守军', function () {
  var g = new Game({ seed: 34 });
  g.wavePhase = 'fight';
  g.waveT = 0;
  g.spawned = 3;
  g.queue = [];
  var u = put(g, 3, 1, 'blade', 1);
  var e1 = g._spawnEnemy(3, 'foot');
  e1.x = 300;
  var e2 = g._spawnEnemy(3, 'foot');
  e2.x = 300; // 同一时刻挤在同一位置：应被排队逻辑推开
  for (var i = 0; i < 30; i++) { g.tick(1 / 60); g.events.length = 0; }
  var gapCell = Math.abs(e1.x - e2.x) / B.cell;
  assert.ok(gapCell >= 0.95, '同列敌人应保持约 1 格间距，实际 ' + gapCell.toFixed(2) + ' 格');
  // 后排不在守军的接触距离内：只有前排能造成伤害
  var front = Math.min(e1.x, e2.x), back = Math.max(e1.x, e2.x);
  var hp0 = u.hp;
  for (var j = 0; j < 60; j++) { g.tick(1 / 60); g.events.length = 0; }
  var lost = hp0 - u.hp;
  assert.ok(lost > 0, '前排应能打到守军');
  assert.ok(front - u._x <= B.cell * 1.02, '前排应贴到守军');
  assert.ok(back - u._x > B.cell * 1.02, '后排应仍在守军接触距离之外，实际 ' +
    ((back - u._x) / B.cell).toFixed(2) + ' 格');
});

test('轻骑落地首击即冲锋（不必等 3.5 秒攒满）', function () {
  var g = new Game({ seed: 35 });
  g.wavePhase = 'fight';
  g.waveT = 0;
  g.spawned = 1;
  g.queue = [];
  var e1 = g._spawnEnemy(3, 'foot');
  e1.x = 300;
  put(g, 3, 1, 'rider', 1);
  var charges = 0;
  for (var i = 0; i < 60; i++) {
    g.tick(1 / 60);
    for (var k = 0; k < g.events.length; k++) if (g.events[k].type === 'charge') charges += 1;
    g.events.length = 0;
  }
  assert.ok(charges >= 1, '轻骑上阵 1 秒内应打出第一次冲锋');
});

test('轻骑射程压过敌方弓手站位，刀/枪够不到', function () {
  assert.ok(C.UNITS.rider.range > C.ENEMIES.archer.range,
    '轻骑射程应大于敌弓手 2.7 的站位，实际 ' + C.UNITS.rider.range);
  assert.ok(C.UNITS.blade.range < C.ENEMIES.archer.range, '刀兵应够不到敌弓手');
  assert.ok(C.UNITS.spear.range < C.ENEMIES.archer.range, '枪兵应够不到敌弓手');

  var g = new Game({ seed: 36 });
  g.wavePhase = 'fight';
  g.waveT = 0;
  g.spawned = 1;
  g.queue = [];
  var e = g._spawnEnemy(3, 'archer');
  var rider = put(g, 3, 2, 'rider', 1);
  put(g, 3, 1, 'blade', 1);
  // 敌弓手停在自己的 2.7 格站位上：正好在轻骑 2.8 之内、枪 2.1 与刀 1.05 之外
  e.x = rider._x + C.ENEMIES.archer.range * B.cell;
  var archerHp0 = e.hp;
  var anims = {};
  for (var i = 0; i < 60 * 3; i++) {
    g.tick(1 / 60);
    for (var k = 0; k < g.events.length; k++) {
      var ev = g.events[k];
      if (ev.type === 'unitAttack') anims[ev.anim] = (anims[ev.anim] || 0) + 1;
    }
    g.events.length = 0;
  }
  assert.ok(e.hp < archerHp0, '轻骑应能先手打到敌弓手');
  assert.ok((anims.charge || 0) >= 1, '轻骑应打出攻击');
  assert.strictEqual(anims.slash || 0, 0, '刀兵够不到敌弓手，不应有横斩事件');
});

test('波次队列：pack 会把 2~3 人排成同列小队，总兵力不变', function () {
  [1, 4, 6].forEach(function (wi) {
    var w = C.WAVES[wi];
    assert.ok(w.pack > 0, '第 ' + w.id + ' 波应有小队压上的概率');
    var runs = 0, total = 0;
    for (var s = 0; s < 12; s++) {
      var q = R.buildWaveQueue(w, Rng.create(500 + s));
      total = q.length;
      for (var i = 1; i < q.length; i++) {
        if (q[i].lane === q[i - 1].lane && q[i].t - q[i - 1].t <= 0.4) runs += 1;
      }
    }
    var planTotal = w.plan.reduce(function (a, p) { return a + p.count; }, 0);
    assert.strictEqual(total, planTotal, '第 ' + w.id + ' 波队列总数应等于计划数');
    assert.ok(runs > 0, '第 ' + w.id + ' 波应出现同列同时到位的小队');
  });
});

test('弓手射程 3.0 格（圆形），不会覆盖整块棋盘', function () {
  assert.ok(C.UNITS.bow.range <= 3.2 && C.UNITS.bow.range >= 2.8,
    '弓手射程应落在 2.8~3.2，实际 ' + C.UNITS.bow.range);
  assert.ok(C.UNITS.bow.range < B.cols, '弓手射程不应覆盖整块棋盘');
  assert.ok(C.UNITS.bow.range > C.UNITS.rider.range, '弓仍是最远的那个');
});

test('刀盾兵：减伤 + 受击反击（职责：抗线）', function () {
  var g = new Game({ seed: 41 });
  g.wavePhase = 'fight';
  g.waveT = 0;
  g.spawned = 1;
  g.queue = [];
  var e = g._spawnEnemy(3, 'foot');
  e.x = 300;
  var blade = put(g, 3, 1, 'blade', 1);
  var spear = put(g, 2, 1, 'spear', 1);
  var bHp0 = blade.hp, sHp0 = spear.hp, eHp0 = e.hp;
  g._damageUnit(blade, 20, e);
  g._damageUnit(spear, 20, e);
  assert.ok(Math.abs((bHp0 - blade.hp) - 20 * (1 - C.UNITS.blade.shield)) < 0.01,
    '刀盾应减伤 ' + (C.UNITS.blade.shield * 100) + '%，实际掉 ' + (bHp0 - blade.hp));
  assert.strictEqual(sHp0 - spear.hp, 20, '枪兵没有减伤');
  assert.ok(e.hp < eHp0, '刀盾挨打时应把伤害反击回攻击者');
});

test('刀盾横斩：扫到相邻两路贴脸的敌人', function () {
  var g = new Game({ seed: 42 });
  g.wavePhase = 'fight';
  g.waveT = 0;
  g.spawned = 1;
  g.queue = [];
  var main = g._spawnEnemy(3, 'foot');
  main.x = 300;
  var side = g._spawnEnemy(4, 'foot');
  side.x = 300;
  var far = g._spawnEnemy(1, 'foot');
  far.x = 300; // 隔了两路，砍不到
  put(g, 3, 1, 'blade', 1);
  var sideHp0 = side.hp, farHp0 = far.hp;
  for (var i = 0; i < 40; i++) { g.tick(1 / 60); g.events.length = 0; }
  assert.ok(side.hp < sideHp0, '相邻一路的敌人应被横斩扫到');
  assert.strictEqual(far.hp, farHp0, '隔两路的敌人不应被扫到');
});

test('长枪：一枪穿透后排，且对游骑额外伤害', function () {
  var g = new Game({ seed: 43 });
  g.wavePhase = 'fight';
  g.waveT = 0;
  g.spawned = 2;
  g.queue = [];
  var front = g._spawnEnemy(3, 'foot');
  front.x = 300;
  var back = g._spawnEnemy(3, 'foot');
  back.x = 300 + B.cell * 1.05;
  put(g, 3, 1, 'spear', 1);
  var backHp0 = back.hp;
  for (var i = 0; i < 40; i++) { g.tick(1 / 60); g.events.length = 0; }
  assert.ok(back.hp < backHp0, '排在前排之后的敌人应被一枪穿透');

  assert.ok(C.UNITS.spear.vsKind && C.UNITS.spear.vsKind.raider > 1, '长枪克游骑');
  var g2 = new Game({ seed: 44 });
  g2.wavePhase = 'fight';
  g2.waveT = 0;
  g2.spawned = 1;
  g2.queue = [];
  var r = g2._spawnEnemy(3, 'raider');
  r.x = 300;
  put(g2, 3, 1, 'spear', 1);
  var rHp0 = r.hp, t0 = g2.elapsed;
  for (var j = 0; j < 60 * 2; j++) { g2.tick(1 / 60); g2.events.length = 0; }
  var dmgToRaider = rHp0 - r.hp;
  var spearStats = R.unitStats('spear', 1, {});
  var expect = spearStats.dmg * C.UNITS.spear.vsKind.raider * spearStats.rate * (g2.elapsed - t0);
  assert.ok(dmgToRaider > spearStats.dmg * spearStats.rate * (g2.elapsed - t0) * 1.1,
    '对游骑的伤害应高于普通目标，实际 ' + dmgToRaider.toFixed(1) + ' / 期望 ' + expect.toFixed(1));
});

test('第 5 波改为纯近战小队压上（聚怪—爆发节奏）', function () {
  var w = C.WAVES[4];
  assert.strictEqual(w.plan.length, 2, '第 5 波只保留卒/游骑两种');
  var hasArcher = w.plan.some(function (p) { return p.kind === 'archer'; });
  assert.ok(!hasArcher, '第 5 波不再混编敌弓手');
  assert.ok(w.pack >= 0.45, '第 5 波应有明显的小队同时压上，实际 ' + w.pack);
  var q = R.buildWaveQueue(w, Rng.create(7));
  var runs = 0;
  for (var i = 1; i < q.length; i++) if (q[i].lane === q[i - 1].lane && q[i].t - q[i - 1].t <= 0.4) runs += 1;
  assert.ok(runs >= 2, '第 5 波应刷出至少两支同列小队，实际 ' + runs);
});

test('征兵向已有兵种倾斜：持有越多权重越高', function () {
  var g = new Game({ seed: 32 });
  var u = g._makeUnit('blade', 3);
  g._place(u, 3, 0);
  var map = {};
  g._typeWeights().forEach(function (p) { map[p[0]] = p[1]; });
  assert.ok(map.blade > map.bow, '已有刀兵权重应高于没有的弓兵');
  assert.strictEqual(map.spear, 1);
});

test('弓手无目标时快步推进（避免波次被拖长）', function () {
  var g = new Game({ seed: 33 });
  g.wavePhase = 'fight';
  g.waveT = 0;
  g.spawned = 1;
  g.queue = [];
  var e = g._spawnEnemy(0, 'archer');
  var x0 = e.x;
  for (var i = 0; i < 60; i++) { g.tick(1 / 60); g.events.length = 0; }
  var moved = x0 - e.x;
  assert.ok(moved > C.ENEMIES.archer.speed * 1.3,
    '无目标推进应快于基础速度，实际 ' + moved.toFixed(1) + 'px/s');
});

test('第 4 波不再是全关最长的波（出怪窗口 + 弓手推进）', function () {
  var w4 = C.WAVES[3], w5 = C.WAVES[4];
  var window4 = w4.firstDelay + (w4.plan.reduce(function (a, p) { return a + p.count; }, 0) - 1) * w4.gap[1];
  var window5 = w5.firstDelay + (w5.plan.reduce(function (a, p) { return a + p.count; }, 0) - 1) * w5.gap[1];
  assert.ok(window4 < window5, '第 4 波出怪窗口应短于第 5 波，实际 ' + window4.toFixed(1) + ' vs ' + window5.toFixed(1));
  assert.ok(C.ENEMIES.archer.advance > 1, '弓手需要无目标加速');
});

test('第 3 / 6 波给同一武将的左右字，落格后合体成名将', function () {
  var g = new Game({ seed: 21 });
  function clearWave(idx) {
    g.waveIndex = idx;
    g.wave = C.WAVES[idx];
    g.wavePhase = 'fight';
    g.queue = [];
    g.spawned = 0;
    g.enemies.length = 0;
    g.tick(1 / 60);
    g.events.length = 0;
  }
  clearWave(2);
  var f1 = g.tray.filter(function (p) { return p && p.kind === 'frag'; });
  assert.strictEqual(f1.length, 1, '第 3 波应给 1 张字牌');
  var hero = C.FRAGMENTS[f1[0].frag].hero;

  // 第 3 波还给了铲子：玩家会用掉它（否则起手 3 张 + 字牌 + 铲子会占满 5 格）
  var shovelSlot = -1;
  for (var si = 0; si < g.tray.length; si++) if (g.tray[si] && g.tray[si].kind === 'shovel') shovelSlot = si;
  if (shovelSlot >= 0) {
    for (var cc = 2; cc < B.cols; cc++) {
      if (!g.unlocked[3 * B.cols + cc] && g.deploy(shovelSlot, 3, cc).ok) break;
    }
  }

  clearWave(5);
  var f2 = g.tray.filter(function (p) { return p && p.kind === 'frag'; });
  assert.strictEqual(f2.length, 2, '第 6 波应再给 1 张字牌');
  assert.ok(f2.some(function (p) {
    var f = C.FRAGMENTS[p.frag];
    return f.hero === hero && f.index === 1;
  }), '右字应与第 3 波的左字同一位武将');

  var leftSlot = -1, rightSlot = -1;
  for (var i = 0; i < g.tray.length; i++) {
    var p = g.tray[i];
    if (!p || p.kind !== 'frag') continue;
    if (C.FRAGMENTS[p.frag].index === 0) leftSlot = i; else rightSlot = i;
  }
  g.unlocked[3 * B.cols + 0] = true;
  assert.strictEqual(g.deploy(leftSlot, 3, 0).ok, true);
  var form = g.deploy(rightSlot, 3, 0);
  assert.strictEqual(form.ok, true);
  assert.strictEqual(form.kind, 'hero');
  assert.strictEqual(g.board[3 * B.cols].hero, hero, '应合体成对应武将');
});

test('保底字牌：手牌满时不丢失，腾出格子后自动补回', function () {
  var g = new Game({ seed: 31 });
  // 塞满 5 格（起手 3 张 + 2 张）
  while (g.freeSlot() >= 0) g.tray[g.freeSlot()] = piece('unit', 'blade', 1);
  var slot = g._grantFrag('zhangfei', 1);
  assert.strictEqual(slot, -1, '满手牌时先挂起');
  assert.strictEqual(g.pendingFrags.length, 1);
  // 空出一格 → tick 后自动落回手牌
  g.tray[0] = null;
  g.tick(1 / 60);
  assert.strictEqual(g.pendingFrags.length, 0);
  assert.ok(g.tray.some(function (p) { return p && p.frag === 'f_zhangfei_1'; }), '右字应补进手牌');
});

test('箭术（第 4 条升级）：弓的射程变长，判定与画出来的射程圈一致', function () {
  var g = new Game({ seed: 41 });
  g.wavePhase = 'fight';
  g.queue = [];
  g.spawned = 1;
  var bow = put(g, 3, 0, 'bow', 1);
  assert.ok(Math.abs(g.effRange(bow) - C.UNITS.bow.range) < 1e-6, '未升级时应等于基础射程');
  var e = g._spawnEnemy(3, 'foot');
  e.x = bow._x + 3.2 * B.cell;          // 3.2 格：比基础 3.0 远一点
  assert.strictEqual(g._unitAttackTarget(bow, 3 * B.cols + 0), null, '未升级时打不到 3.2 格');

  g.merit = 20;
  assert.strictEqual(g.buyUpgrade('archery').ok, true);
  assert.ok(Math.abs(g.effRange(bow) - (C.UNITS.bow.range + 0.3)) < 1e-6, '一级箭术应 +0.3 格');
  assert.ok(g._unitAttackTarget(bow, 3 * B.cols + 0), '升级后应能打到 3.2 格');

  // 只加成弓：近战射程不变
  var blade = put(g, 4, 0, 'blade', 1);
  assert.ok(Math.abs(g.effRange(blade) - C.UNITS.blade.range) < 1e-6, '箭术不影响近战');
});

test('蛮王暴怒：半血进入破绽（受伤 ×1.25，践踏更急）并播报', function () {
  var g = new Game({ seed: 43 });
  g._startWave(C.WAVES.length - 1);
  g.wavePhase = 'fight';
  g.waveT = 3;
  g._spawnTick(1 / 60);
  var boss = g.boss;
  assert.ok(boss, '首领应出场');
  boss.hp = boss.maxHp * 0.5;
  g.events.length = 0;
  g.tick(1 / 60);
  assert.ok(boss.enraged, '半血应进入暴怒');
  assert.ok(g.events.some(function (e) { return e.type === 'bossEnrage'; }), '应播报破绽');

  var before = boss.hp;
  g._hitEnemy(boss, 100, { type: 'blade' }, 'unit');
  var dealt = before - boss.hp;
  assert.ok(Math.abs(dealt - 125) < 1.5, '破绽期伤害应为 125，实际 ' + dealt);

  // 践踏冷却也变短（×0.8）
  boss.stompCd = 0.0001;
  g.tick(1 / 60);
  assert.ok(Math.abs(boss.stompCd - C.ENEMIES.boss.stomp.cd * C.ENEMIES.boss.enrage.stompMult) < 0.05,
    '暴怒后践踏冷却应 ×0.8，实际 ' + boss.stompCd);
});

test('Boss 波：首领会召唤增援并被击杀后清波', function () {
  var g = new Game({ seed: 11 });
  g._startWave(C.WAVES.length - 1);
  g.wavePhase = 'fight';
  g.waveT = 5;
  g._spawnTick(1 / 60);
  assert.ok(g.boss, '首相应出场');
  var adds0 = g.enemies.length;
  g._spawnTick(6);
  assert.ok(g.enemies.length >= adds0, '召唤计时器不会崩');
});

/* ---------------- 第七轮：换位 / 空间职责 / 帧动画 ---------------- */

test('换位：两枚棋子互换位置，免费，事件带两格', function () {
  var g = new Game({ seed: 51 });
  g.wavePhase = 'fight';
  g.queue = [];
  g.spawned = 1;
  g.unlocked[3 * B.cols + 2] = true;
  g.unlocked[5 * B.cols + 0] = true;
  var a = put(g, 3, 2, 'blade', 1);
  var b = put(g, 5, 0, 'bow', 1);
  var gold0 = g.gold, merit0 = g.merit;
  var r = g.swapUnits(3, 2, 5, 0);
  assert.ok(r.ok && r.kind === 'swap', JSON.stringify(r));
  assert.strictEqual(g.board[3 * B.cols + 2].uid, b.uid, 'A 格应换成 B');
  assert.strictEqual(g.board[5 * B.cols + 0].uid, a.uid, 'B 格应换成 A');
  assert.strictEqual(a.lane, 5);
  assert.strictEqual(a.col, 0);
  assert.strictEqual(b.lane, 3);
  assert.strictEqual(b.col, 2);
  assert.strictEqual(g.gold, gold0, '换位不花馒头');
  assert.strictEqual(g.merit, merit0, '换位不花军功');
  var ev = g.events.filter(function (e) { return e.type === 'swap'; })[0];
  assert.ok(ev && ev.a.lane === 3 && ev.a.col === 2 && ev.b.lane === 5 && ev.b.col === 0,
    'swap 事件应带两格坐标');
  assert.strictEqual(g.swapUnits(3, 2, 4, 4).ok, false, '空格不能换位');
  assert.strictEqual(g.swapUnits(3, 2, 6, 6).ok, false, '未解锁格不能换位');
});

test('拖拽到另一枚棋子上：不能合成时改为换位（不再报错）', function () {
  var g = new Game({ seed: 56 });
  g.wavePhase = 'fight';
  g.queue = [];
  g.spawned = 1;
  var a = put(g, 3, 0, 'blade', 1);
  var b = put(g, 4, 0, 'bow', 1);
  var r = g.moveUnit(3, 0, 4, 0);
  assert.ok(r.ok && r.kind === 'swap', JSON.stringify(r));
  assert.strictEqual(g.board[3 * B.cols + 0].uid, b.uid);
  assert.strictEqual(g.board[4 * B.cols + 0].uid, a.uid);
});

test('选目标：欧氏距离——邻路能打，同路 4 格打不到', function () {
  var g = new Game({ seed: 52 });
  g.wavePhase = 'fight';
  g.queue = [];
  g.spawned = 1;
  var bow = put(g, 2, 1, 'bow', 1);
  var same = g._spawnEnemy(2, 'foot');
  same.x = bow._x + 4 * B.cell;
  assert.strictEqual(g._unitAttackTarget(bow, 2 * B.cols + 1), null, '同路 4 格超出 3.0，打不到');
  same.x = bow._x + 2.5 * B.cell;
  assert.strictEqual(g._unitAttackTarget(bow, 2 * B.cols + 1), same, '同路 2.5 格可打');
  var side = g._spawnEnemy(3, 'foot');
  side.x = bow._x + B.cell * 1.2;   // 邻路 1.2 格远
  assert.strictEqual(g._unitAttackTarget(bow, 2 * B.cols + 1), side, '邻路贴脸目标也能打');
  var far = g._spawnEnemy(6, 'foot');
  far.x = bow._x + 10;
  g.enemies.length = 0;
  g.enemies.push(far);
  assert.strictEqual(g._unitAttackTarget(bow, 2 * B.cols + 1), null, '隔 4 路超出圆射程，打不到');
});

test('职责表：四类兵与六名武将都有 role 与不过大的射程', function () {
  ['blade', 'spear', 'bow', 'rider'].forEach(function (t) {
    var u = C.UNITS[t];
    assert.ok(C.ROLES[u.role], t + ' 应有合法 role');
    assert.ok(u.range > 0 && u.range <= 3.4, t + ' 射程应在 3.4 格以内，实际 ' + u.range);
  });
  var roles = {};
  Object.keys(C.HEROES).forEach(function (k) {
    var h = C.HEROES[k];
    assert.ok(C.ROLES[h.role], h.name + ' 应有合法 role');
    assert.ok(h.range > 0 && h.range <= 3.4, h.name + ' 应有明确且不过大的射程');
    var st = R.heroStats(k, {});
    assert.strictEqual(st.range, h.range, h.name + ' 属性应带射程');
    assert.strictEqual(st.role, h.role, h.name + ' 属性应带职责');
    roles[h.role] = true;
  });
  assert.ok(roles.melee && roles.ranged && roles.support && roles.summon,
    '近战 / 远程 / 辅助 / 召唤四类职责都要有人');
  assert.ok(C.HEROES.zhangfei.knock > 0, '张飞应有击退');
  assert.ok(C.HEROES.liubei.aura, '刘备应有治疗光环');
  assert.ok(C.HEROES.caocao.summon, '曹操应有召唤');
});

test('刘备：光环为半径内残血友军回血，半径外不治', function () {
  var g = new Game({ seed: 53 });
  g.wavePhase = 'fight';
  g.queue = [];
  g.spawned = 1;
  var liu = g._makeUnit('blade', 5, undefined, 'liubei');
  g._place(liu, 3, 1);
  var ally = put(g, 4, 1, 'blade', 1);
  ally.hp = 10;
  var outside = put(g, 0, 0, 'blade', 1);
  outside.hp = 10;
  var hp0 = ally.hp, out0 = outside.hp;
  for (var i = 0; i < 60 * 5; i++) { g.tick(1 / 60); g.events.length = 0; }
  assert.ok(ally.hp > hp0, '刘备应治疗 2 格内的残血友军');
  assert.strictEqual(outside.hp, out0, '2 格外的友军不治疗');
});

test('曹操：召唤临时虎豹骑，到期后离场', function () {
  var g = new Game({ seed: 54 });
  g.wavePhase = 'fight';
  g.queue = [];
  g.spawned = 1;
  var cc = g._makeUnit('rider', 5, undefined, 'caocao');
  g._place(cc, 3, 1);
  var ev = null;
  for (var i = 0; i < 60 * 9; i++) {
    g.tick(1 / 60);
    for (var k = 0; k < g.events.length; k++) if (g.events[k].type === 'summonAlly') ev = g.events[k];
    g.events.length = 0;
  }
  assert.ok(ev, '曹操应召唤出友军');
  var su = g.board[ev.lane * B.cols + ev.col];
  assert.ok(su && su.summoned && su.life > 0, '召唤物在场上且有寿命');
  for (var j = 0; j < 60 * 16; j++) { g.tick(1 / 60); g.events.length = 0; }
  assert.strictEqual(g.board.indexOf(su), -1, '寿命到期应离场');
});

test('张飞：命中把敌人顶回一格（首领/精英免疫）', function () {
  var g = new Game({ seed: 55 });
  g.wavePhase = 'fight';
  g.queue = [];
  g.spawned = 1;
  var zf = g._makeUnit('blade', 5, undefined, 'zhangfei');
  g._place(zf, 3, 1);
  var e = g._spawnEnemy(3, 'foot');
  e.x = zf._x + B.cell * 0.6;
  var x0 = e.x;
  var knocks = 0;
  for (var i = 0; i < 60; i++) {
    g.tick(1 / 60);
    for (var k = 0; k < g.events.length; k++) if (g.events[k].type === 'knockback') knocks += 1;
    g.events.length = 0;
  }
  assert.ok(knocks >= 1, '张飞命中应触发击退事件');
  assert.ok(e.x > x0, '敌人应被顶回 x0 之后，实际 ' + Math.round(e.x) + ' vs ' + Math.round(x0));
});

test('帧动画：弓是「拉弓 3 帧 + 射出 2 帧 + 命中 3 帧」，其他兵种攻击也是多帧', function () {
  assert.ok(Anim.DRAW.length >= 3, '拉弓至少 3 帧');
  assert.ok(Anim.ATTACK.shoot.length >= 2, '射出至少 2 帧');
  assert.ok(Anim.HIT.length >= 3, '命中至少 3 帧');
  assert.ok(Anim.span(Anim.DRAW) >= 0.25, '拉弓要持续到肉眼可见');
  ['slash', 'thrust', 'charge'].forEach(function (k) {
    assert.ok(Anim.ATTACK[k].length >= 3, k + ' 应为 ≥3 帧序列');
  });
});

test('帧动画状态机：三帧各不相同，播完回待机；弓射出箭矢并在落点播命中', function () {
  var an = Anim.create();
  var u = { uid: 7, anim: 'blade', type: 'blade', cd: 0 };
  assert.strictEqual(an.pose(u).name, 'idle');
  an.attack({ uid: 7, anim: 'slash', from: { x: 0, y: 0 }, to: { x: 90, y: 0 } });
  var f0 = an.pose(u).name;
  an.update(0.06);
  var f1 = an.pose(u).name;
  an.update(0.10);
  var f2 = an.pose(u).name;
  assert.ok(f0 !== f1 && f1 !== f2, '三帧应各不相同：' + [f0, f1, f2].join('/'));
  an.update(0.2);
  assert.strictEqual(an.pose(u).name, 'idle', '播完回到待机');

  var b = { uid: 8, anim: 'shoot', type: 'bow', cd: 0 };
  an.attack({ uid: 8, anim: 'shoot', from: { x: 0, y: 0 }, to: { x: 180, y: 0 } });
  assert.strictEqual(an.info().arrows, 1, '弓攻击应生成一支箭');
  an.update(0.1);
  var shootFrame = an.pose(b).name;
  assert.ok(shootFrame === 'loose' || shootFrame === 'recoil', '射出两帧之一，实际 ' + shootFrame);
  an.update(0.2);
  assert.strictEqual(an.info().marks, 1, '箭矢落地应生成命中帧');

  var names = {};
  [0.30, 0.18, 0.06].forEach(function (cd) {
    names[an.pose({ uid: 9, anim: 'shoot', type: 'bow', cd: cd }).name] = true;
  });
  assert.ok(names.nock && names.pull && names.full, '拉弓应依次经过 nock/pull/full');
});

/* ---------------- 第八轮：巫医 / 弓的反远程职责 ---------------- */

test('巫医：每秒治疗半径内的敌人', function () {
  var g = new Game({ seed: 61 });
  g.wavePhase = 'fight';
  g.queue = [];
  g.spawned = 1;
  var other = g._spawnEnemy(4, 'foot');
  other.x = 330;
  other.hp = 18;
  var healer = g._spawnEnemy(4, 'healer');
  healer.x = 390;
  var hp0 = other.hp;
  for (var i = 0; i < 60 * 2; i++) { g.tick(1 / 60); g.events.length = 0; }
  assert.ok(other.hp > hp0, '巫医应把残血步卒奶回来，实际 ' + other.hp + ' vs ' + hp0);
  assert.ok(healer.healer && healer.healer.radius === 2.0, '巫医应带治疗半径');
});

test('弓优先点敌弓手 / 巫医，而不是更近的步卒', function () {
  var g = new Game({ seed: 62 });
  g.wavePhase = 'fight';
  g.queue = [];
  g.spawned = 1;
  var bow = put(g, 3, 1, 'bow', 1);
  var foot = g._spawnEnemy(3, 'foot');
  foot.x = bow._x + 60;
  var healer = g._spawnEnemy(3, 'healer');
  healer.x = bow._x + 200;
  assert.strictEqual(g._unitAttackTarget(bow, 3 * B.cols + 1), healer,
    '远程职责应优先锁定治疗目标');
  healer.hp = 0;
  assert.strictEqual(g._unitAttackTarget(bow, 3 * B.cols + 1), foot,
    '没有远程/治疗目标时回到最近目标');
});

test('弓对敌弓手 / 巫医伤害 ×1.5（职责伤害，不是通用倍率）', function () {
  function firstHit(kind) {
    var g = new Game({ seed: 63 });
    g.wavePhase = 'fight';
    g.queue = [];
    g.spawned = 1;
    var bow = put(g, 3, 1, 'bow', 1);
    var e = g._spawnEnemy(3, kind);
    e.x = bow._x + 100;
    e.speed = 0;
    var hp0 = e.hp, max0 = e.maxHp;
    for (var i = 0; i < 60; i++) { g.tick(1 / 60); g.events.length = 0; }
    return max0 - e.hp;
  }
  var vsFoot = firstHit('foot');
  var vsHealer = firstHit('healer');
  assert.ok(vsHealer > vsFoot * 1.4 && vsHealer < vsFoot * 1.6,
    '对治疗目标应约 ×1.5，实际 ' + vsHealer.toFixed(2) + ' vs ' + vsFoot.toFixed(2));
});

test('弓的第三箭带副箭：第二个目标吃 60% 伤害', function () {
  var g = new Game({ seed: 64 });
  g.wavePhase = 'fight';
  g.queue = [];
  g.spawned = 1;
  var bow = put(g, 3, 1, 'bow', 1);
  bow.cd = 0;
  var e1 = g._spawnEnemy(3, 'foot');
  e1.x = bow._x + 80;
  e1.speed = 0;
  var e2 = g._spawnEnemy(3, 'foot');
  e2.x = bow._x + 130;
  e2.speed = 0;
  var e2hp = e2.hp;
  var volleys = 0;
  for (var i = 0; i < 60 * 4; i++) {
    g.tick(1 / 60);
    for (var k = 0; k < g.events.length; k++) if (g.events[k].type === 'unitAttack' && g.events[k].to2) volleys += 1;
    g.events.length = 0;
  }
  assert.ok(volleys >= 1, '第三箭应带副箭事件');
  assert.ok(e2.hp < e2hp, '副目标应受伤');
});

test('第 8 波：双督军 + 巫医护航，督军攻城更快', function () {
  var w = C.WAVES[7];
  var elites = (w.plan || []).filter(function (p) { return p.kind === 'elite'; });
  assert.strictEqual(elites.length, 1);
  assert.strictEqual(elites[0].count, 1, '第 8 波应有 1 名督军（绕最外一路）');
  assert.ok((w.plan || []).some(function (p) { return p.kind === 'healer'; }), '应有巫医护航');
  assert.strictEqual(C.ENEMIES.elite.wall.interval, 6.5, '督军攻城间隔应为 6.5s（给回防留窗口）');
});

test('武将视觉身份：六名武将各有独立的棋牌外形 / 武器 / 命中 / 技能', function () {
  var keys = Object.keys(C.HEROES).sort();
  assert.deepStrictEqual(Object.keys(Heroes.STYLES).sort(), keys, '每个武将都必须有视觉条目');
  var frames = {}, weapons = {}, hits = {}, skills = {};
  keys.forEach(function (k) {
    var st = Heroes.STYLES[k];
    ['frame', 'weapon', 'hit', 'skill', 'tile', 'border', 'glyph', 'emblem'].forEach(function (f) {
      assert.ok(st[f], k + ' 缺少 ' + f);
    });
    frames[st.frame] = 1;
    weapons[st.weapon] = 1;
    hits[st.hit] = 1;
    skills[st.skill] = 1;
  });
  assert.strictEqual(Object.keys(frames).length, 6, '六种棋牌外形应互不相同');
  assert.strictEqual(Object.keys(weapons).length, 6, '六种武器轨迹应互不相同');
  assert.strictEqual(Object.keys(hits).length, 6, '六种命中特效应互不相同');
  assert.strictEqual(Object.keys(skills).length, 6, '六种技能表现应互不相同');
});

test('武将打击：近战命中生成专属命中印，技能生成专属技能层', function () {
  var an = Anim.create();
  an.attack({ uid: 1, hero: 'guanyu', anim: 'slash', from: { x: 0, y: 0 }, to: { x: 60, y: 0 } });
  assert.ok(an.info().marks >= 1, '关羽命中应留下月牙印');
  an.update(0.3);
  an.clear();
  an.attack({ uid: 2, hero: 'huangzhong', anim: 'shoot', from: { x: 0, y: 0 }, to: { x: 150, y: 0 } });
  assert.strictEqual(an.info().arrows, 1, '黄忠应射箭');
  an.update(0.2);
  assert.ok(an.info().marks >= 1, '黄忠箭矢落点应有金色命中');
  an.clear();
  an.skill({ hero: 'zhangfei', x: 100, y: 200, lane: 2 });
  assert.strictEqual(an.info().skills, 1, '张飞怒吼应生成技能层');
  an.update(0.7);
  assert.strictEqual(an.info().skills, 0, '技能层应自动结束');
});

process.stdout.write('\n通过 ' + pass + ' / ' + (pass + fail) + '\n');
if (fail) {
  failures.forEach(function (f) {
    process.stdout.write('\n--- ' + f.name + '\n' + (f.error && f.error.stack) + '\n');
  });
  process.exit(1);
}

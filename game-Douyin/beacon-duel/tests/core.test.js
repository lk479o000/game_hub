'use strict';

var assert = require('assert');
var C = require('../src/core/config.js');
var R = require('../src/core/rules.js');
var Maps = require('../src/core/maps.js');
var GameMod = require('../src/core/game.js');
var AiMod = require('../src/core/ai.js');
var Meta = require('../src/core/meta.js');

var pass = 0, fail = 0;

function test(name, fn) {
  try {
    fn();
    pass++;
    process.stdout.write('  ✓ ' + name + '\n');
  } catch (e) {
    fail++;
    process.stdout.write('  ✗ ' + name + ' → ' + e.message + '\n');
  }
}

process.stdout.write('\n[烽火对垒] 核心单测\n');

test('地图 8行×10列，道路非空', function () {
  var map = Maps.get('julu');
  assert.strictEqual(map.rows, 8);
  assert.strictEqual(map.cols, 10);
  assert.ok(map.path.length >= 10);
  assert.strictEqual(map.path[0].row, 0);
});

test('棋盘尺寸与地图一致', function () {
  var g = new GameMod.Game({ seed: 1 });
  assert.strictEqual(C.LAYOUT.board.cols, 10);
  assert.strictEqual(C.LAYOUT.board.rows, 8);
  assert.strictEqual(g.map.path.length, Maps.get('julu').path.length);
});

test('不能布在道路上', function () {
  var g = new GameMod.Game({ seed: 2 });
  g.recruit('player');
  var road = g.map.path[3];
  var ok = g.deploy(0, road.col, road.row, 'player');
  assert.ok(!ok);
});

test('一次征兵补满 5 个空位', function () {
  var g = new GameMod.Game({ seed: 3 });
  assert.ok(g.tray.every(function (x) { return !x; }));
  assert.ok(g.recruit('player'));
  var filled = g.tray.filter(Boolean).length;
  assert.strictEqual(filled, 5);
  assert.ok(!g.recruit('player'), '满栏不能再征');
});

test('可布在己方 1_0', function () {
  var g = new GameMod.Game({ seed: 3 });
  g.recruit('player');
  // 跳过铲，找一个士兵
  var ti = -1;
  for (var i = 0; i < g.tray.length; i++) {
    if (g.tray[i] && g.tray[i].type !== 'shovel' && g.tray[i].type !== 'farm') { ti = i; break; }
  }
  if (ti < 0) {
    g.tray[0] = { uid: 9, kind: 'unit', type: 'blade', level: 1, side: 'player' };
    ti = 0;
  }
  var slot = null;
  for (var r = 0; r < g.map.rows; r++) {
    for (var c = 0; c < g.map.cols; c++) {
      if (g.map.codeAt(c, r) === '1_0') { slot = { c: c, r: r }; break; }
    }
    if (slot) break;
  }
  assert.ok(slot);
  assert.ok(g.deploy(ti, slot.c, slot.r, 'player'));
  assert.ok(g.board[R.idx(slot.c, slot.r)]);
});

test('敌军沿道路移动，不垂直掉落', function () {
  var g = new GameMod.Game({ seed: 4 });
  var e = g._spawnOnPath('foot');
  assert.ok(e);
  assert.strictEqual(e.pathIndex, 0);
  var x0 = e.x, y0 = e.y;
  for (var i = 0; i < 40; i++) g.tick(0.05);
  // 仍在路上或已前进
  assert.ok(e.pathIndex >= 0);
  var moved = (Math.abs(e.x - x0) + Math.abs(e.y - y0)) > 1 || e.hp <= 0 || g.enemies.indexOf(e) < 0;
  assert.ok(moved, 'enemy should progress along path');
  // 不应出现「天上乱飞」：坐标应接近某个路点折线
  if (g.enemies.indexOf(e) >= 0) {
    var path = g.map.path;
    var near = false;
    for (var p = 0; p < path.length; p++) {
      var c = R.cellCenter(path[p].col, path[p].row);
      var d = Math.hypot(e.x - c.x, e.y - c.y);
      if (d < C.LAYOUT.board.cell * 1.2) { near = true; break; }
    }
    // between two points also ok
    if (!near && e.pathIndex < path.length - 1) {
      var a = R.cellCenter(path[e.pathIndex].col, path[e.pathIndex].row);
      var b = R.cellCenter(path[e.pathIndex + 1].col, path[e.pathIndex + 1].row);
      // distance to segment
      var vx = b.x - a.x, vy = b.y - a.y;
      var wx = e.x - a.x, wy = e.y - a.y;
      var t = Math.max(0, Math.min(1, (vx * wx + vy * wy) / (vx * vx + vy * vy || 1)));
      var px = a.x + t * vx, py = a.y + t * vy;
      near = Math.hypot(e.x - px, e.y - py) < C.LAYOUT.board.cell * 0.8;
    }
    assert.ok(near, 'enemy position should stay on path corridor');
  }
});

test('合成升级', function () {
  var g = new GameMod.Game({ seed: 7 });
  var slot = null;
  for (var r = 0; r < g.map.rows; r++) {
    for (var c = 0; c < g.map.cols; c++) {
      if (g.map.codeAt(c, r) === '1_0') { slot = { c: c, r: r }; break; }
    }
    if (slot) break;
  }
  g.tray[0] = { uid: 1, kind: 'unit', type: 'blade', level: 1, side: 'player' };
  g.tray[1] = { uid: 2, kind: 'unit', type: 'blade', level: 1, side: 'player' };
  assert.ok(g.deploy(0, slot.c, slot.r, 'player'));
  assert.ok(g.deploy(1, slot.c, slot.r, 'player'));
  assert.strictEqual(g.board[R.idx(slot.c, slot.r)].level, 2);
});

test('征兵后空几格再征只补空位', function () {
  var g = new GameMod.Game({ seed: 8 });
  g.recruit('player');
  g.tray[0] = null;
  g.tray[1] = null;
  var before = g.gold;
  assert.ok(g.recruit('player'));
  assert.ok(g.tray[0] && g.tray[1]);
  assert.ok(g.gold < before);
});

test('单机 AI tick 不崩', function () {
  var g = new GameMod.Game({ seed: 99, mode: 'solo' });
  var ai = AiMod.create(g);
  for (var i = 0; i < 40; i++) {
    g.tick(0.05);
    ai.tick(0.05);
  }
  assert.ok(g.elapsed > 0);
});

test('农民可布己方 2_0，不可布对方 1_1', function () {
  var g = new GameMod.Game({ seed: 11 });
  g.tray[0] = { uid: 1, kind: 'unit', type: 'farm', level: 1, side: 'player' };
  g.tray[1] = { uid: 2, kind: 'unit', type: 'farm', level: 1, side: 'player' };
  var mine2 = null, theirs = null;
  for (var r = 0; r < g.map.rows; r++) {
    for (var c = 0; c < g.map.cols; c++) {
      var code = g.map.codeAt(c, r);
      if (code === '2_0' && !mine2) mine2 = { c: c, r: r };
      if (code === '1_1' && !theirs) theirs = { c: c, r: r };
    }
  }
  assert.ok(mine2 && theirs);
  assert.ok(g.deploy(0, mine2.c, mine2.r, 'player'));
  assert.ok(!g.deploy(1, theirs.c, theirs.r, 'player'));
  assert.strictEqual(g.hint, '农民不能放到对方区域');
});

test('四图均可加载且有道路与 VIP 锚点', function () {
  ['julu', 'yunmeng', 'hulao', 'chibi'].forEach(function (id) {
    var map = Maps.get(id);
    assert.strictEqual(map.rows, 8);
    assert.strictEqual(map.cols, 10);
    assert.ok(map.path.length >= 8, id + ' path');
    assert.ok(map.Ta && map.Da, id + ' Ta/Da');
    assert.ok(map.vipCell('enemy'));
    assert.ok(map.vipCell('player'));
  });
});

test('Ci 超出长度按末值+2公式', function () {
  var g = new GameMod.Game({ seed: 1 });
  assert.strictEqual(g._ciForWave(0), 10);
  assert.strictEqual(g._ciForWave(19), 61);
  assert.strictEqual(g._ciForWave(20), 63);
});

test('农民产金间隔基础 20s，升级减半', function () {
  assert.strictEqual(C.UNITS.farm.goldEvery, 20);
  var st1 = R.unitStats({ type: 'farm', level: 1 }, {});
  var st2 = R.unitStats({ type: 'farm', level: 2 }, {});
  assert.strictEqual(st1.goldEvery, 20);
  assert.strictEqual(st2.goldEvery, 10);
});

test('征召初始价 10，每次 +2', function () {
  assert.strictEqual(C.ECON.recruitBase, 10);
  assert.strictEqual(R.recruitCostRef(0), 10);
  assert.strictEqual(R.recruitCostRef(2), 14);
});

test('Fi 血曲线驱动出怪', function () {
  var g = new GameMod.Game({ seed: 1 });
  g.spawnOs = C.SPAWN.ni[0].slice(); // 全 1
  var e = g._spawnOnPath('foot', 'enemy');
  assert.strictEqual(e.hp, C.SPAWN.fiHp[0]);
});

test('武将满级 3 可合成到顶', function () {
  var a = { kind: 'general', type: 'zhaoYun', level: 2 };
  var b = { kind: 'general', type: 'zhaoYun', level: 2 };
  assert.ok(R.canMerge(a, b));
  a.level = 3; b.level = 3;
  assert.ok(!R.canMerge(a, b));
  assert.strictEqual(R.maxLevelOf(a), 3);
});

test('无尽模式不跑双边出怪且敌营不结算胜', function () {
  var g = new GameMod.Game({ seed: 2, mode: 'endless' });
  assert.strictEqual(g.mode, 'endless');
  g.wavePhase = 'fight';
  g.spawnAcc = C.SPAWN.interval;
  g._tickWave(0.016);
  var towardEnemy = g.enemies.filter(function (e) { return e.owner === 'player'; }).length;
  assert.strictEqual(towardEnemy, 0);
  assert.ok(g.enemies.some(function (e) { return e.owner === 'enemy'; }));
  g.enemyHp = 0;
  g.tick(0.016);
  assert.notStrictEqual(g.phase, 'result');
});

test('推土车击退打我怪', function () {
  var Boss = require('../src/core/boss_skills.js');
  var g = new GameMod.Game({ seed: 5 });
  var e = g._spawnOnPath('foot', 'enemy');
  e.pathIndex = 5;
  Boss.knockbackCreeps(g, 3);
  assert.strictEqual(e.pathIndex, 2);
});

test('Boss 摄魂使单位混乱', function () {
  var Boss = require('../src/core/boss_skills.js');
  var g = new GameMod.Game({ seed: 6 });
  var slot = null;
  for (var r = 0; r < g.map.rows; r++) {
    for (var c = 0; c < g.map.cols; c++) {
      if (g.map.codeAt(c, r) === '1_0') { slot = { c: c, r: r }; break; }
    }
    if (slot) break;
  }
  g.tray[0] = { uid: 1, kind: 'unit', type: 'blade', level: 1, side: 'player' };
  assert.ok(g.deploy(0, slot.c, slot.r, 'player'));
  var boss = g._spawnOnPath('boss', 'enemy');
  boss.skillEffect = 'confuse';
  boss.skillName = '摄魂';
  Boss.castBossSkill(g, boss);
  var u = g.board[R.idx(slot.c, slot.r)];
  assert.ok(u.confusedT > 0);
});

test('武将可布己方 1_0 并可合成', function () {
  var g = new GameMod.Game({ seed: 7 });
  var slot = null;
  for (var r = 0; r < g.map.rows; r++) {
    for (var c = 0; c < g.map.cols; c++) {
      if (g.map.codeAt(c, r) === '1_0') { slot = { c: c, r: r }; break; }
    }
    if (slot) break;
  }
  g.tray[0] = { uid: 1, kind: 'general', type: 'zhaoYun', level: 1, side: 'player' };
  g.tray[1] = { uid: 2, kind: 'general', type: 'zhaoYun', level: 1, side: 'player' };
  assert.ok(g.deploy(0, slot.c, slot.r, 'player'));
  assert.ok(g.deploy(1, slot.c, slot.r, 'player'));
  assert.strictEqual(g.board[R.idx(slot.c, slot.r)].level, 2);
  assert.strictEqual(g.board[R.idx(slot.c, slot.r)].kind, 'general');
});

test('段位映射地图', function () {
  var t0 = Meta.rankTier(0);
  var t10 = Meta.rankTier(10);
  assert.strictEqual(t0.mapId, 'julu');
  assert.strictEqual(t10.mapId, 'yunmeng');
});

test('续命丹加命', function () {
  var g = new GameMod.Game({ seed: 3 });
  g.props.active = ['xuMingPill', 'lifePill'];
  g.props.uses.xuMingPill = 1;
  g.props.cd.xuMingPill = 0;
  var hp = g.playerHp;
  assert.ok(g.useProp('xuMingPill'));
  assert.strictEqual(g.playerHp, Math.min(g.playerMax, hp + 5));
});

test('毛笔改字', function () {
  var g = new GameMod.Game({ seed: 12 });
  var slot = null;
  for (var r = 0; r < g.map.rows; r++) {
    for (var c = 0; c < g.map.cols; c++) {
      if (g.map.codeAt(c, r) === '1_0') { slot = { c: c, r: r }; break; }
    }
    if (slot) break;
  }
  g.tray[0] = { uid: 1, kind: 'unit', type: 'blade', level: 1, side: 'player' };
  assert.ok(g.deploy(0, slot.c, slot.r, 'player'));
  g.props.uses.writingBrush = 1;
  g.props.cd.writingBrush = 0;
  assert.ok(g.useProp('writingBrush'));
  var u = g.board[R.idx(slot.c, slot.r)];
  assert.notStrictEqual(u.type, 'blade');
});

test('降妖符使 Boss 施法失败', function () {
  var Boss = require('../src/core/boss_skills.js');
  var g = new GameMod.Game({ seed: 1 });
  g.buffs.bossFail = { chance: 1, reflect: 0.2 };
  var boss = g._spawnOnPath('boss', 'enemy');
  boss.skillEffect = 'confuse';
  boss.skillName = '摄魂';
  boss.skillCd = 0;
  var hp0 = boss.hp;
  Boss.tickBossSkills(g, 0.016);
  assert.ok(boss.hp < hp0);
});

test('段位胜场奖励取 rank.reward', function () {
  var store = {};
  var storage = { get: function (k) { return store[k]; }, set: function (k, v) { store[k] = v; } };
  var m = Meta.load(storage);
  m.rankStars = 10;
  Meta.syncRank(m);
  var before = m.coins;
  var pay = Meta.applyResult(m, true, 100, {});
  assert.strictEqual(pay.winPay, 50);
  assert.strictEqual(m.coins, before + 50);
});

test('行军丹累计体力奖励', function () {
  var g = new GameMod.Game({ seed: 4 });
  g.props.uses.marchPill = 1;
  g.props.cd.marchPill = 0;
  assert.ok(g.useProp('marchPill'));
  assert.strictEqual(g.staminaBonus, 10);
});

test('meta 体力', function () {
  var store = {};
  var storage = { get: function (k) { return store[k]; }, set: function (k, v) { store[k] = v; } };
  var m = Meta.load(storage);
  m.stamina = 2;
  assert.ok(Meta.spendStart(m));
});

test('manifest 存在', function () {
  var man = require('../src/assets/manifest.json');
  assert.ok(man.count >= 200);
});

process.stdout.write('\n结果: ' + pass + ' passed, ' + fail + ' failed\n');
process.exit(fail ? 1 : 0);

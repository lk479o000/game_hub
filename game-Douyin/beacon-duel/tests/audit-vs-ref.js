/**
 * 对照 docs/reference 自检
 */
'use strict';

var assert = require('assert');
var C = require('../src/core/config.js');
var Maps = require('../src/core/maps.js');
var GameMod = require('../src/core/game.js');
var R = require('../src/core/rules.js');

var pass = 0, fail = 0;
function ok(name, fn) {
  try { fn(); pass++; console.log('  ✓', name); }
  catch (e) { fail++; console.log('  ✗', name, '→', e.message); }
}

console.log('\n[烽火对垒] reference 自检  build=' + C.BUILD);

ok('无出兵按钮配置', function () {
  assert.ok(!C.LAYOUT.action.send);
  assert.ok(!C.ECON.sendCost);
});

ok('双方独立血量，先归零者负', function () {
  var g = new GameMod.Game({ seed: 1 });
  assert.ok(g.playerHp > 0 && g.enemyHp > 0);
  g.playerHp = 0;
  g._end(false, 'vip');
  assert.ok(!g.won);
});

ok('pathDown 打我 / pathUp 打敌', function () {
  var g = new GameMod.Game({ seed: 2 });
  assert.ok(g.map.pathDown.length > 5);
  assert.deepStrictEqual(g.map.pathUp[0], g.map.pathDown[g.map.pathDown.length - 1]);
  var e = g._spawnOnPath('foot', 'enemy');
  assert.strictEqual(e.targetVip, 'player');
  var p = g._spawnOnPath('foot', 'player');
  assert.strictEqual(p.targetVip, 'enemy');
});

ok('波次同时给双方沿道出怪（Ci 配额）', function () {
  var g = new GameMod.Game({ seed: 3, mode: 'solo' });
  assert.strictEqual(g.waveSpawnLeft, C.SPAWN.ci[0]);
  assert.ok(g.spawnOs && g.spawnOs.length === 20);
  g.wavePhase = 'fight';
  g.spawnAcc = C.SPAWN.interval;
  g._tickWave(0.016);
  var towardMe = g.enemies.filter(function (e) { return e.owner === 'enemy'; }).length;
  var towardEnemy = g.enemies.filter(function (e) { return e.owner === 'player'; }).length;
  assert.ok(towardMe >= 1, 'should spawn toward player');
  assert.ok(towardEnemy >= 1, 'should spawn toward enemy');
  assert.strictEqual(g.waveSpawnLeft, C.SPAWN.ci[0] - 1);
});

ok('vipCell 使用 Ta/Da', function () {
  var map = Maps.get('julu');
  var e = map.vipCell('enemy');
  var p = map.vipCell('player');
  assert.strictEqual(e.col, map.Ta.x);
  assert.strictEqual(e.row, map.Ta.y);
  // Da.y=9 越界 → 路径终点
  assert.ok(p.col >= 0 && p.row >= 0);
});

ok('包子道具 lifeGamble', function () {
  var g = new GameMod.Game({ seed: 9 });
  g.props.active = ['lifePill', 'landmine'];
  g.props.uses.lifePill = 2;
  g.props.cd.lifePill = 0;
  var hp0 = g.playerHp;
  assert.ok(g.useProp('lifePill'));
  assert.ok(g.playerHp === hp0 + 1 || g.playerHp === hp0 - 1);
});

ok('默认 loadout 含陨石/降妖', function () {
  var g = new GameMod.Game({ seed: 1 });
  assert.ok(g.props.active.indexOf('meteor') >= 0 || g.props.passive.indexOf('meteor') >= 0);
  assert.ok(g.props.passive.indexOf('exorcismSpell') >= 0 || g.props.active.indexOf('exorcismSpell') >= 0);
  g.props.uses.writingBrush = 1;
  g.props.cd.writingBrush = 0;
  // 毛笔在 ALT；验证配置存在即可
  assert.ok(C.PROPS.writingBrush);
});

ok('士兵只能布己方 1_0，不能布对方 1_1', function () {
  var g = new GameMod.Game({ seed: 4 });
  g.tray[0] = { uid: 1, kind: 'unit', type: 'blade', level: 1, side: 'player' };
  g.tray[1] = { uid: 2, kind: 'unit', type: 'blade', level: 1, side: 'player' };
  var mine = null, theirs = null;
  for (var r = 0; r < g.map.rows; r++) {
    for (var c = 0; c < g.map.cols; c++) {
      var code = g.map.codeAt(c, r);
      if (code === '1_0' && !mine) mine = { c: c, r: r };
      if (code === '1_1' && !theirs) theirs = { c: c, r: r };
    }
  }
  assert.ok(mine && theirs);
  assert.ok(g.deploy(0, mine.c, mine.r, 'player'));
  assert.ok(!g.deploy(1, theirs.c, theirs.r, 'player'));
  assert.strictEqual(g.hint, '士兵不能放到该格子');
});

ok('征兵费用按 +2 台阶', function () {
  assert.strictEqual(R.recruitCostRef(0), C.ECON.recruitBase);
  assert.strictEqual(R.recruitCostRef(1), C.ECON.recruitBase + 2);
  assert.strictEqual(R.recruitCostRef(3), C.ECON.recruitBase + 6);
});

ok('征兵一次补满空位', function () {
  var g = new GameMod.Game({ seed: 5 });
  assert.ok(g.recruit('player'));
  assert.strictEqual(g.tray.filter(Boolean).length, 5);
});

ok('tile 阵营后缀', function () {
  assert.strictEqual(Maps.sideOfCode('1_0'), 'player');
  assert.strictEqual(Maps.sideOfCode('1_1'), 'enemy');
  assert.strictEqual(Maps.soldierCodeFor('player'), '1_0');
  assert.strictEqual(Maps.soldierCodeFor('enemy'), '1_1');
});

ok('Fi/Gi/Xi 配置齐全', function () {
  assert.strictEqual(C.SPAWN.fiHp.length, 20);
  assert.deepStrictEqual(C.SPAWN.gi, [3, 6, 9, 12, 15, 18]);
  assert.ok(C.SPAWN.xi.length >= 10);
});

ok('无尽与人机模式字段', function () {
  var e = new GameMod.Game({ seed: 1, mode: 'endless' });
  assert.strictEqual(e.mode, 'endless');
});

ok('Xi 技能带 effect 字段', function () {
  assert.ok(C.SPAWN.xi.every(function (x) { return !!x.effect; }));
  assert.ok(C.SPAWN.skillEvery >= 5);
});

ok('本批道具存在', function () {
  assert.ok(C.PROPS.bulldozer && C.PROPS.landmine && C.PROPS.trap);
  assert.ok(C.PROPS.promotionOrder && C.PROPS.trainingSpell);
  assert.ok(C.PROPS.writingBrush && C.PROPS.meteor && C.PROPS.exorcismSpell);
  assert.ok(C.PROPS.superShovel && C.PROPS.goldSeeker && C.PROPS.marchPill);
});

ok('段位表含 reward', function () {
  assert.ok(C.RANK_MAPS.every(function (r) { return r.reward > 0 && r.mapId; }));
});

console.log('\n结果: ' + pass + ' passed, ' + fail + ' failed\n');
process.exit(fail ? 1 : 0);

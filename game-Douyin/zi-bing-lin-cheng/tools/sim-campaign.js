/**
 * 战役平衡模拟：用一个固定策略的机器人把 12 关逐关跑一遍（不放渲染）。
 * 用途：
 *   1) 确认每一关都能打通（不是死局）
 *   2) 看每关耗时是否落在 45~150 秒的目标区间
 *   3) 确认「完全不出兵」会输 —— 也就是关卡不是纯挂机
 *
 * 运行：node tools/sim-campaign.js [--verbose]
 */
'use strict';

var Battle = require('../src/core/battle.js');
var Levels = require('../src/core/levels.js');
var Units = require('../src/core/units.js');

var DT = 1 / 30;

function laneLoads(battle, side) {
  var loads = [0, 0, 0];
  for (var i = 0; i < battle.units.length; i++) {
    var u = battle.units[i];
    if (u.side === side && !u.dead) loads[u.lane] += 1;
  }
  return loads;
}

function frontOf(battle, side) {
  var best = side === 'player' ? 0 : Battle.FIELD;
  for (var i = 0; i < battle.units.length; i++) {
    var u = battle.units[i];
    if (u.side !== side || u.dead) continue;
    if (side === 'player' ? u.x > best : u.x < best) best = u.x;
  }
  return best;
}

/** 简单但像人的策略：优先补空道、按需升级、兵符快溢出时补贵兵。 */
function botAct(battle, ctx) {
  var p = battle.sides.player;
  var keys = battle.availableKeys();
  if (!keys.length) return;

  // 升级：墨够就先升最便宜的兵种，再升弓
  var upOrder = ['zu', 'dao', 'gong', 'jia', 'jiang'];
  for (var i = 0; i < upOrder.length; i++) {
    var k = upOrder[i];
    if (keys.indexOf(k) < 0) continue;
    var cost = battle.upgradeCost(k);
    if (p.ink >= cost && battle.upgradeLevel(k) < 4) {
      battle.upgrade(k);
      break;
    }
  }

  // 战法：场上敌人多且墨水够就用
  var enemies = 0;
  for (var e = 0; e < battle.units.length; e++) {
    if (battle.units[e].side === 'enemy' && !battle.units[e].dead) enemies++;
  }
  if (enemies >= 5 && p.ink >= 8 && p.skillCd <= 0) battle.skill();

  var loads = laneLoads(battle, 'player');
  var lane = 0;
  for (var l = 1; l < 3; l++) if (loads[l] < loads[lane]) lane = l;

  // 前线有敌人就补近战，否则掺弓
  var wantRanged = keys.indexOf('gong') >= 0 && ctx.tick % 3 === 2;
  var order = wantRanged ? ['gong', 'dao', 'zu', 'jia', 'jiang'] : ['zu', 'dao', 'jia', 'gong', 'jiang'];
  for (var o = 0; o < order.length; o++) {
    var key = order[o];
    if (keys.indexOf(key) < 0) continue;
    if (!battle.canDeploy(key, 'player')) continue;
    var type = Units.def(key);
    // 兵符快溢出时允许贵兵
    if (p.supply < type.cost + 0.5 && p.supply < p.maxSupply - 0.6) continue;
    battle.deploy(key, lane);
    break;
  }
}

function runLevel(level, opts) {
  opts = opts || {};
  var battle = new Battle();
  battle.reset(level, (opts.seed || 7) + level.id * 13);
  var tick = 0;
  var maxTime = opts.maxTime || 300;
  var idle = opts.idle;
  var stats = { deploys: 0, upgrades: 0, merges: 0, captures: 0, kills: 0 };

  while (battle.status === 'playing' && battle.time < maxTime) {
    if (!idle && tick % Math.round(0.4 / DT) === 0) {
      botAct(battle, { tick: tick });
    }
    var events = battle.update(DT);
    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      if (ev.type === 'deploy') stats.deploys++;
      else if (ev.type === 'upgrade') stats.upgrades++;
      else if (ev.type === 'merge') stats.merges++;
      else if (ev.type === 'capture') stats.captures++;
      else if (ev.type === 'kill') stats.kills++;
    }
    tick++;
  }

  return {
    id: level.id,
    name: level.name,
    status: battle.status,
    time: battle.time,
    stats: stats,
    playerBase: Math.round(battle.sides.player.baseHp),
    enemyBase: Math.round(battle.sides.enemy.baseHp),
    forts: battle.forts.map(function (f) { return f.owner; }),
    units: battle.units.length
  };
}

function main() {
  var verbose = process.argv.indexOf('--verbose') >= 0;
  var rows = [];
  var fails = 0;
  var tooLong = 0;
  for (var i = 0; i < Levels.LEVELS.length; i++) {
    var lv = Levels.LEVELS[i];
    var r = runLevel(lv, { seed: 11 });
    rows.push(r);
    var ok = r.status === 'win';
    if (!ok) fails++;
    if (r.time > 150) tooLong++;
    var idle = runLevel(lv, { seed: 11, idle: true });
    if (verbose || !ok) {
      console.log(
        (ok ? '  ✓ ' : '  ✗ ') + ('L' + r.id + ' ' + r.name).padEnd(8) +
        ' 结果=' + r.status +
        ' 用时=' + r.time.toFixed(1) + 's' +
        ' 出兵=' + r.stats.deploys +
        ' 升级=' + r.stats.upgrades +
        ' 合成=' + r.stats.merges +
        ' 占城=' + r.stats.captures +
        ' 我方城防=' + r.playerBase +
        ' 敌方城防=' + r.enemyBase +
        ' | 放水=' + idle.status + '(' + idle.time.toFixed(0) + 's)'
      );
    }
  }
  console.log('\n通过 ' + (rows.length - fails) + '/' + rows.length +
    '，超时(>150s) ' + tooLong +
    '，放水仍赢的关 ' + rows.filter(function (r, idx) {
      return runLevel(Levels.LEVELS[idx], { seed: 11, idle: true }).status === 'win';
    }).length);
  if (fails) process.exit(1);
}

if (require.main === module) main();

module.exports = { runLevel: runLevel, botAct: botAct };

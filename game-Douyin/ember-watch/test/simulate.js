/**
 * 数值模拟：用简单机器人跑完整局，观察波次、金币与胜负。
 * 用法：node test/simulate.js [--level N] [seed...] [--idle]
 */
'use strict';

var path = require('path');
var Config = require(path.join(__dirname, '../src/core/config.js'));
var Battle = require(path.join(__dirname, '../src/core/battle.js'));

function firstEmpty(battle) {
  for (var i = 0; i < 9; i++) {
    if (battle.board.isEmpty(i)) return i;
  }
  return -1;
}

function botTick(battle) {
  var empty = firstEmpty(battle);
  if (empty >= 0 && battle.coins >= battle.buyCost()) battle.buy(empty);
  var pairs = battle.board.mergeablePairs();
  if (pairs.length > 0) {
    // 优先合成等级高的组合，避免把材料都压在 1 级
    var best = pairs[0];
    var bestLevel = -1;
    for (var i = 0; i < pairs.length; i++) {
      var a = battle.board.at(pairs[i][0]);
      if (a.level > bestLevel) { bestLevel = a.level; best = pairs[i]; }
    }
    battle.merge(best[0], best[1]);
  }
  if (battle.hornCooldown <= 0 && battle.enemies.length >= 4) battle.useHorn();
}

function run(seed, idle, levelIndex) {
  var battle = new Battle({ seed: seed, levelIndex: levelIndex || 0 });
  var maxSeconds = 300;
  var stepDt = 1 / 30;
  var botAcc = 0;
  var log = [];
  var lastWave = 0;
  while (!battle.isTerminal() && battle.elapsed < maxSeconds) {
    if (!idle) {
      botAcc += stepDt;
      if (botAcc >= 0.35) { botAcc = 0; botTick(battle); }
    }
    battle.update(stepDt);
    if (battle.wave !== lastWave) {
      lastWave = battle.wave;
      log.push('  wave ' + battle.wave + ' @' + battle.elapsed.toFixed(1) + 's hp=' + battle.baseHp
        + ' coins=' + battle.coins + ' items=' + battle.board.items().length
        + ' charges=' + battle.charges + ' fires=' + battle.fires);
    }
  }
  var summary = battle.getSummary();
  summary.items = battle.board.items().map(function (entry) {
    return entry.item.type + 'L' + entry.item.level;
  });
  return { summary: summary, log: log, battle: battle };
}

function main() {
  var args = process.argv.slice(2);
  var seeds = [];
  var idle = args.indexOf('--idle') >= 0;
  var levelIndex = 0;
  args.forEach(function (arg, i) {
    if (arg === '--level') levelIndex = parseInt(args[i + 1], 10) || 0;
    else if (/^\d+$/.test(arg) && args[i - 1] !== '--level') seeds.push(parseInt(arg, 10));
  });
  if (!seeds.length) seeds = [1, 7, 42, 1234, 9001];
  seeds.forEach(function (seed) {
    var result = run(seed, idle, levelIndex);
    var s = result.summary;
    console.log('[L' + (levelIndex + 1) + ' seed ' + seed + '] '
      + (s.victory ? 'VICTORY' : (s.defeat ? 'DEFEAT' : 'TIMEOUT'))
      + ' wave=' + s.waveReached + ' cleared=' + s.wavesCleared
      + ' kills=' + s.kills + ' hp=' + s.baseHp + ' score=' + s.score
      + ' charges=' + s.charges + ' fires=' + s.fires
      + ' time=' + s.elapsed.toFixed(1) + 's');
    console.log('  items: ' + (s.items.join(', ') || '(none)'));
    result.log.forEach(function (line) { console.log(line); });
  });
}

if (require.main === module) main();

module.exports = { run: run, botTick: botTick };

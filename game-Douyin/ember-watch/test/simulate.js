/**
 * 数值模拟：用均衡策略机器人跑完整局，观察波次、金币与胜负。
 * 机器人会走「准备阶段买/放/合 → 开始波次」的完整流程。
 *
 * 用法：node test/simulate.js [--level N] [seed...] [--idle]
 *   --level N  从 0 开始的关卡下标
 *   --idle     不买符印，只开波（作为「空场必败」对照）
 */
'use strict';

var path = require('path');
var Config = require(path.join(__dirname, '../src/core/config.js'));
var Battle = require(path.join(__dirname, '../src/core/battle.js'));
var bots = require(path.join(__dirname, 'bots.js'));

function botTick(battle) {
  bots.tickStrategy(bots.STRATEGIES.balanced, battle);
}

function run(seed, idle, levelIndex) {
  levelIndex = levelIndex || 0;
  var level = Config.LEVELS[levelIndex];
  var battle = new Battle({
    seed: seed,
    levelIndex: levelIndex,
    loadout: bots.STRATEGIES.balanced.loadout(level)
  });
  var maxSeconds = 300;
  var stepDt = 1 / 30;
  var botAcc = 0;
  var log = [];
  var lastWave = 0;
  while (!battle.isTerminal() && battle.elapsed < maxSeconds) {
    if (idle) {
      // 空场对照：准备阶段直接开波
      if (battle.state === 'prep') battle.startWave();
    } else {
      botAcc += stepDt;
      if (botAcc >= 0.35) {
        botAcc = 0;
        botTick(battle);
      }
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
  summary.sold = battle.sold;
  summary.refunded = battle.refunded;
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
      + ' spent=' + s.spent + ' refunded=' + s.refunded
      + ' time=' + s.elapsed.toFixed(1) + 's');
    console.log('  items: ' + (s.items.join(', ') || '(none)'));
    result.log.forEach(function (line) { console.log(line); });
  });
}

if (require.main === module) main();

module.exports = { run: run, botTick: botTick };

/**
 * 经济 / 转生 / 广告触点估算。
 *
 * 用法：node tools/sim-economy.js [--seed=1] [--skill=high] [--runs=40]
 *
 * 输出：
 *   1) 单次 60 关全通的时长与金币收入；
 *   2) 从 0 开始连续刷到五条线全满需要多少局 / 多少小时（= 首次转生）；
 *   3) 转生后每 +12% 收益对下一次满级时间的缩短；
 *   4) 广告位触发率：只统计真正影响推进的 5 个位。
 */
'use strict';

var path = require('path');
var Economy = require(path.join(__dirname, '..', 'src', 'core', 'economy.js'));
var Levels = require(path.join(__dirname, '..', 'src', 'core', 'levels.js'));
var CONFIG = require(path.join(__dirname, '..', 'src', 'core', 'config.js'));
var campaign = require(path.join(__dirname, 'sim-campaign.js'));

var OLD = {
  campaignSeconds: 329.7,
  stars: 45,
  levelCount: 15,
  maxThreeLinesSeconds: 151,
  adTouchesPerClear: 23,
  meaningfulAdTouchesPerClear: 5,
  totalCost: 162272171
};

function parseArgs(argv) {
  var out = { seed: 20261215, skill: 'high', runs: 40 };
  for (var i = 2; i < argv.length; i++) {
    var a = argv[i];
    if (a.indexOf('--seed=') === 0) out.seed = Number(a.slice(7)) || 1;
    else if (a.indexOf('--skill=') === 0) out.skill = a.slice(8);
    else if (a.indexOf('--runs=') === 0) out.runs = Number(a.slice(7)) || 40;
  }
  return out;
}

function fmt(n) {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function hours(seconds) {
  return seconds / 3600;
}

function main() {
  var args = parseArgs(process.argv);
  var game = new campaign.Game({ seed: args.seed });
  game.progress.unlocked = Levels.count;

  var totalCost = Economy.grandTotalCost();
  var runs = [];
  var maxRuns = 0;
  var maxSeconds = 0;
  var firstRun = null;
  var maxedAt = null;

  for (var r = 1; r <= args.runs; r++) {
    var result = campaign.runCampaign(args.seed, args.skill, game);
    if (r === 1) firstRun = result;
    runs.push({
      run: r,
      cleared: result.cleared,
      seconds: result.totalTime,
      gold: result.totalGold,
      wallet: result.gold,
      maxed: game.canPrestige()
    });
    maxSeconds += result.totalTime;
    maxRuns = r;
    if (game.canPrestige()) {
      maxedAt = { run: r, seconds: maxSeconds, hours: hours(maxSeconds) };
      break;
    }
    if (result.cleared < Levels.count) {
      // 机器人卡关就停止，避免把失败局当成有效进度
      break;
    }
  }

  var avgRunGold = runs.reduce(function (s, x) { return s + x.gold; }, 0) / runs.length;
  var avgRunSeconds = runs.reduce(function (s, x) { return s + x.seconds; }, 0) / runs.length;
  var goldPerSecond = avgRunGold / Math.max(1, avgRunSeconds);

  console.log('巴掌风暴 · 经济与转生估算（种子 ' + args.seed + ' / ' + args.skill + '）');
  console.log('');
  console.log('【改前基线】');
  console.log('  15 关全通          ' + OLD.campaignSeconds.toFixed(1) + 's（' + (OLD.campaignSeconds / 60).toFixed(1) + ' 分钟）');
  console.log('  满级所需           ' + OLD.maxThreeLinesSeconds + 's 就买满掌速/掌数/刷新 3 条核心线（约第 8 关）');
  console.log('  五线全满总成本     ' + fmt(OLD.totalCost));
  console.log('  广告触点           ' + OLD.adTouchesPerClear + ' 次/次通关，其中 ' +
    OLD.meaningfulAdTouchesPerClear + ' 次影响推进（' +
    Math.round(OLD.meaningfulAdTouchesPerClear / OLD.adTouchesPerClear * 100) + '%）');
  console.log('');
  console.log('【改后】');
  if (firstRun) {
    console.log('  60 关全通          ' + firstRun.totalTime.toFixed(1) + 's（' +
      (firstRun.totalTime / 60).toFixed(1) + ' 分钟）　星星 ' + firstRun.stars + '/180');
    console.log('  单局收入           ' + fmt(firstRun.totalGold) + ' 金币');
  }
  console.log('  五线全满总成本     ' + fmt(totalCost) + '（约 ' +
    (totalCost / Math.max(1, firstRun ? firstRun.totalGold : 1)).toFixed(1) + ' 局全通）');
  console.log('  首次满级           ' + (maxedAt
    ? (maxedAt.run + ' 局 · ' + (maxedAt.seconds / 60).toFixed(1) + ' 分钟 · ' + maxedAt.hours.toFixed(2) + ' 小时')
    : ('未在 ' + args.runs + ' 局内满级')));
  console.log('  平均金币/秒        ' + fmt(goldPerSecond));
  console.log('');
  console.log('【转生】每次 +' + Math.round(CONFIG.prestige.bonus * 100) + '% 全局收益');
  var baseSeconds = maxedAt ? maxedAt.seconds : (totalCost / Math.max(1, goldPerSecond));
  for (var p = 0; p <= 3; p++) {
    var mul = 1 + CONFIG.prestige.bonus * p;
    var next = baseSeconds / mul;
    console.log('  转生 ×' + p + '（收益 ×' + mul.toFixed(2) + '）　下一次满级约 ' +
      (next / 3600).toFixed(2) + ' 小时' + (p > 0 ? '（比首轮快 ' + Math.round((1 - next / baseSeconds) * 100) + '%）' : ''));
  }
  console.log('');
  console.log('【广告位触发率】只保留影响推进的 5 个位（Mock / tt 双分支）');
  var rows = [
    ['失败再来一次', '每次失败 1 次', '起始金币 2× 最便宜升级 + 1 只巴掌', '有失败才触发'],
    ['离线上限提升', '每次离线 1 次', '2h → 8h，只补差额', '每次回游戏 1 次'],
    ['每日首胜双倍', '每天 1 次', '当天首次通关奖励 ×2', '每天首次通关'],
    ['转生加速', '每次转生 1 次', '本次转生额外 +1 层（+12%）', '满级转生时'],
    ['皮肤试用', '每次试用 1 关', '高级皮肤试用 1 关', '主动选择']
  ];
  console.log('  位置            频次上限        奖励规则                              触发场景');
  console.log('  --------------  --------------  ------------------------------------  ----------------');
  rows.forEach(function (row) {
    console.log('  ' + row[0].padEnd(16) + row[1].padEnd(16) + row[2].padEnd(38) + row[3]);
  });
  var perClear = 2; // 每日首胜 + 离线上限（同一天内一次全通）
  var perHour = perClear / Math.max(1, (firstRun ? firstRun.totalTime : OLD.campaignSeconds) / 3600);
  console.log('');
  console.log('  改前：' + OLD.adTouchesPerClear + ' 次/15 关，' +
    Math.round(OLD.meaningfulAdTouchesPerClear / OLD.adTouchesPerClear * 100) + '% 影响推进，约 ' +
    Math.round(OLD.adTouchesPerClear / (OLD.campaignSeconds / 3600)) + ' 次/小时');
  console.log('  改后：约 ' + perClear + ' 次/60 关，100% 影响推进，约 ' +
    perHour.toFixed(1) + ' 次/小时（不再有结算金币翻倍与结算插屏）');
  console.log('');
  console.log('  结论：改后满级需要跨天（' + (maxedAt ? maxedAt.hours.toFixed(1) + ' 小时纯游戏' : '多局') +
    '），转生倍率让后续每轮更快；广告只出现在会改变推进的地方。');
}

module.exports = {};

if (require.main === module) main();

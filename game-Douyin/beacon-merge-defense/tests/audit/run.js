/*
 * 审计跑批：3 种主机器人 + 单兵种对照，各跑 16 个固定种子，输出可比对的表格与 JSON。
 * 用法：node tests/audit/run.js [--seeds=16] [--out=artifacts/audit/report.json]
 */
'use strict';

var fs = require('fs');
var path = require('path');
var bots = require('./bots.js');

var args = {};
process.argv.slice(2).forEach(function (a) {
  var m = a.match(/^--([^=]+)=?(.*)$/);
  if (m) args[m[1]] = m[2] === '' ? true : m[2];
});

var SEEDS = parseInt(args.seeds || '16', 10);
var seedList = [];
for (var i = 0; i < SEEDS; i++) seedList.push(1000 + i * 37);

var BOT_KINDS = ['greedy', 'saver', 'mergeOnly'];
if (args.types) BOT_KINDS.push('type:blade', 'type:spear', 'type:bow', 'type:rider');
if (args.ban) BOT_KINDS.push('ban:blade', 'ban:spear', 'ban:bow', 'ban:rider');

function mean(arr) {
  if (!arr.length) return 0;
  var s = 0;
  for (var i = 0; i < arr.length; i++) s += arr[i];
  return s / arr.length;
}
function median(arr) {
  if (!arr.length) return 0;
  var a = arr.slice().sort(function (x, y) { return x - y; });
  var m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}
function pct(n, d) { return d ? Math.round(n / d * 1000) / 10 : 0; }
function r1(n) { return Math.round(n * 10) / 10; }

var results = {};
var t0 = Date.now();

BOT_KINDS.forEach(function (kind) {
  var runs = [];
  seedList.forEach(function (seed) { runs.push(bots.runOne(kind, seed)); });
  results[kind] = runs;
});

// ---- 汇总 ----
function summarize(kind) {
  var runs = results[kind];
  var wins = runs.filter(function (r) { return r.won; });
  var failWaves = {};
  runs.forEach(function (r) {
    if (r.won) return;
    var k = 'w' + r.failWave;
    failWaves[k] = (failWaves[k] || 0) + 1;
  });
  // 每波平均时长 / 平均掉血
  var perWave = {};
  runs.forEach(function (r) {
    r.waves.forEach(function (w) {
      var k = 'w' + w.id;
      if (!perWave[k]) perWave[k] = { dur: [], hp: [], n: 0, cleared: 0, atk: [], spawn: [], lastSpawn: [], lastDeath: [] };
      perWave[k].n += 1;
      if (w.dur !== undefined) perWave[k].dur.push(w.dur);
      if (w.firstAtk !== null && w.firstAtk !== undefined) perWave[k].atk.push(w.firstAtk);
      if (w.firstSpawnT !== null && w.firstSpawnT !== undefined) perWave[k].spawn.push(w.firstSpawnT);
      if (w.lastSpawnT !== null && w.lastSpawnT !== undefined) perWave[k].lastSpawn.push(w.lastSpawnT);
      if (w.lastDeath !== null && w.lastDeath !== undefined) perWave[k].lastDeath.push(w.lastDeath);
      perWave[k].hp.push((w.hpBefore || 0) - (w.hpAfter || 0));
      if (w.cleared) perWave[k].cleared += 1;
    });
  });
  var waveRows = Object.keys(perWave).sort(function (a, b) {
    return parseInt(a.slice(1), 10) - parseInt(b.slice(1), 10);
  }).map(function (k) {
    var p = perWave[k];
    return {
      wave: parseInt(k.slice(1), 10),
      avgDur: r1(mean(p.dur)),
      avgHpLoss: r1(mean(p.hp)),
      firstSpawn: r1(mean(p.spawn)),
      firstAtk: r1(mean(p.atk)),
      lastSpawn: r1(mean(p.lastSpawn)),
      lastDeath: r1(mean(p.lastDeath)),
      reached: p.n,
      clearRate: pct(p.cleared, p.n),
      pressure: require(path.join(__dirname, '../../src/core/rules.js')).wavePressure(
        require(path.join(__dirname, '../../src/core/config.js')).WAVES[parseInt(k.slice(1), 10) - 1])
    };
  });

  function avgTrace(key) {
    var vals = [];
    runs.forEach(function (r) { if (r.trace[key] !== null && r.trace[key] !== undefined) vals.push(r.trace[key]); });
    return vals.length ? r1(mean(vals)) : null;
  }

  return {
    bot: kind,
    n: runs.length,
    winRate: pct(wins.length, runs.length),
    avgElapsedAll: r1(mean(runs.map(function (r) { return r.elapsed; }))),
    avgElapsedWin: wins.length ? r1(mean(wins.map(function (r) { return r.elapsed; }))) : null,
    medianElapsedWin: wins.length ? r1(median(wins.map(function (r) { return r.elapsed; }))) : null,
    avgHp: r1(mean(runs.map(function (r) { return r.baseHp; }))),
    avgScore: Math.round(mean(runs.map(function (r) { return r.score; }))),
    avgKills: r1(mean(runs.map(function (r) { return r.kills; }))),
    avgRecruits: r1(mean(runs.map(function (r) { return r.recruits; }))),
    avgMerges: r1(mean(runs.map(function (r) { return r.meta.merges; }))),
    avgDeploys: r1(mean(runs.map(function (r) { return r.meta.deploys; }))),
    avgDigs: r1(mean(runs.map(function (r) { return r.meta.digs; }))),
    avgHeroes: r1(mean(runs.map(function (r) { return r.trace.heroFormed || 0; }))),
    avgCost: r1(mean(runs.map(function (r) { return r.avgCost; }))),
    avgBlockedT: r1(mean(runs.map(function (r) { return r.blockedT; }))),
    avgTray: r1(mean(runs.map(function (r) { return r.trayAvg; }))),
    avgFrags: r1(mean(runs.map(function (r) { return r.frags; }))),
    avgShovels: r1(mean(runs.map(function (r) { return r.shovels; }))),
    avgMaxCol: r1(mean(runs.map(function (r) { return r.maxCol; }))),
    avgMaxLevel: r1(mean(runs.map(function (r) { return r.maxLevel; }))),
    lv4: runs.filter(function (r) { return r.maxLevel >= 4; }).length,
    lv5: runs.filter(function (r) { return r.maxLevel >= 5; }).length,
    avgDrawEqMax: r1(mean(runs.map(function (r) { return r.drawEqMax; }))),
    avgDrawEqTotal: r1(mean(runs.map(function (r) { return r.drawEqTotal; }))),
    draws: (function () {
      var out = {};
      runs.forEach(function (r) {
        Object.keys(r.draws).forEach(function (t) {
          out[t] = out[t] || { pieces: 0, eq: 0 };
          out[t].pieces += r.draws[t].pieces;
          out[t].eq += r.draws[t].eq;
        });
      });
      Object.keys(out).forEach(function (t) { out[t].pieces = r1(out[t].pieces / runs.length); out[t].eq = r1(out[t].eq / runs.length); });
      return out;
    })(),
    mergesByLevel: (function () {
      var out = {};
      runs.forEach(function (r) {
        Object.keys(r.mergesByLevel).forEach(function (k) { out[k] = (out[k] || 0) + r.mergesByLevel[k]; });
      });
      Object.keys(out).forEach(function (k) { out[k] = r1(out[k] / runs.length); });
      return out;
    })(),
    avgChargeHits: r1(mean(runs.map(function (r) { return r.chargeHits; }))),
    dmgShare: (function () {
      var tot = { slash: 0, thrust: 0, shoot: 0, charge: 0 }, sum = 0;
      runs.forEach(function (r) {
        Object.keys(tot).forEach(function (k) { tot[k] += r.dmgByAnim[k] || 0; });
      });
      Object.keys(tot).forEach(function (k) { sum += tot[k]; });
      var out = { total: Math.round(sum) };
      Object.keys(tot).forEach(function (k) {
        out[k] = pct(tot[k], sum);
      });
      out.melee = pct(tot.slash + tot.thrust + tot.charge, sum);
      return out;
    })(),
    avgSkill: r1(mean(runs.map(function (r) { return r.trace.skillUses; }))),
    avgUpgrades: r1(mean(runs.map(function (r) { return r.trace.upgrades; }))),
    avgStomps: r1(mean(runs.map(function (r) { return r.stomps; }))),
    avgLeaks: r1(mean(runs.map(function (r) { return r.leaks; }))),
    bossReached: runs.filter(function (r) { return r.bossSpawnT !== null; }).length,
    bossKilled: runs.filter(function (r) { return r.bossDownT !== null; }).length,
    avgElites: r1(mean(runs.map(function (r) { return r.elites || 0; }))),
    avgEliteKills: r1(mean(runs.map(function (r) { return r.eliteKills || 0; }))),
    eliteKillRate: pct(runs.filter(function (r) { return (r.eliteKills || 0) > 0; }).length,
      runs.filter(function (r) { return (r.elites || 0) > 0; }).length),
    failWaves: failWaves,
    firstKillT: avgTrace('firstKillT'),
    firstMergeT: avgTrace('firstMergeT'),
    firstDeployT: avgTrace('firstDeployT'),
    firstWaveClearT: avgTrace('firstWaveClearT'),
    firstUpgradeT: avgTrace('firstUpgradeT'),
    goldAt: (function () {
      var out = {};
      [10, 30, 60, 90, 120, 180, 240].forEach(function (s) {
        var vals = [];
        runs.forEach(function (r) { if (r.trace.goldAt[s] !== undefined) vals.push(r.trace.goldAt[s]); });
        if (vals.length) out[s] = r1(mean(vals));
      });
      return out;
    })(),
    unitsAt: (function () {
      var out = {};
      [10, 30, 60, 90, 120, 180, 240].forEach(function (s) {
        var vals = [];
        runs.forEach(function (r) { if (r.trace.unitsAt[s] !== undefined) vals.push(r.trace.unitsAt[s]); });
        if (vals.length) out[s] = r1(mean(vals));
      });
      return out;
    })(),
    rejects: (function () {
      var out = {};
      runs.forEach(function (r) {
        Object.keys(r.trace.rejects).forEach(function (k) {
          out[k] = (out[k] || 0) + r.trace.rejects[k];
        });
      });
      return out;
    })(),
    waves: waveRows,
    runs: runs.map(function (r) {
      return {
        seed: r.seed, won: r.won, elapsed: r.elapsed, wavesCleared: r.wavesCleared,
        failWave: r.failWave, baseHp: r.baseHp, score: r.score, rating: r.rating,
        recruits: r.recruits, passive: r.passive, kills: r.kills, deaths: r.deaths
      };
    })
  };
}

var summaries = {};
BOT_KINDS.forEach(function (k) { summaries[k] = summarize(k); });

// ---- 打印 ----
var L = [];
L.push('# 机器人跑批（' + SEEDS + ' 种子 × ' + BOT_KINDS.length + ' 机器人）');
L.push('');
L.push('| 机器人 | 胜率 | 平均用时(全) | 平均通关 | 中位通关 | 平均剩余命 | 平均分 | 平均征兵 | 平均合成 | 平均上阵 |');
L.push('|---|---|---|---|---|---|---|---|---|---|');
BOT_KINDS.forEach(function (k) {
  var s = summaries[k];
  L.push('| ' + k + ' | ' + s.winRate + '% | ' + s.avgElapsedAll + 's | ' +
    (s.avgElapsedWin === null ? '—' : s.avgElapsedWin + 's') + ' | ' +
    (s.medianElapsedWin === null ? '—' : s.medianElapsedWin + 's') + ' | ' +
    s.avgHp + ' | ' + s.avgScore + ' | ' + s.avgRecruits + ' | ' + s.avgMerges + ' | ' + s.avgDeploys + ' |');
});
L.push('');
L.push('## 经济与操作（平均值）');
L.push('');
L.push('| 机器人 | 平均征兵费 | 手牌满空转 | 手牌占用 | 铲子 | 字牌 | 最右列 | 最高阶 | 技能次数 | 升级次数 | 突破数 | 首领到达/击杀 |');
L.push('|---|---|---|---|---|---|---|---|---|---|---|---|');
BOT_KINDS.forEach(function (k) {
  var s = summaries[k];
  L.push('| ' + k + ' | ' + s.avgCost + ' | ' + s.avgBlockedT + 's | ' + s.avgTray + '/5 | ' +
    s.avgShovels + ' | ' + s.avgFrags + ' | ' + s.avgMaxCol + ' | ' + s.avgMaxLevel + '（4+ ' + s.lv4 + ' 局，5 ' + s.lv5 + ' 局）| ' +
    s.avgSkill + ' | ' + s.avgUpgrades + ' | ' +
    s.avgLeaks + ' | ' + s.bossReached + '/' + s.bossKilled + ' |');
});
L.push('');
L.push('## 抽卡与合成路径（贪心，均值）');
var dg = summaries.greedy;
L.push('- 单局抽到兵牌折合 1 阶：合计 ' + dg.avgDrawEqTotal + '，其中最多的一路 ' + dg.avgDrawEqMax);
Object.keys(dg.draws).sort().forEach(function (t) {
  L.push('- ' + t + '：' + dg.draws[t].pieces + ' 张 / 折合 ' + dg.draws[t].eq + ' 张 1 阶');
});
var mb = dg.mergesByLevel;
L.push('- 合成次数：2 阶 ' + (mb[2] || 0) + '，3 阶 ' + (mb[3] || 0) + '，4 阶 ' + (mb[4] || 0) +
  '，5 阶 ' + (mb[5] || 0) + '；出现 4 阶 ' + dg.lv4 + '/' + dg.n + ' 局，5 阶 ' + dg.lv5 + '/' + dg.n + ' 局');
L.push('- 冲锋命中：' + dg.avgChargeHits + ' 次/局');
L.push('- 伤害构成：刀 ' + dg.dmgShare.slash + '% / 枪 ' + dg.dmgShare.thrust + '% / 弓 ' +
  dg.dmgShare.shoot + '% / 骑 ' + dg.dmgShare.charge + '%，近战合计 ' + dg.dmgShare.melee + '%');
L.push('');
L.push('## 失败波次分布');
BOT_KINDS.forEach(function (k) {
  var f = summaries[k].failWaves;
  var keys = Object.keys(f).sort();
  L.push('- ' + k + '：' + (keys.length ? keys.map(function (x) { return x + '×' + f[x]; }).join('  ') : '无失败'));
});
L.push('');
L.push('## 前 60 秒节奏（平均值）');
L.push('');
L.push('| 机器人 | 首次上阵 | 首次合成 | 首次击杀 | 首波肃清 | 首次升级 | 30s 金币 | 60s 金币 | 30s 场上兵 | 60s 场上兵 |');
L.push('|---|---|---|---|---|---|---|---|---|---|');
BOT_KINDS.forEach(function (k) {
  var s = summaries[k];
  L.push('| ' + k + ' | ' + (s.firstDeployT === null ? '—' : s.firstDeployT + 's') + ' | ' +
    (s.firstMergeT === null ? '—' : s.firstMergeT + 's') + ' | ' +
    (s.firstKillT === null ? '—' : s.firstKillT + 's') + ' | ' +
    (s.firstWaveClearT === null ? '—' : s.firstWaveClearT + 's') + ' | ' +
    (s.firstUpgradeT === null ? '—' : s.firstUpgradeT + 's') + ' | ' +
    (s.goldAt[30] === undefined ? '—' : s.goldAt[30]) + ' | ' + (s.goldAt[60] === undefined ? '—' : s.goldAt[60]) + ' | ' +
    (s.unitsAt[30] === undefined ? '—' : s.unitsAt[30]) + ' | ' + (s.unitsAt[60] === undefined ? '—' : s.unitsAt[60]) + ' |');
});
L.push('');
L.push('## 逐波：时长 / 掉命 / 到达率（全部机器人合并）');
L.push('');
L.push('| 波 | 压力(有效血) | 平均时长 | 平均掉命 | 首次出兵 | 末次出兵 | 最后击杀 | 首次交火 | 到达局数 | 清波率 |');
L.push('|---|---|---|---|---|---|---|---|---|---|');
summaries.greedy.waves.forEach(function (w) {
  L.push('| ' + w.wave + ' | ' + Math.round(w.pressure) + ' | ' + w.avgDur + 's | ' + w.avgHpLoss + ' | ' +
    w.firstSpawn + 's | ' + w.lastSpawn + 's | ' + w.lastDeath + 's | ' + w.firstAtk + 's | ' + w.reached + ' | ' + w.clearRate + '% |');
});
L.push('');
L.push('## 规则拒收计数（全部局合计）');
Object.keys(summaries.greedy.rejects).forEach(function (k) {
  L.push('- ' + k + '：' + summaries.greedy.rejects[k]);
});

var text = L.join('\n');
console.log(text);

var outPath = path.resolve(__dirname, '../..', args.out || 'artifacts/audit/report.json');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify({
  generatedAt: new Date().toISOString(),
  seeds: seedList,
  bots: BOT_KINDS,
  summaries: summaries,
  ms: Date.now() - t0
}, null, 1));
console.log('\nJSON -> ' + outPath + '（' + (Date.now() - t0) + 'ms）');

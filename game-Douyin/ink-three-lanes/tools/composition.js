/**
 * 出怪构成表：按当前关卡表与 Config 权重，计算每关每波的小怪/小精英/大精英/Boss 数量。
 *
 * 纯计算，不跑战斗；用于检查「中路够密、精英随波穿插、每关最后一波有 Boss」。
 * 用法：
 *   node tools/composition.js               # 当前版本
 *   ROOT=/path/to/old node tools/composition.js   # 旧版本对照（需旧模块）
 */
'use strict';
var path = require('path');
var ROOT = process.env.ROOT || path.join(__dirname, '..');
var Config = require(path.join(ROOT, 'src/core/config.js'));
var Levels = require(path.join(ROOT, 'src/core/levels.js'));

var BOSS_EVERY = Config.BATTLE.bossEvery;
// OLD_BOSS=1 时按旧规则（仅每 5 波 Boss，非 5 倍数的末波只有章节 Boss 才出）生成改前对照
var OLD_BOSS = process.env.OLD_BOSS === '1';

function weightsFor(level, wave) {
  var out = {};
  var total = 0;
  Config.MONSTER_TYPES.forEach(function (t) {
    if (level.types.indexOf(t.id) < 0) return;
    var w = t.weight(wave);
    out[t.id] = w;
    total += w;
  });
  if (!total) return { bing: 1 };
  return out;
}

function split(total, weights) {
  var keys = Object.keys(weights);
  var sum = keys.reduce(function (a, k) { return a + weights[k]; }, 0);
  var counts = {};
  var used = 0;
  keys.forEach(function (k) {
    counts[k] = Math.floor(total * weights[k] / sum);
    used += counts[k];
  });
  var order = keys.slice().sort(function (a, b) { return weights[b] - weights[a]; });
  var i = 0;
  while (used < total && order.length) {
    counts[order[i % order.length]]++;
    used++;
    i++;
  }
  return counts;
}

function levelPlan(level) {
  var perWave = [];
  var totals = { small: 0, elite: 0, brute: 0, boss: 0 };
  for (var w = 1; w <= level.waves; w++) {
    var interval = Config.waveInterval(w) / level.spawnMul;
    var spawned = Math.max(1, Math.floor(Config.BATTLE.levelWaveDuration / interval) + 1);
    var counts = split(spawned, weightsFor(level, w));
    var small = (counts.bing || 0) + (counts.yao || 0) + (counts.gui || 0);
    var elite = counts.elite || 0;
    var brute = counts.brute || 0;
    var boss = 0;
    var last = w === level.waves;
    if (OLD_BOSS) {
      if (w % BOSS_EVERY === 0) boss = 1;
      else if (last && level.bossName) boss = 1;
    } else {
      if (last) boss = 1;
      else if (w % BOSS_EVERY === 0) boss = 1;
    }
    totals.small += small;
    totals.elite += elite;
    totals.brute += brute;
    totals.boss += boss;
    perWave.push({ wave: w, small: small, elite: elite, brute: brute, boss: boss });
  }
  return { id: level.id, chapter: level.chapter, name: level.name, waves: level.waves, perWave: perWave, totals: totals };
}

var rows = [];
for (var i = 0; i < Levels.count(); i++) rows.push(levelPlan(Levels.get(i + 1)));
console.log(JSON.stringify({ root: ROOT, rows: rows }, null, 0));

/**
 * 节奏采样：24 个种子跑完整局，每秒记录
 *   - 最近怪到防线的距离
 *   - 左右道具剩余血量
 *   - 贪刀窗口（道具存在且最近怪距离 > 安全线）
 *   - 每波开始到「贴脸」（距离 <= 30）的时间
 *
 * 用法：node tools/rhythm.js [局数]
 */
'use strict';

var path = require('path');
var Battle = require(path.join(__dirname, '../src/core/battle.js'));
var Layout = require(path.join(__dirname, '../src/core/shapes.js')).LAYOUT;
var Config = require(path.join(__dirname, '../src/core/config.js'));

var DT = 1 / 60;
var SAMPLE = 0.25;

function nearest(b) {
  var best = null;
  for (var i = 0; i < b.monsters.length; i++) {
    var m = b.monsters[i];
    if (!best || m.y > best.y) best = m;
  }
  return best;
}

function dist(m) { return m ? Math.max(0, Layout.defenseY - (m.y + m.r)) : 999; }

function greedy(b) {
  var m = nearest(b);
  var safe = !m || dist(m) > 200;
  if (b.props.length && safe) {
    var target = b.props[0];
    for (var i = 1; i < b.props.length; i++) {
      if (b.props[i].life > target.life) target = b.props[i];
    }
    b.setHeroTarget(target.x);
  } else {
    b.setHeroTarget(Layout.centerX);
  }
}

function center() { /* 站桩 */ }

function run(bot, seed) {
  var b = new Battle({ seed: seed, autoPerk: true });
  var t = 0;
  var nextSample = 0;
  var samples = [];
  var windows = [];
  var dashes = [];
  var dashStart = null;
  var faceTimes = [];
  var waveStart = 0;
  var faceDone = {};
  var lastWave = b.wave;
  while (!b.isTerminal() && t < 600) {
    bot(b);
    b.update(DT);
    t += DT;
    var evs = b.drainEvents();
    for (var e = 0; e < evs.length; e++) {
      var ev = evs[e];
      if (ev.type === 'propSpawn') {
        var nm = nearest(b);
        var d0 = dist(nm);
        var sp = nm ? nm.speed * (1 - (nm.slowT > 0 ? nm.slowPct : 0)) : 20;
        var win = Math.min(Config.PROP.life, Math.max(0, (d0 - 160) / Math.max(1, sp)));
        windows.push({ wave: b.wave, side: ev.side, buff: ev.buff, window: +win.toFixed(2), dist: +d0.toFixed(1), speed: +sp.toFixed(1) });
      }
    }
    var side = b.hero.x > 280 || b.hero.x < 200;
    if (side && dashStart === null) dashStart = t;
    if (!side && dashStart !== null) {
      dashes.push({ duration: +(t - dashStart).toFixed(2), wave: b.wave });
      dashStart = null;
    }
    var m = nearest(b);
    var d = dist(m);
    if (b.wave !== lastWave) {
      lastWave = b.wave;
      waveStart = t;
    }
    if (d <= 30 && !faceDone[b.wave]) {
      faceDone[b.wave] = true;
      faceTimes.push({ wave: b.wave, t: +(t - waveStart).toFixed(1) });
    }
    if (t >= nextSample) {
      nextSample += SAMPLE;
      var left = null, right = null;
      for (var i = 0; i < b.props.length; i++) {
        var p = b.props[i];
        var row = { hp: +p.hp.toFixed(1), max: +p.maxHp.toFixed(1), buff: p.buff, life: +p.life.toFixed(1) };
        if (p.side === 'left') left = row; else right = row;
      }
      samples.push({
        t: +t.toFixed(2), wave: b.wave, dist: +d.toFixed(1),
        heroX: +b.hero.x.toFixed(0), left: left, right: right,
        monsters: b.monsters.length, props: b.props.length
      });
    }
  }
  return {
    seed: seed, phase: b.phase, wave: b.wave, time: +b.time.toFixed(1),
    samples: samples, windows: windows, faceTimes: faceTimes,
    props: b.propsBroken, perks: b.perks
  };
}

function avg(list) {
  if (!list.length) return 0;
  return list.reduce(function (a, b) { return a + b; }, 0) / list.length;
}

var N = Number(process.argv[2] || 24);
var seeds = [];
for (var i = 0; i < N; i++) seeds.push(1000 + i * 17);

var centerRuns = seeds.map(function (s) { return run(center, s); });
var greedyRuns = seeds.map(function (s) { return run(greedy, s); });

function summarize(name, runs) {
  var allSamples = [];
  var allWindows = [];
  var allDashes = [];
  var allFace = [];
  runs.forEach(function (r) {
    allSamples = allSamples.concat(r.samples);
    allWindows = allWindows.concat(r.windows);
    allDashes = allDashes.concat(r.dashes || []);
    allFace = allFace.concat(r.faceTimes);
  });
  var byWave = {};
  allSamples.forEach(function (s) {
    if (s.wave > 12) return;
    var w = byWave[s.wave] || (byWave[s.wave] = { dist: [], windows: 0, hp: [] });
    w.dist.push(s.dist);
    if (s.left) w.hp.push(s.left.hp);
    if (s.right) w.hp.push(s.right.hp);
  });
  var faceByWave = {};
  allFace.forEach(function (f) {
    if (f.wave > 12) return;
    (faceByWave[f.wave] = faceByWave[f.wave] || []).push(f.t);
  });
  var windowsByWave = {};
  allWindows.forEach(function (w) {
    if (w.wave > 12) return;
    (windowsByWave[w.wave] = windowsByWave[w.wave] || []).push(w.window);
  });
  var result = {
    name: name,
    runs: runs.length,
    avgWave: +avg(runs.map(function (r) { return r.wave; })).toFixed(1),
    avgTime: +avg(runs.map(function (r) { return r.time; })).toFixed(1),
    avgProps: +avg(runs.map(function (r) { return r.props; })).toFixed(1),
    avgWindow: +avg(allWindows.map(function (w) { return w.window; })).toFixed(2),
    maxWindow: +Math.max.apply(null, allWindows.map(function (w) { return w.window; }).concat([0])).toFixed(2),
    windowCount: allWindows.length,
    avgDash: +avg(allDashes.map(function (d) { return d.duration; })).toFixed(2),
    maxDash: +Math.max.apply(null, allDashes.map(function (d) { return d.duration; }).concat([0])).toFixed(2),
    byWave: [],
    faceByWave: []
  };
  Object.keys(byWave).map(Number).sort(function (a, b) { return a - b; }).forEach(function (w) {
    result.byWave.push({
      wave: w,
      avgDist: +avg(byWave[w].dist).toFixed(1),
      avgPropHp: +avg(byWave[w].hp).toFixed(1),
      windows: windowsByWave[w] ? windowsByWave[w].length : 0,
      windowAvg: +(windowsByWave[w] ? avg(windowsByWave[w]) : 0).toFixed(2)
    });
  });
  Object.keys(faceByWave).map(Number).sort(function (a, b) { return a - b; }).forEach(function (w) {
    result.faceByWave.push({ wave: w, face: +avg(faceByWave[w]).toFixed(1), samples: faceByWave[w].length });
  });
  return result;
}

var centerSum = summarize('只守中路', centerRuns);
var greedySum = summarize('抓两侧', greedyRuns);
var out = {
  generatedAt: new Date().toISOString(),
  seeds: N,
  center: centerSum,
  greedy: greedySum,
  config: {
    hpGrowth: 1.50, spawnBase: 1.85, spawnDecay: 0.87,
    speedBase: 28, speedPerWave: 1.3, propInterval: '6.2 → 4.2', propLife: 9
  }
};
console.log(JSON.stringify(out, null, 2));

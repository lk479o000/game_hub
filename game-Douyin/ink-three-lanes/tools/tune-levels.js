/**
 * 关卡难度标定器（二分版）：按目标胜率带，逐关求 hpMul / spawnMul 的难度系数。
 *
 * - 机器人口径与 tools/levels-report.js 完全一致（贪刀 + 章节档位修炼 + 奇遇优先级）；
 * - 每关在 [0.35, 2.8] 的难度系数区间内二分 4 次，每轮同种子集，降低噪声；
 * - 只缩放 hpMul / spawnMul（血量与出怪密度），不动道具刷新、波次时长与随机种子；
 * - 输出建议值 JSON，写回 levels.js 由调用方执行。
 *
 * 用法：node tools/tune-levels.js [每关种子数] [二分轮数]
 */
'use strict';

var path = require('path');
var Battle = require(path.join(__dirname, '../src/core/battle.js'));
var Levels = require(path.join(__dirname, '../src/core/levels.js'));
var Meta = require(path.join(__dirname, '../src/core/meta.js'));
var Layout = require(path.join(__dirname, '../src/core/shapes.js')).LAYOUT;

var DT = 1 / 60;
var CAP = 400;
var PRIORITY = ['liannu', 'mobao', 'huichun', 'pozhen', 'zhuomo', 'jifeng', 'jinzhong'];

var SEEDS = Number(process.argv[2] || 64);
var ITER = Number(process.argv[3] || 4);

function seedAt(id, i) {
  var x = (id * 977 + (i + 1) * 2654435761 + 12345) >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d);
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b);
  x ^= x >>> 16;
  return x >>> 0;
}

function nearest(b) {
  var best = null;
  for (var i = 0; i < b.monsters.length; i++) {
    var m = b.monsters[i];
    if (!best || m.y > best.y) best = m;
  }
  return best;
}

function greedy(b) {
  var m = nearest(b);
  var safe = !m || (Layout.defenseY - (m.y + m.r)) > 180;
  if (b.props.length && safe) b.setHeroTarget(b.hittableProps()[0].x);
  else b.setHeroTarget(Layout.centerX);
}

function choose(b) {
  if (!b.pendingPerk) return;
  var id = b.pendingPerk[0].id;
  for (var i = 0; i < PRIORITY.length; i++) {
    if (b.pendingPerk.some(function (p) { return p.id === PRIORITY[i]; })) { id = PRIORITY[i]; break; }
  }
  b.choosePerk(id);
}

function metaFor(chapter) {
  return Meta.bonus({ upgrades: { atk: chapter * 2, speed: chapter, crit: chapter } });
}

function measure(level, d, seeds) {
  var lv = Object.assign({}, level);
  lv.hpMul = level.hpMul * d;
  lv.spawnMul = level.spawnMul * d;
  var wins = 0;
  for (var i = 0; i < seeds; i++) {
    var b = new Battle({ seed: seedAt(level.id, i), level: lv, autoPerk: false, metaBonus: metaFor(level.chapter) });
    var t = 0;
    while (!b.isTerminal() && t < CAP) {
      choose(b);
      if (!b.pendingPerk) greedy(b);
      b.update(DT);
      t += DT;
    }
    if (b.phase === 'victory') wins++;
  }
  return wins / seeds;
}

var rows = [];
for (var id = 1; id <= Levels.count(); id++) {
  var level = Levels.get(id);
  var target = (level.target[0] + level.target[1]) / 2;
  var lo = 0.35;
  var hi = 2.8;
  var probes = [];
  for (var it = 0; it < ITER; it++) {
    var mid = Math.sqrt(lo * hi);
    var wr = measure(level, mid, SEEDS);
    probes.push([+mid.toFixed(3), +wr.toFixed(3)]);
    // 胜率高于目标 → 需要更难（提高系数）；低于目标 → 需要更简单
    if (wr > target) lo = mid;
    else hi = mid;
  }
  var d = Math.sqrt(lo * hi);
  var finalWr = measure(level, d, SEEDS);
  rows.push({
    id: id,
    chapter: level.chapter,
    name: level.name,
    target: +target.toFixed(3),
    d: +d.toFixed(3),
    hpMul: +(level.hpMul * d).toFixed(3),
    spawnMul: +(level.spawnMul * d).toFixed(3),
    speedMul: level.speedMul,
    winRate: +finalWr.toFixed(3),
    probes: probes
  });
  console.log('L' + String(id).padStart(2, '0') + ' ' + level.name +
    ' 目标 ' + (target * 100).toFixed(0) + '% → 实测 ' + (finalWr * 100).toFixed(0) + '%' +
    '  d=' + d.toFixed(2) +
    '  hp ' + level.hpMul.toFixed(2) + '→' + rows[rows.length - 1].hpMul +
    '  spawn ' + level.spawnMul.toFixed(2) + '→' + rows[rows.length - 1].spawnMul +
    '  probes ' + JSON.stringify(probes));
}
console.log('\n[TUNE_JSON]');
console.log(JSON.stringify(rows));

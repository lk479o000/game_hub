/**
 * 关卡难度曲线报告：30 关 × 多种子，贪刀机器人 + 章节档位修炼 + 奇遇优先级。
 * 输出每关胜率、平均波次、目标区间，用于检查「章首回落、章末抬升、第 6 章最难」。
 *
 * 种子取自 3 个基（5100/7300/9800）交错，降低单一种子集偏差；默认每关 160 局。
 * 用法：node tools/levels-report.js [每关种子数]
 */
'use strict';

var path = require('path');
var Battle = require(path.join(__dirname, '../src/core/battle.js'));
var Levels = require(path.join(__dirname, '../src/core/levels.js'));
var Meta = require(path.join(__dirname, '../src/core/meta.js'));
var Layout = require(path.join(__dirname, '../src/core/shapes.js')).LAYOUT;

var DT = 1 / 60;
var PRIORITY = ['liannu', 'mobao', 'huichun', 'pozhen', 'zhuomo', 'jifeng', 'jinzhong'];

/** 哈希散布种子：避免相邻种子在 mulberry32 下产生相关性（曾导致 ±10% 的胜率偏差） */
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
  var gap = m ? (Layout.defenseY - (m.y + m.r)) : 999;
  var safe = gap > 180;
  if (b.props.length && safe) {
    var target = b.hittableProps()[0];
    b.setHeroTarget(target.x);
    return;
  }
  // 侧道压进（双生魈）：贴线前先横移拦截，满操作机器人不能只守中路
  if (m && gap < 300 && Math.abs(m.x - Layout.centerX) > 45) {
    b.setHeroTarget(m.x);
    return;
  }
  b.setHeroTarget(Layout.centerX);
}

function choose(b) {
  if (!b.pendingPerk) return;
  var id = b.pendingPerk[0].id;
  for (var i = 0; i < PRIORITY.length; i++) {
    if (b.pendingPerk.some(function (p) { return p.id === PRIORITY[i]; })) {
      id = PRIORITY[i];
      break;
    }
  }
  b.choosePerk(id);
}

function metaFor(chapter, zero) {
  if (zero) return Meta.bonus({ upgrades: { atk: 0, speed: 0, crit: 0 } });
  return Meta.bonus({
    upgrades: { atk: chapter * 2, speed: chapter, crit: chapter }
  });
}

function run(level, seed, zero) {
  var b = new Battle({
    seed: seed, level: level, autoPerk: false,
    metaBonus: metaFor(level.chapter, zero)
  });
  var t = 0;
  while (!b.isTerminal() && t < 400) {
    choose(b);
    if (!b.pendingPerk) greedy(b);
    b.update(DT);
    t += DT;
  }
  return {
    victory: b.phase === 'victory',
    wave: b.wave,
    time: +b.time.toFixed(1),
    phase: b.phase
  };
}

var N = Number(process.argv[2] || 160);
var outFile = process.argv[3] || '';
var range = (process.argv[4] || '').split('-');
var from = Math.max(1, Number(range[0]) || 1);
var to = Math.min(Levels.count(), Number(range[1]) || Levels.count());
var zero = process.argv[5] === 'zero';
var rows = [];
for (var li = from; li <= to; li++) {
  var level = Levels.get(li);
  var wins = 0;
  var waves = 0;
  var time = 0;
  for (var s = 0; s < N; s++) {
    var r = run(level, seedAt(level.id, s), zero);
    if (r.victory) wins++;
    waves += r.wave;
    time += r.time;
  }
  rows.push({
    id: level.id,
    chapter: level.chapter,
    name: level.name,
    line: level.line,
    waves: level.waves,
    types: level.types.join('/'),
    boss: level.bossName || (level.waves >= 5 ? '魔将(w5)' : ''),
    target: level.target,
    band: level.band,
    winRate: +(wins / N).toFixed(3),
    avgReach: +(waves / N).toFixed(1),
    avgTime: +(time / N).toFixed(1)
  });
}

var payload = { seeds: N, generatedAt: new Date().toISOString(), rows: rows };
if (outFile) {
  require('fs').writeFileSync(outFile, JSON.stringify(payload, null, 2));
  var summary = rows.map(function (r) {
    return 'L' + r.id + ' ' + Math.round(r.winRate * 100) + '%';
  }).join(' · ');
  console.log('每关胜率（' + N + ' 局/关）：' + summary);
  console.log('已写入 ' + outFile);
} else {
  console.log(JSON.stringify(payload, null, 2));
}

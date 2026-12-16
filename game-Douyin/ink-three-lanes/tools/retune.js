/**
 * 难度收口器：只动 hpMul / spawnMul / bossMul，把指定关卡实测胜率收到目标带中点。
 *
 * 与 tools/levels-report.js 同机器人、同修炼口径；每关用 secant 迭代求倍率，
 * Boss 关优先调 bossMul（Boss 波血量），其余关调 hpMul。
 *
 * 用法：node tools/retune.js 11,13,15 [每关种子数]
 *       node tools/retune.js 11-15 240
 * 输出：[RETUNE_JSON] 行后的 JSON，交给 tools/apply-tune.js 写回 levels.js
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

function parseList(arg) {
  var out = [];
  String(arg || '').split(',').forEach(function (part) {
    var m = part.split('-');
    if (m.length === 2) {
      for (var i = Number(m[0]); i <= Number(m[1]); i++) out.push(i);
    } else if (part) out.push(Number(part));
  });
  return out.filter(function (n) { return n >= 1 && n <= Levels.count(); });
}

var IDS = parseList(process.argv[2]);
var SEEDS = Number(process.argv[3] || 240);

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
    if (b.pendingPerk.some(function (p) { return p.id === PRIORITY[i]; })) { id = PRIORITY[i]; break; }
  }
  b.choosePerk(id);
}

function measure(level, mul, knob) {
  var lv = Object.assign({}, level);
  lv[knob] = level[knob] * mul;
  var wins = 0;
  for (var i = 0; i < SEEDS; i++) {
    var b = new Battle({
      seed: seedAt(level.id, i), level: lv, autoPerk: false,
      metaBonus: Meta.bonus({ upgrades: { atk: level.chapter * 2, speed: level.chapter, crit: level.chapter } })
    });
    var t = 0;
    while (!b.isTerminal() && t < CAP) {
      choose(b);
      if (!b.pendingPerk) greedy(b);
      b.update(DT);
      t += DT;
    }
    if (b.phase === 'victory') wins++;
  }
  return wins / SEEDS;
}

var report = [];
IDS.forEach(function (id) {
  var level = Levels.get(id);
  var target = (level.target[0] + level.target[1]) / 2;
  // 实测：Boss 关胜率对 bossMul 不敏感（L65 bossMul 0.55→20.8%、2.6→20.4%），
  // 瓶颈是长波次小怪累积压力，因此统一收 hpMul；bossMul 只做强度标记，不参与收口。
  var knob = 'hpMul';
  var base = level[knob];
  var lo = 0.55;
  var hi = 1.75;
  var probes = [];
  // secant：ln(mul) 对胜率近似线性
  var m0 = 1;
  var w0 = measure(level, m0, knob);
  probes.push([1, +w0.toFixed(3)]);
  var m1 = w0 > target ? 1.12 : 0.90;
  m1 = Math.max(lo, Math.min(hi, m1));
  var w1 = measure(level, m1, knob);
  probes.push([+m1.toFixed(3), +w1.toFixed(3)]);
  var best = { m: Math.abs(w0 - target) < Math.abs(w1 - target) ? m0 : m1, w: Math.abs(w0 - target) < Math.abs(w1 - target) ? w0 : w1 };
  for (var it = 0; it < 2; it++) {
    var slope = (w1 - w0) / (Math.log(m1) - Math.log(m0));
    if (!isFinite(slope) || Math.abs(slope) < 1e-6) break;
    var m2 = Math.exp(Math.log(m1) + (target - w1) / slope);
    m2 = Math.max(lo, Math.min(hi, m2));
    if (Math.abs(Math.log(m2 / m1)) < 0.01) break;
    var w2 = measure(level, m2, knob);
    probes.push([+m2.toFixed(3), +w2.toFixed(3)]);
    if (Math.abs(w2 - target) < Math.abs(best.w - target)) best = { m: m2, w: w2 };
    if (Math.abs(w2 - target) <= 0.012) break;
    m0 = m1; w0 = w1; m1 = m2; w1 = w2;
  }
  var row = {
    id: id, chapter: level.chapter, name: level.name, knob: knob,
    target: +target.toFixed(3), band: level.band,
    before: { hpMul: level.hpMul, spawnMul: level.spawnMul, bossMul: level.bossMul },
    after: {
      hpMul: +(knob === 'hpMul' ? level.hpMul * best.m : level.hpMul).toFixed(3),
      spawnMul: level.spawnMul,
      bossMul: +(knob === 'bossMul' ? level.bossMul * best.m : level.bossMul).toFixed(3)
    },
    mul: +best.m.toFixed(3),
    winRate: +best.w.toFixed(3),
    probes: probes
  };
  report.push(row);
  console.log('L' + id + ' ' + level.name + ' [' + knob + ' ×' + best.m.toFixed(2) + '] 目标 ' +
    Math.round(target * 100) + '% → ' + Math.round(best.w * 100) + '%  ' +
    knob + ' ' + base.toFixed(2) + '→' + row.after[knob].toFixed(2) +
    '  probes ' + JSON.stringify(probes));
});
console.log('\n[RETUNE_JSON]');
console.log(JSON.stringify(report));

/**
 * 生成派生障碍数据 data/ink-obstacles.js（荆棘丛）。
 *
 * 参照包依据（见 docs/参照解包-障碍.md）：
 * - 明文 bundle 里没有「荆棘/毒/陷阱/obstacle/thorn」任何字符串，字库里也没有这两个词，
 *   说明参照**没有**叫「荆棘」的独立障碍类型；
 * - 但有一类「贴地持续伤害 + 命中若干次后被踩掉」的地形物件：`firepit`（火坑），
 *   代码里 `radius = 40`（世界格 25 → 1.6 格）、接触时 `i.gfr(5)`（扣 5 点墨量）、
 *   `this.ivb >= this.ybi` 后 `Tween.to({alpha:0,removed:!0})`（被踩若干次后消失），
 *   并且只跳过同势力（`i.ckn == this.ckn`），对敌我以外的所有兵一视同仁；
 * - 另有 `scene/landmine/*` + `landmine/range.png`（半径 15 的一次性地雷）。
 *
 * 所以本作的「荆棘」= 参照 firepit 的地形伤害语义 + 原创的荆棘造型，
 * 位置是**派生数据**：参照表里没有障碍坐标，按每张图的城池连线（路网）生成。
 *
 * 用法：node tools/build-obstacles.js
 * 产物：data/ink-obstacles.js（勿手改）
 */
'use strict';

var fs = require('fs');
var path = require('path');

var ROOT = path.join(__dirname, '..');
var DATA = require(path.join(ROOT, 'data', 'ink-data.js'));

var BOARD_W = 950;
var BOARD_H = 1825;

function hashOf(v) {
  var s = String(v), h = 2166136261;
  for (var i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = (h * 16777619) >>> 0;
  }
  return h >>> 0;
}
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

function dist(a, b) { return Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y)); }

/** 一对城池之间放一丛荆棘：沿连线 0.5 处，垂直方向按 hash 抖动。 */
function between(a, b, gap, seed) {
  var t = 0.38 + (hashOf(seed) % 25) / 100;          // 0.38 ~ 0.62
  var mx = a.x + (b.x - a.x) * t;
  var my = a.y + (b.y - a.y) * t;
  var dx = b.x - a.x, dy = b.y - a.y;
  var len = Math.sqrt(dx * dx + dy * dy) || 1;
  var side = (hashOf(seed + 's') % 2) ? 1 : -1;
  var off = gap * (0.08 + (hashOf(seed + 'o') % 14) / 100);  // 垂直于路网小幅偏移
  return {
    x: Math.round((mx + (-dy / len) * off * side) * 10) / 10,
    y: Math.round((my + (dx / len) * off * side) * 10) / 10,
    r: Math.round(clamp(gap * 0.2, 10, 26) * 10) / 10
  };
}

/** 一张图的荆棘丛：每条「城—最近邻」连线上按概率生成，避开城池体积。 */
function buildMap(map) {
  var cities = map.cities || [];
  if (cities.length < 2) return [];
  var out = [];
  var gapMin = Infinity;
  for (var i = 0; i < cities.length; i++) {
    var best = Infinity;
    for (var j = 0; j < cities.length; j++) {
      if (i === j) continue;
      var d = dist(cities[i], cities[j]);
      if (d < best) best = d;
      if (d < gapMin) gapMin = d;
    }
    cities[i]._near = best;
  }
  if (!isFinite(gapMin)) gapMin = 60;
  for (var c = 0; c < cities.length; c++) {
    var a = cities[c];
    // 最近邻
    var nb = null, nd = Infinity;
    for (var k = 0; k < cities.length; k++) {
      if (k === c) continue;
      var dd = dist(a, cities[k]);
      if (dd < nd) { nd = dd; nb = cities[k]; }
    }
    if (!nb) continue;
    // 不是每条路都有荆棘：约 55% 的路放一丛，密图多一点
    var h = hashOf(map.id + ':' + a.id);
    if (h % 100 >= (cities.length > 18 ? 62 : 48)) continue;
    var pos = between(a, nb, gapMin, map.id + ':' + a.id + ':p');
    // 不能压在城上（城半径 25 + 荆棘半径）
    var ok = true;
    for (var m = 0; m < cities.length; m++) {
      if (dist(pos, cities[m]) < 25 + pos.r + 6) { ok = false; break; }
    }
    if (!ok) continue;
    for (var o = 0; o < out.length; o++) {
      if (dist(pos, out[o]) < pos.r + out[o].r + 8) { ok = false; break; }
    }
    if (!ok) continue;
    pos.id = 'h' + a.id;
    pos.type = 'thorn';
    pos.charges = 18;
    pos.dmg = 1.9;
    out.push(pos);
  }
  return out;
}

var maps = (DATA && DATA.maps && DATA.maps.maps) || [];
var result = {};
var total = 0;
for (var i = 0; i < maps.length; i++) {
  var m = maps[i];
  var list = buildMap(m);
  if (!list.length) continue;
  var id = 'm' + m.id;
  result[id] = list;
  total += list.length;
}

var payload = {
  /** 派生数据标记：参照包里没有障碍坐标，这里按路网生成。 */
  derived: true,
  source: 'tools/build-obstacles.js',
  note: '参照 firepit：半径 40 世界单位、接触扣 5 点墨量、命中 24 次后被踩掉；坐标为本作按城连线派生',
  radiusRefWorld: 40,
  damageRef: 5,
  maps: result
};

var out = '/* 由 tools/build-obstacles.js 生成，勿手改。派生数据：参照包无障碍坐标。 */\n' +
  '(function (root, factory) {\n' +
  "  if (typeof module === 'object' && module.exports) module.exports = factory();\n" +
  '  else {\n' +
  '    root.InkSiege = root.InkSiege || {};\n' +
  '    root.InkSiege.OBSTACLES = factory();\n' +
  '  }\n' +
  "}(typeof globalThis !== 'undefined' ? globalThis : this, function () {\n" +
  "  'use strict';\n" +
  '  return ' + JSON.stringify(payload) + ';\n' +
  '}));\n';

fs.writeFileSync(path.join(ROOT, 'data', 'ink-obstacles.js'), out);
console.log('地图 ' + Object.keys(result).length + ' 张，荆棘丛 ' + total + ' 处 → data/ink-obstacles.js');

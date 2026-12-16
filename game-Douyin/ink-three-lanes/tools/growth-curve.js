/**
 * 成长曲线：每章「应有投入」与可达性。
 *
 * 标定口径（levels-report.js 的 metaFor）取「按章节正常成长」保底线：
 *   攻击 atk = 2×章、轻身 speed = 1×章、锐目 crit = 1×章（不得超过 meta.js 的等级上限）。
 * 本工具用真实经济口径核算这条保底线要花多少铜钱，以及该章通关能拿到多少，
 * 用来证明「标定基准是可达的，且不是氪金线」。
 *
 * 收入口径：5 关通关（reward×2）+ 章节 Boss 首通 + 1 天每日；钻石按 25 铜钱/颗
 * 折算，只计 80%（留 20% 作复活预算）；碎片每 30 片抵一次复活，不计入修炼。
 *
 * 用法：node tools/growth-curve.js [输出 md] [输出 svg]
 */
'use strict';

var fs = require('fs');
var path = require('path');
var Levels = require(path.join(__dirname, '../src/core/levels.js'));
var Config = require(path.join(__dirname, '../src/core/config.js'));
var Meta = require(path.join(__dirname, '../src/core/meta.js'));

var outMd = process.argv[2] || path.join(__dirname, '../docs/成长曲线.md');
var outSvg = process.argv[3] || path.join(__dirname, '../screenshots/growth-curve.svg');
var E = Config.ECONOMY;
var MAX = { atk: Meta.BY_ID.atk.max, speed: Meta.BY_ID.speed.max, crit: Meta.BY_ID.crit.max };
var GEM_KEEP = 0.8;

/** 保底线：第 ch 章应有的修炼等级 */
function floorOf(ch) {
  return {
    atk: Math.min(MAX.atk, ch * 2),
    speed: Math.min(MAX.speed, ch),
    crit: Math.min(MAX.crit, ch)
  };
}

/** 从 0 级练到 target 的铜钱成本 */
function costTo(target) {
  var sum = 0;
  ['atk', 'speed', 'crit'].forEach(function (id) {
    for (var n = 0; n < target[id]; n++) sum += Meta.costOf(id, n);
  });
  return sum;
}

var rows = [];
var accCoins = 0;
var accGems = 0;
var accShards = 0;
var prevCost = 0;
for (var ch = 1; ch <= 20; ch++) {
  var list = Levels.list().filter(function (lv) { return lv.chapter === ch; });
  var clear = list.reduce(function (s, lv) { return s + Math.floor(lv.reward * 2); }, 0);
  var boss = 120 + ch * 40;
  var daily = E.dailyCoins;
  var gems = list.length * E.winGems + E.bossFirstGems;
  var shards = list.length * 3 + 5 + E.dailyShards;
  var gemCoins = Math.floor(gems * GEM_KEEP * E.gemToCoins);
  var income = clear + boss + daily + gemCoins;

  accCoins += income;
  accGems += gems;
  accShards += shards;

  var floor = floorOf(ch);
  var need = costTo(floor);
  var delta = accCoins - need;
  rows.push({
    ch: ch, income: income, clear: clear, boss: boss, daily: daily, gemCoins: gemCoins,
    gems: gems, shards: shards,
    atk: floor.atk, speed: floor.speed, crit: floor.crit,
    need: need, needStep: need - prevCost, accCoins: accCoins, delta: delta,
    ratio: +(accCoins / need).toFixed(2)
  });
  prevCost = need;
}

// ---- Markdown ----
var md = [];
md.push('# 《墨守三路》成长曲线（按章节正常成长）');
md.push('');
md.push('标定口径：**每章保底修炼线** = 攻击 `2×章`、轻身 `×章`、锐目 `×章`，不超过等级上限（攻 40 / 身 20 / 目 20）。');
md.push('该线就是 `tools/levels-report.js` 的 `metaFor()`，100 关目标带全部以它为准；低于它的玩家视为尚未完成本章养成。');
md.push('');
md.push('收入按真实经济核算：5 关通关（`reward×2`）+ 章节 Boss 首通（`120+40×章` 铜钱、3 钻）+ 1 天每日（60 铜钱 / 2 钻 / 3 碎片）；');
md.push('钻石按 25 铜钱/颗折算、只计 80%（留 20% 作复活），碎片每 30 片抵一次复活，不计入修炼。');
md.push('');
md.push('| 章 | 通关铜钱 | Boss 首通 | 每日 | 钻折铜 | 保底等级(攻/身/目) | 累计保底成本 | 本章新增成本 | 累计可得铜钱 | 结余 | 覆盖倍数 |');
md.push('|---:|---:|---:|---:|---:|---|---:|---:|---:|---:|---:|');
rows.forEach(function (r) {
  md.push('| ' + r.ch + ' | ' + r.clear + ' | ' + r.boss + ' | ' + r.daily + ' | ' + r.gemCoins +
    ' | ' + r.atk + ' / ' + r.speed + ' / ' + r.crit + ' | ' + r.need + ' | ' + r.needStep +
    ' | ' + r.accCoins + ' | ' + r.delta + ' | ×' + r.ratio + ' |');
});
md.push('');
md.push('结论：');
md.push('');
md.push('- 保底线在每一章都**买得起**，累计可得铜钱是累计成本的 ' +
  Math.min.apply(null, rows.map(function (r) { return r.ratio; })).toFixed(2) + '–' +
  Math.max.apply(null, rows.map(function (r) { return r.ratio; })).toFixed(2) + ' 倍，标定基准不是氪金线。');
md.push('- 多出来的铜钱留给复活、皮肤与无尽模式，不计入标定，避免把「肝度红利」算成难度基准。');
md.push('- 保底线的等级上限（攻 40 / 身 20 / 目 20）正好在第 20 章触顶：前 19 章随章节线性成长，终章恰好满级，不需要额外氪金。');
md.push('');
md.push('![成长曲线](../screenshots/growth-curve.svg)');
md.push('');
fs.writeFileSync(outMd, md.join('\n'));

// ---- SVG：累计可得铜钱 vs 累计保底成本 ----
var W = 900;
var H = 460;
var padL = 78;
var padR = 40;
var padT = 56;
var padB = 58;
var pw = W - padL - padR;
var ph = H - padT - padB;
var maxV = Math.max(rows[rows.length - 1].accCoins, rows[rows.length - 1].need);
function xOf(ch) { return padL + (ch - 1) / 19 * pw; }
function yOf(v) { return padT + (1 - v / maxV) * ph; }
var svg = [];
svg.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">');
svg.push('<rect width="' + W + '" height="' + H + '" fill="#f7f1e3"/>');
svg.push('<text x="' + padL + '" y="30" font-family="serif" font-size="18" fill="#2b2722">墨守三路 · 按章节正常成长（保底线）与铜钱可达性</text>');
[0, 0.25, 0.5, 0.75, 1].forEach(function (f) {
  var v = maxV * f;
  svg.push('<line x1="' + padL + '" y1="' + yOf(v).toFixed(1) + '" x2="' + (W - padR) + '" y2="' + yOf(v).toFixed(1) + '" stroke="#2b2722" opacity="0.12"/>');
  svg.push('<text x="' + (padL - 10) + '" y="' + (yOf(v) + 4).toFixed(1) + '" text-anchor="end" font-family="serif" font-size="10" fill="#6b6257">' + Math.round(v) + '</text>');
});
var pIncome = rows.map(function (r) { return xOf(r.ch).toFixed(1) + ',' + yOf(r.accCoins).toFixed(1); }).join(' ');
var pNeed = rows.map(function (r) { return xOf(r.ch).toFixed(1) + ',' + yOf(r.need).toFixed(1); }).join(' ');
svg.push('<polyline points="' + pIncome + '" fill="none" stroke="#2f5f8f" stroke-width="2.4"/>');
svg.push('<polyline points="' + pNeed + '" fill="none" stroke="#a5522c" stroke-width="2.4" stroke-dasharray="6 4"/>');
rows.forEach(function (r) {
  svg.push('<circle cx="' + xOf(r.ch).toFixed(1) + '" cy="' + yOf(r.accCoins).toFixed(1) + '" r="3" fill="#2f5f8f"/>');
  if (r.ch % 2 === 1) {
    svg.push('<text x="' + xOf(r.ch).toFixed(1) + '" y="' + (H - 36) + '" text-anchor="middle" font-family="serif" font-size="10" fill="#6b6257">第' + r.ch + '章</text>');
  }
});
svg.push('<text x="' + (padL + 10) + '" y="' + (padT + 16) + '" font-family="serif" font-size="11" fill="#2f5f8f">— 累计可得铜钱</text>');
svg.push('<text x="' + (padL + 10) + '" y="' + (padT + 34) + '" font-family="serif" font-size="11" fill="#a5522c">-- 累计保底修炼成本（攻 2×章 / 身 ×章 / 目 ×章）</text>');
svg.push('<text x="' + padL + '" y="' + (H - 14) + '" font-family="serif" font-size="10" fill="#6b6257">钻石按 25 铜钱/颗折算 80%，碎片不计入修炼 · tools/growth-curve.js</text>');
svg.push('</svg>');
fs.writeFileSync(outSvg, svg.join('\n'));
console.log('已生成 ' + outMd + ' 与 ' + outSvg);
rows.forEach(function (r) {
  console.log('ch' + String(r.ch).padStart(2) + ' 保底 ' + r.atk + '/' + r.speed + '/' + r.crit +
    ' 成本 ' + r.need + ' 累计收入 ' + r.accCoins + ' 结余 ' + r.delta + ' ×' + r.ratio);
});

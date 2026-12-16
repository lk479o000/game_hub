/**
 * 关卡数 vs 胜率曲线图（SVG，无第三方依赖）。
 *
 * 输入：tools/levels-report.js 产出的 JSON（每关 1 条）。
 * 输出：screenshots/30-level-curve.svg —— 章节目标带底色、实测折线、
 *       瓶颈关（每 5 关 Boss）用菱形标出，并标注首关回落与章末抬升。
 *
 * 用法：node tools/difficulty-chart.js [数据 json] [输出 svg]
 */
'use strict';

var fs = require('fs');
var path = require('path');
var Levels = require(path.join(__dirname, '../src/core/levels.js'));

var inFile = process.argv[2] || path.join(__dirname, '../docs/difficulty-data.json');
var outFile = process.argv[3] || path.join(__dirname, '../screenshots/30-level-curve.svg');
var data = JSON.parse(fs.readFileSync(inFile, 'utf8'));
var rows = data.rows || data;

var W = 960;
var H = 520;
var padL = 62;
var padR = 176;
var padT = 56;
var padB = 64;
var plotW = W - padL - padR;
var plotH = H - padT - padB;

function xOf(id) { return padL + (id - 0.5) / rows.length * plotW; }
function yOf(v) { return padT + (1 - v) * plotH; }

var svg = [];
svg.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">');
svg.push('<rect width="' + W + '" height="' + H + '" fill="#f7f1e3"/>');
svg.push('<text x="' + padL + '" y="30" font-family="serif" font-size="20" fill="#2b2722">墨守三路 · 关卡数 vs 胜率（机器人满操作口径）</text>');
svg.push('<text x="' + padL + '" y="48" font-family="serif" font-size="11" fill="#6b6257">菱形 = 每 5 关瓶颈关（章节 Boss）· 底色 = 章节目标带 · 折线 = 实测胜率</text>');

// 章节目标带
var colors = ['#7f9c74', '#5f7f8f', '#a8553c', '#6b5f8a', '#7a8fa8', '#4a4a52'];
var chapters = Levels.CHAPTERS;
chapters.forEach(function (ch, i) {
  var x0 = padL + i * 5 / rows.length * plotW;
  var x1 = padL + (i + 1) * 5 / rows.length * plotW;
  svg.push('<rect x="' + x0.toFixed(1) + '" y="' + yOf(ch.band[1]).toFixed(1) + '" width="' + (x1 - x0).toFixed(1) +
    '" height="' + (yOf(ch.band[0]) - yOf(ch.band[1])).toFixed(1) + '" fill="' + colors[i] + '" opacity="0.16"/>');
  svg.push('<text x="' + ((x0 + x1) / 2).toFixed(1) + '" y="' + (H - 34) + '" text-anchor="middle" font-family="serif" font-size="11" fill="' +
    colors[i] + '">第' + ch.id + '章 ' + ch.short + '</text>');
});

// 网格与坐标
[0, 0.25, 0.5, 0.75, 1].forEach(function (v) {
  svg.push('<line x1="' + padL + '" y1="' + yOf(v) + '" x2="' + (W - padR) + '" y2="' + yOf(v) + '" stroke="#2b2722" opacity="0.12"/>');
  svg.push('<text x="' + (padL - 10) + '" y="' + (yOf(v) + 4) + '" text-anchor="end" font-family="serif" font-size="11" fill="#6b6257">' +
    Math.round(v * 100) + '%</text>');
});
rows.forEach(function (r) {
  svg.push('<line x1="' + xOf(r.id).toFixed(1) + '" y1="' + padT + '" x2="' + xOf(r.id).toFixed(1) +
    '" y2="' + (padT + plotH) + '" stroke="#2b2722" opacity="0.06"/>');
});

// 实测折线
var pts = rows.map(function (r) { return xOf(r.id).toFixed(1) + ',' + yOf(r.winRate).toFixed(1); }).join(' ');
svg.push('<polyline points="' + pts + '" fill="none" stroke="#2b2722" stroke-width="2.2"/>');

rows.forEach(function (r) {
  var boss = r.id % 5 === 0;
  var cx = xOf(r.id);
  var cy = yOf(r.winRate);
  if (boss) {
    svg.push('<path d="M' + cx + ' ' + (cy - 8) + ' L' + (cx + 8) + ' ' + cy + ' L' + cx + ' ' + (cy + 8) + ' L' + (cx - 8) + ' ' + cy + ' Z" fill="#b5892a" stroke="#2b2722" stroke-width="1"/>');
  } else {
    svg.push('<circle cx="' + cx + '" cy="' + cy + '" r="3.2" fill="#2b2722"/>');
  }
  if (r.id % 5 === 0 || r.id === 1) {
    svg.push('<text x="' + cx + '" y="' + (cy - 13) + '" text-anchor="middle" font-family="serif" font-size="10" fill="#2b2722">' +
      Math.round(r.winRate * 100) + '%</text>');
  }
});

// 右侧图例 / 关键节点
var legendX = W - padR + 18;
var best = rows.reduce(function (a, b) { return b.winRate > a.winRate ? b : a; }, rows[0]);
var worst = rows.reduce(function (a, b) { return b.winRate < a.winRate ? b : a; }, rows[0]);
svg.push('<text x="' + legendX + '" y="' + (padT + 14) + '" font-family="serif" font-size="12" fill="#2b2722">瓶颈关节奏</text>');
rows.filter(function (r) { return r.id % 5 === 0; }).forEach(function (r, i) {
  svg.push('<text x="' + legendX + '" y="' + (padT + 34 + i * 16) + '" font-family="serif" font-size="10" fill="#6b6257">' +
    'L' + r.id + ' ' + (r.name || '') + ' · ' + (r.winRate * 100).toFixed(0) + '%</text>');
});
svg.push('<text x="' + legendX + '" y="' + (padT + 34 + 6 * 16 + 14) + '" font-family="serif" font-size="10" fill="#6b6257">最高 L' + best.id + ' ' + (best.winRate * 100).toFixed(1) + '%</text>');
svg.push('<text x="' + legendX + '" y="' + (padT + 34 + 6 * 16 + 30) + '" font-family="serif" font-size="10" fill="#6b6257">最低 L' + worst.id + ' ' + (worst.winRate * 100).toFixed(1) + '%</text>');
svg.push('<text x="' + padL + '" y="' + (H - 12) + '" font-family="serif" font-size="10" fill="#6b6257">' +
  '数据：每关 ' + (data.seeds || rows[0].n || '?') + ' 局，60Hz 固定步长，种子哈希散布 · 生成脚本 tools/difficulty-chart.js</text>');
svg.push('</svg>');

fs.writeFileSync(outFile, svg.join('\n'));
console.log('已生成 ' + outFile + '（' + rows.length + ' 关）');

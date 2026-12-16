/**
 * 关卡数 vs 胜率曲线图（SVG，无第三方依赖）。
 *
 * 输入：tools/levels-report.js 产出的 JSON（正常成长口径；可再传一份 zero 口径）。
 * 输出：screenshots/100-level-curve.svg —— 章节目标带底色、实测折线（可两条）、
 *       瓶颈关（每 5 关 Boss）用菱形标出。
 *
 * 用法：node tools/difficulty-chart.js [正常成长 json] [输出 svg] [裸装 json]
 */
'use strict';

var fs = require('fs');
var path = require('path');
var Levels = require(path.join(__dirname, '../src/core/levels.js'));

var inFile = process.argv[2] || path.join(__dirname, '../docs/difficulty-data.json');
var outFile = process.argv[3] || path.join(__dirname, '../screenshots/100-level-curve.svg');
var zeroFile = process.argv[4];
var data = JSON.parse(fs.readFileSync(inFile, 'utf8'));
var rows = data.rows || data;
var zdata = zeroFile ? JSON.parse(fs.readFileSync(zeroFile, 'utf8')) : null;
var zrows = zdata ? (zdata.rows || zdata) : null;

var W = 1180;
var H = 560;
var padL = 62;
var padR = 250;
var padT = 56;
var padB = 64;
var plotW = W - padL - padR;
var plotH = H - padT - padB;

function xOf(id) { return padL + (id - 0.5) / rows.length * plotW; }
function yOf(v) { return padT + (1 - v) * plotH; }

var svg = [];
svg.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">');
svg.push('<rect width="' + W + '" height="' + H + '" fill="#f7f1e3"/>');
svg.push('<text x="' + padL + '" y="30" font-family="serif" font-size="20" fill="#2b2722">墨守三路 · 100 关胜率曲线（机器人满操作口径）</text>');
svg.push('<text x="' + padL + '" y="48" font-family="serif" font-size="11" fill="#6b6257">菱形 = 20 个瓶颈关（章节 Boss）· 底色 = 章节目标带 · 深线 = 正常成长 · 蓝线 = 裸装</text>');

var colors = ['#7f9c74', '#5f7f8f', '#a8553c', '#6b5f8a', '#7a8fa8', '#4a4a52',
  '#6b8f7f', '#b08968', '#8a6b8f', '#5f8a8f', '#8f7f5f', '#7f5f5f',
  '#5c6b72', '#8a6b5a', '#6a7f5c', '#7a5f8a', '#8a7a4a', '#6b6257', '#5a4a52', '#3f3f46'];
var chapters = Levels.CHAPTERS;
chapters.forEach(function (ch, i) {
  var x0 = padL + (ch.id - 1) * 5 / rows.length * plotW;
  var x1 = padL + ch.id * 5 / rows.length * plotW;
  svg.push('<rect x="' + x0.toFixed(1) + '" y="' + yOf(ch.band[1]).toFixed(1) + '" width="' + (x1 - x0).toFixed(1) +
    '" height="' + (yOf(ch.band[0]) - yOf(ch.band[1])).toFixed(1) + '" fill="' + colors[i] + '" opacity="0.16"/>');
  svg.push('<text x="' + ((x0 + x1) / 2).toFixed(1) + '" y="' + (H - 40) + '" text-anchor="middle" font-family="serif" font-size="10" fill="' +
    colors[i] + '">' + ch.id + '·' + ch.short + '</text>');
});

[0, 0.25, 0.5, 0.75, 1].forEach(function (v) {
  svg.push('<line x1="' + padL + '" y1="' + yOf(v) + '" x2="' + (W - padR) + '" y2="' + yOf(v) + '" stroke="#2b2722" opacity="0.12"/>');
  svg.push('<text x="' + (padL - 10) + '" y="' + (yOf(v) + 4) + '" text-anchor="end" font-family="serif" font-size="11" fill="#6b6257">' +
    Math.round(v * 100) + '%</text>');
});

// 裸装折线（先画，压在下面）
if (zrows) {
  var zp = zrows.map(function (r) { return xOf(r.id).toFixed(1) + ',' + yOf(r.winRate).toFixed(1); }).join(' ');
  svg.push('<polyline points="' + zp + '" fill="none" stroke="#2f5f8f" stroke-width="2" opacity="0.85"/>');
}

var pts = rows.map(function (r) { return xOf(r.id).toFixed(1) + ',' + yOf(r.winRate).toFixed(1); }).join(' ');
svg.push('<polyline points="' + pts + '" fill="none" stroke="#2b2722" stroke-width="2.2"/>');

rows.forEach(function (r) {
  var boss = r.id % 5 === 0;
  var cx = xOf(r.id);
  var cy = yOf(r.winRate);
  if (boss) {
    svg.push('<path d="M' + cx + ' ' + (cy - 7) + ' L' + (cx + 7) + ' ' + cy + ' L' + cx + ' ' + (cy + 7) + ' L' + (cx - 7) + ' ' + cy + ' Z" fill="#b5892a" stroke="#2b2722" stroke-width="1"/>');
    svg.push('<text x="' + cx + '" y="' + (cy - 11) + '" text-anchor="middle" font-family="serif" font-size="9" fill="#2b2722">' +
      Math.round(r.winRate * 100) + '</text>');
  } else {
    svg.push('<circle cx="' + cx + '" cy="' + cy + '" r="2.4" fill="#2b2722"/>');
  }
});

var legendX = W - padR + 16;
svg.push('<text x="' + legendX + '" y="' + (padT + 12) + '" font-family="serif" font-size="12" fill="#2b2722">20 个瓶颈关（Boss）</text>');
rows.filter(function (r) { return r.id % 5 === 0; }).forEach(function (r, i) {
  var col = i < 10 ? 0 : 1;
  var row = i % 10;
  svg.push('<text x="' + (legendX + col * 96) + '" y="' + (padT + 30 + row * 15) + '" font-family="serif" font-size="9" fill="#6b6257">' +
    'L' + r.id + ' ' + (r.name || '').slice(0, 6) + ' ' + (r.winRate * 100).toFixed(0) + '%</text>');
});
var best = rows.reduce(function (a, b) { return b.winRate > a.winRate ? b : a; }, rows[0]);
var worst = rows.reduce(function (a, b) { return b.winRate < a.winRate ? b : a; }, rows[0]);
svg.push('<text x="' + legendX + '" y="' + (padT + 200) + '" font-family="serif" font-size="10" fill="#2b2722">最高 L' + best.id + ' ' + (best.winRate * 100).toFixed(1) + '%</text>');
svg.push('<text x="' + legendX + '" y="' + (padT + 216) + '" font-family="serif" font-size="10" fill="#2b2722">最低 L' + worst.id + ' ' + (worst.winRate * 100).toFixed(1) + '%</text>');
if (zrows) {
  var zmin = zrows.reduce(function (a, b) { return b.winRate < a.winRate ? b : a; }, zrows[0]);
  svg.push('<text x="' + legendX + '" y="' + (padT + 238) + '" font-family="serif" font-size="10" fill="#2f5f8f">裸装最低 L' + zmin.id + ' ' + (zmin.winRate * 100).toFixed(1) + '%</text>');
}
svg.push('<text x="' + padL + '" y="' + (H - 14) + '" font-family="serif" font-size="10" fill="#6b6257">' +
  '数据：正常成长每关 ' + (data.seeds || rows[0].n || '?') + ' 局' + (zrows ? '，裸装每关 ' + (zdata.seeds || zrows[0].n || '?') + ' 局' : '') +
  '，60Hz 固定步长，种子哈希散布 · tools/difficulty-chart.js</text>');
svg.push('</svg>');

fs.writeFileSync(outFile, svg.join('\n'));
console.log('已生成 ' + outFile + '（' + rows.length + ' 关' + (zrows ? '，含裸装曲线' : '') + '）');

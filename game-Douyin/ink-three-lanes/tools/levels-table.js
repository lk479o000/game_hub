/**
 * 生成 docs/100关总表.md：章 / 关名 / 波数 / 出怪构成 / Boss / 目标带 / 实测。
 *
 * 用法：node tools/levels-table.js [实测 json] [输出 md]
 */
'use strict';

var fs = require('fs');
var path = require('path');
var Levels = require(path.join(__dirname, '../src/core/levels.js'));
var Config = require(path.join(__dirname, '../src/core/config.js'));

var inFile = process.argv[2] || '';
var outFile = process.argv[3] || path.join(__dirname, '../docs/100关总表.md');
var measured = {};
if (inFile && fs.existsSync(inFile)) {
  var data = JSON.parse(fs.readFileSync(inFile, 'utf8'));
  (data.rows || data).forEach(function (r) { measured[r.id] = r.winRate; });
}

var NAME = {};
Config.MONSTER_TYPES.forEach(function (t) { NAME[t.id] = t.name; });

function pctOf(v) { return Math.round(v * 100) + '%'; }

function verdictOf(lv, real) {
  if (real === undefined) return '—';
  if (real < lv.band[0]) return '偏难';
  if (real > lv.band[1]) return '偏易';
  if (real >= lv.target[0] && real <= lv.target[1]) return '带内';
  return '带内·目标外';
}

function diffOf(lv, real) {
  if (real === undefined) return '—';
  var mid = (lv.target[0] + lv.target[1]) / 2;
  var d = (real - mid) * 100;
  return (d >= 0 ? '+' : '') + d.toFixed(1);
}

var out = [];
out.push('# 《墨守三路》100 关总表');
out.push('');
out.push('数据源：`src/core/levels.js`（唯一事实来源）。每关末波必有 Boss，章节 Boss 落在第 5 的倍数关。');
out.push('目标带为机器人满操作（正常成长）口径；实测列为该关 240 局的模拟胜率，差值为实测减目标带中点。');
out.push('判定：低于章带下沿为「偏难」，高于上沿为「偏易」，落在章带内但偏离目标带为「带内·目标外」。');
out.push('');
out.push('| 关 | 章 | 关名 | 波数 | 出怪构成 | Boss | 目标带 | 实测 | 差值 | 判定 |');
out.push('|---:|---:|---|---:|---|---|---|---:|---:|---|');
Levels.list().forEach(function (lv) {
  var pool = lv.types.map(function (t) { return NAME[t] || t; }).join(' / ');
  var boss = lv.bossName || '魔将（常规）';
  var pct = Math.round(lv.target[0] * 100) + '–' + Math.round(lv.target[1] * 100) + '%';
  var real = measured[lv.id];
  out.push('| ' + lv.id + ' | ' + lv.chapter + ' · ' + lv.chapterShort + ' | ' + lv.name + ' | ' + lv.waves + ' | ' + pool + ' | ' + boss + ' | ' + pct +
    ' | ' + (real === undefined ? '—' : pctOf(real)) + ' | ' + diffOf(lv, real) + ' | ' + verdictOf(lv, real) + ' |');
});
out.push('');
out.push('## 20 个瓶颈关（章节 Boss）');
out.push('');
out.push('| 关 | Boss | 倍率 | 目标带 | 实测 | 判定 |');
out.push('|---:|---|---:|---|---:|---|');
Levels.list().filter(function (lv) { return lv.bossName; }).forEach(function (lv) {
  var real = measured[lv.id];
  out.push('| ' + lv.id + ' | ' + lv.bossName + ' | ×' + lv.bossMul.toFixed(2) + ' | ' +
    Math.round(lv.target[0] * 100) + '–' + Math.round(lv.target[1] * 100) + '% | ' +
    (real === undefined ? '—' : pctOf(real)) + ' | ' + verdictOf(lv, real) + ' |');
});
out.push('');
out.push('## 每章三列对照（首关 / 中关 / Boss 关）');
out.push('');
out.push('Boss 关是章节收尾，胜率应为本章**最高**（最容易过）；240 局下标准误约 3pp，与章内最高小关相差 ≤2.5pp（240 局标准误内）记为并列。');
out.push('');
out.push('| 章 | 首关 | 中关 | Boss 关 | Boss 为章内最高 |');
out.push('|---:|---|---|---|---|');
Levels.CHAPTERS.forEach(function (ch) {
  var list = Levels.list().filter(function (lv) { return lv.chapter === ch.id; });
  if (list.length < 5) return;
  var first = list[0];
  var mid = list[2];
  var boss = list[4];
  var vals = list.map(function (lv) { return measured[lv.id]; });
  var known = vals.filter(function (v) { return v !== undefined; });
  var ok = '—';
  if (known.length === list.length) {
    var max = Math.max.apply(null, vals);
    var top = list[vals.indexOf(max)];
    ok = max - vals[4] <= 0.025 ? (top.id === boss.id ? '是' : '是（与 L' + top.id + ' 并列）')
      : '否（最高 L' + top.id + ' ' + pctOf(max) + '）';
  }
  function cell(lv) {
    var r = measured[lv.id];
    return 'L' + lv.id + ' ' + lv.name + ' ' + (r === undefined ? '—' : pctOf(r));
  }
  out.push('| ' + ch.id + ' · ' + ch.short + ' | ' + cell(first) + ' | ' + cell(mid) + ' | ' + cell(boss) + ' | ' + ok + ' |');
});
out.push('');
fs.writeFileSync(outFile, out.join('\n'));
console.log('已生成 ' + outFile + '（' + Levels.count() + ' 关）');

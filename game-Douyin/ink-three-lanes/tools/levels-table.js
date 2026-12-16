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

var out = [];
out.push('# 《墨守三路》100 关总表');
out.push('');
out.push('数据源：`src/core/levels.js`（唯一事实来源）。每关末波必有 Boss，章节 Boss 落在第 5 的倍数关。');
out.push('目标带为机器人满操作（正常成长）口径；实测列为该关 60 局以上的模拟胜率。');
out.push('');
out.push('| 关 | 章 | 关名 | 波数 | 出怪构成 | Boss | 目标带 | 实测 |');
out.push('|---:|---:|---|---:|---|---|---|---:|');
Levels.list().forEach(function (lv) {
  var pool = lv.types.map(function (t) { return NAME[t] || t; }).join(' / ');
  var boss = lv.bossName || '魔将（常规）';
  var pct = Math.round(lv.target[0] * 100) + '–' + Math.round(lv.target[1] * 100) + '%';
  var real = measured[lv.id] === undefined ? '—' : Math.round(measured[lv.id] * 100) + '%';
  out.push('| ' + lv.id + ' | ' + lv.chapter + ' · ' + lv.chapterShort + ' | ' + lv.name + ' | ' + lv.waves + ' | ' + pool + ' | ' + boss + ' | ' + pct + ' | ' + real + ' |');
});
out.push('');
out.push('## 20 个瓶颈关（章节 Boss）');
out.push('');
out.push('| 关 | Boss | 倍率 | 目标带 | 实测 |');
out.push('|---:|---|---:|---|---:|');
Levels.list().filter(function (lv) { return lv.bossName; }).forEach(function (lv) {
  var real = measured[lv.id] === undefined ? '—' : Math.round(measured[lv.id] * 100) + '%';
  out.push('| ' + lv.id + ' | ' + lv.bossName + ' | ×' + lv.bossMul.toFixed(2) + ' | ' +
    Math.round(lv.target[0] * 100) + '–' + Math.round(lv.target[1] * 100) + '% | ' + real + ' |');
});
out.push('');
fs.writeFileSync(outFile, out.join('\n'));
console.log('已生成 ' + outFile + '（' + Levels.count() + ' 关）');

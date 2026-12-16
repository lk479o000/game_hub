/**
 * 把 tools/retune.js 的结果写回 src/core/levels.js（按关卡名定位行，只改数值）。
 *
 * 用法：node tools/apply-tune.js /tmp/retune.json
 */
'use strict';

var fs = require('fs');
var path = require('path');
var file = path.join(__dirname, '../src/core/levels.js');
var src = fs.readFileSync(file, 'utf8');
var rows = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));

var changed = 0;
rows.forEach(function (r) {
  var re = new RegExp('(name: \'' + r.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\', waves: \\d+,) hpMul: [\\d.]+, spawnMul: [\\d.]+, speedMul: [\\d.]+, propMul: [\\d.]+, target: \\[[\\d.]+, [\\d.]+\\](, bossName: \'[^\']+\', bossMul: [\\d.]+)?');
  var hit = src.match(re);
  if (!hit) {
    console.error('未匹配：' + r.name);
    return;
  }
  var line = hit[0];
  var next = line
    .replace(/hpMul: [\d.]+,/, 'hpMul: ' + r.after.hpMul.toFixed(3) + ',')
    .replace(/spawnMul: [\d.]+,/, 'spawnMul: ' + r.after.spawnMul.toFixed(3) + ',');
  if (/bossMul: [\d.]+/.test(next)) {
    next = next.replace(/bossMul: [\d.]+/, 'bossMul: ' + r.after.bossMul.toFixed(2));
  }
  if (next !== line) {
    src = src.replace(line, next);
    changed++;
    console.log('L' + r.id + ' ' + r.name + ' → hp ' + r.after.hpMul + ' / spawn ' + r.after.spawnMul + ' / boss ' + r.after.bossMul);
  }
});
fs.writeFileSync(file, src);
console.log('已写回 ' + changed + ' 关');

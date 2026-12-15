/**
 * 小游戏包体检：JSON 合法性、入口文件、小程序残留、require 可解析、打包忽略项。
 * 用法：node tools/check-pack.js
 */
'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');
var assert = require('assert');

var ROOT = path.resolve(__dirname, '..');

function readJson(name) {
  var file = path.join(ROOT, name);
  assert.ok(fs.existsSync(file), name + ' 应存在');
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function walk(dir, out) {
  var list = fs.readdirSync(dir);
  list.forEach(function (name) {
    if (name === 'node_modules' || name === '.git') return;
    var full = path.join(dir, name);
    var stat = fs.statSync(full);
    if (stat.isDirectory()) walk(full, out);
    else out.push(full);
  });
  return out;
}

var failures = [];

function check(label, fn) {
  try {
    fn();
    console.log('  ✓ ' + label);
  } catch (err) {
    failures.push(label + ' -> ' + err.message);
    console.log('  ✗ ' + label + ' -> ' + err.message);
  }
}

console.log('[check] 工程根目录：' + ROOT);

var gameJson = readJson('game.json');
var projectConfig = readJson('project.config.json');
readJson('package.json');

check('game.json 为竖屏小游戏配置', function () {
  assert.strictEqual(gameJson.deviceOrientation, 'portrait');
  assert.strictEqual(gameJson.showStatusBar, false);
});

check('project.config.json 标记为小游戏', function () {
  assert.strictEqual(projectConfig.compileType, 'game');
  assert.ok(projectConfig.appid, 'appid 不应为空');
  assert.strictEqual(projectConfig.miniprogramRoot, './');
});

check('小游戏入口 game.js / game.json 存在', function () {
  assert.ok(fs.existsSync(path.join(ROOT, 'game.js')), 'game.js 缺失');
  assert.ok(fs.existsSync(path.join(ROOT, 'game.json')), 'game.json 缺失');
});

check('不存在小程序专有文件残留', function () {
  var all = walk(ROOT, []).map(function (f) {
    return path.relative(ROOT, f).split(path.sep).join('/');
  });
  var forbidden = all.filter(function (f) {
    // 小程序根入口 / Taro tt 工程配置 / 小程序模板与样式文件都视为残留
    return (
      /^(app\.json|app\.js|app\.wxss|app\.ttss|project\.tt\.json)$/.test(f) ||
      /\.(wxml|ttml|wxss|ttss)$/.test(f)
    );
  });
  assert.deepStrictEqual(forbidden, [], '发现小程序残留：' + forbidden.join(', '));
});

check('运行时代码语法正确', function () {
  var files = walk(path.join(ROOT, 'src'), []).filter(function (f) {
    return /\.js$/.test(f);
  });
  files.push(path.join(ROOT, 'game.js'));
  files.forEach(function (file) {
    new vm.Script(fs.readFileSync(file, 'utf8'), { filename: file });
  });
});

check('所有相对 require 都能解析到文件', function () {
  var files = walk(ROOT, []).filter(function (f) {
    return /\.js$/.test(f) && f.indexOf(path.sep + 'tools' + path.sep) < 0;
  });
  var missing = [];
  files.forEach(function (file) {
    var source = fs.readFileSync(file, 'utf8');
    var re = /require\(\s*['"](\.[^'"]+)['"]\s*\)/g;
    var match = re.exec(source);
    while (match) {
      var target = path.resolve(path.dirname(file), match[1]);
      if (!fs.existsSync(target) && !fs.existsSync(target + '.js') && !fs.existsSync(path.join(target, 'index.js'))) {
        missing.push(path.relative(ROOT, file) + ' -> ' + match[1]);
      }
      match = re.exec(source);
    }
  });
  assert.deepStrictEqual(missing, [], '未解析的 require：' + missing.join(', '));
});

check('打包忽略项排除测试、脚本与文档', function () {
  var ignore = (projectConfig.packOptions && projectConfig.packOptions.ignore) || [];
  var flat = ignore.map(function (item) {
    return item.value;
  });
  ['tools', 'docs', 'package.json', 'src/engine/selftest.js'].forEach(function (required) {
    assert.ok(flat.indexOf(required) >= 0, '缺少忽略项：' + required);
  });
});

check('引擎自测脚本不会被打进小游戏包', function () {
  var ignore = (projectConfig.packOptions && projectConfig.packOptions.ignore) || [];
  var ignored = ignore.some(function (item) {
    return item.type === 'file' && item.value === 'src/engine/selftest.js';
  });
  assert.ok(ignored, 'src/engine/selftest.js 应被忽略');
});

if (failures.length > 0) {
  console.error('\n[check] FAIL (' + failures.length + ')');
  failures.forEach(function (item) {
    console.error(' - ' + item);
  });
  process.exitCode = 1;
} else {
  console.log('\n[check] PASS：小游戏工程结构完整，无小程序残留');
}

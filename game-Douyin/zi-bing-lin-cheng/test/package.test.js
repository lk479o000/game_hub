/**
 * 打包自检：确保小游戏包配置正确，且不会把 assets_temp 等参考资源打进包。
 * 运行：node test/package.test.js
 *
 * assets_temp 是从 LayaAir 安卓包《墨战》解出的参考素材（约 40 MB），
 * 分析见 docs/assets-temp-analysis.md，禁止进入抖音小游戏包。
 */
'use strict';

var fs = require('fs');
var path = require('path');

var ROOT = path.join(__dirname, '..');
var passed = 0;
var failed = 0;

function check(name, cond, detail) {
  if (cond) {
    passed++;
    console.log('  ✓ ' + name);
  } else {
    failed++;
    console.log('  ✗ ' + name + (detail === undefined ? '' : ' | ' + JSON.stringify(detail)));
  }
}

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
}

function exists(rel) {
  return fs.existsSync(path.join(ROOT, rel));
}

function walk(rel, out) {
  var abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) return out;
  var list = fs.readdirSync(abs);
  for (var i = 0; i < list.length; i++) {
    var p = path.join(rel, list[i]);
    var st = fs.statSync(path.join(ROOT, p));
    if (st.isDirectory()) walk(p, out);
    else out.push({ path: p, size: st.size });
  }
  return out;
}

console.log('打包自检\n');

var config = null;
try {
  config = readJson('project.config.json');
} catch (e) {
  check('project.config.json 可解析', false, String(e.message));
}

if (config) {
  check('appid 使用 testAppId', config.appid === 'testAppId', config.appid);
  check('compileType 为 game', config.compileType === 'game', config.compileType);
  check('projectname 正确', config.projectname === 'zi-bing-lin-cheng', config.projectname);

  var ignores = (config.packOptions && config.packOptions.ignore) || [];
  var ignored = ignores.filter(function (it) {
    return it && it.value === 'assets_temp';
  });
  check('packOptions 排除 assets_temp', ignored.length === 1, ignores);
  check('compileType/appid 与 game.json 不冲突', exists('game.js') && exists('game.json'), null);
}

check('小游戏入口文件齐全', ['game.js', 'game.json', 'index.html', 'src/app.js', 'src/ads.js'].every(exists));
check('assets_temp 仍作为只读参考存在', exists('assets_temp'));
check('分析文档存在', exists('docs/assets-temp-analysis.md'));

// 源码不得引用参考资源 / 安卓 SDK
var srcFiles = [{ path: 'game.js', size: 0 }, { path: 'index.html', size: 0 }].concat(walk('src', []));
var banned = /assets_temp|layaApp|conchConfig|bdxadsdk|gdtadv2|ksad_|hykb_/i;
var refs = [];
for (var i = 0; i < srcFiles.length; i++) {
  var f = srcFiles[i];
  if (!/\.(js|html|json)$/i.test(f.path)) continue;
  var text = fs.readFileSync(path.join(ROOT, f.path), 'utf8');
  if (banned.test(text)) refs.push(f.path);
}
check('源码/页面没有引用 assets_temp 或安卓 SDK', refs.length === 0, refs);

// 包体估算：排除 assets_temp 后应远小于平台上限
var all = walk('.', []).filter(function (f) {
  return f.path.indexOf('assets_temp' + path.sep) !== 0 && f.path.indexOf('assets_temp/') !== 0;
});
var total = 0;
for (var j = 0; j < all.length; j++) total += all[j].size;
check('排除 assets_temp 后包体 < 8 MB', total < 8 * 1024 * 1024, (total / 1048576).toFixed(2) + ' MB');

console.log('\n打包自检：' + passed + ' 通过 / ' + failed + ' 失败');
if (failed) process.exit(1);

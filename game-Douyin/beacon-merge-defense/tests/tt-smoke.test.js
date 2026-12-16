/* 抖音小游戏冒烟测试：伪造 tt 全局，验证入口、渲染、触控、存档走通 */
'use strict';

var assert = require('assert');
var fs = require('fs');
var path = require('path');

var pass = 0;
var fail = 0;
var failures = [];

function test(name, fn) {
  try {
    fn();
    pass += 1;
    process.stdout.write('  ✓ ' + name + '\n');
  } catch (e) {
    fail += 1;
    failures.push({ name: name, error: e });
    process.stdout.write('  ✗ ' + name + '  →  ' + e.message + '\n');
  }
}

// ---------- 伪造 tt 运行时 ----------
var store = {};
var touchStart = null, touchMove = null, touchEnd = null;
var rafCb = null;

function fakeCtx() {
  var target = {
    canvas: null,
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '16px serif',
    textAlign: 'center',
    textBaseline: 'middle',
    shadowColor: '#000',
    shadowBlur: 0,
    shadowOffsetY: 0,
    lineJoin: 'round',
    lineCap: 'round'
  };
  var gradient = { addColorStop: function () {} };
  return new Proxy(target, {
    get: function (t, prop) {
      if (prop in t) return t[prop];
      if (prop === 'measureText') return function (s) { return { width: String(s).length * 12 }; };
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return function () { return gradient; };
      if (prop === 'setLineDash') return function () {};
      return function () {};
    },
    set: function (t, prop, v) { t[prop] = v; return true; }
  });
}

var ctx2d = fakeCtx();
var canvas = { width: 0, height: 0, getContext: function () { return ctx2d; } };

global.tt = {
  createCanvas: function () { return canvas; },
  getSystemInfoSync: function () {
    return { windowWidth: 375, windowHeight: 812, pixelRatio: 2, safeArea: { top: 20, bottom: 812 } };
  },
  onTouchStart: function (fn) { touchStart = fn; },
  onTouchMove: function (fn) { touchMove = fn; },
  onTouchEnd: function (fn) { touchEnd = fn; },
  onTouchCancel: function () {},
  getStorageSync: function (k) { return store[k]; },
  setStorageSync: function (k, v) { store[k] = v; },
  vibrateShort: function () {},
  shareAppMessage: function () {},
  onHide: function () {},
  onShow: function () {}
};
global.requestAnimationFrame = function (cb) { rafCb = cb; return 1; };

process.stdout.write('\n[烽火·赤壁] 抖音 tt 冒烟测试\n');

var api = require('../game.js');
var app = api.app;
var game = api.game;

function toScreen(dx, dy) {
  var v = app.view;
  return { x: dx * v.scale + v.offX, y: dy * v.scale + v.offY };
}
function touch(type, sx, sy, count) {
  var fn = type === 'start' ? touchStart : type === 'move' ? touchMove : touchEnd;
  var touches = [];
  for (var i = 0; i < (count || 1); i++) touches.push({ clientX: sx, clientY: sy, identifier: i });
  fn({ touches: type === 'end' ? [] : touches, changedTouches: [{ clientX: sx, clientY: sy, identifier: 0 }] });
}
function pump(frames) {
  for (var i = 0; i < frames; i++) {
    app.step(1 / 60);
    app.render();
  }
}

test('配置文件合法（game.json / project.config.json）', function () {
  var gj = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'game.json'), 'utf8'));
  var pc = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'project.config.json'), 'utf8'));
  assert.strictEqual(gj.deviceOrientation, 'portrait');
  assert.strictEqual(pc.compileType, 'game');
  // 本地调试用值：testAppId（用户指定）；同时兼容历史占位 tt0000000000000000
  assert.ok(pc.appid === 'testAppId' || /^tt0+/.test(pc.appid), 'appid 应为 testAppId 或占位值');
});

test('入口注入调试句柄，标题页可渲染', function () {
  assert.ok(global.__BMD_DEBUG__);
  assert.strictEqual(app.screen, 'title');
  app.render();
  var c = touchStart; // 已注册
  assert.strictEqual(typeof c, 'function');
});

test('真实触摸事件：点击「开始征战」进入战斗', function () {
  var v = app.view;
  assert.ok(v.scale > 0);
  var s = toScreen(360, 668);
  touch('start', s.x, s.y);
  touch('end', s.x, s.y);
  assert.strictEqual(app.screen, 'battle');
  pump(30);
  assert.ok(game.elapsed > 0.2, '战斗应推进');
});

test('拖拽手牌到棋盘：落子成功并写入本地存档', function () {
  pump(10);
  var from = toScreen(16 + 100 + 54, 800 + 46); // 第一格手牌中心
  var to = toScreen(60 + 90 + 45, 150 + 3 * 90 + 45);
  var before = game.board.filter(Boolean).length;
  touch('start', from.x, from.y);
  touch('move', (from.x + to.x) / 2, (from.y + to.y) / 2);
  touch('move', to.x, to.y);
  touch('end', to.x, to.y);
  var after = game.board.filter(Boolean).length;
  assert.ok(after > before, '棋盘应多出一支部队');
  assert.ok(store['bmd.records.v1'], '应写入本地纪录');
});

test('双指点击暂停 / 再次双指继续', function () {
  var s = toScreen(360, 400);
  touch('start', s.x, s.y, 2);
  assert.strictEqual(app.screen, 'pause');
  touch('start', s.x, s.y, 2);
  assert.strictEqual(app.screen, 'battle');
});

test('暂停菜单：继续按钮回到战斗', function () {
  var p = toScreen(360, 526);
  var pauseBtn = toScreen(51, 49);
  touch('start', pauseBtn.x, pauseBtn.y);
  touch('end', pauseBtn.x, pauseBtn.y);
  assert.strictEqual(app.screen, 'pause');
  touch('start', p.x, p.y);
  touch('end', p.x, p.y);
  assert.strictEqual(app.screen, 'battle');
});

test('征兵 / 技能 / 升级 按钮可点，且不抛异常', function () {
  game.gold = 300;
  game.merit = 5;
  var trayBefore = game.tray.filter(Boolean).length;
  var r = toScreen(226 + 134, 904 + 48);
  touch('start', r.x, r.y);
  touch('end', r.x, r.y);
  assert.strictEqual(game.tray.filter(Boolean).length, trayBefore + 1, '征兵应补充手牌');

  game._spawnEnemy(3, 'foot');
  var sk = toScreen(74, 952);
  touch('start', sk.x, sk.y);
  touch('end', sk.x, sk.y);
  assert.ok(game.skillCd > 0, '技能应进入冷却');

  // 4 条升级并排：总宽 4×156 + 3×16 = 672，左边距 24，第一个按钮中心在 x=102
  var up = toScreen(24 + 78, 1014 + 48);
  touch('start', up.x, up.y);
  touch('end', up.x, up.y);
  assert.strictEqual(game.passive.blade, 1);
});

test('长时间空跑（180 秒）不崩、JSON 序列化正常', function () {
  game.baseHp = 99;
  game.baseMax = 99;
  for (var i = 0; i < 60 * 180; i++) {
    if (i % 240 === 0) game.recruit();
    app.step(1 / 60);
  }
  app.render();
  var s = app.game.snapshot();
  assert.ok(Object.keys(s).length > 5);
  JSON.stringify(s);
});

test('结算页与重开流程', function () {
  game._finish(true);
  app.step(1 / 60);
  app.render();
  assert.strictEqual(app.screen, 'result');
  var again = toScreen(250, 819);
  touch('start', again.x, again.y);
  touch('end', again.x, again.y);
  assert.strictEqual(app.screen, 'battle');
  assert.strictEqual(app.game.wave.id, 1);
});

test('平台能力：存储 / 震动 / 分享 / 音频可用性探测', function () {
  store['__t'] = '1';
  assert.strictEqual(api.platform.storage.get('__t'), '1');
  api.platform.vibrate();
  api.platform.share('test');
  assert.strictEqual(typeof api.platform.audioAvailable(), 'boolean');
});

process.stdout.write('\n通过 ' + pass + ' / ' + (pass + fail) + '\n');
if (fail) {
  failures.forEach(function (f) {
    process.stdout.write('\n--- ' + f.name + '\n' + (f.error && f.error.stack) + '\n');
  });
  process.exit(1);
}

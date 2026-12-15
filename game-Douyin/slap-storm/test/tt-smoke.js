/**
 * 抖音小游戏环境冒烟：用最小 tt / canvas mock 加载 game.js，
 * 验证入口、触摸、升级、存储、离线、切后台暂停与所有弹窗绘制。
 * 运行：node test/tt-smoke.js
 */
'use strict';

var assert = require('assert');
var path = require('path');

var passed = 0;
var failed = 0;
var drawCalls = {};
var touchStartCb = null;
var touchMoveCb = null;
var touchEndCb = null;
var hideCb = null;
var resizeCb = null;

function track(name) {
  drawCalls[name] = (drawCalls[name] || 0) + 1;
}

function gradient() {
  return { addColorStop: function () { track('addColorStop'); } };
}

var ctxBase = {
  createLinearGradient: function () { track('createLinearGradient'); return gradient(); },
  createRadialGradient: function () { track('createRadialGradient'); return gradient(); },
  measureText: function (text) { track('measureText'); return { width: String(text).length * 8 }; }
};

var ctx = new Proxy(ctxBase, {
  get: function (target, key) {
    if (key in target) return target[key];
    if (key === 'canvas') return mockCanvas;
    return function () { track(String(key)); };
  },
  set: function (target, key, value) { target[key] = value; return true; }
});

var mockCanvas = {
  width: 0,
  height: 0,
  getContext: function () { return ctx; }
};

var store = {};
var mockTT = {
  getSystemInfoSync: function () {
    return {
      windowWidth: 390,
      windowHeight: 844,
      pixelRatio: 2,
      statusBarHeight: 24,
      safeArea: { top: 24, bottom: 810 }
    };
  },
  createCanvas: function () { return mockCanvas; },
  getStorageSync: function (key) { return store[key] === undefined ? '' : store[key]; },
  setStorageSync: function (key, value) { store[key] = value; },
  removeStorageSync: function (key) { delete store[key]; },
  onTouchStart: function (cb) { touchStartCb = cb; },
  onTouchMove: function (cb) { touchMoveCb = cb; },
  onTouchEnd: function (cb) { touchEndCb = cb; },
  onTouchCancel: function (cb) { touchEndCb = cb; },
  onWindowResize: function (cb) { resizeCb = cb; },
  onHide: function (cb) { hideCb = cb; },
  onShow: function () {}
};

global.tt = mockTT;
global.GameGlobal = {};
global.requestAnimationFrame = function () { return 1; };
global.cancelAnimationFrame = function () {};

var entry = require(path.join(__dirname, '..', 'game.js'));
var app = entry.app;
var platform = entry.platform;
var Game = require('../src/core/game.js');

function tap(x, y) {
  if (touchStartCb) touchStartCb({ touches: [{ clientX: x, clientY: y }] });
  if (touchEndCb) touchEndCb({ changedTouches: [{ clientX: x, clientY: y }] });
}

function findButton(id) {
  var list = app.hud.buttons;
  for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
  return null;
}

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('  ✓ ' + name);
  } catch (error) {
    failed++;
    console.log('  ✗ ' + name + '\n    ' + (error && error.message));
  }
}

console.log('抖音环境冒烟（tt mock）');

test('入口创建 tt 画布，尺寸按 DPR 放大', function () {
  assert.strictEqual(platform.isTT, true);
  assert.strictEqual(platform.width, 390);
  assert.strictEqual(platform.height, 844);
  assert.strictEqual(mockCanvas.width, 780);
  assert.strictEqual(mockCanvas.height, 1688);
  assert.strictEqual(platform.safeTop, 24);
  assert.strictEqual(platform.safeBottom, 34);
});

test('标题页渲染出开始按钮与热区', function () {
  app.render();
  assert.strictEqual(app.state.screen, 'title');
  var b = findButton('start');
  assert.ok(b && b.w > 100 && b.h >= 40, '开始按钮热区异常');
  assert.ok(drawCalls.fillText > 10, '文本绘制过少');
  assert.ok(drawCalls.ellipse > 0, '缺少椭圆 / 立体绘制');
});

test('触摸开始按钮进入游戏并铺开场小人', function () {
  var b = findButton('start');
  tap(b.x + b.w / 2, b.y + b.h / 2);
  assert.strictEqual(app.state.screen, 'play');
  assert.ok(app.game.villagers.length >= 4, '开场小人不足');
  app.render();
  assert.ok(findButton('buy:palmSpeed'), '升级按钮未生成');
});

test('点击升级按钮扣金币并提升等级', function () {
  app.debug().addGold(500);
  app.render();
  var b = findButton('buy:palmSpeed');
  var beforeGold = app.game.gold;
  var beforeLv = app.game.upgrades.palmSpeed;
  assert.ok(b && !b.disabled, '加速按钮不可点');
  tap(b.x + b.w / 2, b.y + b.h / 2);
  assert.strictEqual(app.game.upgrades.palmSpeed, beforeLv + 1);
  assert.ok(app.game.gold < beforeGold, '金币未扣除');
});

test('推进 30 秒后产生击杀、金币与新版升级价', function () {
  var before = app.game.stats.kills;
  app.debug().step(30);
  assert.ok(app.game.stats.kills > before, '没有击杀');
  assert.ok(app.game.gold > 0);
  app.render();
  assert.ok((drawCalls.fill || 0) > 30, '面板绘制调用不足');
  var b = findButton('buy:goldValue');
  assert.ok(b && b.h >= 38, '金币收益热区过小');
});

test('存档写入 tt 存储，字段版本正确', function () {
  app.debug().save();
  var raw = store['slap-storm.save.v1'];
  assert.ok(raw, '未写入存档');
  var data = JSON.parse(raw);
  assert.strictEqual(data.v, 1);
  assert.ok(data.gold >= 0);
  assert.ok(data.upgrades.palmSpeed >= 2);
  assert.ok(data.lastSeen > 0);
});

test('切后台自动暂停并保存', function () {
  if (hideCb) hideCb();
  assert.strictEqual(app.state.modal, 'pause');
  app.render();
  assert.ok(findButton('resume'), '暂停弹窗缺少继续按钮');
});

test('所有弹窗在 tt 画布下可绘制', function () {
  var modals = ['achievements', 'skins', 'help', 'pause'];
  for (var i = 0; i < modals.length; i++) {
    app.debug().open(modals[i]);
    app.render();
    assert.ok(app.hud.buttons.length >= 1, modals[i] + ' 弹窗无按钮');
  }
  app.debug().open('offline');
  app.state.offline = { seconds: 7200, cappedSeconds: 7200, capped: true, gold: 12345, rate: 10 };
  app.render();
  assert.ok(findButton('collect'), '离线弹窗缺少领取按钮');
  app.debug().open(null);
  app.render();
});

test('皮肤在达标后可切换，未达标拒绝', function () {
  var g = app.game;
  var oldKills = g.stats.kills;
  g.stats.kills = 0;
  assert.strictEqual(g.setSkin('iron'), false);
  g.stats.kills = 500;
  assert.strictEqual(g.setSkin('iron'), true);
  assert.strictEqual(g.skin, 'iron');
  g.stats.kills = oldKills;
  app.render();
});

test('重新加载存档时结算离线收益，并立即落盘防重复领取', function () {
  var data = JSON.parse(store['slap-storm.save.v1']);
  data.lastSeen = Date.now() - 3 * 3600 * 1000;
  data.gold = 777;
  store['slap-storm.save.v1'] = JSON.stringify(data);

  var App = require('../src/app.js');
  var freshApp = new App(platform);
  assert.ok(freshApp.offlineReward, '未结算离线收益');
  assert.strictEqual(freshApp.offlineReward.capped, true);
  assert.ok(freshApp.game.gold > 777, '离线金币未入账');
  freshApp.startGame();
  assert.strictEqual(freshApp.state.modal, 'offline');
  freshApp.render();
  var cbtn=null; for(var q=0;q<freshApp.hud.buttons.length;q++) if(freshApp.hud.buttons[q].id==='collect') cbtn=freshApp.hud.buttons[q]; assert.ok(cbtn, '离线弹窗未展示');

  var saved = JSON.parse(store['slap-storm.save.v1']);
  assert.ok(saved.lastSeen > data.lastSeen, '离线结算后未立即更新 lastSeen');
});

test('连续推进不崩溃，状态有限且巴掌数量一致', function () {
  var g = app.game;
  app.debug().step(120);
  assert.strictEqual(g.palms.length, g.palmCount());
  assert.ok(isFinite(g.gold) && g.gold >= 0);
  assert.ok(g.villagers.length <= g.cfg.villager.maxAlive);
  app.render();
  assert.ok(drawCalls.fillText > 100);
});

console.log('\ntt 冒烟：' + passed + ' 通过 / ' + failed + ' 失败');
if (failed) process.exit(1);

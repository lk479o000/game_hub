/**
 * 抖音运行时冒烟测试：用假的 tt / canvas 跑通 game.js 入口、触摸、购买、暂停与渲染。
 * 不能替代真机/抖音开发者工具，但能验证运行时适配层与入口没有明显错误。
 * 用法：node test/tt-smoke.js
 */
'use strict';

var path = require('path');
var assert = require('assert');

function FakeGradient() {
  return { addColorStop: function () {} };
}

function FakeContext(canvas) {
  this.canvas = canvas;
  var noop = function () {};
  var methods = [
    'setTransform', 'fillRect', 'clearRect', 'beginPath', 'moveTo', 'lineTo',
    'quadraticCurveTo', 'bezierCurveTo', 'closePath', 'fill', 'stroke', 'arc',
    'ellipse', 'save', 'restore', 'translate', 'rotate', 'scale', 'setLineDash',
    'strokeRect', 'fillText', 'strokeText', 'drawImage', 'clip', 'rect', 'arcTo'
  ];
  for (var i = 0; i < methods.length; i++) this[methods[i]] = noop;
  this.createLinearGradient = FakeGradient;
  this.createRadialGradient = FakeGradient;
  this.measureText = function (text) { return { width: String(text).length * 7 }; };
}

function FakeCanvas() {
  this.width = 0;
  this.height = 0;
  var ctx = null;
  this.getContext = function () {
    if (!ctx) ctx = new FakeContext(this);
    return ctx;
  };
}

var touchHandlers = {};
var rafCallback = null;
var audioContexts = [];

function FakeAudioContext() {
  this.src = '';
  this.volume = 1;
  this.loop = false;
  this.playCount = 0;
  this.stopCount = 0;
}
FakeAudioContext.prototype.play = function () { this.playCount++; };
FakeAudioContext.prototype.stop = function () { this.stopCount++; };
FakeAudioContext.prototype.seek = function () {};
FakeAudioContext.prototype.onError = function () {};

global.requestAnimationFrame = function (callback) {
  rafCallback = callback;
  return 1;
};

global.GameGlobal = global;

global.tt = {
  getSystemInfoSync: function () {
    return { windowWidth: 375, windowHeight: 667, pixelRatio: 2 };
  },
  createCanvas: function () {
    return new FakeCanvas();
  },
  getStorageSync: function () {
    return '';
  },
  setStorageSync: function () {},
  onWindowResize: function () {},
  onTouchStart: function (cb) { touchHandlers.start = cb; },
  onTouchMove: function (cb) { touchHandlers.move = cb; },
  onTouchEnd: function (cb) { touchHandlers.end = cb; },
  onTouchCancel: function (cb) { touchHandlers.cancel = cb; },
  onHide: function (cb) { touchHandlers.hide = cb; },
  vibrateShort: function () {},
  createInnerAudioContext: function () {
    var context = new FakeAudioContext();
    audioContexts.push(context);
    return context;
  }
};

function assertEqual(actual, expected, message) {
  assert.strictEqual(actual, expected, message);
}

var app = require(path.join(__dirname, '../game.js'));
assert(app, 'game.js 应导出 app');
assert.strictEqual(app.screen, 'start', '入口应停在开始页');

// 手动驱动几帧，确认渲染不抛异常
app.frame(16);
app.frame(33);
app.frame(50);
assert(rafCallback, '应通过 requestAnimationFrame 驱动主循环');

var clock = 1000;

function tapLogical(x, y) {
  var cssX = x * app.view.scale + app.view.offsetX;
  var cssY = y * app.view.scale + app.view.offsetY;
  var point = { clientX: cssX, clientY: cssY };
  touchHandlers.start({ touches: [point] });
  touchHandlers.end({ changedTouches: [point] });
  clock += 300;
  app.frame(clock);
}

// 开始 -> 首次进入引导
tapLogical(240, 598);
assert.strictEqual(app.screen, 'guide', '首次开始应先进入玩法引导');

// 引导 -> 游玩
tapLogical(240, 702);
assert.strictEqual(app.screen, 'playing', '引导页应能开始游戏');
assert.strictEqual(app.battle.coins, 28, '初始余烬币 28');

var baseCoins = app.battle.coins;
tapLogical(142, 310);
assert.strictEqual(app.battle.board.items().length, 1, '点击空格应购买守夜符');
assert(app.battle.coins < baseCoins, '购买应扣除余烬币');

// 暂停 / 继续
tapLogical(350, 102);
assert.strictEqual(app.paused, true, '暂停按钮应生效');
tapLogical(240, 401);
assert.strictEqual(app.paused, false, '继续按钮应恢复');

// 跑过准备时间，确认敌人出场且渲染正常
var timestamp = clock;
for (var i = 0; i < 900; i++) {
  timestamp += 16.7;
  app.frame(timestamp);
}
assert(app.battle.state === 'fighting' || app.battle.wave > 1,
  '准备时间结束后应进入战斗');
assert(app.battle.kills > 0 || app.battle.enemies.length > 0 || app.battle.wave > 1,
  '战斗中应有敌人出场或已被击杀');
assert(app.battle.baseHp > 0, '篝火血量可读');

// 切换 2 倍速
tapLogical(416, 102);
assert.strictEqual(app.speed, 2, '速度按钮应切换为 x2');

// 号角
var hornBefore = app.battle.hornCooldown;
tapLogical(54, 776);
assert(app.battle.hornCooldown > 0, '号角应进入冷却');
assert(hornBefore === 0, '号角初始应可用');

// 音频：点击 UI 后应通过 tt.createInnerAudioContext 播放本地 WAV
assert(audioContexts.length > 0, '应创建 tt.createInnerAudioContext');
var played = audioContexts.filter(function (ctx) { return ctx.playCount > 0; });
assert(played.length > 0, '应有音效被播放');
played.forEach(function (ctx) {
  assert(/\.wav$/.test(ctx.src), '音效来源应是本地 WAV: ' + ctx.src);
});
app.muted = true;
app.playSound('click');
var beforeMuted = audioContexts.reduce(function (sum, ctx) { return sum + ctx.playCount; }, 0);
app.playSound('click');
var afterMuted = audioContexts.reduce(function (sum, ctx) { return sum + ctx.playCount; }, 0);
assertEqual(afterMuted, beforeMuted, '静音后不应继续播放');
assert(audioContexts.length <= 32, '音频上下文数量受控，实际=' + audioContexts.length);

console.log('  ✓ 抖音入口冒烟测试通过（假 tt 运行时）');
console.log('    音效上下文=' + audioContexts.length + ' 已播放=' + played.length);
console.log('    screen=' + app.screen + ' wave=' + app.battle.wave
  + ' enemies=' + app.battle.enemies.length + ' coins=' + app.battle.coins);

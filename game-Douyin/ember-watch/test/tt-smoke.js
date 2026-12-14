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

var Config = require(path.join(__dirname, '../src/core/config.js'));
var UI = require(path.join(__dirname, '../src/render/layout.js'));

function tapLogical(x, y) {
  var cssX = x * app.view.scale + app.view.offsetX;
  var cssY = y * app.view.scale + app.view.offsetY;
  var point = { clientX: cssX, clientY: cssY };
  touchHandlers.start({ touches: [point] });
  touchHandlers.end({ changedTouches: [point] });
  clock += 300;
  app.frame(clock);
}

function tapRect(rect) {
  tapLogical(rect.x + rect.w / 2, rect.y + rect.h / 2);
}

// 开始 -> 首次进入引导
tapRect(UI.start.play);
assert.strictEqual(app.screen, 'guide', '首次开始应先进入玩法引导');

// 引导 -> 关卡选择
tapRect(UI.guide.start);
assert.strictEqual(app.screen, 'levels', '引导后进入关卡选择');
assert.strictEqual(app.unlocked, 0, '初始只解锁第一关');
assert.strictEqual(app.isUnlocked(1), false, '第二关默认锁定');

// 选关 -> 携带符印
tapRect(app.levelRow(0));
assert.strictEqual(app.screen, 'loadout', '点关卡进入携带界面');
assert.strictEqual(app.loadout.length, Config.LEVELS[0].countLimit, '默认带满数量上限');
assert.strictEqual(Config.LEVELS[0].pool.indexOf(app.loadout[0]) >= 0, true, '携带来自本关池');

// 携带 -> 游玩
tapRect(UI.loadout.start);
assert.strictEqual(app.screen, 'playing', '携带确认后进入战斗');
assert.strictEqual(app.battle.coins, Config.LEVELS[0].startCoins, '初始余烬币来自关卡');
assert.strictEqual(app.battle.board.items().length, Config.LEVELS[0].countLimit,
  '携带的符印已上场');

// 新符印引导卡片：暂停式，只出现一次
assert(app.introCard && app.introCard.type === 'spear', '首次出现守夜矛应弹引导');
var hpBeforeIntro = app.battle.elapsed;
var introClock = clock;
for (var f = 0; f < 30; f++) {
  introClock += 16.7;
  app.frame(introClock);
}
assert.strictEqual(app.battle.elapsed, hpBeforeIntro, '引导卡片会暂停战斗');
tapRect(UI.intro.ok);
assert.strictEqual(app.introCard, null, '关闭引导卡片');
assert(app.seenSigils.indexOf('spear') >= 0, '已记录看过的符印');

// 掌上符印数量受限：本关上限 2，已带满时再召唤会被拒绝
var buyBefore = app.battle.board.items().length;
tapLogical(UI.cellCenter(1).x, UI.cellCenter(1).y);
assert.strictEqual(app.battle.board.items().length, buyBefore, '数量上限内不会再召唤');

// 暂停 / 继续
tapRect(UI.hud.pause);
assert.strictEqual(app.paused, true, '暂停按钮应生效');
tapRect(UI.pause.resume);
assert.strictEqual(app.paused, false, '继续按钮应恢复');

// 跑过准备时间，确认敌人出场、主角踩格充能、符印开火
var timestamp = clock;
for (var i = 0; i < 1800; i++) {
  timestamp += 16.7;
  app.frame(timestamp);
}
assert(app.battle.state === 'fighting' || app.battle.wave > 1,
  '准备时间结束后应进入战斗');
assert(app.battle.charges > 0, '主角踩符印格产生充能，实际=' + app.battle.charges);
assert(app.battle.fires > 0, '符印充满后开火，实际=' + app.battle.fires);
assert(app.battle.kills > 0, '战斗中有击杀');
assert(app.battle.baseHp > 0, '篝火血量可读');

// 切换 2 倍速
tapRect(UI.hud.speed);
assert.strictEqual(app.speed, 2, '速度按钮应切换为 x2');

// 号角
var hornBefore = app.battle.hornCooldown;
tapLogical(UI.horn.x, UI.horn.y);
assert(app.battle.hornCooldown > 0, '号角应进入冷却');
assert(hornBefore === 0, '号角初始应可用');

// 关卡选择页可以返回首页
var battleStats = {
  charges: app.battle.charges,
  fires: app.battle.fires,
  level: app.levelIndex + 1
};
app.openLevels();
assert.strictEqual(app.screen, 'levels', '可以回到关卡选择');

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
assert(audioContexts.length <= 40, '音频上下文数量受控，实际=' + audioContexts.length);

console.log('  ✓ 抖音入口冒烟测试通过（假 tt 运行时）');
console.log('    音效上下文=' + audioContexts.length + ' 已播放=' + played.length);
console.log('    screen=' + app.screen + ' level=' + battleStats.level
  + ' charges=' + battleStats.charges + ' fires=' + battleStats.fires);

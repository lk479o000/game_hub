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

// 抖音适配：画布用「窗口宽 × DPR」的物理像素，触摸用窗口 CSS 像素
assertEqual(app.adapter.canvas.width, Math.round(375 * 2), 'canvas 宽 = windowWidth × pixelRatio');
assertEqual(app.adapter.canvas.height, Math.round(667 * 2), 'canvas 高 = windowHeight × pixelRatio');
assert(app.view.scale > 0.7 && app.view.scale < 0.85,
  '480×854 逻辑分辨率在 375×667 窗口上等比缩放，实际 scale=' + app.view.scale.toFixed(3));
assert(Math.abs(app.view.scale - 375 / 480) < 0.02, '缩放接近 375/480');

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

// 携带 -> 游玩：主动购买，开局不预置符印
tapRect(UI.loadout.start);
assert.strictEqual(app.screen, 'playing', '携带确认后进入战斗');
assert.strictEqual(app.battle.coins, Config.LEVELS[0].startCoins, '初始余烬币来自关卡');
assert.strictEqual(app.battle.board.items().length, 0, '开局不再预置符印');
assert.strictEqual(app.battle.state, 'prep', '开局进入准备阶段');
assert.strictEqual(app.tutorialActive(), true, '第一关出现分步引导');
assert.strictEqual(app.canStartWave(), false, '合成前不能开始波次（引导门控）');

// 买 + 放：点商店卡片选中守夜矛 → 点空格放下
var card = UI.shop.card;
tapLogical(card.x + card.w / 2, card.y + card.h / 2);
assert.strictEqual(app.shopType, 'spear', '商店选中的是守夜矛');
var cellA = app.battle.layout.placeable[0];
var coinsBefore = app.battle.coins;
tapLogical(UI.cellCenter(cellA).x, UI.cellCenter(cellA).y);
assert.strictEqual(app.battle.board.at(cellA).type, 'spear', '符印放到指定空格');
assert.strictEqual(app.battle.coins, coinsBefore - Config.priceOf('spear'), '扣除金币');

// 新符印引导卡片：暂停式，只出现一次
assert(app.introCard && app.introCard.type === 'spear', '首次买到守夜矛应弹引导');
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

// 再买一枚并合成（第 3 步门控）
tapLogical(card.x + card.w / 2, card.y + card.h / 2);
var cellB = app.battle.layout.placeable[1];
tapLogical(UI.cellCenter(cellB).x, UI.cellCenter(cellB).y);
assert.strictEqual(app.battle.board.items().length, 2, '两枚守夜矛');
tapLogical(UI.cellCenter(cellA).x, UI.cellCenter(cellA).y);
tapLogical(UI.cellCenter(cellB).x, UI.cellCenter(cellB).y);
assert.strictEqual(app.battle.board.items().length, 1, '合成后剩一枚');
assert.strictEqual(app.battle.board.at(cellB).level, 2, '合成到 2 阶');
assert.strictEqual(app.canStartWave(), true, '合成后解锁开始波次');

// 出售：选中后点出售按钮
var sellCell = cellB;
tapLogical(UI.cellCenter(sellCell).x, UI.cellCenter(sellCell).y);
var beforeSell = app.battle.coins;
tapRect(UI.shop.sell);
assert.strictEqual(app.battle.board.at(sellCell), null, '出售后格子空出');
assert(app.battle.coins > beforeSell, '出售返还金币');
// 重新买回，保证后面有符印开火
tapLogical(card.x + card.w / 2, card.y + card.h / 2);
tapLogical(UI.cellCenter(sellCell).x, UI.cellCenter(sellCell).y);
assert(app.battle.board.at(sellCell), '重新买回');

// 暂停 / 继续
tapRect(UI.hud.pause);
assert.strictEqual(app.paused, true, '暂停按钮应生效');
tapRect(UI.pause.resume);
assert.strictEqual(app.paused, false, '继续按钮应恢复');

// 开始波次（准备阶段按钮）
tapRect(UI.shop.start);
assert.strictEqual(app.battle.state, 'fighting', '点开始波次后进入战斗');

// 跑一段时间，确认敌人出场、主角踩格充能、符印开火
var timestamp = clock;
for (var i = 0; i < 1800; i++) {
  timestamp += 16.7;
  app.frame(timestamp);
}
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
  assertEqual(ctx.src.indexOf('assets/audio/'), 0, 'WAV 使用抖音包内相对路径: ' + ctx.src);
  assertEqual(ctx.loop, false, '音效不是循环播放');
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

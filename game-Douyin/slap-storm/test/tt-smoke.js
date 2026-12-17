/**
 * 抖音小游戏环境冒烟：用最小 tt / canvas / audio mock 加载 game.js，
 * 验证入口、章节选关、关卡、多指触摸、长按重掌、升级、存档、离线、暂停与全部弹窗绘制。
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
var audioPlays = {};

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
  createInnerAudioContext: function () {
    var key = 'audio' + (Object.keys(audioPlays).length + 1);
    audioPlays[key] = 0;
    return {
      src: '',
      volume: 1,
      play: function () { audioPlays[key] += 1; },
      stop: function () { },
      seek: function () { }
    };
  },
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

function touchStart(x, y, id) {
  if (touchStartCb) touchStartCb({ changedTouches: [{ clientX: x, clientY: y, identifier: id || 1 }] });
}
function touchEnd(x, y, id) {
  if (touchEndCb) touchEndCb({ changedTouches: [{ clientX: x, clientY: y, identifier: id || 1 }] });
}
function tap(x, y) {
  touchStart(x, y, 1);
  touchEnd(x, y, 1);
}

function findButton(id) {
  var list = app.hud.buttons;
  for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
  return null;
}

function totalAudioPlays() {
  var sum = 0;
  for (var key in audioPlays) sum += audioPlays[key];
  return sum;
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

test('首页渲染出主按钮、每日奖励、关卡入口与动态背景', function () {
  app.render();
  assert.strictEqual(app.state.screen, 'home');
  var start = findButton('homeStart');
  assert.ok(start && start.w > 200 && start.h >= 44, '主按钮热区异常');
  assert.ok(findButton('homeDaily'), '缺少每日奖励领取');
  assert.ok(findButton('home:关卡'), '缺少关卡二级入口');
  assert.ok(findButton('homeSettings'), '缺少设置入口');
  assert.strictEqual(app.state.ad.mode, 'mock', '未发布环境应走模拟广告');
  assert.ok(drawCalls.fillText > 10, '文本绘制过少');
  assert.ok(drawCalls.ellipse > 0, '缺少椭圆 / 立体绘制');
});

test('每日奖励可领取，领取后按钮消失且金币入账', function () {
  app.render();
  var b = findButton('homeDaily');
  var before = app.game.gold;
  tap(b.x + b.w / 2, b.y + b.h / 2);
  assert.ok(app.game.gold > before, '每日奖励未入账');
  app.render();
  assert.ok(!findButton('homeDaily'), '领取后不应再显示领取按钮');
});

test('首页二级入口进入章节选关：当前章 10 个节点，未解锁不可点', function () {
  app.render();
  var b = findButton('home:关卡');
  tap(b.x + b.w / 2, b.y + b.h / 2);
  assert.strictEqual(app.state.screen, 'levels');
  app.render();
  var nodes = app.hud.buttons.filter(function (x) { return x.id.indexOf('level:') === 0; });
  assert.strictEqual(nodes.length, 10, '当前章节关卡节点数量：' + nodes.length);
  var first = findButton('level:0');
  var second = findButton('level:1');
  assert.ok(first && !first.disabled, '第 1 关应可点');
  assert.ok(second && second.disabled, '第 2 关应锁定');
  assert.ok(findButton('backTitle') && findButton('open:achievements'), '选关页缺少入口');
  assert.ok(findButton('chapter:2'), '选关页缺少章节 tab');
});

test('点击第 1 关进入游戏并铺开场小人与掌力', function () {
  var b = findButton('level:0');
  tap(b.x + b.w / 2, b.y + b.h / 2);
  assert.strictEqual(app.state.screen, 'play');
  assert.strictEqual(app.game.mode, 'level');
  assert.strictEqual(app.game.level.id, 1);
  assert.ok(app.game.villagers.length >= 2, '开场小人不足');
  assert.strictEqual(app.game.manualEnergy, app.game.cfg.manual.maxEnergy);
  app.render();
  assert.ok(findButton('buy:palmSpeed'), '升级按钮未生成');
  assert.ok(findButton('mute'), '缺少音效开关');
});

test('首次触摸解锁音频，拍击 / 升级会真正播放', function () {
  assert.strictEqual(app.audio.unlocked, true);
  assert.ok(Object.keys(audioPlays).length >= 5, '未创建本地音频池');
  var before = totalAudioPlays();
  app.debug().addGold(500);
  app.render();
  var b = findButton('buy:palmSpeed');
  tap(b.x + b.w / 2, b.y + b.h / 2);
  assert.ok(totalAudioPlays() > before, '升级没有触发音频播放');
});

test('点击升级按钮扣金币并提升等级', function () {
  app.debug().addGold(500);
  app.render();
  var b = findButton('buy:goldValue');
  var beforeGold = app.game.gold;
  var beforeLv = app.game.upgrades.goldValue;
  assert.ok(b && !b.disabled, '收益按钮不可点');
  tap(b.x + b.w / 2, b.y + b.h / 2);
  assert.strictEqual(app.game.upgrades.goldValue, beforeLv + 1);
  assert.ok(app.game.gold < beforeGold, '金币未扣除');
});

test('多指同时按下会记录多个指针', function () {
  app.pointers = {};
  if (touchStartCb) {
    touchStartCb({
      changedTouches: [
        { clientX: 150, clientY: 300, identifier: 21 },
        { clientX: 240, clientY: 340, identifier: 22 }
      ]
    });
  }
  var ids = Object.keys(app.pointers);
  assert.ok(ids.indexOf('21') >= 0 && ids.indexOf('22') >= 0, '多指未记录：' + ids.join(','));
  if (touchEndCb) {
    touchEndCb({
      changedTouches: [
        { clientX: 150, clientY: 300, identifier: 21 },
        { clientX: 240, clientY: 340, identifier: 22 }
      ]
    });
  }
  assert.strictEqual(Object.keys(app.pointers).length, 0);
});

test('长按 0.4 秒后松手打出重掌，消耗 2 格掌力', function () {
  app.game.manualEnergy = app.game.cfg.manual.maxEnergy;
  var before = app.game.manualEnergy;
  touchStart(195, 300, 31);
  assert.ok(app.state.aim, '按下后应出现落点指示');
  app.debug().step(0.4);
  assert.strictEqual(app.state.aim.charged, true, '长按应进入蓄力');
  touchEnd(195, 300, 31);
  assert.ok(app.game.manualEnergy < before - 1, '重掌未消耗掌力：' + app.game.manualEnergy);
  assert.strictEqual(app.state.aim, null);
});

test('推进 20 秒后产生击杀 / 金币，关卡目标有进度', function () {
  var before = app.game.stats.kills;
  app.debug().step(20);
  assert.ok(app.game.stats.kills > before, '没有击杀');
  assert.ok(app.game.gold > 0);
  assert.ok(app.game.goalProgress > 0 || app.game.levelGold > 0, '关卡目标没有进度');
  app.render();
  assert.ok((drawCalls.fill || 0) > 30, '面板绘制调用不足');
  var b = findButton('buy:goldValue');
  assert.ok(b && b.h >= 38, '金币收益热区过小');
});

test('激励视频 Mock：每日首胜必须看完，覆盖层可取消，每天只发一次', function () {
  app.state.modal = 'clear';
  app.state.dailyWinClaimed = false;
  app.state.levelResult = {
    level: app.game.level, index: app.game.levelIndex, stars: 2, time: 10,
    killGold: 500, reward: 320, bestCombo: 8, first: false, dailyWinAvailable: true
  };
  app.render();
  var btn = findButton('adDailyWin');
  assert.ok(btn, '结算缺少每日首胜广告按钮');
  assert.ok(!findButton('adDouble'), '不应再有结算金币翻倍');
  var before = app.game.gold;
  tap(btn.x + btn.w / 2, btn.y + btn.h / 2);
  assert.strictEqual(app.state.ad.active, true, '模拟广告覆盖层未出现');
  assert.strictEqual(app.state.ad.mode, 'mock');
  app.debug().finishAd();
  app.render();
  assert.strictEqual(app.state.levelResult.dailyWinDoubled, true);
  assert.strictEqual(app.state.dailyWinClaimed, true);
  assert.ok(app.game.gold >= before + 320, '每日首胜奖励未入账');
  assert.ok(!findButton('adDailyWin'), '领取后不应再出现按钮');
});

test('皮肤试用 / 离线上限：广告看完才生效', function () {
  app.state.modal = 'skins';
  app.render();
  var trial = findButton('skin:iron');
  assert.ok(trial && trial.action === 'skinTrial', '未解锁皮肤缺少试用入口');
  tap(trial.x + trial.w / 2, trial.y + trial.h / 2);
  assert.strictEqual(app.state.ad.active, true);
  app.debug().finishAd();
  assert.strictEqual(app.game.trialSkin, 'iron');

  app.state.modal = 'offline';
  app.state.offlineCapUsed = false;
  app.state.offline = { seconds: 3600, cappedSeconds: 3600, capped: false, capSeconds: 7200, gold: 5000, rate: 10 };
  app.state.offlineCapReward = { seconds: 3600, cappedSeconds: 3600, capped: false, capSeconds: 28800, gold: 12000, rate: 10 };
  app.render();
  var off = findButton('adOfflineCap');
  assert.ok(off, '离线弹窗缺少上限提升广告');
  assert.ok(!findButton('adOffline'), '不应再有离线收益翻倍');
  var before = app.game.gold;
  tap(off.x + off.w / 2, off.y + off.h / 2);
  app.debug().finishAd();
  assert.strictEqual(app.state.offlineCapUsed, true);
  assert.ok(app.game.gold >= before + 7000, '离线差额未补发');
  app.state.modal = null;
});

test('存档写入 tt 存储，版本 v5 且带关卡进度 / 新手任务 / 星途', function () {
  app.debug().save();
  var raw = store['slap-storm.save.v1'];
  assert.ok(raw, '未写入存档');
  var data = JSON.parse(raw);
  assert.strictEqual(data.v, 5);
  assert.ok(data.daily && typeof data.daily.lastDay === 'string');
  assert.ok(Array.isArray(data.tutorial), '缺少新手任务记录');
  assert.ok(Array.isArray(data.starClaims), '缺少星途领取记录');
  assert.ok(data.gold >= 0);
  assert.ok(data.upgrades.palmSpeed >= 1);
  assert.ok(data.progress && data.progress.unlocked >= 1);
  assert.ok(data.lastSeen > 0);
});

test('tt 环境：新手任务推进与星途奖励领取，弹窗可绘制', function () {
  var game = app.game;
  app.state.modal = null;
  game.progress.unlocked = 4;
  app.debug().startLevel(0);
  game.manualEnergy = 3;
  game.villagers = [];
  app.debug().spawn('normal', 0, 2.2);
  app.debug().manual(0, 2.2, 1);
  assert.strictEqual(game.tutorial.light, true, '轻掌未完成新手第 1 步');
  game.manualEnergy = 3;
  app.debug().spawn('normal', 0, 2.2);
  app.debug().manual(0, 2.2, 2);
  assert.strictEqual(game.tutorial.heavy, true, '重掌未完成新手第 2 步');
  app.render();

  for (var i = 1; i <= 10; i++) game.progress.cleared[i] = { stars: 3, bestTime: 10 };
  game.stats.stars = game.starsTotal();
  app.debug().open('starRoad');
  app.render();
  var claim = findButton('star:30');
  assert.ok(claim && claim.disabled === false, '30 星星途应可领取');
  var before = game.gold;
  tap(claim.x + claim.w / 2, claim.y + claim.h / 2);
  assert.strictEqual(game.starClaims[30], true);
  assert.ok(game.gold >= before + app.game.cfg.starRoad[0].gold, '星途金币未到账');
  app.render();
  assert.strictEqual(findButton('star:30').disabled, true, '领取后应置灰');
  app.state.modal = null;
});

test('切后台自动暂停并保存；暂停弹窗提供关卡地图', function () {
  app.state.modal = null;
  if (hideCb) hideCb();
  assert.strictEqual(app.state.modal, 'pause');
  app.render();
  assert.ok(findButton('resume'), '暂停弹窗缺少继续按钮');
  assert.ok(findButton('toLevels'), '暂停弹窗缺少关卡地图');
  assert.ok(findButton('retry'), '暂停弹窗缺少重打本关');
});

test('所有弹窗在 tt 画布下可绘制（含通关 / 失败结算）', function () {
  var modals = ['achievements', 'skins', 'help', 'pause', 'prestige'];
  for (var i = 0; i < modals.length; i++) {
    app.debug().open(modals[i]);
    app.render();
    assert.ok(app.hud.buttons.length >= 1, modals[i] + ' 弹窗无按钮');
  }
  app.debug().open('clear');
  app.state.levelResult = {
    level: app.game.level, index: 0, stars: 3, time: 12.3,
    killGold: 800, reward: 320, bestCombo: 12, first: true
  };
  app.render();
  assert.ok(findButton('next') || findButton('toLevels'), '通关弹窗缺少继续入口');
  assert.ok(findButton('retry'), '通关弹窗缺少重打');
  app.debug().open('fail');
  app.state.levelResult = {
    level: app.game.level, index: 0, reason: 'timeout', progress: 3, levelGold: 100
  };
  app.render();
  assert.ok(findButton('retry'), '失败弹窗缺少重试');
  app.debug().open('offline');
  app.state.offline = { seconds: 7200, cappedSeconds: 7200, capped: true, gold: 12345, rate: 10 };
  app.render();
  assert.ok(findButton('collect'), '离线弹窗缺少领取按钮');
  app.debug().open(null);
  app.render();
});

test('皮肤按星星解锁，未达标拒绝', function () {
  var g = app.game;
  var old = g.progress.cleared;
  g.progress.cleared = {};
  assert.strictEqual(g.setSkin('iron'), false);
  var eight = {};
  for (var i = 1; i <= 8; i++) eight[i] = { stars: 3 };
  g.progress.cleared = eight;
  assert.strictEqual(g.setSkin('iron'), true);
  assert.strictEqual(g.skin, 'iron');
  g.progress.cleared = old;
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
  assert.strictEqual(freshApp.state.screen, 'levels');
  assert.strictEqual(freshApp.state.modal, 'offline');
  freshApp.render();
  var cbtn = null;
  for (var q = 0; q < freshApp.hud.buttons.length; q++) {
    if (freshApp.hud.buttons[q].id === 'collect') cbtn = freshApp.hud.buttons[q];
  }
  assert.ok(cbtn, '离线弹窗未展示');

  var saved = JSON.parse(store['slap-storm.save.v1']);
  assert.ok(saved.lastSeen > data.lastSeen, '离线结算后未立即更新 lastSeen');
});

test('连打多关不崩溃，状态有限且巴掌数量一致', function () {
  var g = app.game;
  app.debug().step(60);
  assert.strictEqual(g.palms.length, g.palmCount());
  assert.ok(isFinite(g.gold) && g.gold >= 0);
  assert.ok(g.villagers.length <= g.cfg.villager.maxAlive);
  app.render();
  assert.ok(drawCalls.fillText > 100);
});

console.log('\ntt 冒烟：' + passed + ' 通过 / ' + failed + ' 失败');
if (failed) process.exit(1);

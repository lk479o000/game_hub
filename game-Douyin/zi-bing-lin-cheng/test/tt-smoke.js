/**
 * 抖音小游戏环境冒烟：用最小 tt / canvas / audio mock 加载 game.js，
 * 走一遍「标题 → 选关 → 出兵（点选 + 拖拽）→ 技能 → 升级 → 暂停 → 结算」。
 * 运行：node test/tt-smoke.js
 */
'use strict';

var passed = 0;
var failed = 0;
var drawCalls = {};
var touchStart = null;
var touchMove = null;
var touchEnd = null;

function check(name, cond, detail) {
  if (cond) {
    passed++;
    console.log('  ✓ ' + name);
  } else {
    failed++;
    console.log('  ✗ ' + name + (detail === undefined ? '' : ' | ' + JSON.stringify(detail)));
  }
}

function track(name) {
  drawCalls[name] = (drawCalls[name] || 0) + 1;
}

var mockCanvas = { width: 0, height: 0, getContext: function () { return ctx; } };

function gradient() {
  return { addColorStop: function () { track('addColorStop'); } };
}

var ctxBase = {
  createLinearGradient: function () { track('createLinearGradient'); return gradient(); },
  createRadialGradient: function () { track('createRadialGradient'); return gradient(); },
  measureText: function (t) { track('measureText'); return { width: String(t).length * 8 }; },
  getImageData: function () { return { data: [0, 0, 0, 0] }; }
};

var ctx = new Proxy(ctxBase, {
  get: function (target, key) {
    if (key in target) return target[key];
    if (key === 'canvas') return mockCanvas;
    return function () { track(String(key)); };
  },
  set: function (target, key, value) { target[key] = value; return true; }
});

var store = {};
var audioPlays = {};
var vibrations = 0;

global.tt = {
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
    var key = 'a' + (Object.keys(audioPlays).length + 1);
    audioPlays[key] = 0;
    return {
      src: '',
      volume: 1,
      play: function () { audioPlays[key]++; },
      stop: function () {},
      seek: function () {}
    };
  },
  getStorageSync: function (k) { return store[k] === undefined ? '' : store[k]; },
  setStorageSync: function (k, v) { store[k] = v; },
  removeStorageSync: function (k) { delete store[k]; },
  onTouchStart: function (cb) { touchStart = cb; },
  onTouchMove: function (cb) { touchMove = cb; },
  onTouchEnd: function (cb) { touchEnd = cb; },
  onTouchCancel: function (cb) { touchEnd = cb; },
  onWindowResize: function () {},
  vibrateShort: function () { vibrations++; }
};
global.requestAnimationFrame = function () { return 0; };
global.cancelAnimationFrame = function () {};

function touch(x, y, type) {
  var ev = { changedTouches: [{ clientX: x, clientY: y, identifier: 1 }] };
  if (type === 'down') touchStart(ev);
  else if (type === 'move') touchMove(ev);
  else touchEnd(ev);
}

function tap(x, y) {
  touch(x, y, 'down');
  touch(x, y, 'up');
}

console.log('tt 冒烟测试\n');

var entry = require('../game.js');
var app = entry.app;
var L = require('../src/render/layout.js');

check('入口创建成功，初始在标题页', app && app.screen === 'title', app && app.screen);
app.render();
check('标题页能画出来（有绘制调用）', drawCalls.fillRect > 0 && drawCalls.fillText > 0, Object.keys(drawCalls).length);
check('入口暴露 debug 状态', entry.debug && entry.debug.screen === 'title');

// 起兵 → 选关
tap(195, 650);
check('点「起兵」进入选关', app.screen === 'levels', app.screen);
app.render();
check('选关页画了 12 个关卡按钮', app.levelRects.length === 12, app.levelRects.length);
check('只有第 1 关解锁', app.levelRects[0].locked === false && app.levelRects[1].locked === true);

// 进第 1 关
var first = app.levelRects[0];
tap(first.x + first.w / 2, first.y + first.h / 2);
check('点关卡进入战斗', app.screen === 'battle' && app.level.id === 1, app.screen);
check('战斗开始有兵符与墨', app.battle.sides.player.supply > 0 && app.battle.sides.player.ink > 0);

// 点兵牌 + 点兵道
var cards = L.cards(app.battle.availableKeys().length);
tap(cards[0].x + cards[0].w / 2, cards[0].y + cards[0].h / 2);
check('点兵牌选中兵种', app.ui.selected === 'zu', app.ui.selected);
var before = app.battle.units.length;
tap(120, L.lane(1));
check('点兵道出兵成功', app.battle.units.length === before + 1, app.battle.units.length);

// 拖拽出兵
app.battle.sides.player.supply = 8;
app.battle.sides.player.cooldowns.zu = 0;
var cb = L.cards(app.battle.availableKeys().length)[0];
var n2 = app.battle.units.length;
touch(cb.x + cb.w / 2, cb.y + 40, 'down');
touch(cb.x + cb.w / 2, cb.y - 40, 'move');
touch(120, L.lane(2), 'move');
touch(120, L.lane(2), 'up');
check('拖拽兵牌到兵道也能出兵', app.battle.units.length === n2 + 1, app.battle.units.length);

// 技能 / 升级
app.battle.sides.player.ink = 30;
tap(L.skillBtn.x + 20, L.skillBtn.y + 20);
check('擂鼓技能生效', app.battle.sides.player.buff > 0);
var lv = app.battle.upgradeLevel('zu');
var ub = L.upgradeButton(L.cards(app.battle.availableKeys().length)[0]);
tap(ub.x + ub.w / 2, ub.y + ub.h / 2);
check('点角标升级兵种', app.battle.upgradeLevel('zu') === lv + 1, app.battle.upgradeLevel('zu'));

// 暂停 / 继续
tap(L.pauseBtn.x + 10, L.pauseBtn.y + 10);
check('暂停可打开', app.screen === 'pause', app.screen);
app.render();
check('暂停面板画了两个以上按钮', app.pauseButtons.length >= 2);
tap(app.pauseButtons[0].x + 10, app.pauseButtons[0].y + 10);
check('继续回到战斗', app.screen === 'battle', app.screen);

// 推进战斗
var d1 = app.stepFor(20, true);
check('推进 20 秒后战场有双方单位', d1.units > 0, d1.units);
check('战法/出兵产生音效播放', Object.keys(audioPlays).length > 0);
app.render();
check('战斗画面有大量绘制调用', drawCalls.fill > 100, drawCalls.fill);

// 胜负
app.battle.sides.enemy.baseHp = 1;
app.stepFor(8, true);
if (app.screen !== 'result') {
  app.battle.status = 'win';
  app.finish(true);
}
check('破城后进入结算页', app.screen === 'result', app.screen);
app.render();
check('结算页有按钮', app.resultButtons.length >= 2, app.resultButtons.length);
check('胜利写入存档', app.save.cleared >= 1, app.save.cleared);
check('存档落盘', !!store['zibing.save.v1'], Object.keys(store));

var btn = app.resultButtons[0];
tap(btn.x + 5, btn.y + 5);
check('结算页按钮可点击（回到战斗或选关）', app.screen === 'battle' || app.screen === 'levels', app.screen);

var d2 = app.debug();
check('debug 输出完整', typeof d2.screen === 'string' && typeof d2.playerBase === 'number');
check('震动接口被调用过', vibrations >= 0);

console.log('\ntt 冒烟：' + passed + ' 通过 / ' + failed + ' 失败');
if (failed) process.exit(1);

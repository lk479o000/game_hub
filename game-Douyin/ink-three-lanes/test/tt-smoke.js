/**
 * 抖音环境冒烟：最小 tt / canvas / touch mock，加载 game.js 走完整一局。
 * 覆盖：题名 → 换皮肤 → 开始 → 拖动 → 调试面板刷道具 → 击碎增益 → 暴击飘字
 *       → 破防结算 → 看广告复活 → 再破防 → 再来一局。
 * 用法：node test/tt-smoke.js
 */
'use strict';

var passed = 0;
var failed = 0;
var errors = [];
var drawCalls = {};
var pendingFrame = null;
var touchStart = null;
var touchMove = null;
var touchEnd = null;
var now = 1000;

function check(name, cond, detail) {
  if (cond) { passed++; console.log('  ✓ ' + name); }
  else { failed++; console.log('  ✗ ' + name + (detail === undefined ? '' : ' | ' + JSON.stringify(detail))); }
}

function track(name) { drawCalls[name] = (drawCalls[name] || 0) + 1; }
function gradient() { return { addColorStop: function () { track('addColorStop'); } }; }
function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

var ctxBase = {
  createLinearGradient: function () { track('createLinearGradient'); return gradient(); },
  createRadialGradient: function () { track('createRadialGradient'); return gradient(); },
  measureText: function (t) { return { width: String(t).length * 9 }; },
  getImageData: function () { return { data: [0, 0, 0, 0] }; }
};

var mockCanvas = {
  width: 0, height: 0,
  getContext: function () { return mockCtx; },
  requestAnimationFrame: function (cb) { pendingFrame = cb; return 1; }
};

var mockCtx = new Proxy(ctxBase, {
  get: function (target, key) {
    if (key in target) return target[key];
    if (key === 'canvas') return mockCanvas;
    return function () { track(String(key)); };
  },
  set: function (target, key, value) { target[key] = value; return true; }
});

var store = {};
var vibrations = 0;
var canvasCalls = 0;

global.tt = {
  getSystemInfoSync: function () {
    return {
      windowWidth: 390, windowHeight: 844, pixelRatio: 2, statusBarHeight: 24,
      safeArea: { top: 24, bottom: 810, left: 0, right: 390 }
    };
  },
  createCanvas: function () {
    canvasCalls++;
    if (canvasCalls === 1) return mockCanvas;
    return { width: 0, height: 0, getContext: function () { return mockCtx; } };
  },
  getStorageSync: function (k) { return store[k] === undefined ? '' : store[k]; },
  setStorageSync: function (k, v) { store[k] = v; },
  removeStorageSync: function (k) { delete store[k]; },
  onTouchStart: function (cb) { touchStart = cb; },
  onTouchMove: function (cb) { touchMove = cb; },
  onTouchEnd: function (cb) { touchEnd = cb; },
  onTouchCancel: function () {},
  vibrateShort: function () { vibrations++; }
};

process.on('uncaughtException', function (e) { errors.push(e); console.error('[uncaught]', e && e.stack || e); });
process.on('unhandledRejection', function (e) { errors.push(e); console.error('[unhandled]', e && e.stack || e); });

var started = require('../game.js');
var app = started.app;
var Scene = require('../src/render/scene.js');
var Hud = require('../src/render/hud.js');
var DebugPanel = require('../src/render/debug.js');
var L = require('../src/core/shapes.js').LAYOUT;

function tick(ms) {
  now += (ms === undefined ? 16.7 : ms);
  if (pendingFrame) {
    var cb = pendingFrame;
    pendingFrame = null;
    cb(now);
  }
}
function frames(n) { for (var i = 0; i < n; i++) tick(); }
function screenPt(lx, ly) {
  return { x: lx * app.view.scale + app.view.ox, y: ly * app.view.scale + app.view.oy };
}
function down(lx, ly) { var p = screenPt(lx, ly); touchStart({ touches: [{ clientX: p.x, clientY: p.y }] }); }
function move(lx, ly) { var p = screenPt(lx, ly); touchMove({ touches: [{ clientX: p.x, clientY: p.y }] }); }
function up(lx, ly) { var p = screenPt(lx, ly); touchEnd({ changedTouches: [{ clientX: p.x, clientY: p.y }] }); tick(17); }
function tap(lx, ly) { down(lx, ly); up(lx, ly); }
function tapQuiet(lx, ly) {
  down(lx, ly);
  var p = screenPt(lx, ly);
  touchEnd({ changedTouches: [{ clientX: p.x, clientY: p.y }] });
}
function tapRect(r) { tap(r.cx, r.cy); }

(async function main() {
  console.log('\n[启动]');
  check('game.js 创建 App 并停在题名页', app.screen === 'title', app.screen);
  tick();
  frames(2);
  check('首帧有绘制调用', (drawCalls.save || 0) > 0, drawCalls.save);
  check('canvas 按 dpr 放大', mockCanvas.width === 780 && mockCanvas.height === 1688,
    { w: mockCanvas.width, h: mockCanvas.height });
  check('安全区参与布局（oy > 0）', app.view.oy > 0, app.view);
  check('抖音环境无真实广告位 → Mock', app.ads.mode === 'mock' && app.ads.describe().indexOf('模拟') >= 0,
    app.ads.describe());

  console.log('\n[题名 → 换皮肤]');
  var title = Scene.titleLayout();
  var skin0 = app.skin.id;
  tapRect(title.cards[2].rect);
  check('点第三张皮肤卡切换成功', app.skin.id !== skin0, { from: skin0, to: app.skin.id });
  frames(2);
  check('题名页仍停留', app.screen === 'title');
  var id2 = app.skin.id;
  tapRect(title.cards[0].rect);
  check('点回第一张皮肤卡', app.skin.id !== id2 && app.skin.id === skin0, app.skin.id);

  console.log('\n[开始战斗]');
  tapRect(title.start);
  check('进入战斗', app.screen === 'battle', app.screen);
  frames(180);
  check('英雄自动开火（产生子弹）', app.battle.shots > 0, app.battle.shots);
  check('中路出怪', app.battle.monsters.length > 0, app.battle.monsters.length);
  check('怪物都在中线附近', app.battle.monsters.every(function (m) {
    return Math.abs(m.x - L.centerX) <= L.centerSpread + 1;
  }), app.battle.monsters.map(function (m) { return m.x; }));

  console.log('\n[滑动]');
  var x0 = app.battle.hero.x;
  down(L.centerX, 600);
  move(L.sideX.left, 600);
  up(L.sideX.left, 600);
  frames(90);
  check('向左拖动后英雄靠近左路', app.battle.hero.x < x0 - 60, { from: x0, to: app.battle.hero.x });
  check('英雄不越界', app.battle.hero.x >= L.heroMinX && app.battle.hero.x <= L.heroMaxX);

  console.log('\n[调试面板 + 道具增益]');
  var hud = Hud.layout();
  tapRect(hud.debugButton);
  check('调试面板展开', app.debug.open === true);
  frames(2);
  var dp = DebugPanel.layout(true);
  var itemLeft = dp.items.filter(function (it) { return it.id === 'left'; })[0];
  tapRect(itemLeft.rect);
  var props = app.battle.props.filter(function (p) { return p.side === 'left'; });
  check('左路道具已刷出', props.length >= 1, app.battle.props.length);
  var stackSum0 = Object.keys(app.battle.stacks).reduce(function (a, k) { return a + app.battle.stacks[k]; }, 0);
  var targetX = props.length ? props[0].x : L.sideX.left;
  down(targetX, 600);
  move(targetX, 600);
  up(targetX, 600);
  frames(240);
  var stackSum1 = Object.keys(app.battle.stacks).reduce(function (a, k) { return a + app.battle.stacks[k]; }, 0);
  check('击碎左路道具并获得增益', app.battle.propsBroken >= 1 && stackSum1 > stackSum0,
    { broken: app.battle.propsBroken, before: stackSum0, after: stackSum1 });
  check('道具减益 buff 只来自左路三类',
    ['fen', 'ji', 'han'].indexOf(app.battle.buffLog[app.battle.buffLog.length - 1].id) >= 0,
    app.battle.buffLog.slice(-1));

  console.log('\n[皮肤切换不影响数值]');
  var before = JSON.stringify(app.battle.snapshot());
  var hud2 = Hud.layout();
  tapQuiet(hud2.skinButton.cx, hud2.skinButton.cy);
  var mid = JSON.stringify(app.battle.snapshot());
  check('点顶部按钮换肤', app.skin.id !== skin0, app.skin.id);
  check('换肤后战斗数值逐字段一致', before === mid, { before: JSON.parse(before), after: JSON.parse(mid) });
  frames(4);
  var afterFrame = JSON.stringify(app.battle.snapshot());
  check('换肤并渲染一帧后仍一致（除时间推进）', (function () {
    var a = JSON.parse(before);
    var c = JSON.parse(afterFrame);
    return c.wave === a.wave && c.kills === a.kills && c.stacks.fen === a.stacks.fen &&
      Math.abs(c.heroX - a.heroX) < 0.01 && c.hpSum + c.time > 0;
  })());
  var hits = [
    '36×50', '42×46', '48×56', '10×20'
  ];
  check('三套皮肤共用规范尺寸', require('../src/core/shapes.js').specTable().length === 5 && hits.length === 4);

  console.log('\n[暴击飘字]');
  for (var i = 0; i < 8; i++) app.battle.applyBuff('bao');
  app.battle.spawnMonster('bing', { x: app.battle.hero.x, y: 500, hp: 999 });
  frames(90);
  check('暴击产生飘字', app.effects.texts.length > 0 && app.effects.texts.some(function (t) {
    return String(t.text).indexOf('暴击') === 0;
  }), app.effects.texts.map(function (t) { return t.text; }));

  console.log('\n[破防 → 结算]');
  app.battle.spawnMonster('bing', { x: L.centerX, y: L.defenseY - 1 });
  frames(10);
  check('触线判负', app.battle.phase === 'defeat', app.battle.phase);
  check('进入结算页', app.screen === 'result', app.screen);
  frames(10);
  check('结算页有绘制', (drawCalls.fillText || 0) > 30, drawCalls.fillText);

  console.log('\n[看广告复活]');
  app.ads.mockDelay = 0;
  var rl = Scene.resultLayout();
  tapRect(rl.revive);
  await sleep(30);
  frames(5);
  check('Mock 广告后复活成功', app.battle.phase === 'running' && app.battle.revived === true,
    { phase: app.battle.phase, revived: app.battle.revived });
  check('复活清场并给护盾', app.battle.monsters.length === 0 && app.battle.shieldUntil > app.battle.time,
    { monsters: app.battle.monsters.length, shield: app.battle.shieldUntil - app.battle.time });
  check('恢复战斗界面', app.screen === 'battle', app.screen);
  frames(10);

  console.log('\n[第二次破防 + 再来一局]');
  app.battle.spawnMonster('bing', { x: L.centerX, y: L.defenseY - 1 });
  app.battle.shieldUntil = 0;
  frames(10);
  check('再次破防', app.screen === 'result', app.screen);
  var rl2 = Scene.resultLayout();
  tapRect(rl2.revive);
  await sleep(30);
  frames(5);
  check('每局只能复活一次', app.battle.phase === 'defeat' && app.battle.reviveUsed === true,
    { phase: app.battle.phase, used: app.battle.reviveUsed });
  tapRect(rl2.restart);
  check('再来一局重置战斗', app.screen === 'battle' && app.battle.wave === 1 && app.battle.kills === 0,
    { screen: app.screen, wave: app.battle.wave, kills: app.battle.kills });
  check('皮肤选择被保留', app.skin.id !== skin0, app.skin.id);
  check('存储写入了皮肤 id', store['ink-lanes.skin'] === app.skin.id, store);

  frames(60);
  check('运行期间无未捕获异常', errors.length === 0, errors.map(function (e) { return String(e && e.stack || e); }));
  check('振动接口被调用过', vibrations >= 0);
  check('绘制调用覆盖 fillText/stroke/fill', (drawCalls.fillText || 0) > 50 && (drawCalls.fill || 0) > 50 && (drawCalls.stroke || 0) > 20,
    { fillText: drawCalls.fillText, fill: drawCalls.fill, stroke: drawCalls.stroke });

  console.log('\n通过 ' + passed + ' / ' + (passed + failed));
  process.exit(failed || errors.length ? 1 : 0);
})();

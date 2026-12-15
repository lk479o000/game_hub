/**
 * 抖音小游戏环境冒烟：用最小 tt / canvas mock 加载 game.js，
 * 走一遍「题名 → 主页 → 关卡 → 匹配 → 两军对战 → 出战（拖拽/队列/重整）→ 暂停 → 结算 → 再战」。
 * 运行：node test/tt-smoke.js
 */
'use strict';

var passed = 0;
var failed = 0;
var errors = [];
var drawCalls = {};
var pendingFrame = null;
var touchStart = null, touchMove = null, touchEnd = null;
var now = 1000;

function check(name, cond, detail) {
  if (cond) { passed++; console.log('  ✓ ' + name); }
  else { failed++; console.log('  ✗ ' + name + (detail === undefined ? '' : ' | ' + JSON.stringify(detail))); }
}

function track(name) { drawCalls[name] = (drawCalls[name] || 0) + 1; }

function gradient() { return { addColorStop: function () { track('addColorStop'); } }; }

var ctxBase = {
  createLinearGradient: function () { track('createLinearGradient'); return gradient(); },
  createRadialGradient: function () { track('createRadialGradient'); return gradient(); },
  measureText: function (t) { return { width: String(t).length * 8 }; },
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

var mockCanvas = { width: 0, height: 0, getContext: function () { return ctx; } };

var store = {};
var audioPlays = 0;
var vibrations = 0;

global.tt = {
  getSystemInfoSync: function () {
    return {
      windowWidth: 390, windowHeight: 844, pixelRatio: 2, statusBarHeight: 24,
      safeArea: { top: 24, bottom: 810 }
    };
  },
  createCanvas: function () {
    var c = {
      width: 0, height: 0,
      getContext: function () { return ctx; },
      requestAnimationFrame: function (cb) { pendingFrame = cb; return 1; }
    };
    return c;
  },
  createInnerAudioContext: function () {
    return {
      src: '', volume: 1,
      play: function () { audioPlays++; },
      stop: function () {}, seek: function () {}
    };
  },
  getStorageSync: function (k) { return store[k] === undefined ? '' : store[k]; },
  setStorageSync: function (k, v) { store[k] = v; },
  removeStorageSync: function (k) { delete store[k]; },
  onTouchStart: function (cb) { touchStart = cb; },
  onTouchMove: function (cb) { touchMove = cb; },
  onTouchEnd: function (cb) { touchEnd = cb; },
  vibrateShort: function () { vibrations++; }
};

process.on('uncaughtException', function (e) { errors.push(e); });

var started = require('../game.js');
var app = started.app;

function tick(ms) {
  now += (ms === undefined ? 16.7 : ms);
  if (pendingFrame) {
    var cb = pendingFrame;
    pendingFrame = null;
    cb(now);
  }
}

function frames(n, dtMs) {
  for (var i = 0; i < n; i++) tick(dtMs);
}

function down(x, y) { touchStart({ touches: [{ clientX: x, clientY: y }] }); }
function move(x, y) { touchMove({ touches: [{ clientX: x, clientY: y }] }); }
function up(x, y) { touchEnd({ changedTouches: [{ clientX: x, clientY: y }] }); tick(17); }
function tap(x, y) { down(x, y); up(x, y); }

console.log('\n[启动]');
check('game.js 启动后停在题名页', app.screen === 'title', app.screen);
tick();
check('首帧绘制成功（有 save/restore 调用）', (drawCalls.save || 0) > 0, drawCalls.save);
check('题名页绘制了文字', (drawCalls.fillText || 0) > 3, drawCalls.fillText);

console.log('\n[题名 → 主页]');
tap(195, app.layouts.title.start.y);
check('点题名进入主页', app.screen === 'home', app.screen);
frames(3);
check('主页有绘制', (drawCalls.fillText || 0) > 10);

console.log('\n[主页 → 关卡 → 匹配]');
var home = app.layouts.home;
tap(home.stage.x, home.stage.y);
check('点中央据点进入关卡详情', app.screen === 'level', app.screen);
tap(app.layouts.level.pvp.x + 20, app.layouts.level.pvp.y + 20);
check('点两军对战进入匹配', app.screen === 'matching', app.screen);
frames(120);
check('匹配 1.6 秒后进入两军对战', app.screen === 'vs', app.screen);
frames(110);
check('对阵展示后进入战斗', app.screen === 'battle', app.screen);
check('战斗已生成战场与 AI', !!app.battle && !!app.battle.ai);
frames(10);

var sim = app.battle;
var lay = app.hudLay();
check('开局手牌 3 张', sim.sides.blue.hand.length === 3, sim.sides.blue.hand);
check('开局双方同墨（AI 无特权）', sim.sides.blue.ink === sim.sides.red.ink);

console.log('\n[战斗：拖拽出兵]');
sim.sides.blue.ink = 10;
var unitIdx = 0;
for (var hi = 0; hi < sim.sides.blue.hand.length; hi++) {
  if (require('../src/core/config.js').CARDS[sim.sides.blue.hand[hi]].cat === 'unit') { unitIdx = hi; break; }
}
var blueUnits0 = sim.units.filter(function (u) { return u.side === 'blue'; }).length;
down(lay.cards[unitIdx].x + lay.cards[unitIdx].w / 2, lay.cards[unitIdx].y + lay.cards[unitIdx].h / 2);
move(lay.w / 2, lay.field.field.y + lay.field.field.h * 0.62);
up(lay.w / 2, lay.field.field.y + lay.field.field.h * 0.62);
frames(3);
var blueUnits1 = sim.units.filter(function (u) { return u.side === 'blue'; }).length;
check('拖拽落点后出兵（或墨不足入队）', blueUnits1 > blueUnits0 || sim.sides.blue.queue.length > 0,
  { before: blueUnits0, after: blueUnits1, queue: sim.sides.blue.queue.length });
check('出牌后手牌仍是 3 张', sim.sides.blue.hand.length === 3);

console.log('\n[战斗：墨不够时进队列]');
sim.sides.blue.ink = 0;
var handCard = sim.sides.blue.hand[0];
down(lay.cards[0].x + lay.cards[0].w / 2, lay.cards[0].y + lay.cards[0].h / 2);
move(lay.w / 2, lay.field.field.y + lay.field.field.h * 0.5);
up(lay.w / 2, lay.field.field.y + lay.field.field.h * 0.5);
frames(2);
check('墨不足落入出兵队列', sim.sides.blue.queue.length >= 1, sim.sides.blue.queue.length);
var queueBefore = sim.sides.blue.queue.length;
frames(400);
check('回墨后队列自动执行', sim.sides.blue.queue.length < queueBefore || sim.units.length > 0);

console.log('\n[战斗：重整手牌]');
sim.sides.blue.ink = 10;
var beforeHand = sim.sides.blue.hand.join(',');
tap(lay.refresh.x, lay.refresh.y);
frames(2);
check('重整手牌消耗 1 墨', Math.abs(sim.sides.blue.ink - 9) < 0.3, sim.sides.blue.ink);
check('重整后手牌变化', sim.sides.blue.hand.join(',') !== beforeHand, sim.sides.blue.hand);

console.log('\n[战斗：暂停 / 继续]');
tap(lay.pause.x, lay.pause.y);
check('点暂停打开中军帐', app.modal === 'pause', app.modal);
frames(10);
tap(app.layouts.pause.resume.x + 20, app.layouts.pause.resume.y + 20);
check('点继续关闭暂停', app.modal === null, app.modal);

console.log('\n[战斗：据点与墨效]');
var node = sim.nodes[0];
var bx = lay.field.ox + node.x * lay.field.scale;
var by = lay.field.oy + node.y * lay.field.scale;
check('据点在战场范围内', bx > 0 && by > 0 && bx < lay.w && by < lay.h);
var sawFx = (drawCalls.arc || 0) > 0 && (drawCalls.fill || 0) > 0;
check('战场绘制了墨团/圆环/兵', sawFx);

console.log('\n[战斗：直接破城 → 结算]');
sim.sides.red.coreHp = 1;
sim.sides.blue.ink = 10;
var core = sim.sides.red.core;
var unit = {
  id: 99999, side: 'blue', cls: 'shield', ink: 5, maxInk: 5,
  x: core.x, y: core.y + 10, tx: core.x, ty: core.y + 10,
  phase: 'assault', target: 'core', speed: 0, range: 24,
  engaged: false, flash: 0, bob: 0, buffT: 0
};
sim.units.push(unit);
frames(90);
check('敌城被破后进入结算', app.modal === 'result' && sim.status === 'win', { modal: app.modal, status: sim.status });
check('结算记录胜场', app.save.data.wins >= 1, app.save.data.wins);
check('解锁下一关', app.save.data.unlocked >= 2, app.save.data.unlocked);
frames(3);
check('结算界面绘制了“胜”', (drawCalls.fillText || 0) > 40);

console.log('\n[结算 → 再战 → 主页]');
tap(app.layouts.result.again.x + 20, app.layouts.result.again.y + 20);
frames(5);
check('点再战重开同一关', app.screen === 'battle' && app.modal === null && app.battle.status === 'running', { screen: app.screen, modal: app.modal });
tap(app.hudLay().pause.x, app.hudLay().pause.y);
frames(2);
tap(app.layouts.pause.quit.x + 20, app.layouts.pause.quit.y + 20);
frames(3);
check('暂停里可退回主页', app.screen === 'home', app.screen);

console.log('\n[主页弹窗]');
tap(home.sideBtns[0].x + 10, home.sideBtns[0].y + 10);
check('打开设置', app.modal === 'settings', app.modal);
frames(2);
tap(app.layouts.settings.sound.x + 20, app.layouts.settings.sound.y + 20);
check('音效开关可切换', app.save.data.sound === false, app.save.data.sound);
tap(app.layouts.settings.close.x + 20, app.layouts.settings.close.y + 20);
check('关闭设置', app.modal === null, app.modal);
tap(home.sideBtns[1].x + 10, home.sideBtns[1].y + 10);
check('打开战报', app.modal === 'log', app.modal);
tap(app.layouts.log.close.x + 20, app.layouts.log.close.y + 20);
tap(home.sideBtns[2].x + 10, home.sideBtns[2].y + 10);
check('打开排行榜', app.modal === 'rank', app.modal);
tap(app.layouts.rank.close.x + 20, app.layouts.rank.close.y + 20);
tap(home.daily.x + 10, home.daily.y + 10);
check('打开每日奖励', app.modal === 'daily', app.modal);
frames(2);
tap(app.layouts.daily.claim.x + 20, app.layouts.daily.claim.y + 20);
frames(2);
check('领取每日奖励后关闭', app.modal === null, app.modal);

console.log('\n[存档]');
var saved = JSON.parse(store['ink-siege.save.v1'] || '{}');
check('进度写入 tt storage', saved.unlocked >= 2 && saved.wins >= 1, saved);

console.log('\n[稳定性]');
check('无未捕获异常', errors.length === 0, errors.map(function (e) { return e.message; }));
check('音效被调用', audioPlays > 0, audioPlays);
check('震动反馈被调用', vibrations > 0, vibrations);
check('debug() 可用', !!app.debug() && app.debug().levelId >= 1);

console.log('\n────────────────────────');
console.log('通过 ' + passed + ' 项，失败 ' + failed + ' 项');
if (failed > 0 || errors.length) process.exit(1);

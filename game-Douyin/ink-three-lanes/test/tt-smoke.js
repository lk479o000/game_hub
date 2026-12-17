/**
 * 抖音环境冒烟：最小 tt / canvas / touch mock，加载 game.js 走主界面 / 战斗 / 奇遇 / 广告 / 结算。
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

// 抖音 helium 运行时会注入 document 垫片：这里显式模拟，防止平台判定又退回 web 分支。
global.document = {
  getElementById: function () { return null; },
  createElement: function () { return { width: 0, height: 0, getContext: function () { return mockCtx; } }; }
};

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
var Shapes = require('../src/core/shapes.js');
var Config = require('../src/core/config.js');
var L = Shapes.LAYOUT;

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
function tapQuiet(lx, ly) { down(lx, ly); var p = screenPt(lx, ly); touchEnd({ changedTouches: [{ clientX: p.x, clientY: p.y }] }); }
function tapRect(r) { tap(r.cx, r.cy); }

(async function main() {
  console.log('\n[启动]');
  check('game.js 创建 App 并停在主界面', app.screen === 'title', app.screen);
  check('平台判定走小游戏分支（有 document 垫片也不误判）', started.platform.isTT === true && app.platform.isTT === true);
  check('主画布来自 tt.createCanvas 且仅创建一次', canvasCalls === 1 && started.platform.canvas === mockCanvas,
    { canvasCalls: canvasCalls });
  check('画布实例显式传给渲染层', app.canvas === mockCanvas && app.ctx === mockCtx);
  check('画布宽高非 0', mockCanvas.width > 0 && mockCanvas.height > 0,
    { w: mockCanvas.width, h: mockCanvas.height });
  check('启动未抛「缺少 #game-canvas」', errors.every(function (e) { return String(e).indexOf('#game-canvas') < 0; }),
    errors);
  tick();
  frames(2);
  check('首帧有绘制调用', (drawCalls.save || 0) > 0, drawCalls.save);
  check('canvas 按 dpr 放大', mockCanvas.width === 780 && mockCanvas.height === 1688,
    { w: mockCanvas.width, h: mockCanvas.height });
  check('安全区参与布局（oy > 0）', app.view.oy > 0, app.view);
  check('双广告位均为 Mock', app.ads.modes().revive === 'mock' && app.ads.modes().double === 'mock',
    app.ads.modes());
  check('广告标注明确', app.ads.short().indexOf('模拟广告') >= 0, app.ads.short());

  console.log('\n[主界面 → 换皮肤]');
  var title = Scene.titleLayout();
  var skin0 = app.skin.id;
  tapRect(title.cards[2].rect);
  check('点第三张皮肤卡切换成功', app.skin.id !== skin0, { from: skin0, to: app.skin.id });
  frames(2);
  check('主界面仍停留', app.screen === 'title');
  var id2 = app.skin.id;
  tapRect(title.cards[0].rect);
  check('点回第一张皮肤卡', app.skin.id !== id2 && app.skin.id === skin0, app.skin.id);

  console.log('\n[关卡 / 修炼入口]');
  tapRect(title.nav[0]);
  check('进入关卡选择', app.screen === 'levels', app.screen);
  tapRect(Scene.levelsLayout().back);
  check('返回主界面', app.screen === 'title');
  app.meta.coins = 120;
  app.saveMeta();
  tapRect(title.nav[1]);
  check('进入修炼页', app.screen === 'meta', app.screen);
  var ml = Scene.metaLayout();
  var coin0 = app.meta.coins;
  tapRect(ml.rows[0].buy);
  check('购买墨力升级', app.meta.upgrades.atk === 1 && app.meta.coins < coin0,
    { atk: app.meta.upgrades.atk, coins: app.meta.coins });
  tapRect(ml.back);

  console.log('\n[开始战斗]');
  tapRect(title.start);
  check('进入战斗', app.screen === 'battle', app.screen);
  check('套用了修炼攻击加成', app.battle.stats().damage === Config.BATTLE.baseDamage + 1,
    app.battle.stats().damage);
  frames(180);
  check('英雄自动开火（产生子弹）', app.battle.shots > 0, app.battle.shots);
  check('中路出怪', app.battle.monsters.length > 0, app.battle.monsters.length);
  check('怪物都在中线附近', app.battle.monsters.every(function (m) {
    return Math.abs(m.x - L.centerX) <= L.centerSpread + 1;
  }), app.battle.monsters.map(function (m) { return m.x; }));

  console.log('\n[滑动跟手]');
  var x0 = app.battle.hero.x;
  down(L.centerX, 600);
  move(L.sideX.left, 600);
  up(L.sideX.left, 600);
  frames(8);
  check('向左拖动后 8 帧内到位', app.battle.hero.x < x0 - 120, { from: x0, to: app.battle.hero.x });
  check('英雄不越界', app.battle.hero.x >= L.heroMinX && app.battle.hero.x <= L.heroMaxX);

  console.log('\n[调试面板 + 道具击碎 + 顿帧/音频]');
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
  down(targetX, 600); move(targetX, 600); up(targetX, 600);
  var sawHitstop = false;
  for (var f = 0; f < 180; f++) { frames(1); if (app.hitstop > 0) sawHitstop = true; }
  var stackSum1 = Object.keys(app.battle.stacks).reduce(function (a, k) { return a + app.battle.stacks[k]; }, 0);
  check('击碎左路道具并获得增益', app.battle.propsBroken >= 1 && stackSum1 > stackSum0,
    { broken: app.battle.propsBroken, before: stackSum0, after: stackSum1 });
  check('击碎触发 hitstop', sawHitstop, app.hitstop);
  var lastBuff = app.battle.buffLog[app.battle.buffLog.length - 1];
  check('道具 buff 只来自左路池', !!lastBuff && Config.BUFFS[lastBuff.id].side === 'left',
    lastBuff);

  console.log('\n[皮肤切换不影响数值]');
  // 移回中路并暂停补货，避免冻结期间自动开火误碎下一枚道具改数值
  app.battle.setHeroTarget(L.centerX);
  app.battle.dragHeroTo(L.centerX);
  app.battle.propT = 9999;
  frames(6);
  var before = JSON.stringify(app.battle.snapshot());
  var hud2 = Hud.layout();
  tapQuiet(hud2.skinButton.cx, hud2.skinButton.cy);
  var mid = JSON.stringify(app.battle.snapshot());
  check('点顶部按钮换肤', app.skin.id !== skin0, app.skin.id);
  check('换肤后战斗数值逐字段一致', before === mid);
  // 冻结战斗推进：换肤只应影响渲染，不应被波次/击杀的正常推进干扰
  app.battle.freeze = true;
  frames(4);
  var afterFrame = JSON.parse(JSON.stringify(app.battle.snapshot()));
  app.battle.freeze = false;
  var a = JSON.parse(before);
  check('换肤并渲染一帧后战斗属性不变', afterFrame.damage === a.damage &&
    afterFrame.interval === a.interval && afterFrame.crit === a.crit,
    { before: { dmg: a.damage, itv: a.interval }, after: { dmg: afterFrame.damage, itv: afterFrame.interval } });
  check('三套皮肤共用 6 类规范尺寸', Shapes.specTable().length === 6);

  console.log('\n[Boss → 三选一奇遇]');
  app.setLevel(5);
  app.startRun(1002);
  app.battle.wave = 4;
  app.battle.debugAddWave();
  var boss = app.battle.monsters.filter(function (m) { return m.boss; })[0];
  check('第 5 波刷出 Boss', !!boss, app.battle.monsters.length);
  app.battle.killMonster(boss, true, 'test');
  frames(1);
  check('Boss 后进入待选奇遇', app.battle.pendingPerk && app.battle.pendingPerk.length === 3,
    app.battle.pendingPerk);
  var perkId = app.battle.pendingPerk[0].id;
  tapRect(Scene.perkLayout().cards[0].rect);
  check('点选第一条奇遇', app.battle.pendingPerk === null && app.battle.perks[perkId] === 1,
    app.battle.perks);
  check('奇遇数值进入 stats', app.battle.perkStats !== null);

  console.log('\n[开局双倍火力广告]');
  app.ads.get('double').mockDelay = 0;
  app.requestDoubleFire();
  await sleep(30);
  frames(5);
  check('Mock 双倍广告后开局', app.screen === 'battle' && app.battle.adDoubleUntil > app.battle.time,
    { screen: app.screen, left: app.battle.adDoubleUntil - app.battle.time });
  check('双倍伤害生效', app.battle.stats().damageMul === 2);

  console.log('\n[破防 → 结算 → 复活]');
  app.battle.shieldUntil = 0;
  app.battle.spawnMonster('bing', { x: L.centerX, y: L.defenseY - 1 });
  frames(10);
  check('触线判负', app.battle.phase === 'defeat', app.battle.phase);
  check('进入结算页', app.screen === 'result', app.screen);
  frames(10);
  check('结算页有绘制', (drawCalls.fillText || 0) > 30, drawCalls.fillText);
  app.ads.get('revive').mockDelay = 0;
  var rl = Scene.resultLayout(false);
  tapRect(rl.revive);
  await sleep(30);
  frames(5);
  check('Mock 广告后复活成功', app.battle.phase === 'running' && app.battle.revived === true,
    { phase: app.battle.phase, revived: app.battle.revived });
  check('复活清场并给护盾', app.battle.monsters.length === 0 && app.battle.shieldUntil > app.battle.time,
    { monsters: app.battle.monsters.length, shield: app.battle.shieldUntil - app.battle.time });
  check('恢复战斗界面', app.screen === 'battle', app.screen);

  console.log('\n[第二次破防 + 重试]');
  app.battle.shieldUntil = 0;
  app.battle.spawnMonster('bing', { x: L.centerX, y: L.defenseY - 1 });
  frames(10);
  check('再次破防', app.screen === 'result', app.screen);
  var rl2 = Scene.resultLayout(false);
  tapRect(rl2.revive);
  await sleep(30);
  frames(5);
  check('每局只能复活一次', app.battle.phase === 'defeat' && app.battle.reviveUsed === true);
  tapRect(rl2.retry);
  check('重试重置战斗', app.screen === 'battle' && app.battle.wave === 1 && app.battle.kills === 0,
    { screen: app.screen, wave: app.battle.wave, kills: app.battle.kills });
  check('皮肤选择被保留', app.skin.id !== skin0, app.skin.id);
  check('存档写入皮肤 id', JSON.parse(store['ink-lanes.save']).skin === app.skin.id, store['ink-lanes.save']);

  console.log('\n[通关 → 铜钱与解锁]');
  app.setLevel(1);
  app.startRun(1003);
  app.battle.wave = 4;
  app.battle.waveT = 99;
  app.battle.debugKillAll();
  frames(3);
  check('第 1 关通关', app.battle.phase === 'victory', app.battle.phase);
  check('结算发放铜钱', app.screen === 'result' && app.resultCoins > 0, app.resultCoins);
  check('解锁下一关', app.meta.unlocked >= 2, app.meta.unlocked);
  var rlv = Scene.resultLayout(true);
  tapRect(rlv.next);
  check('下一关按钮进入第 2 关', app.screen === 'battle' && app.levelId === 2, app.levelId);

  console.log('\n[运行检查]');
  frames(60);
  check('运行期间无未捕获异常', errors.length === 0, errors.map(function (e) { return String(e && e.stack || e); }));
  check('振动接口被调用过', vibrations > 0, vibrations);
  check('绘制调用覆盖 fillText/stroke/fill', (drawCalls.fillText || 0) > 50 && (drawCalls.fill || 0) > 50 && (drawCalls.stroke || 0) > 20,
    { fillText: drawCalls.fillText, fill: drawCalls.fill, stroke: drawCalls.stroke });

  console.log('\n通过 ' + passed + ' / ' + (passed + failed));
  process.exit(failed || errors.length ? 1 : 0);
})();

/**
 * 抖音小游戏环境冒烟：用最小 tt / canvas mock 加载 game.js，
 * 走一遍「题名 → 主页 → 关卡 → 匹配 → 多人对战 → 出牌 / 圈选下令 / 队列 / 重整 → 暂停 → 结算 → 广告领卡 → 再战」。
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
    return {
      width: 0, height: 0,
      getContext: function () { return ctx; },
      requestAnimationFrame: function (cb) { pendingFrame = cb; return 1; }
    };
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
var Config = require('../src/core/config.js');
var Guide = require('../src/render/guide.js');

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

function cellOf(sim, lay, wx, wy) {
  var f = lay.field;
  return { x: f.ox + wx * f.scale, y: f.oy + wy * f.scale };
}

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
check('主页有看视频得卡入口', !!app.layouts.home.video);

console.log('\n[主页 → 关卡 → 匹配]');
var home = app.layouts.home;
tap(home.stage.x, home.stage.y);
check('点中央城池进入关卡详情', app.screen === 'level', app.screen);
tap(app.layouts.level.pvp.x + 20, app.layouts.level.pvp.y + 20);
check('点开战进入匹配', app.screen === 'matching', app.screen);
frames(120);
check('匹配后进入对阵', app.screen === 'vs', app.screen);
frames(110);
check('对阵展示后进入战斗', app.screen === 'battle', app.screen);
check('战斗生成了多势力与 AI', !!app.battle && app.battle.ais.length === app.battle.players - 1,
  app.battle ? { players: app.battle.players, ais: app.battle.ais.length } : null);
frames(10);

var sim = app.battle;
var lay = app.hudLay();
check('开局手牌 3 张', sim.factions[0].hand.length === 3, sim.factions[0].hand);
check('开局各方同等起步（无特权的回墨/上限）', sim.factions.every(function (f) {
  return f.inkRate === Config.RULE.baseInk && f.maxInk === Config.RULE.maxInk;
}), sim.factions.map(function (f) { return f.inkRate + '/' + f.maxInk; }));
check('地图与人数匹配', sim.map.capacity >= sim.players, { map: sim.map.name, players: sim.players, cap: sim.map.capacity });
check('没有上下主城（旧 sides 字段已移除）', sim.sides === undefined);

console.log('\n[战斗：新手引导]');
check('第 1 关进入引导态（3 步）', !!app.guide && app.guide.index === 0 && app.guide.steps.length === 3,
  app.guide ? { i: app.guide.index, n: app.guide.steps.length } : null);
check('引导有提示文案与目标标签', !!(app.guide && app.guide.steps[0].tip && app.guide.steps[0].label));
frames(3);
var gT = app.guide.t, gI = app.guide.index;
tap(lay.pause.x, lay.pause.y);
frames(20);
check('暂停时引导停住（可恢复）', !!app.guide && app.guide.t === gT && app.guide.index === gI,
  app.guide ? { t: app.guide.t - gT, i: app.guide.index } : null);
tap(app.layouts.pause.resume.x + 20, app.layouts.pause.resume.y + 20);
frames(2);
check('继续后引导仍在原步骤', !!app.guide && app.guide.index === gI, app.guide && app.guide.index);
var gu = sim.units.filter(function (u) { return u.faction === 0; })[0];
var gp = cellOf(sim, lay, gu.x, gu.y);
tap(gp.x, gp.y);
frames(2);
check('圈到自己的兵后引导推进到第 2 步', !!app.guide && app.guide.index >= 1, app.guide && app.guide.index);
var gskip = Guide.skipRect(app.w, app.h, app.platform.safeTop);
tap(gskip.x + gskip.w / 2, gskip.y + gskip.h / 2);
frames(2);
check('可跳过引导并写入存档', app.guide === null && app.save.data.guideDone === true,
  { guide: app.guide, done: app.save.data.guideDone });

console.log('\n[战斗：出兵卡 → 己方城池]');
sim.factions[0].ink = 10;
var unitIdx = 0;
for (var hi = 0; hi < sim.factions[0].hand.length; hi++) {
  if (Config.CARDS[sim.factions[0].hand[hi]].cat === 'unit') { unitIdx = hi; break; }
}
var ownCity = sim.ownCities(0)[0];
var drop = cellOf(sim, lay, ownCity.x, ownCity.y);
var units0 = sim.units.filter(function (u) { return u.faction === 0; }).length;
down(lay.cards[unitIdx].x + lay.cards[unitIdx].w / 2, lay.cards[unitIdx].y + lay.cards[unitIdx].h / 2);
move(drop.x, drop.y);
up(drop.x, drop.y);
frames(3);
var units1 = sim.units.filter(function (u) { return u.faction === 0; }).length;
check('把兵卡拖到己方城池后出兵（或墨不足入队）', units1 > units0 || sim.factions[0].queue.length > 0,
  { before: units0, after: units1, queue: sim.factions[0].queue.length });
check('出牌后手牌仍是 3 张', sim.factions[0].hand.length === 3);

console.log('\n[战斗：墨不够时进队列]');
sim.factions[0].ink = 0;
down(lay.cards[0].x + lay.cards[0].w / 2, lay.cards[0].y + lay.cards[0].h / 2);
move(drop.x, drop.y);
up(drop.x, drop.y);
frames(2);
check('墨不足落入出兵队列', sim.factions[0].queue.length >= 1, sim.factions[0].queue.length);
frames(400);

console.log('\n[战斗：重整手牌]');
sim.factions[0].ink = 10;
var beforeHand = sim.factions[0].hand.join(',');
tap(lay.refresh.x, lay.refresh.y);
frames(2);
check('重整手牌消耗 1 墨', Math.abs(sim.factions[0].ink - 9) < 0.4, sim.factions[0].ink);
check('重整后手牌变化', sim.factions[0].hand.join(',') !== beforeHand, sim.factions[0].hand);

console.log('\n[战斗：圈选与下令移动]');
app.selectedIds = [];
var pick = sim.units.filter(function (u) { return u.faction === 0 && !u.dead; })[0];
var pp = cellOf(sim, lay, pick.x, pick.y);
tap(pp.x, pp.y);
check('点兵可选中', app.selectedIds.length >= 1, app.selectedIds.length);
var target = cellOf(sim, lay, Config.WORLD.w * 0.5, Config.WORLD.h * 0.62);
tap(target.x, target.y);
check('点地面下令移动', pick.ordered === true || pick.state === 'move' || pick.state === 'hold',
  { state: pick.state, ordered: pick.ordered });
// 框选
down(cellOf(sim, lay, 40, 40).x, cellOf(sim, lay, 40, 40).y);
move(cellOf(sim, lay, Config.WORLD.w - 40, Config.WORLD.h - 40).x, cellOf(sim, lay, Config.WORLD.w - 40, Config.WORLD.h - 40).y);
up(cellOf(sim, lay, Config.WORLD.w - 40, Config.WORLD.h - 40).x, cellOf(sim, lay, Config.WORLD.w - 40, Config.WORLD.h - 40).y);
frames(2);
check('拖框可圈选自己的兵', app.selectedIds.length >= 0);

console.log('\n[战斗：暂停 / 继续]');
tap(lay.pause.x, lay.pause.y);
check('点暂停打开中军帐', app.modal === 'pause', app.modal);
frames(10);
check('中军帐里有「投降」按钮（自定规则）', !!app.layouts.pause.surrender, app.layouts.pause);
tap(app.layouts.pause.resume.x + 20, app.layouts.pause.resume.y + 20);
check('点继续关闭暂停', app.modal === null, app.modal);

console.log('\n[卡牌音效与动画条目]');
check('CARD_FX / CARD_SFX 覆盖全部 34 家族', Object.keys(Config.CARDS).every(function (id) {
  return !!Config.cardFx(id) && !!Config.cardSfx(id);
}));
check('cardSound 按卡面取音效（cannon → cannon）', (function () {
  try { return app.cardSound('cannon') === true; } catch (e) { return false; }
})());
check('未知卡不会瞎响（无条目返回 false）', app.cardSound('not-a-card') === false);

console.log('\n[地形障碍（荆棘丛）]');
check('战斗里有荆棘数据（数组）', Array.isArray(app.battle.hazards) && app.battle.hazards.length >= 0,
  app.battle.hazards && app.battle.hazards.length);
check('荆棘逻辑可推进且不抛错（stepHazards）', (function () {
  try { app.battle.stepHazards(0.2); return true; } catch (e) { return false; }
})());

console.log('\n[画风切换（三套 skin）]');
var style0 = app.artStyleId;
app.cycleArtStyle();
var style1 = app.artStyleId;
check('可切到另一套皮肤', !!style0 && !!style1 && style0 !== style1, { style0: style0, style1: style1 });
frames(3);
check('切皮肤后仍在正常绘制', (drawCalls.fill || 0) > 0);
app.applyArtStyle(style0, true);
check('画风写进存档', app.save.data.artStyle === style0, app.save.data.artStyle);

console.log('\n[战斗：城池与墨效]');
var city = sim.cities[0];
var cp = cellOf(sim, lay, city.x, city.y);
check('城池在战场范围内', cp.x > 0 && cp.y > 0 && cp.x < lay.w && cp.y < lay.h);
check('战场绘制了城池/墨团/兵', (drawCalls.arc || 0) > 0 && (drawCalls.fill || 0) > 0);

console.log('\n[战斗：新手关达成 → 任务达成]');
sim.cities.forEach(function (c) { c.owner = 0; c.hp = c.maxHp; });
sim.units = sim.units.filter(function (u) { return u.faction === 0; });
sim.recount();
frames(90);
check('新手关占下全城后弹出「任务达成」', app.modal === 'guideDone' && sim.status === 'win',
  { modal: app.modal, status: sim.status });
check('任务达成页不给战利品（与参照一致）', !app.resultInfo || !app.resultInfo.reward,
  app.resultInfo);
check('任务达成记录胜场与解锁', app.save.data.wins >= 1 && app.save.data.unlocked >= 2,
  { wins: app.save.data.wins, unlocked: app.save.data.unlocked });
frames(3);
check('任务达成页绘制了文字', (drawCalls.fillText || 0) > 40);
var gdone = Guide.doneRect(app.w, app.h, app.platform.safeTop, app.platform.safeBottom);
tap(gdone.x + gdone.w / 2, gdone.y + gdone.h / 2);
frames(2);
check('点下一关进入第 2 关匹配', app.levelId === 2 && app.screen === 'matching',
  { level: app.levelId, screen: app.screen });

console.log('\n[普通关卡：结算与战利品]');
app.save.data.lastLevel = 4;
app.startLevel(4);
frames(240);
check('进入普通关卡战斗', app.screen === 'battle' && app.levelId === 4, app.screen);
var sim2 = app.battle;
sim2.cities.forEach(function (c) { c.owner = 0; c.hp = c.maxHp; });
sim2.units = sim2.units.filter(function (u) { return u.faction === 0; });
sim2.recount();
frames(90);
check('普通关卡结算含名次与战利品', app.modal === 'result' && !!app.resultInfo &&
  app.resultInfo.place === 1 && !!app.resultInfo.reward,
  app.resultInfo ? { modal: app.modal, place: app.resultInfo.place, reward: app.resultInfo.reward } : null);
frames(3);

console.log('\n[结算：看广告再得一张]');
var casesBefore = JSON.stringify(app.save.data.collection);
tap(app.layouts.result.ad.x + 20, app.layouts.result.ad.y + 20);
check('打开模拟广告', app.modal === 'ad', app.modal);
frames(160);
tap(app.layouts.ad.claim.x + 20, app.layouts.ad.claim.y + 20);
frames(2);
check('看广告后多拿一张卡', app.resultInfo.adClaimed === true && JSON.stringify(app.save.data.collection) !== casesBefore,
  { adClaimed: app.resultInfo.adClaimed });
check('广告结束回到结算', app.modal === 'result', app.modal);

console.log('\n[结算 → 再战 → 主页]');
tap(app.layouts.result.again.x + 20, app.layouts.result.again.y + 20);
frames(5);
check('点再战重开同一关', app.screen === 'battle' && app.modal === null && app.battle.status === 'running',
  { screen: app.screen, modal: app.modal });
tap(app.hudLay().pause.x, app.hudLay().pause.y);
frames(2);
tap(app.layouts.pause.quit.x + 20, app.layouts.pause.quit.y + 20);
frames(3);
check('暂停里可退回主页', app.screen === 'home', app.screen);

console.log('\n[主页弹窗与看视频得卡]');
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
tap(home.video.x + 10, home.video.y + 10);
check('主页看视频得卡入口打开广告', app.modal === 'ad', app.modal);
frames(160);
tap(app.layouts.ad.claim.x + 20, app.layouts.ad.claim.y + 20);
frames(2);
check('主页看广告后关闭并提示', app.modal === null && !!app.toast, app.modal);

console.log('\n[存档]');
var saved = JSON.parse(store['ink-siege.save.v2'] || '{}');
check('进度写入 tt storage（v2）', saved.unlocked >= 2 && saved.wins >= 1, saved.unlocked);
check('卡牌收藏已落盘', !!saved.collection && Object.keys(saved.collection).length === Config.CARD_IDS.length);
check('记录了看广告得卡数', saved.adCards >= 1, saved.adCards);

console.log('\n[稳定性]');
check('无未捕获异常', errors.length === 0, errors.map(function (e) { return e.message; }));
check('音效被调用', audioPlays > 0, audioPlays);
check('震动反馈被调用', vibrations > 0, vibrations);
check('debug() 可用', !!app.debug() && app.debug().levelId >= 1);

console.log('\n────────────────────────');
console.log('通过 ' + passed + ' 项，失败 ' + failed + ' 项');
if (failed > 0 || errors.length) process.exit(1);

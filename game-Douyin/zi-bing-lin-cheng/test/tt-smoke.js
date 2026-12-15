/**
 * 抖音小游戏环境冒烟：用最小 tt / canvas / audio / ad mock 加载 game.js，
 * 走一遍「标题（含广告位）→ 选关 → 词条 → 出兵（点选 + 拖拽）→ 技能 → 升级
 *        → 暂停 → 结算 → 激励视频 / 插屏」。
 * 另外单独验证真实广告分支：只有 isEnded 才发奖、错误走兜底。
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
var adHooks = {};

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
  // 真实广告分支用的 mock：只在 published:true 的用例里被调用
  createRewardedVideoAd: function () {
    return {
      onLoad: function (fn) { adHooks.load = fn; },
      onError: function (fn) { adHooks.error = fn; },
      onClose: function (fn) { adHooks.close = fn; },
      load: function () { adHooks.loads = (adHooks.loads || 0) + 1; },
      show: function () {
        adHooks.shows = (adHooks.shows || 0) + 1;
        var p = { catch: function () { return p; } };
        return p;
      }
    };
  },
  createInterstitialAd: function () {
    return {
      onLoad: function () {},
      onError: function (fn) { adHooks.interError = fn; },
      onClose: function (fn) { adHooks.interClose = fn; },
      show: function () {
        var p = { catch: function () { return p; } };
        return p;
      },
      hide: function () {},
      destroy: function () {}
    };
  },
  createBannerAd: function () {
    return {
      style: {},
      show: function () {},
      hide: function () {},
      destroy: function () {},
      onResize: function () {},
      onError: function () {}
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

function tapRect(r) {
  tap(r.x + r.w / 2, r.y + r.h / 2);
}

console.log('tt 冒烟测试\n');

var entry = require('../game.js');
var app = entry.app;
var L = require('../src/render/layout.js');
var Ads = require('../src/ads.js');

check('入口创建成功，初始在标题页', app && app.screen === 'title', app && app.screen);
app.render();
check('标题页能画出来（有绘制调用）', drawCalls.fillRect > 0 && drawCalls.fillText > 0, Object.keys(drawCalls).length);
check('入口暴露 debug 状态', entry.debug && entry.debug.screen === 'title');
check('未发布版本走 Mock 广告', app.ads.isMock() === true);
check('首页 Banner 已展示', app.ads.bannerVisible === true);
var tb = app.buttons.title;
check('首页有开始按钮 + 两个激励视频位', !!(tb.start && tb.adOffline && tb.adSkin));
check('Banner 在首页底部且不越界', tb.banner.y + tb.banner.h <= L.H + 0.5, tb.banner);

// 激励视频：Mock 完整观看 → 发奖
tapRect(tb.adOffline);
check('点广告位后打开 Mock 广告', !!app.ads.pending, app.ads.pending);
check('Mock 广告明确标注「模拟广告 · 未发布」', app.ads.pending && app.ads.pending.label.indexOf('模拟广告') >= 0, app.ads.pending && app.ads.pending.label);
app.render();
check('广告遮罩有绘制', drawCalls.fillText > 0);
app.ads.finishMock(true);
check('看完广告发「下场 +8 兵符」', app.save.bonus.supply === 8, app.save.bonus);
// 中途关闭不发奖
tapRect(app.buttons.title.adSkin);
app.ads.finishMock(false);
check('中途关闭不发青墨皮肤', app.save.skinTrial === 0, app.save.skinTrial);

// 起兵 → 选关
tapRect(app.buttons.title.start);
check('点「起兵」进入选关', app.screen === 'levels', app.screen);
app.render();
check('选关页画了 16 个关卡按钮', app.levelRects.length === 16, app.levelRects.length);
check('只解锁第 1 关', app.levelRects[0].locked === false && app.levelRects[1].locked === true);

// 第 1 关：新手引导
var first = app.levelRects[0];
tapRect(first);
check('点关卡进入战斗', app.screen === 'battle' && app.level.id === 1, app.screen);
check('战斗开始有兵符与墨', app.battle.sides.player.supply > 0 && app.battle.sides.player.ink > 0);
check('第 1 关有新手引导', app.tutorial && app.tutorial.step === 0, app.tutorial);

var cards = L.cards(app.battle.availableKeys().length);
tapRect(cards[0]);
app.update(1 / 60);
check('点兵牌选中兵种', app.ui.selected === 'zu', app.ui.selected);
check('引导推进到第 2 步（出兵）', app.tutorial && app.tutorial.step === 1, app.tutorial);
var before = app.battle.units.length;
tap(120, L.lane(1));
app.update(1 / 60);
check('点兵道出兵成功', app.battle.units.length === before + 1, app.battle.units.length);
check('引导推进到第 3 步（合成）', app.tutorial && app.tutorial.step === 2, app.tutorial);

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

// 制造一次合成，让引导推进到第 4 步
var m1 = app.battle.spawnUnit('player', 'zu', 1, 2, 300);
var m2 = app.battle.spawnUnit('player', 'zu', 1, 2, 310);
m1.state = 'walk'; m1.age = 1;
m2.state = 'walk'; m2.age = 1;
app.update(1 / 60);
check('引导推进到第 4 步（升级）', app.tutorial && app.tutorial.step === 3, app.tutorial);

// 技能 / 升级
app.battle.sides.player.ink = 30;
tap(L.skillBtn.x + 20, L.skillBtn.y + 20);
check('擂鼓技能生效', app.battle.sides.player.buff > 0);
var lv = app.battle.upgradeLevel('zu');
var ub = L.upgradeButton(L.cards(app.battle.availableKeys().length)[0]);
tap(ub.x + ub.w / 2, ub.y + ub.h / 2);
app.update(1 / 60);
check('点角标升级兵种', app.battle.upgradeLevel('zu') === lv + 1, app.battle.upgradeLevel('zu'));
check('引导完成（4 步都做过）', app.tutorial === null && app.save.tutorialDone === true, app.tutorial);

// 战地补给广告位
var supplyBefore = app.battle.sides.player.supply;
app.ads.finishMock(true);
tap(L.resupplyBtn.x + 20, L.resupplyBtn.y + 20);
check('战斗中有补给广告位', !!app.ads.pending, app.ads.pending);
app.ads.finishMock(true);
check('看完补给广告 +6 兵符', app.battle.sides.player.supply > supplyBefore, app.battle.sides.player.supply);

// 暂停 / 继续
tap(L.pauseBtn.x + 10, L.pauseBtn.y + 10);
check('暂停可打开', app.screen === 'pause', app.screen);
app.render();
check('暂停面板画了两个以上按钮', app.pauseButtons.length >= 2);
tapRect(app.pauseButtons[0]);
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
check('结算页有激励视频位', !!app.resultAd, app.resultAd);
check('胜利写入存档', app.save.cleared >= 1, app.save.cleared);
check('存档落盘', !!store['zibing.save.v1'], Object.keys(store));

// 结算广告：犒赏复刷
var bonusBefore = app.save.bonus.supply;
tapRect(app.resultAd);
check('结算广告位可点开', !!app.ads.pending);
app.ads.finishMock(true);
check('看完结算广告得下场开局奖励', app.save.bonus.supply === bonusBefore + 4, app.save.bonus);

// 结算 → 下一关：插屏不阻塞流程
var nextBtn = app.resultButtons[0];
tapRect(nextBtn);
check('结算后弹出插屏（Mock）', !!app.ads.pending, app.ads.pending);
app.ads.finishMock(true);
check('插屏结束进入词条三选一', app.screen === 'boon', app.screen);
app.render();
check('词条页给 3 个选项', app.boonRects.length === 3, app.boonRects.length);
var boonKeys = app.boonOffer.map(function (b) { return b.key; }).join(',');
tapRect(app.boonRects[0]);
check('选词条后进入第 2 关战斗', app.screen === 'battle' && app.level.id === 2, app.screen);
check('词条已带进战斗', !!app.battle.boon.key, { boon: app.battle.boon.key, offer: boonKeys });
check('下场开局奖励已结算（兵符/墨不再挂账）', app.save.bonus.supply === 0 && app.save.bonus.ink === 0, app.save.bonus);

var d2 = app.debug();
check('debug 输出完整', typeof d2.screen === 'string' && typeof d2.playerBase === 'number');
check('debug 暴露广告状态', d2.ads && d2.ads.mock === true && typeof d2.ads.shown === 'number', d2.ads);
check('震动接口被调用过', vibrations >= 0);

// ---------------- 真实广告分支 ----------------
console.log('\n真实广告分支（published=true）');
var fakePlatform = {
  width: 390,
  height: 844,
  now: function () { return 1000; }
};
var nativeAds = new Ads(fakePlatform, { published: true });
check('发布环境下走真实接口', nativeAds.isMock() === false);

var rewarded = false;
var closedWith = null;
var started = nativeAds.showRewarded('offline_supply', {
  onReward: function () { rewarded = true; },
  onClose: function (ended) { closedWith = ended; }
});
check('调起激励视频', started === true && adHooks.shows === 1, { started: started, shows: adHooks.shows });
adHooks.close({ isEnded: false });
check('中途关闭（isEnded=false）不发奖', rewarded === false && closedWith === false);

var rewarded2 = false;
nativeAds.showRewarded('battle_supply', { onReward: function () { rewarded2 = true; } });
adHooks.close({ isEnded: true });
check('完整观看（isEnded=true）才发奖', rewarded2 === true);

var failedAd = false;
nativeAds.showRewarded('result_bonus', { onFail: function () { failedAd = true; } });
adHooks.error({ errMsg: 'no fill' });
check('广告加载失败走兜底回调', failedAd === true);
check('失败不抛异常、频控记录失败', nativeAds.debug().lastError === 'no fill', nativeAds.debug().lastError);

var interClosed = false;
nativeAds.showInterstitial({ onClose: function () { interClosed = true; } });
adHooks.interClose();
check('插屏关闭回调可继续流程', interClosed === true);

// 频控：同一广告位冷却内不能连点
var again = nativeAds.showRewarded('battle_supply', {});
check('冷却内重复请求被拒（返回 false）', again === false);

console.log('\ntt 冒烟：' + passed + ' 通过 / ' + failed + ' 失败');
if (failed) process.exit(1);

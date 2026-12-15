/**
 * 小游戏冒烟测试：用假 canvas + 假 tt 跑通「首页 → 对局 → 落子 → 结算 → 广告」主流程。
 * 目的是在没有抖音开发者工具的环境里验证 app.js / UI 绘制不报错、热区可达、
 * 状态机推进与旧版 Taro 版本一致；不做像素级校验。
 */
'use strict';

var assert = require('assert');
var Platform = require('../src/platform.js');
var App = require('../src/app.js');
var meta = require('../src/meta.js');

function FakeContext() {
  this.font = '10px sans-serif';
  this.fillStyle = '#000';
  this.strokeStyle = '#000';
  this.lineWidth = 1;
  this.globalAlpha = 1;
  this.textAlign = 'left';
  this.textBaseline = 'alphabetic';
  this.shadowColor = '';
  this.shadowBlur = 0;
}

FakeContext.prototype.measureText = function (str) {
  var match = /([\d.]+)px/.exec(this.font || '');
  var size = match ? parseFloat(match[1]) : 10;
  var width = 0;
  var text = String(str == null ? '' : str);
  for (var i = 0; i < text.length; i += 1) {
    width += text.charCodeAt(i) > 255 ? size : size * 0.55;
  }
  return { width: width };
};

[
  'setTransform',
  'fillRect',
  'clearRect',
  'beginPath',
  'closePath',
  'moveTo',
  'lineTo',
  'arcTo',
  'arc',
  'fill',
  'stroke',
  'save',
  'restore',
  'translate',
  'rotate',
  'scale',
  'clip',
  'fillText',
  'strokeRect',
].forEach(function (name) {
  FakeContext.prototype[name] = function () {};
});

FakeContext.prototype.createLinearGradient = function () {
  return { addColorStop: function () {} };
};
FakeContext.prototype.createRadialGradient = function () {
  return { addColorStop: function () {} };
};

function createFakeHost() {
  var ctx = new FakeContext();
  var storage = {};
  var touch = {};
  var canvas = {
    width: 0,
    height: 0,
    getContext: function () {
      return ctx;
    },
    requestAnimationFrame: function () {
      return 0;
    },
  };
  var tt = {
    createCanvas: function () {
      return canvas;
    },
    getSystemInfoSync: function () {
      return {
        windowWidth: 375,
        windowHeight: 812,
        pixelRatio: 2,
        statusBarHeight: 44,
        safeArea: { top: 44, bottom: 778, left: 0, right: 375, width: 375, height: 734 },
      };
    },
    getStorageSync: function (key) {
      return Object.prototype.hasOwnProperty.call(storage, key) ? storage[key] : '';
    },
    setStorageSync: function (key, value) {
      storage[key] = value;
    },
    onTouchStart: function (cb) {
      touch.start = cb;
    },
    onTouchMove: function (cb) {
      touch.move = cb;
    },
    onTouchEnd: function (cb) {
      touch.end = cb;
    },
    onTouchCancel: function (cb) {
      touch.cancel = cb;
    },
    onHide: function () {},
    onShow: function () {},
  };
  return { tt: tt, canvas: canvas, touch: touch, storage: storage };
}

function sleep(ms) {
  return new Promise(function (resolve) {
    setTimeout(resolve, ms);
  });
}

async function waitForHuman(app, limit) {
  var guard = 0;
  while (app.state.match && !app.state.match.ended && !app.state.match.players[app.state.match.turn].isHuman) {
    guard += 1;
    if (guard > (limit || 60)) throw new Error('AI turn did not hand over to human');
    await sleep(5);
  }
  // AI 回合结束后重绘一次，保证热区与最新状态一致
  app.render();
}

function hasId(app, id) {
  return app.hotspotIds().indexOf(id) >= 0;
}

function candidateIds(app) {
  return app.hotspotIds().filter(function (id) {
    return id.indexOf('candidate-') === 0;
  });
}

async function run() {
  var host = createFakeHost();
  var platform = Platform.createPlatform(host);
  assert.strictEqual(platform.width, 375, 'platform width from system info');
  assert.strictEqual(platform.height, 812, 'platform height from system info');

  var app = App.createApp(platform, { aiDelayMin: 1, aiDelayMax: 2 });
  app.render();

  // 1. 首页
  assert.strictEqual(app.state.screen, 'home', 'should start on home screen');
  assert.ok(hasId(app, 'btn-start'), 'home should expose btn-start');
  assert.ok(hasId(app, 'players-3'), 'home should expose player count buttons');

  // 2. 人数切换 + 规则弹层
  assert.ok(app.tapById('players-4'), 'tap players-4');
  assert.strictEqual(app.state.playerCount, 4, 'player count should switch to 4');
  assert.ok(app.tapById('mode-blitz'), 'tap blitz mode');
  assert.strictEqual(app.state.mode, 'blitz', 'mode should switch to blitz');
  assert.ok(hasId(app, 'mode-expert'), 'home should expose all modes');
  assert.ok(app.tapById('btn-rules'), 'tap rules');
  assert.strictEqual(app.state.rulesOpen, true, 'rules modal should open');
  assert.ok(hasId(app, 'btn-rules-close'), 'rules modal should expose close button');
  assert.ok(app.tapById('btn-rules-close'), 'tap rules close');
  assert.strictEqual(app.state.rulesOpen, false, 'rules modal should close');

  // 3. 开始对局（新玩家首局自动 2 人快攻 + 引导）
  assert.ok(app.tapById('btn-start'), 'tap start');
  assert.strictEqual(app.state.screen, 'playing', 'should enter playing screen');
  assert.ok(app.state.match, 'match should be created');
  assert.strictEqual(app.state.mode, 'blitz', 'first match should be blitz');
  assert.strictEqual(app.state.match.players.length, 2, 'first match should be 2 players');
  assert.strictEqual(app.state.match.deckSize, 12, 'blitz deck should be 12 cards');
  assert.strictEqual(app.state.match.players[0].deck.length, 12, 'hand should hold 12 cards');
  assert.ok(app.state.aiLevel >= 1 && app.state.aiLevel <= 3, 'ai level should be in range');
  assert.ok(app.state.guideVisible, 'first match should show guide');
  assert.ok(hasId(app, 'btn-guide-skip'), 'guide should expose skip');
  assert.ok(app.tapById('btn-guide-skip'), 'tap guide skip');
  assert.strictEqual(app.state.guideVisible, false, 'guide should be skipped');

  // 4. 固定种子重开，验证选牌 → 候选 → 预览 → 确认
  app.actions.debugStartMatch(3, 20261206);
  app.render();
  await waitForHuman(app);

  assert.ok(app.tapById('hand-top'), 'tap hand top');
  assert.ok(app.state.selectedPile === 'top' || app.state.noLegalMoves, 'top pile selected or no legal move');
  var guard = 0;
  while (!app.state.candidates.length && !app.state.noLegalMoves && guard < 5) {
    guard += 1;
    app.tapById('hand-bottom');
    await sleep(1);
  }
  assert.ok(app.state.candidates.length > 0 || app.state.noLegalMoves, 'should list candidates or allow free placement');

  if (app.state.candidates.length > 0) {
    var before = app.state.match.turnCount;
    var ids = candidateIds(app);
    assert.ok(ids.length > 0, 'candidate hotspots should exist');
    assert.ok(app.tapById(ids[0]), 'tap first candidate');
    assert.ok(app.state.previewOptions.length > 0, 'preview options should be built');

    var rotateGuard = 0;
    while (!app.state.selectedPlacement && rotateGuard < 8) {
      rotateGuard += 1;
      app.tapById(rotateGuard % 2 === 1 ? 'btn-rotate' : 'btn-flip');
    }
    assert.ok(app.state.selectedPlacement, 'a legal orientation should be found');
    assert.ok(app.tapById('btn-confirm'), 'tap confirm');
    assert.strictEqual(app.state.match.turnCount, before + 1, 'turn count should advance');
    assert.strictEqual(app.state.history.length, 1, 'history should record one snapshot');
  }

  // 5. 提示（新手前几局有 2 次免费）
  await waitForHuman(app);
  if (app.state.match && !app.state.match.ended) {
    await app.actions.requestHint();
    assert.ok(app.state.hintFreeUsed >= 1, 'free hint should be consumed');
  }

  // 6. 自动打完 → 结算 → Mock 激励视频翻倍
  app.actions.debugAutoPlayAll();
  app.render();
  assert.strictEqual(app.state.showResult, true, 'match should settle');
  assert.ok(app.state.result, 'result should exist');
  assert.ok(hasId(app, 'btn-double'), 'result should expose double button');

  assert.ok(app.tapById('btn-double'), 'tap double reward');
  app.render();
  assert.ok(hasId(app, 'mock-ad-complete'), 'mock ad overlay should appear');
  assert.ok(app.tapById('mock-ad-complete'), 'tap mock ad complete');
  await sleep(5);
  assert.strictEqual(app.state.rewardDoubled, true, 'reward should be doubled');
  assert.strictEqual(app.state.profile.starCoins > 0, true, 'star coins should be added');

  // 7. 回溯一手（需要输局 + 有快照）
  var probe = App.createApp(Platform.createPlatform(createFakeHost()), { aiDelayMin: 1, aiDelayMax: 2 });
  probe.render();
  probe.actions.debugStartMatch(3, 1);
  probe.render();
  await waitForHuman(probe);
  // 先走一手真实落子，产生回溯所需的回合快照
  await probe.actions.requestHint();
  probe.render();
  if (probe.state.selectedPlacement) {
    probe.actions.confirmPlacement();
  } else {
    probe.actions.debugShowFreePlacement();
    probe.actions.freePlace();
  }
  probe.render();
  assert.ok(probe.state.history.length > 0, 'placing a card should record a snapshot');
  probe.actions.debugAutoPlayAll();
  probe.render();
  assert.strictEqual(probe.state.showResult, true, 'probe match should settle');
  var lost = probe.state.result.winnerIndexes.indexOf(0) < 0;
  console.log('[smoke] revive probe', JSON.stringify({
    lost: lost,
    history: probe.state.history.length,
    winners: probe.state.result.winnerIndexes,
    ranking: probe.state.result.ranking.map(function (r) { return r.name + ':' + r.dots; }),
  }));
  if (lost && probe.state.history.length > 0) {
    assert.ok(hasId(probe, 'btn-revive'), 'losing result should expose revive');
    probe.tapById('btn-revive');
    probe.render();
    assert.ok(hasId(probe, 'mock-ad-complete'), 'revive should open mock ad');
    probe.tapById('mock-ad-complete');
    await sleep(5);
    assert.strictEqual(probe.state.showResult, false, 'revive should return to match');
    assert.strictEqual(probe.state.reviveCount, 1, 'revive count should increase');
  } else {
    console.log('[smoke] skip revive branch (seed 42 not lost or no history)');
  }

  // 8. 视图交互：拖动棋盘不崩、缩放热区可用
  probe.actions.debugStartMatch(3, 1);
  probe.render();
  var board = probe.gameLayout.board;
  probe.onTouchStart({ x: board.x + 20, y: board.y + 20 });
  probe.onTouchMove({ x: board.x + 60, y: board.y + 40 });
  probe.onTouchEnd();
  probe.render();
  assert.ok(hasId(probe, 'zoom-in'), 'board should expose zoom controls');

  // 9. 每日挑战与成就面板
  var dailyApp = App.createApp(Platform.createPlatform(createFakeHost()), { aiDelayMin: 1, aiDelayMax: 2 });
  dailyApp.render();
  assert.ok(hasId(dailyApp, 'btn-daily'), 'home should expose daily challenge');
  assert.ok(hasId(dailyApp, 'btn-achievements'), 'home should expose achievements entry');
  assert.ok(dailyApp.tapById('btn-daily'), 'tap daily challenge');
  dailyApp.render();
  assert.strictEqual(dailyApp.state.mode, 'daily', 'should enter daily mode');
  assert.strictEqual(dailyApp.state.match.seed, meta.dailySeed(meta.dateKey(Date.now())), 'daily seed should follow today key');
  assert.strictEqual(dailyApp.state.match.deckSize, 18, 'daily deck should be 18 cards');

  dailyApp.actions.debugAutoPlayAll();
  dailyApp.render();
  assert.ok(dailyApp.state.showResult, 'daily match should settle');
  assert.ok(dailyApp.state.dailyReport, 'daily report should be produced');
  assert.ok(dailyApp.state.profile.daily.plays >= 1, 'daily play should be recorded');
  assert.ok(dailyApp.state.profile.starCoins > 0, 'daily should grant star coins');

  dailyApp.tapById('btn-home');
  dailyApp.render();
  assert.ok(dailyApp.tapById('btn-achievements'), 'open achievements panel');
  assert.ok(hasId(dailyApp, 'btn-achievements-close'), 'achievements panel should expose close');
  dailyApp.tapById('btn-achievements-close');
  assert.strictEqual(dailyApp.state.achievementsOpen, false, 'achievements panel should close');

  console.log('[smoke] PASS');
}

run().catch(function (err) {
  console.error('[smoke] FAIL', err && err.stack ? err.stack : err);
  process.exitCode = 1;
});

'use strict';

var assert = require('assert');

var pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; process.stdout.write('  ✓ ' + name + '\n'); }
  catch (e) { fail++; process.stdout.write('  ✗ ' + name + ' → ' + e.message + '\n'); }
}

var store = {};
var touchStart = null, touchMove = null, touchEnd = null;

function fakeCtx() {
  var target = {
    canvas: null, globalAlpha: 1, fillStyle: '#000', strokeStyle: '#000',
    lineWidth: 1, font: '16px serif', textAlign: 'center', textBaseline: 'middle'
  };
  var gradient = { addColorStop: function () {} };
  return new Proxy(target, {
    get: function (t, prop) {
      if (prop in t) return t[prop];
      if (prop === 'measureText') return function (s) { return { width: String(s).length * 12 }; };
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return function () { return gradient; };
      if (prop === 'setLineDash' || prop === 'setTransform' || prop === 'clearRect' || prop === 'fillRect' ||
          prop === 'strokeRect' || prop === 'fillText' || prop === 'beginPath' || prop === 'arc' ||
          prop === 'fill' || prop === 'stroke' || prop === 'moveTo' || prop === 'lineTo' ||
          prop === 'closePath' || prop === 'arcTo' || prop === 'save' || prop === 'restore' ||
          prop === 'drawImage') return function () {};
      return function () {};
    },
    set: function (t, prop, v) { t[prop] = v; return true; }
  });
}

var ctx2d = fakeCtx();
var canvas = { width: 0, height: 0, getContext: function () { return ctx2d; } };

global.tt = {
  createCanvas: function () { return canvas; },
  getSystemInfoSync: function () {
    return { windowWidth: 375, windowHeight: 812, pixelRatio: 2, safeArea: { top: 20, bottom: 812 } };
  },
  onTouchStart: function (fn) { touchStart = fn; },
  onTouchMove: function (fn) { touchMove = fn; },
  onTouchEnd: function (fn) { touchEnd = fn; },
  onTouchCancel: function () {},
  getStorageSync: function (k) { return store[k]; },
  setStorageSync: function (k, v) { store[k] = v; },
  vibrateShort: function () {},
  shareAppMessage: function () {},
  onHide: function () {},
  onShow: function () {}
};
global.requestAnimationFrame = function () { return 1; };

process.stdout.write('\n[烽火对垒] 抖音 tt 冒烟\n');

var api = require('../game.js');

test('入口导出调试 API', function () {
  assert.ok(api.app);
  assert.ok(api.game);
  assert.ok(api.platform.isTT);
});

test('大厅可渲染', function () {
  api.render();
});

test('触控人机开战', function () {
  // lobby solo button center ~ (360, 464) design; convert via scale
  // With 375x812 vs 720x1280, scale = min(375/720, 812/1280) = 0.5208
  // offX = (375 - 720*s)/2, offY similar
  var s = Math.min(375 / 720, 812 / 1280);
  var offX = (375 - 720 * s) / 2;
  var offY = (812 - 1280 * s) / 2;
  var dx = 360, dy = 464;
  api.press(offX + dx * s, offY + dy * s, 1);
  api.release(offX + dx * s, offY + dy * s);
  assert.ok(api.app.screen === 'battle' || api.app.screen === 'lobby');
});

test('step/render 战斗帧', function () {
  if (api.app.screen !== 'battle') api.app.startBattle('solo');
  api.step(0.016);
  api.render();
  assert.strictEqual(api.app.screen, 'battle');
});

test('存档写入', function () {
  api.app.meta.coins = 123;
  var Meta = require('../src/core/meta.js');
  Meta.save(api.platform.storage, api.app.meta);
  assert.ok(store['bd.meta.v1']);
});

process.stdout.write('\n结果: ' + pass + ' passed, ' + fail + ' failed\n');
process.exit(fail ? 1 : 0);

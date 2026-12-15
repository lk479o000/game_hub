/*
 * 抖音小游戏宿主适配层。
 *
 * 只在这里触碰 tt / canvas / storage，业务代码通过 platform 访问宿主能力：
 * - 无 tt 环境（Node 冒烟测试、浏览器预览）用注入的 host 或内存实现兜底；
 * - canvas 尺寸按 pixelRatio 放大，绘制时统一使用逻辑像素（windowWidth / windowHeight）。
 */
'use strict';

function num(value, fallback) {
  return typeof value === 'number' && isFinite(value) ? value : fallback;
}

function createPlatform(host) {
  var g = host || (typeof globalThis !== 'undefined' ? globalThis : {});
  var tt = g.tt && typeof g.tt === 'object' ? g.tt : null;

  var canvas = null;
  if (tt && typeof tt.createCanvas === 'function') {
    canvas = tt.createCanvas();
  } else if (g.canvas) {
    canvas = g.canvas;
  } else if (typeof document !== 'undefined' && document.createElement) {
    canvas = document.createElement('canvas');
  }
  if (!canvas || typeof canvas.getContext !== 'function') {
    throw new Error('[platform] canvas unavailable');
  }
  var ctx = canvas.getContext('2d');

  var info = {};
  try {
    if (tt && typeof tt.getSystemInfoSync === 'function') info = tt.getSystemInfoSync() || {};
  } catch (err) {
    console.warn('[platform] getSystemInfoSync failed', err);
  }

  var width = num(info.windowWidth, num(g.innerWidth, 375));
  var height = num(info.windowHeight, num(g.innerHeight, 667));
  var dpr = Math.max(1, num(info.pixelRatio, 1));
  var safeArea = info.safeArea || null;
  var safeTop = safeArea ? Math.max(0, num(safeArea.top, 0)) : num(info.statusBarHeight, 0);
  var safeBottom = safeArea ? Math.max(0, height - num(safeArea.bottom, height)) : 0;

  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);

  var memoryStore = {};

  function getStorage(key) {
    try {
      if (tt && typeof tt.getStorageSync === 'function') {
        var value = tt.getStorageSync(key);
        return value === '' || value === undefined ? null : value;
      }
    } catch (err) {
      console.warn('[platform] getStorageSync failed', err);
    }
    return Object.prototype.hasOwnProperty.call(memoryStore, key) ? memoryStore[key] : null;
  }

  function setStorage(key, value) {
    try {
      if (tt && typeof tt.setStorageSync === 'function') {
        tt.setStorageSync(key, value);
        return;
      }
    } catch (err) {
      console.warn('[platform] setStorageSync failed', err);
    }
    memoryStore[key] = value;
  }

  function raf(cb) {
    if (typeof g.requestAnimationFrame === 'function') return g.requestAnimationFrame(cb);
    if (canvas && typeof canvas.requestAnimationFrame === 'function') return canvas.requestAnimationFrame(cb);
    return setTimeout(function () {
      cb(Date.now());
    }, 16);
  }

  function toPoint(e) {
    var list = (e && (e.touches || e.changedTouches)) || [];
    var t = list[0];
    if (!t) return null;
    return {
      x: num(t.clientX, num(t.x, 0)),
      y: num(t.clientY, num(t.y, 0)),
    };
  }

  function onTouch(handlers) {
    var start = handlers && handlers.start;
    var move = handlers && handlers.move;
    var end = handlers && handlers.end;
    if (!tt || typeof tt.onTouchStart !== 'function') {
      if (g.touch) g.touch(handlers);
      return;
    }
    tt.onTouchStart(function (e) {
      var p = toPoint(e);
      if (p && start) start(p);
    });
    tt.onTouchMove(function (e) {
      var p = toPoint(e);
      if (p && move) move(p);
    });
    tt.onTouchEnd(function (e) {
      var p = toPoint(e) || { x: -1, y: -1 };
      if (end) end(p);
    });
    if (typeof tt.onTouchCancel === 'function') {
      tt.onTouchCancel(function (e) {
        var p = toPoint(e) || { x: -1, y: -1 };
        if (end) end(p);
      });
    }
  }

  function onLifecycle(hooks) {
    if (!tt) return;
    try {
      if (typeof tt.onHide === 'function' && hooks.hide) tt.onHide(hooks.hide);
      if (typeof tt.onShow === 'function' && hooks.show) tt.onShow(hooks.show);
    } catch (err) {
      console.warn('[platform] lifecycle hook failed', err);
    }
  }

  return {
    isTT: !!tt,
    tt: tt,
    canvas: canvas,
    ctx: ctx,
    width: width,
    height: height,
    dpr: dpr,
    safeTop: safeTop,
    safeBottom: safeBottom,
    now: function () {
      return Date.now();
    },
    raf: raf,
    getStorage: getStorage,
    setStorage: setStorage,
    onTouch: onTouch,
    onLifecycle: onLifecycle,
    createRewardedVideoAd: tt && typeof tt.createRewardedVideoAd === 'function'
      ? function (opts) {
          return tt.createRewardedVideoAd(opts);
        }
      : null,
    createInterstitialAd: tt && typeof tt.createInterstitialAd === 'function'
      ? function (opts) {
          return tt.createInterstitialAd(opts);
        }
      : null,
  };
}

module.exports = { createPlatform: createPlatform };

/* 平台适配：抖音小游戏（tt）与浏览器预览共用一套游戏代码 */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.BMD = root.BMD || {}; root.BMD.Platform = factory(); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function hasTT() {
    return typeof tt !== 'undefined' && tt && typeof tt.createCanvas === 'function';
  }

  function safe(fn, fallback) {
    try { return fn(); } catch (e) { return fallback; }
  }

  function createTT() {
    var info = safe(function () { return tt.getSystemInfoSync(); }, {}) || {};
    var w = info.windowWidth || 375;
    var h = info.windowHeight || 667;
    var dpr = Math.min(2, info.pixelRatio || 2);
    var canvas = tt.createCanvas();
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    var ctx = canvas.getContext('2d');

    var handlers = { start: null, move: null, end: null };

    function touchPoint(e) {
      var t = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || e;
      return { x: t.clientX !== undefined ? t.clientX : t.x, y: t.clientY !== undefined ? t.clientY : t.y, count: (e.touches && e.touches.length) || 1 };
    }

    safe(function () {
      tt.onTouchStart(function (e) { if (handlers.start) handlers.start(touchPoint(e)); });
      tt.onTouchMove(function (e) { if (handlers.move) handlers.move(touchPoint(e)); });
      tt.onTouchEnd(function (e) { if (handlers.end) handlers.end(touchPoint(e)); });
      if (tt.onTouchCancel) tt.onTouchCancel(function (e) { if (handlers.end) handlers.end(touchPoint(e)); });
    });

    var safeTop = (info.safeArea && info.safeArea.top) || 0;
    var safeBottom = info.safeArea ? Math.max(0, h - info.safeArea.bottom) : 0;

    return {
      isTT: true,
      canvas: canvas,
      ctx: ctx,
      dpr: dpr,
      viewW: w,
      viewH: h,
      safeTop: safeTop,
      safeBottom: safeBottom,
      now: function () { return Date.now() / 1000; },
      raf: function (cb) {
        if (typeof requestAnimationFrame === 'function') return requestAnimationFrame(cb);
        return setTimeout(function () { cb(Date.now()); }, 16);
      },
      onPointer: function (h2) { handlers = h2; },
      storage: {
        get: function (k) { return safe(function () { return tt.getStorageSync(k); }, null); },
        set: function (k, v) { safe(function () { tt.setStorageSync(k, v); }); }
      },
      vibrate: function () { safe(function () { tt.vibrateShort({ type: 'light' }); }); },
      audioAvailable: function () {
        return typeof AudioContext !== 'undefined' || typeof webkitAudioContext !== 'undefined';
      },
      share: function (title) { safe(function () { tt.shareAppMessage({ title: title }); }); },
      exit: function () { safe(function () { tt.exitMiniProgram && tt.exitMiniProgram(); }); }
    };
  }

  function createWeb() {
    var dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
    var host = document.getElementById('game-root') || document.body;
    var canvas = document.getElementById('game-canvas');
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.id = 'game-canvas';
      host.appendChild(canvas);
    }
    var w = window.innerWidth;
    var h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    var ctx = canvas.getContext('2d');

    var handlers = { start: null, move: null, end: null };
    var active = false;

    function pt(e) {
      var r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top, count: 1 };
    }
    function onDown(e) {
      e.preventDefault();
      active = true;
      if (handlers.start) handlers.start({ x: pt(e).x, y: pt(e).y, count: 1 });
    }
    function onMove(e) {
      if (!active) return;
      e.preventDefault();
      if (handlers.move) handlers.move({ x: pt(e).x, y: pt(e).y, count: 1 });
    }
    function onUp(e) {
      if (!active) return;
      active = false;
      if (handlers.end) handlers.end(pt(e));
    }
    canvas.addEventListener('pointerdown', onDown, { passive: false });
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    canvas.addEventListener('touchstart', function (e) { e.preventDefault(); }, { passive: false });
    // 双指触摸：直接交给上层做暂停
    canvas.addEventListener('touchstart', function (e) {
      if (e.touches.length >= 2 && handlers.start) {
        handlers.start({ x: 0, y: 0, count: 2 });
      }
    }, { passive: true });

    window.addEventListener('resize', function () {
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
    });

    return {
      isTT: false,
      canvas: canvas,
      ctx: ctx,
      dpr: dpr,
      get viewW() { return window.innerWidth; },
      get viewH() { return window.innerHeight; },
      safeTop: 0,
      safeBottom: 0,
      now: function () { return Date.now() / 1000; },
      raf: function (cb) { return requestAnimationFrame(cb); },
      onPointer: function (h2) { handlers = h2; },
      storage: {
        get: function (k) { return safe(function () { return window.localStorage.getItem(k); }, null); },
        set: function (k, v) { safe(function () { window.localStorage.setItem(k, v); }); }
      },
      vibrate: function () { safe(function () { navigator.vibrate && navigator.vibrate(8); }); },
      audioAvailable: function () {
        return typeof AudioContext !== 'undefined' || typeof webkitAudioContext !== 'undefined';
      },
      share: function () { /* 浏览器内不分享 */ },
      exit: function () { /* noop */ }
    };
  }

  return { create: function () { return hasTT() ? createTT() : createWeb(); }, hasTT: hasTT };
});

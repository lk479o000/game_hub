/**
 * 平台适配：抖音小游戏（tt）与浏览器（DOM）。
 * 只暴露 canvas / 尺寸 / 安全区 / 指针 / 存储 / 帧循环 / 震动，游戏层不判断平台。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.ZiBing = root.ZiBing || {};
    root.ZiBing.Platform = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function clampDpr(v) {
    return Math.max(1, Math.min(2, Number(v) || 1));
  }

  function noop() {}

  function createWeb() {
    var canvas = document.getElementById('game-canvas');
    if (!canvas) throw new Error('缺少 #game-canvas');
    var ctx = canvas.getContext('2d');
    var state = {
      isTT: false,
      canvas: canvas,
      ctx: ctx,
      width: 0,
      height: 0,
      dpr: clampDpr(window.devicePixelRatio || 1),
      safeTop: 0,
      safeBottom: 0,
      storage: {
        get: function (key) {
          try { return window.localStorage.getItem(key); } catch (e) { return null; }
        },
        set: function (key, value) {
          try { window.localStorage.setItem(key, value); } catch (e) { noop(); }
        }
      },
      pointer: { down: null, move: null, up: null },
      resizeHandlers: [],
      raf: function (cb) { return window.requestAnimationFrame(cb); },
      now: function () { return (window.performance && window.performance.now) ? window.performance.now() : Date.now(); }
    };

    state.resize = function () {
      var w = window.innerWidth || 375;
      var h = window.innerHeight || 667;
      state.width = w;
      state.height = h;
      state.dpr = clampDpr(window.devicePixelRatio || 1);
      canvas.width = Math.round(w * state.dpr);
      canvas.height = Math.round(h * state.dpr);
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      for (var i = 0; i < state.resizeHandlers.length; i++) state.resizeHandlers[i](w, h);
    };

    function local(e) {
      var rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }

    state.onPointer = function (down, move, up) {
      state.pointer.down = down;
      state.pointer.move = move;
      state.pointer.up = up;
    };
    state.onResize = function (cb) { state.resizeHandlers.push(cb); };
    state.vibrate = function (ms) {
      if (navigator && navigator.vibrate) {
        try { navigator.vibrate(ms); } catch (e) { noop(); }
      }
    };

    canvas.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      var p = local(e);
      if (state.pointer.down) state.pointer.down(p.x, p.y);
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { noop(); }
    }, { passive: false });
    canvas.addEventListener('pointermove', function (e) {
      if (state.pointer.move) {
        var p = local(e);
        state.pointer.move(p.x, p.y);
      }
    }, { passive: true });
    function up(e) {
      if (state.pointer.up) {
        var p = local(e);
        state.pointer.up(p.x, p.y);
      }
    }
    canvas.addEventListener('pointerup', up, { passive: true });
    canvas.addEventListener('pointercancel', up, { passive: true });
    window.addEventListener('resize', state.resize);
    window.addEventListener('orientationchange', function () { setTimeout(state.resize, 120); });
    state.resize();
    return state;
  }

  function createTT() {
    var info = tt.getSystemInfoSync();
    var w = info.windowWidth || 375;
    var h = info.windowHeight || 667;
    var dpr = clampDpr(info.pixelRatio || 1);
    var canvas = tt.createCanvas();
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    var safe = info.safeArea || { top: 0, bottom: h };
    var state = {
      isTT: true,
      canvas: canvas,
      ctx: canvas.getContext('2d'),
      width: w,
      height: h,
      dpr: dpr,
      safeTop: Math.max(0, safe.top || 0),
      safeBottom: Math.max(0, h - (safe.bottom || h)),
      storage: {
        get: function (key) {
          try {
            var v = tt.getStorageSync(key);
            return v === '' || v === undefined ? null : v;
          } catch (e) { return null; }
        },
        set: function (key, value) {
          try { tt.setStorageSync(key, value); } catch (e) { noop(); }
        }
      },
      pointer: { down: null, move: null, up: null },
      resizeHandlers: [],
      raf: function (cb) {
        if (typeof requestAnimationFrame === 'function') return requestAnimationFrame(cb);
        return setTimeout(function () { cb(Date.now()); }, 16);
      },
      now: function () {
        return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      }
    };
    state.resize = function () {
      canvas.width = Math.round(state.width * state.dpr);
      canvas.height = Math.round(state.height * state.dpr);
      for (var i = 0; i < state.resizeHandlers.length; i++) state.resizeHandlers[i](state.width, state.height);
    };
    state.onPointer = function (down, move, up) {
      state.pointer.down = down;
      state.pointer.move = move;
      state.pointer.up = up;
    };
    state.onResize = function (cb) { state.resizeHandlers.push(cb); };
    state.vibrate = function (ms) {
      if (tt.vibrateShort) {
        try { tt.vibrateShort({ type: ms > 20 ? 'heavy' : 'light' }); } catch (e) { noop(); }
      }
    };
    function eachTouch(e, cb) {
      var list = (e && (e.changedTouches && e.changedTouches.length ? e.changedTouches : e.touches)) || [];
      for (var i = 0; i < list.length; i++) cb(list[i].clientX || 0, list[i].clientY || 0);
    }
    if (tt.onTouchStart) tt.onTouchStart(function (e) { if (state.pointer.down) eachTouch(e, state.pointer.down); });
    if (tt.onTouchMove) tt.onTouchMove(function (e) { if (state.pointer.move) eachTouch(e, state.pointer.move); });
    if (tt.onTouchEnd) tt.onTouchEnd(function (e) { if (state.pointer.up) eachTouch(e, state.pointer.up); });
    if (tt.onTouchCancel && tt.onTouchCancel !== tt.onTouchEnd) {
      tt.onTouchCancel(function (e) { if (state.pointer.up) eachTouch(e, state.pointer.up); });
    }
    if (tt.onWindowResize) {
      tt.onWindowResize(function (res) {
        state.width = res.windowWidth || state.width;
        state.height = res.windowHeight || state.height;
        state.resize();
      });
    }
    return state;
  }

  function create() {
    if (typeof tt !== 'undefined' && tt && typeof tt.createCanvas === 'function') return createTT();
    return createWeb();
  }

  return { create: create };
}));

/**
 * 平台适配：抖音小游戏（tt）与浏览器（DOM）。
 * 只暴露 canvas / 尺寸 / 安全区 / 指针 / 存储 / 帧循环 / 震动，游戏层不判断平台。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.InkSiege = root.InkSiege || {};
    root.InkSiege.Platform = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function clampDpr(v) { return Math.max(1, Math.min(2, Number(v) || 1)); }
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
      now: function () {
        return (window.performance && window.performance.now) ? window.performance.now() : Date.now();
      },
      createCanvas: function (w, h) {
        var c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(w || 1));
        c.height = Math.max(1, Math.round(h || 1));
        return c;
      }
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
    state.onResize = function (cb) {
      state.resizeHandlers.push(cb);
      cb(state.width, state.height);
    };
    state.vibrate = function (ms) {
      if (navigator && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) { noop(); } }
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
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    state.resize();
    return state;
  }

  function createTT(tt) {
    var info = tt.getSystemInfoSync ? tt.getSystemInfoSync() : {};
    var canvas = tt.createCanvas();
    var ctx = canvas.getContext('2d');
    var dpr = clampDpr(info.pixelRatio || 1);
    var state = {
      isTT: true,
      canvas: canvas,
      ctx: ctx,
      width: info.windowWidth || 375,
      height: info.windowHeight || 667,
      dpr: dpr,
      safeTop: (info.safeArea && info.safeArea.top) || info.statusBarHeight || 0,
      safeBottom: info.safeArea ? Math.max(0, (info.windowHeight || 667) - info.safeArea.bottom) : 0,
      storage: {
        get: function (key) {
          try {
            var v = tt.getStorageSync(key);
            return v === undefined ? null : v;
          } catch (e) { return null; }
        },
        set: function (key, value) {
          try { tt.setStorageSync(key, value); } catch (e) { noop(); }
        }
      },
      pointer: { down: null, move: null, up: null },
      resizeHandlers: [],
      raf: function (cb) {
        if (typeof canvas.requestAnimationFrame === 'function') return canvas.requestAnimationFrame(cb);
        return setTimeout(function () { cb(Date.now()); }, 16);
      },
      now: function () { return Date.now(); },
      createCanvas: function (w, h) {
        var c = tt.createCanvas();
        c.width = Math.max(1, Math.round(w || 1));
        c.height = Math.max(1, Math.round(h || 1));
        return c;
      }
    };
    canvas.width = Math.round(state.width * dpr);
    canvas.height = Math.round(state.height * dpr);
    state.onPointer = function (down, move, up) {
      state.pointer.down = down;
      state.pointer.move = move;
      state.pointer.up = up;
    };
    state.onResize = function (cb) {
      state.resizeHandlers.push(cb);
      cb(state.width, state.height);
    };
    state.vibrate = function (ms) {
      try { tt.vibrateShort({ type: ms > 20 ? 'heavy' : 'light' }); } catch (e) { noop(); }
    };
    function toLocal(t) {
      var cx = t.clientX !== undefined ? t.clientX : t.x;
      var cy = t.clientY !== undefined ? t.clientY : t.y;
      return { x: cx, y: cy };
    }
    if (tt.onTouchStart) tt.onTouchStart(function (e) {
      var t = e.touches && e.touches[0];
      if (t && state.pointer.down) state.pointer.down(toLocal(t).x, toLocal(t).y);
    });
    if (tt.onTouchMove) tt.onTouchMove(function (e) {
      var t = e.touches && e.touches[0];
      if (t && state.pointer.move) state.pointer.move(toLocal(t).x, toLocal(t).y);
    });
    if (tt.onTouchEnd) tt.onTouchEnd(function (e) {
      var t = (e.changedTouches && e.changedTouches[0]) || (e.touches && e.touches[0]);
      if (t && state.pointer.up) state.pointer.up(toLocal(t).x, toLocal(t).y);
    });
    return state;
  }

  function create() {
    if (typeof tt !== 'undefined' && tt && tt.createCanvas) return createTT(tt);
    return createWeb();
  }

  return { create: create, createWeb: createWeb, createTT: createTT };
}));

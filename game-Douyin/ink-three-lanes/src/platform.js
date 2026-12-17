/**
 * 平台适配：抖音（tt）与浏览器（DOM）。
 * App 只依赖这里的统一接口：canvas / 尺寸 / 指针 / 键盘 / 存储 / 帧循环 / 震动。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.InkLanes = root.InkLanes || {};
    root.InkLanes.Platform = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function clampDpr(v) { return Math.max(1, Math.min(2, Number(v) || 1)); }

  function createWeb(options) {
    options = options || {};
    var canvas = options.canvas || (typeof document !== 'undefined' ? document.getElementById('game-canvas') : null);
    if (!canvas) throw new Error('缺少 #game-canvas');
    var ctx = canvas.getContext('2d');
    var dpr = clampDpr(window.devicePixelRatio || 1);
    var state = {
      isTT: false,
      tt: null,
      canvas: canvas,
      ctx: ctx,
      width: 0,
      height: 0,
      dpr: dpr,
      safeTop: 0,
      safeBottom: 0,
      pointerHandlers: [],
      keyHandlers: [],
      resizeHandlers: [],
      storage: {
        get: function (key) {
          try { return window.localStorage.getItem(key); } catch (e) { return null; }
        },
        set: function (key, value) {
          try { window.localStorage.setItem(key, value); } catch (e) { /* ignore */ }
        }
      },
      vibrate: function () { if (navigator.vibrate) navigator.vibrate(12); },
      now: function () {
        return (window.performance && window.performance.now) ? window.performance.now() : Date.now();
      },
      requestFrame: function (cb) { return window.requestAnimationFrame(cb); },
      onPointer: function (cb) { state.pointerHandlers.push(cb); },
      onKey: function (cb) { state.keyHandlers.push(cb); },
      onResize: function (cb) { state.resizeHandlers.push(cb); cb(state.width, state.height); },
      flushResize: function () {
        state.resizeHandlers.forEach(function (cb) { cb(state.width, state.height); });
      },
      createCanvas: function (w, h) {
        var c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(w || 1));
        c.height = Math.max(1, Math.round(h || 1));
        return c;
      },
      createAudioContext: function () {
        var Ctor = window.AudioContext || window.webkitAudioContext;
        return Ctor ? new Ctor() : null;
      }
    };

    function emit(type, clientX, clientY) {
      var rect = canvas.getBoundingClientRect();
      var x = clientX - rect.left;
      var y = clientY - rect.top;
      state.pointerHandlers.forEach(function (cb) { cb({ type: type, x: x, y: y }); });
    }

    function resize() {
      var w = Math.max(1, window.innerWidth);
      var h = Math.max(1, window.innerHeight);
      dpr = clampDpr(window.devicePixelRatio || 1);
      state.dpr = dpr;
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      state.width = w;
      state.height = h;
      state.flushResize();
    }

    var hasPointer = 'onpointerdown' in window;
    if (hasPointer) {
      canvas.addEventListener('pointerdown', function (e) {
        canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
        emit('down', e.clientX, e.clientY);
      });
      canvas.addEventListener('pointermove', function (e) { emit('move', e.clientX, e.clientY); });
      canvas.addEventListener('pointerup', function (e) { emit('up', e.clientX, e.clientY); });
      canvas.addEventListener('pointercancel', function (e) { emit('up', e.clientX, e.clientY); });
    } else {
      canvas.addEventListener('touchstart', function (e) {
        var t = e.touches[0];
        if (t) emit('down', t.clientX, t.clientY);
        e.preventDefault();
      }, { passive: false });
      canvas.addEventListener('touchmove', function (e) {
        var t = e.touches[0];
        if (t) emit('move', t.clientX, t.clientY);
        e.preventDefault();
      }, { passive: false });
      canvas.addEventListener('touchend', function (e) {
        var t = e.changedTouches[0];
        if (t) emit('up', t.clientX, t.clientY);
      });
      canvas.addEventListener('mousedown', function (e) { emit('down', e.clientX, e.clientY); });
      window.addEventListener('mousemove', function (e) { emit('move', e.clientX, e.clientY); });
      window.addEventListener('mouseup', function (e) { emit('up', e.clientX, e.clientY); });
    }
    window.addEventListener('keydown', function (e) {
      state.keyHandlers.forEach(function (cb) { cb({ type: 'down', key: e.key }); });
    });
    window.addEventListener('keyup', function (e) {
      state.keyHandlers.forEach(function (cb) { cb({ type: 'up', key: e.key }); });
    });
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);

    resize();
    state.resize = resize;
    return state;
  }

  function createTT(t, options) {
    options = options || {};
    var info = t.getSystemInfoSync();
    // 抖音端没有 DOM：画布只能由 tt.createCanvas() 创建；
    // 入口若已建好画布则显式传入，避免重复创建导致第二张画布不上屏。
    var canvas = options.canvas || t.createCanvas();
    var ctx = canvas.getContext('2d');
    var dpr = clampDpr(info.pixelRatio || 1);
    var w = info.windowWidth;
    var h = info.windowHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    if (ctx.setTransform) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    else ctx.scale(dpr, dpr);

    var safe = info.safeArea || { top: 0, bottom: h };
    var state = {
      isTT: true,
      tt: t,
      canvas: canvas,
      ctx: ctx,
      width: w,
      height: h,
      dpr: dpr,
      safeTop: Math.max(0, safe.top || 0),
      safeBottom: Math.max(0, h - (safe.bottom === undefined ? h : safe.bottom)),
      pointerHandlers: [],
      keyHandlers: [],
      resizeHandlers: [],
      storage: {
        get: function (key) {
          try { var v = t.getStorageSync(key); return v === '' ? null : v; } catch (e) { return null; }
        },
        set: function (key, value) {
          try { t.setStorageSync(key, value); } catch (e) { /* ignore */ }
        }
      },
      vibrate: function () {
        try { t.vibrateShort && t.vibrateShort({ type: 'light' }); } catch (e) { /* ignore */ }
      },
      now: function () {
        return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      },
      requestFrame: function (cb) {
        if (typeof canvas.requestAnimationFrame === 'function') return canvas.requestAnimationFrame(cb);
        if (typeof requestAnimationFrame === 'function') return requestAnimationFrame(cb);
        return setTimeout(function () { cb(Date.now()); }, 16);
      },
      onPointer: function (cb) { state.pointerHandlers.push(cb); },
      onKey: function (cb) { state.keyHandlers.push(cb); },
      onResize: function (cb) { state.resizeHandlers.push(cb); cb(state.width, state.height); },
      flushResize: function () {
        state.resizeHandlers.forEach(function (cb) { cb(state.width, state.height); });
      },
      createCanvas: function (w, h) {
        var c = t.createCanvas();
        c.width = Math.max(1, Math.round(w || 1));
        c.height = Math.max(1, Math.round(h || 1));
        return c;
      },
      createAudioContext: function () {
        try {
          if (typeof t.createWebAudioContext === 'function') return t.createWebAudioContext();
        } catch (e) { /* ignore */ }
        return null;
      }
    };

    function emit(type, touch) {
      if (!touch) return;
      state.pointerHandlers.forEach(function (cb) {
        cb({ type: type, x: touch.clientX, y: touch.clientY });
      });
    }
    t.onTouchStart(function (e) { emit('down', e.touches && e.touches[0]); });
    t.onTouchMove(function (e) { emit('move', e.touches && e.touches[0]); });
    t.onTouchEnd(function (e) { emit('up', e.changedTouches && e.changedTouches[0]); });
    if (t.onTouchCancel) t.onTouchCancel(function (e) { emit('up', e.changedTouches && e.changedTouches[0]); });
    return state;
  }

  function create(options) {
    options = options || {};
    var g = (typeof globalThis !== 'undefined') ? globalThis : this;
    var ttApi = g && g.tt;
    // 只要宿主提供了 tt.createCanvas，就是小游戏环境；不能再看 document，
    // 抖音开发者工具的 helium 运行时可能注入 document 垫片，会把启动带进 web 分支。
    if (ttApi && typeof ttApi.createCanvas === 'function') return createTT(ttApi, options);
    return createWeb(options);
  }

  return { create: create, createWeb: createWeb, createTT: createTT };
}));

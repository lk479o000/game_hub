/**
 * 平台适配：抖音小游戏（tt）与浏览器（DOM）。
 * 只暴露 canvas / 尺寸 / 安全区 / 指针 / 存储 / 帧循环，游戏层不判断平台。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.SlapStorm = root.SlapStorm || {};
    root.SlapStorm.Platform = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function clampDpr(v) {
    return Math.max(1, Math.min(2, Number(v) || 1));
  }

  function readSafeInsets() {
    var out = { top: 0, bottom: 0 };
    if (typeof document === 'undefined' || !document.body) return out;
    var probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;' +
      'pointer-events:none;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);';
    document.body.appendChild(probe);
    var style = window.getComputedStyle(probe);
    out.top = parseFloat(style.paddingTop) || 0;
    out.bottom = parseFloat(style.paddingBottom) || 0;
    document.body.removeChild(probe);
    return out;
  }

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
      desktop: false,
      storage: {
        get: function (key) {
          try { return window.localStorage.getItem(key); } catch (error) { return null; }
        },
        set: function (key, value) {
          try { window.localStorage.setItem(key, value); } catch (error) { /* ignore */ }
        },
        remove: function (key) {
          try { window.localStorage.removeItem(key); } catch (error) { /* ignore */ }
        }
      },
      pointerHandlers: { down: null, move: null, up: null },
      resizeHandlers: [],
      raf: function (cb) {
        return window.requestAnimationFrame(cb);
      },
      cancelRaf: function (id) {
        if (window.cancelAnimationFrame) window.cancelAnimationFrame(id);
      },
      now: function () {
        return (window.performance && window.performance.now) ? window.performance.now() : Date.now();
      }
    };

    state.resize = function () {
      var viewW = Math.max(1, window.innerWidth || 375);
      var viewH = Math.max(1, window.innerHeight || 667);
      var width = viewW;
      var height = viewH;
      // 桌面浏览器不把游戏拉伸到整个窗口：限制为居中的 9:16 画布。
      if (viewW >= 600) {
        width = Math.min(430, viewH * 9 / 16);
        height = width * 16 / 9;
        if (height > viewH) {
          height = viewH;
          width = height * 9 / 16;
        }
        width = Math.max(280, Math.round(width));
        height = Math.round(height);
      }
      var insets = readSafeInsets();
      state.desktop = viewW >= 600;
      state.width = Math.round(width);
      state.height = Math.round(height);
      state.safeTop = Math.max(0, Math.round(insets.top));
      state.safeBottom = Math.max(0, Math.round(insets.bottom));
      state.dpr = clampDpr(window.devicePixelRatio || 1);
      canvas.width = Math.round(state.width * state.dpr);
      canvas.height = Math.round(state.height * state.dpr);
      canvas.style.width = state.width + 'px';
      canvas.style.height = state.height + 'px';
      for (var i = 0; i < state.resizeHandlers.length; i++) {
        state.resizeHandlers[i](state.width, state.height);
      }
    };

    state.onPointerDown = function (cb) { state.pointerHandlers.down = cb; };
    state.onPointerMove = function (cb) { state.pointerHandlers.move = cb; };
    state.onPointerUp = function (cb) { state.pointerHandlers.up = cb; };
    state.onResize = function (cb) { state.resizeHandlers.push(cb); };

    function localPoint(event) {
      var rect = canvas.getBoundingClientRect();
      return {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top
      };
    }

    canvas.addEventListener('pointerdown', function (event) {
      event.preventDefault();
      if (state.pointerHandlers.down) {
        var p = localPoint(event);
        state.pointerHandlers.down(p.x, p.y, event.pointerId || 1);
      }
      try { canvas.setPointerCapture(event.pointerId); } catch (error) { /* ignore */ }
    }, { passive: false });

    canvas.addEventListener('pointermove', function (event) {
      if (state.pointerHandlers.move) {
        var p = localPoint(event);
        state.pointerHandlers.move(p.x, p.y, event.pointerId || 1);
      }
    }, { passive: true });

    function up(event) {
      if (state.pointerHandlers.up) {
        var p = localPoint(event);
        state.pointerHandlers.up(p.x, p.y, event.pointerId || 1);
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
    // 小游戏以窗口尺寸为画布逻辑尺寸；screenWidth/Height 只用于推算底部安全区。
    var width = info.windowWidth || info.screenWidth || 375;
    var height = info.windowHeight || info.screenHeight || 667;
    var screenW = info.screenWidth || width;
    var screenH = info.screenHeight || height;
    var dpr = clampDpr(info.pixelRatio || 1);
    var canvas = tt.createCanvas();
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    var safe = info.safeArea || null;
    var safeTop = safe && isFinite(safe.top) ? safe.top : (info.statusBarHeight || 0);
    var safeBottom = safe && isFinite(safe.bottom) ? screenH - safe.bottom : 0;
    safeTop = Math.max(0, Math.min(Math.round(safeTop), Math.round(height * 0.2)));
    safeBottom = Math.max(0, Math.min(Math.round(safeBottom), Math.round(height * 0.2)));
    var state = {
      isTT: true,
      canvas: canvas,
      ctx: canvas.getContext('2d'),
      width: width,
      height: height,
      screenWidth: screenW,
      screenHeight: screenH,
      dpr: dpr,
      safeTop: safeTop,
      safeBottom: safeBottom,
      desktop: false,
      storage: {
        get: function (key) {
          try {
            var value = tt.getStorageSync(key);
            return value === '' || value === undefined ? null : value;
          } catch (error) { return null; }
        },
        set: function (key, value) {
          try { tt.setStorageSync(key, value); } catch (error) { /* ignore */ }
        },
        remove: function (key) {
          try { tt.removeStorageSync(key); } catch (error) { /* ignore */ }
        }
      },
      pointerHandlers: { down: null, move: null, up: null },
      resizeHandlers: [],
      raf: function (cb) {
        if (typeof requestAnimationFrame === 'function') return requestAnimationFrame(cb);
        return setTimeout(function () { cb(Date.now()); }, 16);
      },
      cancelRaf: function (id) {
        if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id);
        else clearTimeout(id);
      },
      now: function () {
        return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      }
    };

    state.resize = function () {
      canvas.width = Math.round(state.width * state.dpr);
      canvas.height = Math.round(state.height * state.dpr);
      for (var i = 0; i < state.resizeHandlers.length; i++) {
        state.resizeHandlers[i](state.width, state.height);
      }
    };

    function eachTouch(event, cb) {
      var list = (event && (event.changedTouches && event.changedTouches.length
        ? event.changedTouches
        : event.touches)) || [];
      for (var i = 0; i < list.length; i++) {
        var t = list[i];
        cb(t.clientX || 0, t.clientY || 0, t.identifier === undefined ? i + 1 : t.identifier);
      }
    }

    state.onPointerDown = function (cb) { state.pointerHandlers.down = cb; };
    state.onPointerMove = function (cb) { state.pointerHandlers.move = cb; };
    state.onPointerUp = function (cb) { state.pointerHandlers.up = cb; };
    state.onResize = function (cb) { state.resizeHandlers.push(cb); };

    if (tt.onTouchStart) {
      tt.onTouchStart(function (event) {
        if (state.pointerHandlers.down) eachTouch(event, state.pointerHandlers.down);
      });
    }
    if (tt.onTouchMove) {
      tt.onTouchMove(function (event) {
        if (state.pointerHandlers.move) eachTouch(event, state.pointerHandlers.move);
      });
    }
    if (tt.onTouchEnd) {
      tt.onTouchEnd(function (event) {
        if (state.pointerHandlers.up) eachTouch(event, state.pointerHandlers.up);
      });
    }
    if (tt.onTouchCancel && tt.onTouchCancel !== tt.onTouchEnd) {
      tt.onTouchCancel(function (event) {
        if (state.pointerHandlers.up) eachTouch(event, state.pointerHandlers.up);
      });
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

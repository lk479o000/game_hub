/**
 * 抖音小游戏适配器：tt.createCanvas / 触摸事件 / 本地存储 / 震动。
 * 声音暂不使用外部音频资源；如需音效可在此接入 tt.createInnerAudioContext。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.EmberWatch = root.EmberWatch || {};
    root.EmberWatch.TTAdapter = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function TTAdapter() {
    var info = tt.getSystemInfoSync();
    this.canvas = tt.createCanvas();
    this.ctx = this.canvas.getContext('2d');
    this.dpr = Math.min(2, info.pixelRatio || 1);
    this.width = info.windowWidth || 375;
    this.height = info.windowHeight || 667;
    this.resizeCanvas(this.width, this.height);
    this.sound = {
      play: function () {},
      setMuted: function () {},
      unlock: function () {}
    };
    this.storage = {
      get: function (key) {
        try {
          var value = tt.getStorageSync(key);
          return value === '' || value === undefined || value === null ? null : value;
        } catch (error) {
          return null;
        }
      },
      set: function (key, value) {
        try { tt.setStorageSync(key, value); } catch (error) { /* ignore */ }
      }
    };
    this._resizeCb = null;
    var self = this;
    if (tt.onWindowResize) {
      tt.onWindowResize(function (res) {
        var width = res.windowWidth || self.width;
        var height = res.windowHeight || self.height;
        self.width = width;
        self.height = height;
        self.resizeCanvas(width, height);
        if (self._resizeCb) self._resizeCb(width, height);
      });
    }
  }

  TTAdapter.prototype.resizeCanvas = function (width, height) {
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);
  };

  TTAdapter.prototype.onResize = function (callback) {
    this._resizeCb = callback;
  };

  TTAdapter.prototype.onPointer = function (handlers) {
    function touchPoint(event) {
      var touch = (event.touches && event.touches[0])
        || (event.changedTouches && event.changedTouches[0]);
      if (!touch) return null;
      return { x: touch.clientX, y: touch.clientY };
    }

    tt.onTouchStart(function (event) {
      var p = touchPoint(event);
      if (p) handlers.down(p.x, p.y);
    });
    tt.onTouchMove(function (event) {
      var p = touchPoint(event);
      if (p) handlers.move(p.x, p.y);
    });
    var end = function (event) {
      var p = touchPoint(event);
      if (p && handlers.up) handlers.up(p.x, p.y);
    };
    tt.onTouchEnd(end);
    if (tt.onTouchCancel) tt.onTouchCancel(end);
  };

  TTAdapter.prototype.requestFrame = function (callback) {
    if (typeof requestAnimationFrame === 'function') return requestAnimationFrame(callback);
    return setTimeout(function () { callback(Date.now()); }, 16);
  };

  TTAdapter.prototype.createCanvas = function () {
    return tt.createCanvas();
  };

  TTAdapter.prototype.vibrate = function (kind) {
    try {
      if (tt.vibrateShort) tt.vibrateShort({ type: kind === 'heavy' ? 'heavy' : 'light' });
    } catch (error) {
      // 部分低端机不支持震动
    }
  };

  return TTAdapter;
}));

/**
 * 抖音小游戏适配器：tt.createCanvas / 触摸事件 / 本地存储 / 震动 / 音频。
 * 音频全部使用 assets/audio 下程序化合成的 WAV，通过 tt.createInnerAudioContext 播放，
 * 不依赖 DOM，也不使用 WebAudio。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('../audio/bank'), require('../audio/manifest')
    );
  } else {
    root.EmberWatch = root.EmberWatch || {};
    root.EmberWatch.TTAdapter = factory(
      root.EmberWatch.AudioBank, root.EmberWatch.AudioManifest
    );
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (AudioBank, Manifest) {
  'use strict';

  function TTAudioBackend(basePath) {
    this.basePath = basePath || 'assets/audio/';
    this.volume = Manifest.volume;
    this.contexts = {};
    this.failed = {};
  }

  TTAudioBackend.prototype.setVolume = function (volume) {
    this.volume = volume;
    for (var name in this.contexts) {
      if (Object.prototype.hasOwnProperty.call(this.contexts, name)) {
        try { this.contexts[name].volume = volume; } catch (error) { /* ignore */ }
      }
    }
  };

  TTAudioBackend.prototype.unlock = function () {
    // 抖音小游戏不需要浏览器式手势解锁
  };

  TTAudioBackend.prototype.contextFor = function (name) {
    if (this.failed[name]) return null;
    var context = this.contexts[name];
    if (context) return context;
    if (typeof tt === 'undefined' || !tt.createInnerAudioContext) {
      this.failed[name] = true;
      return null;
    }
    try {
      context = tt.createInnerAudioContext();
      context.src = this.basePath + name + '.wav';
      context.loop = false;
      context.volume = this.volume;
      if ('obeyMuteSwitch' in context) context.obeyMuteSwitch = false;
      var self = this;
      if (context.onError) {
        context.onError(function () { self.failed[name] = true; });
      }
      this.contexts[name] = context;
      return context;
    } catch (error) {
      this.failed[name] = true;
      return null;
    }
  };

  TTAudioBackend.prototype.play = function (name, options) {
    var context = this.contextFor(name);
    if (!context) return;
    try {
      context.volume = Math.max(0.0001, this.volume * ((options && options.gain) || 1));
    } catch (error) { /* 部分基础库不支持改音量 */ }
    try { context.stop(); } catch (error) { /* 首次播放时 stop 可能失败 */ }
    try { context.seek(0); } catch (error) { /* ignore */ }
    try { context.play(); } catch (error) { /* ignore */ }
  };

  function TTAdapter() {
    var info = tt.getSystemInfoSync();
    this.canvas = tt.createCanvas();
    this.ctx = this.canvas.getContext('2d');
    this.dpr = Math.min(2, info.pixelRatio || 1);
    this.width = info.windowWidth || 375;
    this.height = info.windowHeight || 667;
    this.resizeCanvas(this.width, this.height);
    this.sound = new AudioBank(new TTAudioBackend('assets/audio/'));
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

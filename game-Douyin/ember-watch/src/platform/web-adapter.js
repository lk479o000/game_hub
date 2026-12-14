/**
 * 浏览器适配器：用于本地预览与自动化验证（不是抖音运行时依赖）。
 * 音频：预加载 assets/audio/*.wav，用 WebAudio 播放（无外部素材）。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('../audio/bank'), require('../audio/manifest')
    );
  } else {
    root.EmberWatch = root.EmberWatch || {};
    root.EmberWatch.WebAdapter = factory(
      root.EmberWatch.AudioBank, root.EmberWatch.AudioManifest
    );
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (AudioBank, Manifest) {
  'use strict';

  var FILES = Manifest.files;

  function WebAudioBackend(basePath) {
    this.basePath = basePath || '../assets/audio/';
    this.ctx = null;
    this.buffers = {};
    this.loading = {};
    this.volume = Manifest.volume;
    this.preloaded = false;
  }

  WebAudioBackend.prototype.ensure = function () {
    if (!this.ctx) {
      var Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      try { this.ctx = new Ctor(); } catch (error) { return null; }
    }
    if (this.ctx.state === 'suspended') {
      try { this.ctx.resume(); } catch (error) { /* ignore */ }
    }
    return this.ctx;
  };

  WebAudioBackend.prototype.unlock = function () {
    var ctx = this.ensure();
    if (!ctx) return;
    this.preload();
  };

  WebAudioBackend.prototype.setVolume = function (volume) {
    this.volume = volume;
  };

  WebAudioBackend.prototype.preload = function () {
    if (this.preloaded) return;
    this.preloaded = true;
    var self = this;
    FILES.forEach(function (name) { self.load(name); });
  };

  WebAudioBackend.prototype.load = function (name) {
    var self = this;
    if (this.buffers[name] || this.loading[name]) return;
    if (typeof fetch !== 'function') return;
    this.loading[name] = true;
    fetch(this.basePath + name + '.wav', { cache: 'force-cache' })
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.arrayBuffer();
      })
      .then(function (buffer) {
        var ctx = self.ensure();
        if (!ctx) return null;
        return new Promise(function (resolve) {
          ctx.decodeAudioData(buffer, resolve, function () { resolve(null); });
        });
      })
      .then(function (decoded) {
        if (decoded) self.buffers[name] = decoded;
        self.loading[name] = false;
      })
      .catch(function () {
        self.loading[name] = false;
      });
  };

  WebAudioBackend.prototype.play = function (name, options) {
    var ctx = this.ensure();
    if (!ctx) return;
    var buffer = this.buffers[name];
    if (!buffer) {
      this.load(name);
      return;
    }
    var gainValue = this.volume * ((options && options.gain) || 1);
    var source = ctx.createBufferSource();
    var gain = ctx.createGain();
    var start = ctx.currentTime;
    gain.gain.setValueAtTime(Math.max(0.0001, gainValue), start);
    source.buffer = buffer;
    source.connect(gain);
    gain.connect(ctx.destination);
    source.start(start);
  };

  function WebAdapter(canvas, options) {
    options = options || {};
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = 0;
    this.height = 0;
    this.audioBase = options.audioBase || '../assets/audio/';
    this.sound = new AudioBank(new WebAudioBackend(this.audioBase));
    this.storage = {
      get: function (key) {
        try { return window.localStorage.getItem(key); } catch (error) { return null; }
      },
      set: function (key, value) {
        try { window.localStorage.setItem(key, value); } catch (error) { /* ignore */ }
      }
    };
    this._resizeCb = null;
    var self = this;
    window.addEventListener('resize', function () { self.measure(); });
    // 预加载音频文件（播放仍需要一次用户手势解锁）
    this.sound.backend.preload();
    this.measure();
  }

  WebAdapter.prototype.measure = function () {
    var w = window.innerWidth;
    var h = window.innerHeight;
    this.width = w;
    this.height = h;
    this.resizeCanvas(w, h);
    if (this._resizeCb) this._resizeCb(w, h);
  };

  WebAdapter.prototype.resizeCanvas = function (width, height) {
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);
    this.canvas.style.width = width + 'px';
    this.canvas.style.height = height + 'px';
  };

  WebAdapter.prototype.onResize = function (callback) {
    this._resizeCb = callback;
  };

  WebAdapter.prototype.onPointer = function (handlers) {
    var canvas = this.canvas;
    function point(event) {
      var rect = canvas.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    }
    canvas.addEventListener('pointerdown', function (event) {
      event.preventDefault();
      if (canvas.setPointerCapture && event.pointerId !== undefined) {
        try { canvas.setPointerCapture(event.pointerId); } catch (error) { /* ignore */ }
      }
      var p = point(event);
      handlers.down(p.x, p.y);
    }, { passive: false });

    canvas.addEventListener('pointermove', function (event) {
      var p = point(event);
      handlers.move(p.x, p.y);
    });

    function release(event) {
      var p = point(event);
      if (handlers.up) handlers.up(p.x, p.y);
    }
    canvas.addEventListener('pointerup', release);
    window.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
  };

  WebAdapter.prototype.requestFrame = function (callback) {
    return window.requestAnimationFrame(callback);
  };

  WebAdapter.prototype.createCanvas = function () {
    return document.createElement('canvas');
  };

  WebAdapter.prototype.vibrate = function (kind) {
    if (navigator.vibrate) {
      try { navigator.vibrate(kind === 'heavy' ? 35 : 12); } catch (error) { /* ignore */ }
    }
  };

  return WebAdapter;
}));

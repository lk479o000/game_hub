/**
 * 浏览器适配器：用于本地预览与自动化验证（不是抖音运行时依赖）。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.EmberWatch = root.EmberWatch || {};
    root.EmberWatch.WebAdapter = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function Sound() {
    this.ctx = null;
    this.muted = false;
  }

  Sound.prototype.setMuted = function (muted) {
    this.muted = !!muted;
  };

  Sound.prototype.ensure = function () {
    if (this.muted) return null;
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

  Sound.prototype.unlock = function () {
    this.ensure();
  };

  Sound.prototype.tone = function (freq, duration, type, volume, delay, slideTo) {
    var ctx = this.ensure();
    if (!ctx) return;
    var start = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), start + duration);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume || 0.06, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.03);
  };

  Sound.prototype.play = function (name) {
    if (this.muted) return;
    switch (name) {
      case 'click':
        this.tone(620, 0.05, 'triangle', 0.03);
        break;
      case 'buy':
        this.tone(520, 0.08, 'triangle', 0.05);
        this.tone(780, 0.1, 'triangle', 0.045, 0.05);
        break;
      case 'merge':
        this.tone(523, 0.14, 'triangle', 0.05);
        this.tone(784, 0.16, 'triangle', 0.05, 0.04);
        this.tone(1046, 0.2, 'sine', 0.04, 0.08);
        break;
      case 'kill':
        this.tone(300, 0.08, 'square', 0.025);
        break;
      case 'hurt':
        this.tone(160, 0.24, 'sawtooth', 0.06, 0, 74);
        break;
      case 'heal':
        this.tone(640, 0.2, 'sine', 0.045, 0, 980);
        break;
      case 'wave':
        this.tone(330, 0.18, 'triangle', 0.05);
        this.tone(440, 0.22, 'triangle', 0.05, 0.12);
        break;
      case 'clear':
        this.tone(523, 0.1, 'sine', 0.05);
        this.tone(659, 0.14, 'sine', 0.05, 0.07);
        break;
      case 'horn':
        this.tone(220, 0.42, 'sawtooth', 0.05, 0, 174);
        this.tone(110, 0.5, 'triangle', 0.04, 0.04, 88);
        break;
      case 'win':
        this.tone(523, 0.16, 'triangle', 0.055);
        this.tone(659, 0.16, 'triangle', 0.055, 0.12);
        this.tone(784, 0.18, 'triangle', 0.055, 0.24);
        this.tone(1046, 0.34, 'sine', 0.05, 0.36);
        break;
      case 'lose':
        this.tone(330, 0.22, 'triangle', 0.05);
        this.tone(262, 0.24, 'triangle', 0.05, 0.16);
        this.tone(196, 0.4, 'sine', 0.05, 0.32);
        break;
      case 'error':
        this.tone(170, 0.13, 'square', 0.035);
        break;
      default:
        break;
    }
  };

  function WebAdapter(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = 0;
    this.height = 0;
    this.sound = new Sound();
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

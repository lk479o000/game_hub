/**
 * 轻量音频：浏览器用 WebAudio 实时合成；抖音小游戏用 InnerAudioContext 播放本地 WAV。
 * 首次触摸时 unlock，避免自动播放策略 / 小游戏音频上下文未解锁。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.SlapStorm = root.SlapStorm || {};
    root.SlapStorm.Audio = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var FILES = {
    slap: 'assets/audio/slap.wav',
    crit: 'assets/audio/crit.wav',
    upgrade: 'assets/audio/upgrade.wav',
    clear: 'assets/audio/clear.wav',
    fail: 'assets/audio/fail.wav',
    tap: 'assets/audio/tap.wav'
  };

  function Audio(platform) {
    this.platform = platform || {};
    this.muted = false;
    this.unlocked = false;
    this.ctx = null;
    this.ttPool = {};
    this.lastPlay = {};
  }

  Audio.prototype.unlock = function () {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended' && this.ctx.resume) {
        try { this.ctx.resume(); } catch (error) { /* ignore */ }
      }
      return;
    }
    this.unlocked = true;
    var Ctx = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
    if (Ctx) {
      try {
        this.ctx = new Ctx();
        if (this.ctx.state === 'suspended' && this.ctx.resume) this.ctx.resume();
      } catch (error) {
        this.ctx = null;
      }
    }
    if (!this.ctx && typeof tt !== 'undefined' && tt && tt.createInnerAudioContext) {
      for (var key in FILES) {
        if (!Object.prototype.hasOwnProperty.call(FILES, key)) continue;
        try {
          var audio = tt.createInnerAudioContext();
          audio.src = FILES[key];
          audio.volume = 0.45;
          this.ttPool[key] = audio;
        } catch (error) { /* ignore */ }
      }
    }
  };

  Audio.prototype.setMuted = function (muted) {
    this.muted = !!muted;
  };

  Audio.prototype.toggle = function () {
    this.muted = !this.muted;
    return this.muted;
  };

  Audio.prototype.tone = function (freq, dur, type, gain, slideTo, delay) {
    var ctx = this.ctx;
    if (!ctx) return;
    var t0 = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator();
    var amp = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain || 0.08, t0 + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  };

  Audio.prototype.noise = function (dur, gain, freq) {
    var ctx = this.ctx;
    if (!ctx) return;
    var length = Math.max(1, Math.floor(ctx.sampleRate * dur));
    var buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }
    var src = ctx.createBufferSource();
    src.buffer = buffer;
    var filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq || 1200;
    var amp = ctx.createGain();
    amp.gain.value = gain || 0.09;
    src.connect(filter);
    filter.connect(amp);
    amp.connect(ctx.destination);
    src.start();
  };

  Audio.prototype.synth = function (name) {
    if (!this.ctx) return;
    if (name === 'slap') {
      this.noise(0.12, 0.11, 1100);
      this.tone(120, 0.14, 'sine', 0.12, 48);
    } else if (name === 'crit') {
      this.noise(0.09, 0.08, 2400);
      this.tone(880, 0.22, 'triangle', 0.1, 1560);
      this.tone(1320, 0.18, 'sine', 0.05, 1980, 0.03);
    } else if (name === 'upgrade') {
      this.tone(523, 0.12, 'triangle', 0.07, 523, 0);
      this.tone(659, 0.12, 'triangle', 0.07, 659, 0.07);
      this.tone(784, 0.18, 'triangle', 0.08, 784, 0.14);
    } else if (name === 'clear') {
      var notes = [523, 659, 784, 1046];
      for (var i = 0; i < notes.length; i++) {
        this.tone(notes[i], 0.24, 'triangle', 0.075, notes[i], i * 0.09);
      }
    } else if (name === 'fail') {
      this.tone(392, 0.22, 'sawtooth', 0.06, 330);
      this.tone(262, 0.34, 'sawtooth', 0.06, 196, 0.12);
    } else if (name === 'tap') {
      this.tone(640, 0.05, 'square', 0.035, 420);
    } else if (name === 'boss') {
      this.tone(70, 0.5, 'sawtooth', 0.09, 40);
      this.noise(0.3, 0.06, 500);
    }
  };

  Audio.prototype.play = function (name) {
    if (this.muted || !name) return;
    var now = Date.now();
    var gap = name === 'slap' ? 45 : 90;
    if (this.lastPlay[name] && now - this.lastPlay[name] < gap) return;
    this.lastPlay[name] = now;
    if (this.ctx) {
      this.synth(name);
      return;
    }
    var audio = this.ttPool[name];
    if (audio) {
      try {
        if (audio.stop) audio.stop();
        if (audio.seek) audio.seek(0);
        audio.play();
      } catch (error) { /* ignore */ }
    }
  };

  return Audio;
}));

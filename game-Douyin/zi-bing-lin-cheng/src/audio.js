/**
 * 音效：全部程序化合成（自产，不依赖外部素材）。
 * - 浏览器：WebAudio 实时合成
 * - 抖音小游戏：播放 tools/gen-audio.js 预生成的同参数 WAV（InnerAudioContext）
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.ZiBing = root.ZiBing || {};
    root.ZiBing.Audio = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var FILES = {
    deploy: 'assets/audio/deploy.wav',
    merge: 'assets/audio/merge.wav',
    hit: 'assets/audio/hit.wav',
    kill: 'assets/audio/kill.wav',
    capture: 'assets/audio/capture.wav',
    arrow: 'assets/audio/arrow.wav',
    upgrade: 'assets/audio/upgrade.wav',
    skill: 'assets/audio/skill.wav',
    win: 'assets/audio/win.wav',
    lose: 'assets/audio/lose.wav',
    tap: 'assets/audio/tap.wav'
  };

  /** 每个音效的参数：几层音 + 噪声，全部由这里描述，wav 生成器共用同一份。 */
  var RECIPES = {
    tap: { tones: [{ f: 660, to: 520, d: 0.06, g: 0.16, type: 'sine' }], noise: { d: 0.05, g: 0.05, cut: 1800 } },
    deploy: { tones: [{ f: 190, to: 120, d: 0.16, g: 0.3, type: 'sine' }, { f: 380, to: 300, d: 0.1, g: 0.12, type: 'triangle' }], noise: { d: 0.12, g: 0.14, cut: 900 } },
    merge: { tones: [{ f: 520, to: 780, d: 0.2, g: 0.2, type: 'triangle' }, { f: 780, to: 1040, d: 0.24, g: 0.14, type: 'sine' }], noise: { d: 0.1, g: 0.05, cut: 3000 } },
    hit: { tones: [{ f: 150, to: 70, d: 0.12, g: 0.26, type: 'square' }], noise: { d: 0.1, g: 0.2, cut: 1200 } },
    kill: { tones: [{ f: 320, to: 90, d: 0.3, g: 0.2, type: 'triangle' }], noise: { d: 0.26, g: 0.18, cut: 1600 } },
    capture: { tones: [{ f: 220, to: 180, d: 0.6, g: 0.24, type: 'sine' }, { f: 330, to: 300, d: 0.5, g: 0.12, type: 'triangle' }], noise: { d: 0.3, g: 0.1, cut: 900 } },
    arrow: { tones: [{ f: 900, to: 1600, d: 0.12, g: 0.1, type: 'saw' }], noise: { d: 0.12, g: 0.08, cut: 5000 } },
    upgrade: { tones: [{ f: 440, to: 660, d: 0.18, g: 0.2, type: 'sine' }, { f: 660, to: 880, d: 0.22, g: 0.16, type: 'sine' }], noise: { d: 0.06, g: 0.03, cut: 4000 } },
    skill: { tones: [{ f: 90, to: 60, d: 0.4, g: 0.34, type: 'sine' }, { f: 180, to: 120, d: 0.3, g: 0.16, type: 'triangle' }], noise: { d: 0.3, g: 0.16, cut: 700 } },
    win: { tones: [{ f: 392, to: 392, d: 0.2, g: 0.2, type: 'triangle' }, { f: 523, to: 523, d: 0.24, g: 0.2, type: 'triangle', at: 0.14 }, { f: 659, to: 659, d: 0.4, g: 0.2, type: 'triangle', at: 0.28 }], noise: { d: 0.1, g: 0.02, cut: 4000 } },
    lose: { tones: [{ f: 300, to: 260, d: 0.3, g: 0.2, type: 'triangle' }, { f: 200, to: 140, d: 0.5, g: 0.22, type: 'triangle', at: 0.2 }], noise: { d: 0.3, g: 0.06, cut: 800 } }
  };

  function Audio(platform) {
    this.platform = platform || {};
    this.muted = false;
    this.unlocked = false;
    this.ctx = null;
    this.ttPool = {};
    this.lastPlay = {};
    this.volume = 0.5;
  }

  Audio.prototype.unlock = function () {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended' && this.ctx.resume) {
        try { this.ctx.resume(); } catch (e) { /* ignore */ }
      }
      return;
    }
    this.unlocked = true;
    var Ctx = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
    if (Ctx) {
      try {
        this.ctx = new Ctx();
        var buf = this.ctx.createBuffer(1, this.ctx.sampleRate * 0.5, this.ctx.sampleRate);
        var data = buf.getChannelData(0);
        for (var i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.8;
        this.noiseBuf = buf;
      } catch (e) {
        this.ctx = null;
      }
    }
    if (!this.ctx && typeof tt !== 'undefined' && tt && tt.createInnerAudioContext) {
      for (var key in FILES) {
        if (!Object.prototype.hasOwnProperty.call(FILES, key)) continue;
        try {
          var a = tt.createInnerAudioContext();
          a.src = FILES[key];
          a.volume = this.volume;
          this.ttPool[key] = a;
        } catch (e) { /* ignore */ }
      }
    }
  };

  Audio.prototype.synth = function (name) {
    var recipe = RECIPES[name];
    if (!recipe || !this.ctx) return;
    var ctx = this.ctx;
    var t0 = ctx.currentTime + 0.005;
    var i;
    for (i = 0; i < recipe.tones.length; i++) {
      var tone = recipe.tones[i];
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = tone.type || 'sine';
      var start = t0 + (tone.at || 0);
      osc.frequency.setValueAtTime(tone.f, start);
      if (tone.to && tone.to !== tone.f) osc.frequency.exponentialRampToValueAtTime(Math.max(40, tone.to), start + tone.d);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, tone.g * this.volume * 1.6), start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + tone.d);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + tone.d + 0.02);
    }
    if (recipe.noise && this.noiseBuf) {
      var src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      var ng = ctx.createGain();
      var filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = recipe.noise.cut || 1200;
      ng.gain.setValueAtTime(recipe.noise.g * this.volume * 1.6, t0);
      ng.gain.exponentialRampToValueAtTime(0.0001, t0 + recipe.noise.d);
      src.connect(filter);
      filter.connect(ng);
      ng.connect(ctx.destination);
      src.start(t0);
      src.stop(t0 + recipe.noise.d + 0.02);
    }
  };

  Audio.prototype.play = function (name) {
    if (this.muted) return;
    var now = Date.now();
    if (this.lastPlay[name] && now - this.lastPlay[name] < 45) return;
    this.lastPlay[name] = now;
    if (this.ctx) {
      try { this.synth(name); } catch (e) { /* ignore */ }
      return;
    }
    var a = this.ttPool[name];
    if (a) {
      try {
        a.stop();
        a.seek(0);
        a.play();
      } catch (e) { /* ignore */ }
    }
  };

  Audio.prototype.toggleMute = function () {
    this.muted = !this.muted;
    return this.muted;
  };

  Audio.RECIPES = RECIPES;
  Audio.FILES = FILES;

  return Audio;
}));

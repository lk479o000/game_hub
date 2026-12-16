/**
 * 音效：全部程序化合成（自产，无外部素材）。
 * - 浏览器：WebAudio 实时合成
 * - 抖音小游戏：播放 tools/gen-audio.js 预生成的同参数 WAV（InnerAudioContext）
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.InkSiege = root.InkSiege || {};
    root.InkSiege.Audio = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var FILES = {
    tap: 'assets/audio/tap.wav',
    deploy: 'assets/audio/deploy.wav',
    ink: 'assets/audio/ink.wav',
    hit: 'assets/audio/hit.wav',
    capture: 'assets/audio/capture.wav',
    arrow: 'assets/audio/arrow.wav',
    build: 'assets/audio/build.wav',
    skill: 'assets/audio/skill.wav',
    gate: 'assets/audio/gate.wav',
    win: 'assets/audio/win.wav',
    lose: 'assets/audio/lose.wav',
    match: 'assets/audio/match.wav',
    fire: 'assets/audio/fire.wav',
    combo: 'assets/audio/combo.wav',
    upgrade: 'assets/audio/upgrade.wav'
  };

  /** 参数与 tools/gen-audio.js 共用，改一处两处一起改。 */
  var RECIPES = {
    tap: { tones: [{ f: 720, to: 560, d: 0.05, g: 0.14, type: 'sine' }], noise: { d: 0.04, g: 0.04, cut: 2200 } },
    deploy: { tones: [{ f: 160, to: 96, d: 0.18, g: 0.32, type: 'sine' }, { f: 320, to: 240, d: 0.12, g: 0.1, type: 'triangle' }], noise: { d: 0.16, g: 0.16, cut: 800 } },
    ink: { tones: [{ f: 240, to: 60, d: 0.26, g: 0.2, type: 'triangle' }], noise: { d: 0.22, g: 0.18, cut: 700 } },
    hit: { tones: [{ f: 130, to: 70, d: 0.1, g: 0.24, type: 'square' }], noise: { d: 0.08, g: 0.14, cut: 1400 } },
    capture: { tones: [{ f: 196, to: 196, d: 0.3, g: 0.22, type: 'sine' }, { f: 294, to: 294, d: 0.42, g: 0.18, type: 'sine', at: 0.16 }], noise: { d: 0.4, g: 0.08, cut: 700 } },
    arrow: { tones: [{ f: 760, to: 1500, d: 0.1, g: 0.08, type: 'saw' }], noise: { d: 0.1, g: 0.06, cut: 5200 } },
    build: { tones: [{ f: 120, to: 200, d: 0.14, g: 0.22, type: 'square' }, { f: 240, to: 180, d: 0.2, g: 0.12, type: 'triangle' }], noise: { d: 0.2, g: 0.14, cut: 1000 } },
    skill: { tones: [{ f: 88, to: 52, d: 0.45, g: 0.3, type: 'sine' }, { f: 176, to: 110, d: 0.34, g: 0.14, type: 'triangle' }], noise: { d: 0.34, g: 0.18, cut: 600 } },
    gate: { tones: [{ f: 70, to: 44, d: 0.5, g: 0.36, type: 'sine' }, { f: 140, to: 90, d: 0.4, g: 0.18, type: 'square' }], noise: { d: 0.4, g: 0.2, cut: 400 } },
    win: { tones: [{ f: 392, to: 392, d: 0.18, g: 0.18, type: 'triangle' }, { f: 523, to: 523, d: 0.22, g: 0.18, type: 'triangle', at: 0.13 }, { f: 659, to: 659, d: 0.5, g: 0.18, type: 'triangle', at: 0.26 }], noise: { d: 0.12, g: 0.02, cut: 4200 } },
    lose: { tones: [{ f: 300, to: 250, d: 0.32, g: 0.18, type: 'triangle' }, { f: 196, to: 132, d: 0.6, g: 0.2, type: 'triangle', at: 0.2 }], noise: { d: 0.34, g: 0.06, cut: 800 } },
    match: { tones: [{ f: 110, to: 82, d: 0.6, g: 0.3, type: 'sine' }, { f: 220, to: 196, d: 0.5, g: 0.14, type: 'triangle', at: 0.08 }], noise: { d: 0.5, g: 0.12, cut: 520 } },
    fire: { tones: [{ f: 540, to: 120, d: 0.3, g: 0.16, type: 'saw' }, { f: 90, to: 60, d: 0.5, g: 0.26, type: 'sine' }], noise: { d: 0.55, g: 0.26, cut: 2600 } },
    combo: { tones: [{ f: 330, to: 660, d: 0.18, g: 0.2, type: 'triangle' }, { f: 495, to: 990, d: 0.34, g: 0.18, type: 'sine', at: 0.06 }, { f: 660, to: 1320, d: 0.4, g: 0.12, type: 'triangle', at: 0.12 }], noise: { d: 0.18, g: 0.05, cut: 3800 } },
    /** 兵种专属：弓弦 / 盾击 / 剑啸 / 马蹄（本轮卡牌审计补齐） */
    bow: { tones: [{ f: 900, to: 1700, d: 0.09, g: 0.07, type: 'saw' }], noise: { d: 0.09, g: 0.05, cut: 6000 } },
    shield: { tones: [{ f: 92, to: 58, d: 0.16, g: 0.26, type: 'square' }], noise: { d: 0.14, g: 0.12, cut: 900 } },
    sword: { tones: [{ f: 1400, to: 520, d: 0.18, g: 0.07, type: 'saw' }, { f: 340, to: 180, d: 0.2, g: 0.1, type: 'triangle' }], noise: { d: 0.14, g: 0.08, cut: 5200 } },
    cav: { tones: [{ f: 150, to: 110, d: 0.12, g: 0.2, type: 'triangle' }, { f: 135, to: 100, d: 0.12, g: 0.18, type: 'triangle', at: 0.14 }, { f: 120, to: 96, d: 0.14, g: 0.16, type: 'triangle', at: 0.28 }], noise: { d: 0.4, g: 0.1, cut: 1100 } },
    /** 塔：通用射击 / 炮 / 喷火 / 落雷 / 火铳 */
    tower: { tones: [{ f: 620, to: 1200, d: 0.08, g: 0.07, type: 'saw' }], noise: { d: 0.08, g: 0.06, cut: 4800 } },
    cannon: { tones: [{ f: 90, to: 40, d: 0.4, g: 0.34, type: 'sine' }, { f: 180, to: 70, d: 0.24, g: 0.16, type: 'square' }], noise: { d: 0.4, g: 0.24, cut: 900 } },
    flame: { tones: [{ f: 260, to: 90, d: 0.42, g: 0.16, type: 'saw' }], noise: { d: 0.5, g: 0.24, cut: 2200 } },
    bolt: { tones: [{ f: 1800, to: 300, d: 0.16, g: 0.12, type: 'square' }, { f: 70, to: 45, d: 0.3, g: 0.2, type: 'sine' }], noise: { d: 0.24, g: 0.18, cut: 6800 } },
    musket: { tones: [{ f: 420, to: 120, d: 0.12, g: 0.2, type: 'square' }], noise: { d: 0.18, g: 0.2, cut: 3200 } },
    /** 技卡：劝降 / 火箭 / 布雷 / 齐射 / 连锁 / 行军鼓 / 冲锋号 / 火坑 / 阴风 / 召兵 */
    convert: { tones: [{ f: 523, to: 523, d: 0.16, g: 0.14, type: 'sine' }, { f: 392, to: 392, d: 0.24, g: 0.12, type: 'sine', at: 0.12 }], noise: { d: 0.2, g: 0.03, cut: 5000 } },
    rocket: { tones: [{ f: 1200, to: 240, d: 0.42, g: 0.1, type: 'saw' }, { f: 80, to: 46, d: 0.4, g: 0.3, type: 'sine', at: 0.24 }], noise: { d: 0.5, g: 0.22, cut: 2400 } },
    mine: { tones: [{ f: 300, to: 140, d: 0.1, g: 0.14, type: 'square' }], noise: { d: 0.12, g: 0.1, cut: 1800 } },
    volley: { tones: [{ f: 940, to: 1500, d: 0.08, g: 0.06, type: 'saw' }, { f: 900, to: 1450, d: 0.08, g: 0.05, type: 'saw', at: 0.08 }], noise: { d: 0.2, g: 0.1, cut: 6400 } },
    chain: { tones: [{ f: 1200, to: 420, d: 0.12, g: 0.1, type: 'square' }, { f: 900, to: 320, d: 0.16, g: 0.09, type: 'square', at: 0.1 }, { f: 700, to: 260, d: 0.2, g: 0.08, type: 'square', at: 0.2 }], noise: { d: 0.24, g: 0.08, cut: 5200 } },
    march: { tones: [{ f: 110, to: 96, d: 0.12, g: 0.26, type: 'sine' }, { f: 110, to: 96, d: 0.12, g: 0.22, type: 'sine', at: 0.18 }], noise: { d: 0.3, g: 0.08, cut: 700 } },
    charge: { tones: [{ f: 392, to: 587, d: 0.3, g: 0.16, type: 'triangle' }, { f: 392, to: 587, d: 0.34, g: 0.14, type: 'triangle', at: 0.22 }], noise: { d: 0.34, g: 0.08, cut: 3000 } },
    firepit: { tones: [{ f: 180, to: 70, d: 0.5, g: 0.18, type: 'saw' }], noise: { d: 0.6, g: 0.22, cut: 1600 } },
    ghost: { tones: [{ f: 320, to: 180, d: 0.6, g: 0.12, type: 'sine' }, { f: 240, to: 140, d: 0.5, g: 0.1, type: 'triangle', at: 0.12 }], noise: { d: 0.5, g: 0.12, cut: 1200 } },
    summon: { tones: [{ f: 220, to: 330, d: 0.2, g: 0.18, type: 'triangle' }, { f: 440, to: 520, d: 0.24, g: 0.1, type: 'sine', at: 0.1 }], noise: { d: 0.24, g: 0.08, cut: 2200 } },
    /** 城池升级：上行的三音阶 + 一点金属泛音（参照 upgrade.mp3 的音型，全部自产合成）。 */
    upgrade: { tones: [{ f: 262, to: 392, d: 0.16, g: 0.22, type: 'triangle' }, { f: 392, to: 523, d: 0.18, g: 0.2, type: 'triangle', at: 0.1 }, { f: 523, to: 784, d: 0.34, g: 0.18, type: 'sine', at: 0.2 }], noise: { d: 0.1, g: 0.03, cut: 4600 } }
  };

  function wave(type, phase) {
    if (type === 'triangle') return 2 / Math.PI * Math.asin(Math.sin(phase));
    if (type === 'saw') return 2 * ((phase / (2 * Math.PI)) % 1) - 1;
    if (type === 'square') return Math.sin(phase) >= 0 ? 1 : -1;
    return Math.sin(phase);
  }

  function Audio(platform) {
    this.platform = platform || {};
    this.muted = false;
    this.ctx = null;
    this.ttPool = {};
    this.last = {};
    this.volume = 0.5;
  }

  Audio.prototype.unlock = function () {
    if (this.platform.isTT) return;
    if (this.ctx) {
      if (this.ctx.state === 'suspended' && this.ctx.resume) {
        try { this.ctx.resume(); } catch (e) { /* ignore */ }
      }
      return;
    }
    var Ctor = (typeof window !== 'undefined') ? (window.AudioContext || window.webkitAudioContext) : null;
    if (!Ctor) return;
    try { this.ctx = new Ctor(); } catch (e) { this.ctx = null; }
  };

  Audio.prototype.setMuted = function (muted) {
    this.muted = !!muted;
  };

  Audio.prototype.play = function (name) {
    if (this.muted) return;
    var now = this.platform.now ? this.platform.now() : Date.now();
    var gap = this.last[name] || 0;
    if (now - gap < 45) return;
    this.last[name] = now;
    if (this.platform.isTT) return this.playTT(name);
    return this.playWeb(name);
  };

  Audio.prototype.playTT = function (name) {
    if (typeof tt === 'undefined' || !tt.createInnerAudioContext) return;
    var ctx = this.ttPool[name];
    if (!ctx) {
      try {
        ctx = tt.createInnerAudioContext();
        ctx.src = FILES[name];
        ctx.volume = this.volume;
        this.ttPool[name] = ctx;
      } catch (e) { return; }
    }
    try {
      if (ctx.seek) ctx.seek(0);
      ctx.play();
    } catch (e) { /* ignore */ }
  };

  Audio.prototype.playWeb = function (name) {
    var recipe = RECIPES[name];
    if (!recipe) return;
    if (!this.ctx) this.unlock();
    var ctx = this.ctx;
    if (!ctx) return;
    var t0 = ctx.currentTime;
    var master = ctx.createGain();
    master.gain.value = this.volume;
    master.connect(ctx.destination);
    var i;
    for (i = 0; i < recipe.tones.length; i++) {
      var tone = recipe.tones[i];
      var start = t0 + (tone.at || 0);
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = tone.type === 'saw' ? 'sawtooth' : tone.type;
      osc.frequency.setValueAtTime(tone.f, start);
      osc.frequency.linearRampToValueAtTime(Math.max(20, tone.to), start + tone.d);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, tone.g), start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + tone.d);
      osc.connect(gain);
      gain.connect(master);
      osc.start(start);
      osc.stop(start + tone.d + 0.02);
    }
    if (recipe.noise) {
      var dur = recipe.noise.d;
      var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      var buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      var data = buffer.getChannelData(0);
      var lastV = 0;
      for (i = 0; i < len; i++) {
        var white = Math.random() * 2 - 1;
        lastV = lastV * 0.6 + white * 0.4;
        data[i] = lastV * Math.pow(1 - i / len, 1.8);
      }
      var src = ctx.createBufferSource();
      src.buffer = buffer;
      var filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = recipe.noise.cut || 1200;
      var ngain = ctx.createGain();
      ngain.gain.value = recipe.noise.g;
      src.connect(filter);
      filter.connect(ngain);
      ngain.connect(master);
      src.start(t0);
    }
  };

  Audio.prototype.RECIPES = RECIPES;
  Audio.prototype.FILES = FILES;
  Audio.wave = wave;

  return { create: function (platform) { return new Audio(platform); }, Audio: Audio, RECIPES: RECIPES, FILES: FILES };
}));

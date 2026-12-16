/**
 * Web Audio 纯代码合成音效（无外部音频文件）。
 *
 * 音色：
 *   shot  短木鱼点击（三角波 880→520）
 *   hit   木鱼 + 低噪（命中）
 *   crit  清脆剑鸣（高频方波 + 快速衰减）
 *   break 低频闷响 + 噪声（道具击碎）
 *   boss  Boss 死亡铜锣
 *   coin / perk 结算与奇遇
 *
 * 浏览器用 AudioContext；抖音优先 tt.createWebAudioContext，失败则静默降级。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.InkLanes = root.InkLanes || {};
    root.InkLanes.Audio = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /** 已实现的音效名：Config.BUFFS[*].sfx 必须落在这里，审计单测逐个校验 */
  var SUPPORTED = [
    'shot', 'hit', 'crit', 'break', 'boss', 'defeat', 'coin', 'perk',
    'buff', 'summon', 'freeze', 'slowfield', 'clear', 'shield', 'bolt', 'heavy'
  ];

  function AudioEngine(platform, options) {
    options = options || {};
    this.platform = platform || {};
    this.enabled = options.enabled !== false;
    this.ctx = null;
    this.master = null;
    this.played = 0;
    this.byName = {};
    this.lastAt = { shot: -1, hit: -1 };
    this.failed = false;
  }

  AudioEngine.prototype.ensure = function () {
    if (this.ctx || this.failed) return this.ctx;
    try {
      var ctx = this.platform.createAudioContext ? this.platform.createAudioContext() : null;
      if (!ctx) { this.failed = true; return null; }
      this.ctx = ctx;
      this.master = ctx.createGain ? ctx.createGain() : null;
      if (this.master) {
        this.master.gain.value = 0.5;
        this.master.connect(ctx.destination);
      }
    } catch (e) {
      this.failed = true;
      return null;
    }
    return this.ctx;
  };

  AudioEngine.prototype.unlock = function () {
    var ctx = this.ensure();
    if (ctx && ctx.resume && ctx.state === 'suspended') {
      try { ctx.resume(); } catch (e) { /* ignore */ }
    }
    return !!ctx;
  };

  AudioEngine.prototype.now = function () {
    return this.ctx ? this.ctx.currentTime : 0;
  };

  AudioEngine.prototype.tone = function (freq, dur, type, gain, slideTo) {
    var ctx = this.ctx;
    if (!ctx) return;
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, this.now());
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), this.now() + dur);
    g.gain.setValueAtTime(0.0001, this.now());
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain || 0.1), this.now() + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, this.now() + dur);
    osc.connect(g);
    if (this.master) g.connect(this.master);
    else g.connect(ctx.destination);
    osc.start(this.now());
    osc.stop(this.now() + dur + 0.02);
  };

  AudioEngine.prototype.noise = function (dur, gain, freq) {
    var ctx = this.ctx;
    if (!ctx || !ctx.createBuffer) return;
    var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    var buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource();
    src.buffer = buffer;
    var filter = ctx.createBiquadFilter ? ctx.createBiquadFilter() : null;
    var g = ctx.createGain();
    g.gain.value = gain || 0.08;
    if (filter) {
      filter.type = 'lowpass';
      filter.frequency.value = freq || 1400;
      src.connect(filter);
      filter.connect(g);
    } else {
      src.connect(g);
    }
    if (this.master) g.connect(this.master);
    else g.connect(ctx.destination);
    src.start(this.now());
  };

  AudioEngine.prototype.play = function (name, opts) {
    opts = opts || {};
    if (!this.enabled || !this.ensure()) return false;
    var t = this.now();
    if (name === 'shot' && t - this.lastAt.shot < 0.055) return false;
    if (name === 'hit' && t - this.lastAt.hit < 0.03) return false;
    if (name === 'shot') {
      this.lastAt.shot = t;
      this.tone(860, 0.035, 'triangle', 0.035, 540);
    } else if (name === 'hit') {
      this.lastAt.hit = t;
      this.tone(240, 0.05, 'triangle', 0.09, 150);
      this.noise(0.035, 0.05, 1800);
    } else if (name === 'crit') {
      this.tone(1320, 0.07, 'square', 0.055, 980);
      this.tone(320, 0.05, 'triangle', 0.08, 180);
      this.noise(0.03, 0.035, 3200);
    } else if (name === 'break') {
      this.tone(120, 0.16, 'sine', 0.16, 52);
      this.noise(0.16, 0.12, 900);
      this.tone(680, 0.09, 'triangle', 0.05, 420);
    } else if (name === 'boss') {
      this.tone(92, 0.55, 'sine', 0.2, 62);
      this.noise(0.45, 0.08, 600);
    } else if (name === 'defeat') {
      this.tone(180, 0.4, 'sawtooth', 0.08, 72);
    } else if (name === 'coin') {
      this.tone(980, 0.09, 'sine', 0.06, 1320);
      this.tone(1320, 0.12, 'sine', 0.04, 1560);
    } else if (name === 'perk') {
      this.tone(520, 0.18, 'triangle', 0.07, 780);
      this.tone(780, 0.24, 'sine', 0.05, 1040);
    } else if (name === 'buff') {
      this.tone(640, 0.11, 'triangle', 0.05, 920);
      this.tone(960, 0.14, 'sine', 0.04, 1240);
    } else if (name === 'summon') {
      this.tone(220, 0.3, 'sawtooth', 0.06, 520);
      this.noise(0.22, 0.05, 1200);
    } else if (name === 'freeze') {
      this.tone(1760, 0.22, 'sine', 0.045, 620);
      this.noise(0.2, 0.05, 4200);
    } else if (name === 'slowfield') {
      this.tone(320, 0.32, 'sine', 0.05, 160);
      this.tone(460, 0.26, 'triangle', 0.035, 220);
    } else if (name === 'clear') {
      this.noise(0.3, 0.13, 700);
      this.tone(140, 0.34, 'sine', 0.17, 48);
    } else if (name === 'shield') {
      this.tone(520, 0.18, 'sine', 0.06, 800);
      this.tone(780, 0.12, 'triangle', 0.04, 960);
    } else if (name === 'bolt') {
      this.tone(1500, 0.16, 'square', 0.06, 260);
      this.noise(0.12, 0.07, 3200);
    } else if (name === 'heavy') {
      this.tone(180, 0.16, 'square', 0.06, 90);
      this.noise(0.08, 0.05, 1400);
    }
    this.played++;
    this.byName[name] = (this.byName[name] || 0) + 1;
    return true;
  };

  AudioEngine.prototype.playEvent = function (ev) {
    if (!ev) return;
    if (ev.type === 'hit') this.play(ev.crit ? 'crit' : 'hit');
    else if (ev.type === 'fire') this.play('shot');
    else if (ev.type === 'break') this.play('break');
    else if (ev.type === 'boss') this.play('boss');
    else if (ev.type === 'defeat') this.play('defeat');
    else if (ev.type === 'victory') this.play('perk');
    else if (ev.type === 'perk') this.play('perk');
    else if (ev.type === 'revive') this.play('perk');
    else if (ev.type === 'buff') this.play(ev.sfx || 'buff');
    else if (ev.type === 'summon') this.play('summon');
    else if (ev.type === 'clear') this.play('clear');
    else if (ev.type === 'bolt') this.play('bolt');
  };

  AudioEngine.prototype.stats = function () {
    return { played: this.played, byName: Object.assign({}, this.byName), mode: this.ctx ? 'real' : (this.failed ? 'silent' : 'idle') };
  };

  AudioEngine.SUPPORTED = SUPPORTED;
  return AudioEngine;
}));

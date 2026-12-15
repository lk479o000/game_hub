/* 程序化音效：WebAudio 合成，无外部音频文件；平台不支持时静默降级 */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.BMD = root.BMD || {}; root.BMD.Audio = factory(); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function create(platform, enabled) {
    var ctx = null, master = null, noiseBuf = null;
    var muted = !enabled;
    var lastAt = {};
    var AC = typeof AudioContext !== 'undefined' ? AudioContext : (typeof webkitAudioContext !== 'undefined' ? webkitAudioContext : null);

    function ensure() {
      if (ctx || !AC) return ctx;
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.42;
        master.connect(ctx.destination);
        var len = Math.floor(ctx.sampleRate * 0.5);
        noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      } catch (e) { ctx = null; }
      return ctx;
    }

    function ready(name, gap) {
      if (muted || !ensure()) return false;
      var now = ctx.currentTime;
      if (lastAt[name] && now - lastAt[name] < (gap || 0.03)) return false;
      lastAt[name] = now;
      return true;
    }

    function tone(o) {
      if (!ready(o.name, o.gap)) return;
      var t0 = ctx.currentTime + (o.delay || 0);
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(o.freq, t0);
      if (o.freq2) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.freq2), t0 + o.dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(o.gain || 0.15, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
      osc.connect(g); g.connect(master);
      osc.start(t0); osc.stop(t0 + o.dur + 0.02);
    }

    function noise(o) {
      if (!ready(o.name, o.gap || 0.03)) return;
      var t0 = ctx.currentTime + (o.delay || 0);
      var src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      var f = ctx.createBiquadFilter();
      f.type = o.filter || 'bandpass';
      f.frequency.setValueAtTime(o.freq || 900, t0);
      if (o.freq2) f.frequency.exponentialRampToValueAtTime(o.freq2, t0 + o.dur);
      f.Q.value = o.q || 0.8;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(o.gain || 0.12, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0); src.stop(t0 + o.dur + 0.02);
    }

    var API = {
      setEnabled: function (v) { muted = !v; if (v) ensure(); },
      isEnabled: function () { return !muted; },
      resume: function () {
        ensure();
        if (ctx && ctx.state === 'suspended') ctx.resume();
      },
      play: function (name) {
        switch (name) {
          case 'tap':
            tone({ name: 'tap', type: 'triangle', freq: 660, freq2: 880, dur: 0.07, gain: 0.1, gap: 0.02 });
            break;
          case 'place':
            tone({ name: 'place', type: 'sine', freq: 300, freq2: 180, dur: 0.12, gain: 0.16 });
            noise({ name: 'place', freq: 600, dur: 0.09, gain: 0.06 });
            break;
          case 'merge':
            tone({ name: 'merge', type: 'triangle', freq: 420, freq2: 980, dur: 0.18, gain: 0.16 });
            tone({ name: 'merge2', type: 'sine', freq: 880, freq2: 1320, dur: 0.2, gain: 0.09, delay: 0.05 });
            break;
          case 'reject':
            tone({ name: 'reject', type: 'square', freq: 170, freq2: 110, dur: 0.13, gain: 0.08 });
            break;
          case 'charge':
            // 冲锋：一声风声 + 一记闷响（原本只有视觉，骑兵是唯一没声音的攻击动作）
            noise({ name: 'charge', freq: 700, freq2: 2400, dur: 0.16, gain: 0.08, q: 1.1 });
            tone({ name: 'chargeThud', type: 'sine', freq: 120, freq2: 60, dur: 0.16, gain: 0.17, delay: 0.05 });
            break;
          case 'cleave':
            noise({ name: 'cleave', freq: 1200, freq2: 380, dur: 0.12, gain: 0.07, q: 1.2 });
            break;
          case 'pierce':
            noise({ name: 'pierce', freq: 2600, freq2: 1200, dur: 0.07, gain: 0.06, q: 2.2 });
            break;
          case 'shoot':
            noise({ name: 'shoot', freq: 2200, freq2: 900, dur: 0.08, gain: 0.05, q: 2 });
            break;
          case 'thrust':
            noise({ name: 'thrust', freq: 1400, freq2: 500, dur: 0.1, gain: 0.06, q: 1.4 });
            break;
          case 'slash':
            noise({ name: 'slash', freq: 1800, freq2: 600, dur: 0.09, gain: 0.055, q: 1.6 });
            break;
          case 'hit':
            tone({ name: 'hit', type: 'square', freq: 140, freq2: 80, dur: 0.07, gain: 0.07, gap: 0.05 });
            break;
          case 'enemyDie':
            noise({ name: 'enemyDie', freq: 500, freq2: 120, dur: 0.16, gain: 0.09 });
            break;
          case 'unitDie':
            tone({ name: 'unitDie', type: 'sawtooth', freq: 220, freq2: 60, dur: 0.22, gain: 0.1 });
            break;
          case 'baseHit':
            tone({ name: 'baseHit', type: 'sine', freq: 110, freq2: 40, dur: 0.45, gain: 0.3 });
            noise({ name: 'baseHit', freq: 260, freq2: 80, dur: 0.3, gain: 0.12 });
            break;
          case 'wave':
            tone({ name: 'wave', type: 'sine', freq: 220, freq2: 220, dur: 0.9, gain: 0.1 });
            tone({ name: 'wave2', type: 'sine', freq: 330, dur: 0.7, gain: 0.06, delay: 0.06 });
            break;
          case 'waveClear':
            tone({ name: 'wc', type: 'triangle', freq: 523, dur: 0.22, gain: 0.12 });
            tone({ name: 'wc2', type: 'triangle', freq: 784, dur: 0.3, gain: 0.1, delay: 0.1 });
            break;
          case 'coin':
            tone({ name: 'coin', type: 'triangle', freq: 1200, freq2: 1600, dur: 0.08, gain: 0.06, gap: 0.05 });
            break;
          case 'skill':
            noise({ name: 'skill', freq: 200, freq2: 3000, dur: 0.5, gain: 0.14, q: 0.6 });
            tone({ name: 'skill', type: 'sawtooth', freq: 90, freq2: 240, dur: 0.6, gain: 0.16 });
            break;
          case 'boss':
            tone({ name: 'boss', type: 'sawtooth', freq: 70, freq2: 50, dur: 0.9, gain: 0.26 });
            break;
          case 'stomp':
            tone({ name: 'stomp', type: 'sine', freq: 80, freq2: 32, dur: 0.4, gain: 0.3 });
            break;
          case 'warn':
            // 践踏预警：短促上滑，提醒玩家拖兵
            tone({ name: 'warn', type: 'square', freq: 300, freq2: 520, dur: 0.16, gain: 0.09 });
            tone({ name: 'warn2', type: 'square', freq: 420, freq2: 700, dur: 0.14, gain: 0.07, delay: 0.16 });
            break;
          case 'hero':
            tone({ name: 'hero', type: 'triangle', freq: 440, freq2: 880, dur: 0.35, gain: 0.16 });
            noise({ name: 'hero', freq: 900, freq2: 2400, dur: 0.3, gain: 0.08 });
            break;
          case 'upgrade':
            tone({ name: 'upg', type: 'triangle', freq: 520, dur: 0.16, gain: 0.13 });
            tone({ name: 'upg2', type: 'triangle', freq: 780, dur: 0.22, gain: 0.1, delay: 0.08 });
            break;
          case 'win':
            [523, 659, 784, 1046].forEach(function (f, i) {
              tone({ name: 'win' + i, type: 'triangle', freq: f, dur: 0.5, gain: 0.12, delay: i * 0.13 });
            });
            break;
          case 'lose':
            [392, 330, 262, 196].forEach(function (f, i) {
              tone({ name: 'lose' + i, type: 'sine', freq: f, dur: 0.55, gain: 0.14, delay: i * 0.16 });
            });
            break;
          default: break;
        }
      }
    };
    return API;
  }

  return { create: create };
});

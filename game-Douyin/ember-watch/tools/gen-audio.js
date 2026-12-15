/**
 * 程序化音效生成器：合成短 WAV 到 assets/audio/。
 * 全部由正弦/三角/锯齿/噪声 + 包络合成，不使用任何版权素材。
 *
 * 用法：node tools/gen-audio.js
 */
'use strict';

var fs = require('fs');
var path = require('path');
var manifest = require('../src/audio/manifest.js');

var SR = manifest.sampleRate;
var OUT_DIR = path.join(__dirname, '../assets/audio');

/* ------------------------------ 基础工具 ------------------------------ */

function mulberry32(seed) {
  var state = seed >>> 0;
  return function () {
    state = (state + 0x6D2B79F5) >>> 0;
    var t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function render(duration, fn) {
  var n = Math.max(1, Math.floor(duration * SR));
  var out = new Float32Array(n);
  for (var i = 0; i < n; i++) out[i] = fn(i / SR, i);
  return out;
}

function sine(t, f) {
  return Math.sin(2 * Math.PI * f * t);
}

function triangle(t, f) {
  var p = t * f;
  p -= Math.floor(p);
  return 4 * Math.abs(p - 0.5) - 1;
}

function saw(t, f) {
  var p = t * f;
  return 2 * (p - Math.floor(p + 0.5));
}

function square(t, f) {
  return Math.sin(2 * Math.PI * f * t) >= 0 ? 1 : -1;
}

/** 线性扫频时的相位积分 */
function sweepPhase(t, f0, f1, duration) {
  return 2 * Math.PI * (f0 * t + 0.5 * ((f1 - f0) / Math.max(0.0001, duration)) * t * t);
}

function decay(t, tau) {
  return Math.exp(-t / Math.max(0.0001, tau));
}

function attack(t, a) {
  return Math.min(1, t / Math.max(0.0001, a));
}

function lowpass(samples, alpha) {
  var y = 0;
  for (var i = 0; i < samples.length; i++) {
    y += alpha * (samples[i] - y);
    samples[i] = y;
  }
  return samples;
}

function highpass(samples, alpha) {
  var y = 0;
  for (var i = 0; i < samples.length; i++) {
    y += alpha * (samples[i] - y);
    samples[i] -= y;
  }
  return samples;
}

function noise(duration, seed) {
  var rng = mulberry32(seed || 7);
  return render(duration, function () { return rng() * 2 - 1; });
}

function mix(target, source, offsetSeconds, gain) {
  var offset = Math.floor((offsetSeconds || 0) * SR);
  var g = gain === undefined ? 1 : gain;
  for (var i = 0; i < source.length; i++) {
    var j = offset + i;
    if (j >= 0 && j < target.length) target[j] += source[i] * g;
  }
  return target;
}

function pad(duration) {
  return new Float32Array(Math.floor(duration * SR));
}

/** 归一化到指定峰值，避免削波 */
function normalize(samples, peak) {
  var max = 0;
  for (var i = 0; i < samples.length; i++) max = Math.max(max, Math.abs(samples[i]));
  if (max < 0.00001) return samples;
  var k = (peak || 0.82) / max;
  for (var j = 0; j < samples.length; j++) samples[j] *= k;
  return samples;
}

/** 收尾淡出，消除爆音 */
function fadeOut(samples, seconds) {
  var n = Math.min(samples.length, Math.floor(seconds * SR));
  for (var i = 0; i < n; i++) {
    samples[samples.length - 1 - i] *= i / n;
  }
  return samples;
}

function notes(list, duration, wave) {
  var out = pad(duration);
  list.forEach(function (note) {
    var tone = render(note.dur, function (t) {
      var f = note.f0;
      var phase = note.f1 ? sweepPhase(t, note.f0, note.f1, note.dur) : 2 * Math.PI * f * t;
      var value = wave === 'triangle' ? triangle(t, f) : (wave === 'saw' ? saw(t, f) : Math.sin(phase));
      return value * decay(t, note.tau || 0.12) * attack(t, 0.006) * (note.gain || 1);
    });
    mix(out, tone, note.at || 0, 1);
  });
  return out;
}

/* ------------------------------ 音效配方 ------------------------------ */

var RECIPES = {
  click: function () {
    var out = pad(0.07);
    mix(out, render(0.07, function (t) {
      return Math.sin(sweepPhase(t, 920, 700, 0.07)) * decay(t, 0.016) * attack(t, 0.003);
    }), 0, 0.9);
    return out;
  },

  step: function () {
    var out = pad(0.11);
    var thump = render(0.11, function (t) {
      return Math.sin(sweepPhase(t, 130, 72, 0.11)) * decay(t, 0.032) * attack(t, 0.004);
    });
    var rustle = lowpass(noise(0.11, 31), 0.18);
    mix(out, thump, 0, 0.9);
    mix(out, rustle, 0.01, 0.32);
    return out;
  },

  merge: function () {
    return notes([
      { at: 0, dur: 0.18, f0: 523.25, tau: 0.09 },
      { at: 0.05, dur: 0.18, f0: 659.25, tau: 0.09 },
      { at: 0.1, dur: 0.2, f0: 783.99, tau: 0.1 },
      { at: 0.16, dur: 0.26, f0: 1046.5, tau: 0.14, gain: 0.8 }
    ], 0.42, 'triangle');
  },

  buy: function () {
    return notes([
      { at: 0, dur: 0.12, f0: 520, tau: 0.05 },
      { at: 0.06, dur: 0.16, f0: 780, tau: 0.07 }
    ], 0.24, 'triangle');
  },

  spear: function () {
    var out = pad(0.26);
    var whoosh = highpass(noise(0.2, 5), 0.42);
    for (var i = 0; i < whoosh.length; i++) {
      whoosh[i] *= Math.sin(Math.PI * i / whoosh.length) * 0.5;
    }
    mix(out, whoosh, 0, 0.75);
    var ping = render(0.16, function (t) {
      return Math.sin(sweepPhase(t, 1500, 980, 0.16)) * decay(t, 0.045) * attack(t, 0.002);
    });
    mix(out, ping, 0.045, 0.6);
    return out;
  },

  bow: function () {
    var out = pad(0.2);
    var pluck = render(0.16, function (t) {
      return (saw(t, 320 - 120 * Math.min(1, t / 0.16)) * 0.6 + sine(t, 640) * 0.25)
        * decay(t, 0.035) * attack(t, 0.002);
    });
    mix(out, pluck, 0, 0.85);
    mix(out, highpass(noise(0.12, 11), 0.5), 0.01, 0.28);
    return out;
  },

  flame: function () {
    var out = pad(0.55);
    var rumble = lowpass(noise(0.55, 23), 0.055);
    for (var i = 0; i < rumble.length; i++) {
      var t = i / SR;
      var crackle = 0.6 + 0.4 * Math.sin(2 * Math.PI * 17 * t) * Math.sin(2 * Math.PI * 3.3 * t);
      rumble[i] *= crackle * (0.6 + 0.4 * decay(t, 0.4));
    }
    mix(out, rumble, 0, 0.9);
    mix(out, render(0.45, function (t) {
      return Math.sin(sweepPhase(t, 120, 62, 0.45)) * decay(t, 0.18) * attack(t, 0.02);
    }), 0, 0.4);
    return out;
  },

  herb: function () {
    var out = pad(0.42);
    mix(out, render(0.4, function (t) {
      return Math.sin(sweepPhase(t, 660, 990, 0.4)) * decay(t, 0.16) * attack(t, 0.02);
    }), 0, 0.7);
    mix(out, render(0.36, function (t) {
      return Math.sin(2 * Math.PI * 1320 * t) * decay(t, 0.1) * attack(t, 0.03) * 0.25;
    }), 0.06, 0.5);
    return out;
  },

  hit: function () {
    var out = pad(0.09);
    mix(out, lowpass(noise(0.08, 41), 0.5), 0, 0.7);
    mix(out, render(0.08, function (t) {
      return square(t, 190 - 60 * (t / 0.08)) * decay(t, 0.018);
    }), 0, 0.32);
    return out;
  },

  kill: function () {
    var out = pad(0.32);
    mix(out, render(0.28, function (t) {
      return (sine(sweepPhase(t, 420, 130, 0.28)) * 0.7 + triangle(t, 210) * 0.3)
        * decay(t, 0.09) * attack(t, 0.004);
    }), 0, 0.75);
    mix(out, lowpass(noise(0.2, 61), 0.3), 0.02, 0.4);
    return out;
  },

  campfire: function () {
    var out = pad(0.42);
    mix(out, render(0.4, function (t) {
      return Math.sin(sweepPhase(t, 82, 46, 0.4)) * decay(t, 0.13) * attack(t, 0.005);
    }), 0, 0.95);
    var sparks = highpass(noise(0.32, 77), 0.6);
    for (var i = 0; i < sparks.length; i++) sparks[i] *= (i % 900 < 60 ? 0.5 : 0.12);
    mix(out, sparks, 0.02, 0.5);
    return out;
  },

  wave: function () {
    var out = pad(0.62);
    [0, 0.18].forEach(function (at, index) {
      var f = index === 0 ? 330 : 220;
      mix(out, render(0.4, function (t) {
        return (saw(t, f) * 0.5 + saw(t, f * 1.5) * 0.25 + sine(t, f * 0.5) * 0.25)
          * attack(t, 0.03) * decay(t, 0.24);
      }), at, 0.65);
    });
    return out;
  },

  win: function () {
    return notes([
      { at: 0, dur: 0.24, f0: 523.25, tau: 0.11 },
      { at: 0.12, dur: 0.24, f0: 659.25, tau: 0.11 },
      { at: 0.24, dur: 0.26, f0: 783.99, tau: 0.12 },
      { at: 0.36, dur: 0.5, f0: 1046.5, tau: 0.24, gain: 0.9 }
    ], 0.95, 'triangle');
  },

  lose: function () {
    return notes([
      { at: 0, dur: 0.28, f0: 392, tau: 0.14 },
      { at: 0.16, dur: 0.3, f0: 329.63, tau: 0.15 },
      { at: 0.32, dur: 0.34, f0: 261.63, tau: 0.16 },
      { at: 0.5, dur: 0.52, f0: 196, tau: 0.26 }
    ], 1.05, 'triangle');
  },

  horn: function () {
    var out = pad(0.62);
    mix(out, render(0.6, function (t) {
      return (saw(t, 220 - 30 * (t / 0.6)) * 0.5 + sine(t, 110) * 0.5)
        * attack(t, 0.05) * decay(t, 0.3);
    }), 0, 0.8);
    return lowpass(out, 0.28);
  },

  error: function () {
    var out = pad(0.16);
    mix(out, render(0.14, function (t) {
      return square(t, 170) * decay(t, 0.05) * attack(t, 0.004);
    }), 0, 0.55);
    mix(out, render(0.14, function (t) {
      return square(t, 150) * decay(t, 0.05) * attack(t, 0.004);
    }), 0.06, 0.35);
    return out;
  },

  clear: function () {
    return notes([
      { at: 0, dur: 0.24, f0: 523.25, tau: 0.1 },
      { at: 0.1, dur: 0.28, f0: 659.25, tau: 0.12 },
      { at: 0.2, dur: 0.36, f0: 783.99, tau: 0.16 }
    ], 0.6, 'triangle');
  },

  /** 踩格充能：短促上扬的两声提示音 */
  charge: function () {
    return notes([
      { at: 0, dur: 0.1, f0: 620, f1: 780, tau: 0.04, gain: 0.55 },
      { at: 0.05, dur: 0.12, f0: 940, tau: 0.05, gain: 0.4 }
    ], 0.24, 'triangle');
  },

  /** 疾行铃：明亮的铃铛上行三音 */
  haste: function () {
    var out = notes([
      { at: 0, dur: 0.14, f0: 784, tau: 0.06 },
      { at: 0.07, dur: 0.16, f0: 1046.5, tau: 0.07 },
      { at: 0.14, dur: 0.24, f0: 1318.5, tau: 0.1, gain: 0.85 }
    ], 0.5, 'triangle');
    mix(out, highpass(noise(0.2, 71), 0.72), 0.02, 0.16);
    return out;
  },

  /** 霜纹符：高频冰晶 + 低频冻结闷响 */
  frost: function () {
    var out = pad(0.52);
    mix(out, highpass(noise(0.34, 133), 0.5), 0, 0.34);
    mix(out, render(0.4, function (t) {
      return (sine(t, 1568) * 0.5 + sine(t, 2093) * 0.3) * decay(t, 0.12) * attack(t, 0.01);
    }), 0, 0.4);
    mix(out, render(0.32, function (t) {
      return Math.sin(sweepPhase(t, 220, 88, 0.32)) * decay(t, 0.09);
    }), 0.01, 0.5);
    return out;
  },

  hero_monster: function () {    var out = pad(0.2);
    mix(out, highpass(noise(0.14, 91), 0.55), 0, 0.55);
    mix(out, render(0.16, function (t) {
      return Math.sin(sweepPhase(t, 1250, 800, 0.16)) * decay(t, 0.04);
    }), 0.02, 0.5);
    return out;
  },

  hero_sigil: function () {
    return notes([
      { at: 0, dur: 0.2, f0: 880, tau: 0.08 },
      { at: 0.08, dur: 0.24, f0: 1174.7, tau: 0.1, gain: 0.6 }
    ], 0.35, 'triangle');
  },

  hero_campfire: function () {
    var out = pad(0.28);
    mix(out, render(0.26, function (t) {
      return triangle(t, 220) * decay(t, 0.09) * attack(t, 0.02);
    }), 0, 0.5);
    mix(out, lowpass(noise(0.24, 101), 0.12), 0, 0.3);
    return out;
  }
};

/* ------------------------------ WAV 输出 ------------------------------ */

function writeWav(file, samples) {
  var n = samples.length;
  var buffer = Buffer.alloc(44 + n * 2);
  buffer.write('RIFF', 0, 'ascii');
  buffer.writeUInt32LE(36 + n * 2, 4);
  buffer.write('WAVE', 8, 'ascii');
  buffer.write('fmt ', 12, 'ascii');
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);          // PCM
  buffer.writeUInt16LE(1, 22);          // 单声道
  buffer.writeUInt32LE(SR, 24);
  buffer.writeUInt32LE(SR * 2, 28);     // byte rate
  buffer.writeUInt16LE(2, 32);          // block align
  buffer.writeUInt16LE(16, 34);         // 16 bit
  buffer.write('data', 36, 'ascii');
  buffer.writeUInt32LE(n * 2, 40);
  for (var i = 0; i < n; i++) {
    var v = Math.max(-1, Math.min(1, samples[i]));
    buffer.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  fs.writeFileSync(file, buffer);
  return buffer.length;
}

function main() {
  if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true });
  var total = 0;
  manifest.files.forEach(function (name) {
    var recipe = RECIPES[name];
    if (!recipe) throw new Error('缺少音效配方: ' + name);
    var samples = normalize(recipe(), 0.8);
    fadeOut(samples, 0.012);
    var file = path.join(OUT_DIR, name + '.wav');
    var bytes = writeWav(file, samples);
    total += bytes;
    console.log('  · ' + name + '.wav  ' + (bytes / 1024).toFixed(1) + ' KB');
  });
  console.log('\n共 ' + manifest.files.length + ' 个音效，' + (total / 1024).toFixed(1) + ' KB → ' + OUT_DIR);
}

if (require.main === module) main();

module.exports = { RECIPES: RECIPES, writeWav: writeWav, normalize: normalize };

/**
 * 生成抖音小游戏用的轻量 WAV（浏览器端走 WebAudio 实时合成，不依赖这些文件）。
 * 音色参数与 src/audio.js 的 RECIPES 对齐，改一处两处一起改。
 * 运行：node tools/gen-audio.js
 */
'use strict';

var fs = require('fs');
var path = require('path');

var RATE = 22050;
var OUT = path.join(__dirname, '..', 'assets', 'audio');

var RECIPES = {
  deploy: { tones: [{ f: 190, to: 120, d: 0.16, g: 0.3, type: 'sine' }, { f: 380, to: 300, d: 0.1, g: 0.12, type: 'triangle' }], noise: { d: 0.12, g: 0.14, cut: 900 } },
  merge: { tones: [{ f: 520, to: 780, d: 0.2, g: 0.2, type: 'triangle' }, { f: 780, to: 1040, d: 0.24, g: 0.14, type: 'sine' }], noise: { d: 0.1, g: 0.05, cut: 3000 } },
  hit: { tones: [{ f: 150, to: 70, d: 0.12, g: 0.26, type: 'square' }], noise: { d: 0.1, g: 0.2, cut: 1200 } },
  kill: { tones: [{ f: 320, to: 90, d: 0.3, g: 0.2, type: 'triangle' }], noise: { d: 0.26, g: 0.18, cut: 1600 } },
  capture: { tones: [{ f: 220, to: 180, d: 0.6, g: 0.24, type: 'sine' }, { f: 330, to: 300, d: 0.5, g: 0.12, type: 'triangle' }], noise: { d: 0.3, g: 0.1, cut: 900 } },
  arrow: { tones: [{ f: 900, to: 1600, d: 0.12, g: 0.1, type: 'saw' }], noise: { d: 0.12, g: 0.08, cut: 5000 } },
  upgrade: { tones: [{ f: 440, to: 660, d: 0.18, g: 0.2, type: 'sine' }, { f: 660, to: 880, d: 0.22, g: 0.16, type: 'sine' }], noise: { d: 0.06, g: 0.03, cut: 4000 } },
  skill: { tones: [{ f: 90, to: 60, d: 0.4, g: 0.34, type: 'sine' }, { f: 180, to: 120, d: 0.3, g: 0.16, type: 'triangle' }], noise: { d: 0.3, g: 0.16, cut: 700 } },
  win: { tones: [{ f: 392, to: 392, d: 0.2, g: 0.2, type: 'triangle' }, { f: 523, to: 523, d: 0.24, g: 0.2, type: 'triangle', at: 0.14 }, { f: 659, to: 659, d: 0.4, g: 0.2, type: 'triangle', at: 0.28 }], noise: { d: 0.1, g: 0.02, cut: 4000 } },
  lose: { tones: [{ f: 300, to: 260, d: 0.3, g: 0.2, type: 'triangle' }, { f: 200, to: 140, d: 0.5, g: 0.22, type: 'triangle', at: 0.2 }], noise: { d: 0.3, g: 0.06, cut: 800 } },
  tap: { tones: [{ f: 660, to: 520, d: 0.06, g: 0.16, type: 'sine' }], noise: { d: 0.05, g: 0.05, cut: 1800 } }
};

function wave(type, phase) {
  if (type === 'triangle') return 2 / Math.PI * Math.asin(Math.sin(phase));
  if (type === 'saw') return 2 * ((phase / (2 * Math.PI)) % 1) - 1;
  if (type === 'square') return Math.sin(phase) >= 0 ? 1 : -1;
  return Math.sin(phase);
}

function render(recipe) {
  var dur = 0.1;
  var i;
  for (i = 0; i < recipe.tones.length; i++) {
    var t = recipe.tones[i];
    dur = Math.max(dur, (t.at || 0) + t.d);
  }
  if (recipe.noise) dur = Math.max(dur, recipe.noise.d);
  var n = Math.ceil(RATE * dur) + 64;
  var out = new Float32Array(n);

  for (i = 0; i < recipe.tones.length; i++) {
    var tone = recipe.tones[i];
    var start = Math.floor((tone.at || 0) * RATE);
    var len = Math.floor(tone.d * RATE);
    var phase = 0;
    for (var k = 0; k < len; k++) {
      var tt = k / RATE;
      var f = tone.f + (tone.to - tone.f) * (tt / tone.d);
      phase += 2 * Math.PI * f / RATE;
      var env = Math.min(1, tt / 0.008) * Math.pow(1 - tt / tone.d, 1.6);
      var idx = start + k;
      if (idx < n) out[idx] += wave(tone.type, phase) * env * tone.g;
    }
  }

  if (recipe.noise) {
    var alpha = Math.min(1, 2 * Math.PI * (recipe.noise.cut || 1200) / RATE);
    var prev = 0;
    var len2 = Math.floor(recipe.noise.d * RATE);
    var state = 22222;
    for (var j = 0; j < len2; j++) {
      state = (state * 1103515245 + 12345) % 2147483648;
      var white = (state / 2147483648) * 2 - 1;
      prev += alpha * (white - prev);
      var e2 = Math.pow(1 - j / len2, 2.2);
      if (j < n) out[j] += prev * e2 * recipe.noise.g;
    }
  }

  // 归一 + 软削波
  var peak = 0;
  for (i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]));
  var gain = peak > 0 ? 0.82 / peak : 1;
  var pcm = Buffer.alloc(n * 2);
  for (i = 0; i < n; i++) {
    var v = Math.tanh(out[i] * gain * 1.2);
    pcm.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(v * 32000))), i * 2);
  }
  return pcm;
}

function wav(pcm) {
  var header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

function main() {
  if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });
  Object.keys(RECIPES).forEach(function (name) {
    var buf = wav(render(RECIPES[name]));
    fs.writeFileSync(path.join(OUT, name + '.wav'), buf);
    console.log('  ' + name.padEnd(8) + Math.round(buf.length / 1024) + ' KB');
  });
  console.log('音效已生成到 assets/audio/');
}

main();

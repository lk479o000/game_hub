/**
 * 由 src/audio.js 的 RECIPES 生成抖音小游戏用的轻量 WAV。
 * 浏览器端走 WebAudio 实时合成，不依赖这些文件；参数只维护一份。
 * 运行：node tools/gen-audio.js
 */
'use strict';

var fs = require('fs');
var path = require('path');
var AudioMod = require('../src/audio.js');

var RATE = 22050;
var OUT = path.join(__dirname, '..', 'assets', 'audio');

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
    var durN = recipe.noise.d;
    var lenN = Math.floor(durN * RATE);
    var lp = 0;
    var cut = recipe.noise.cut || 1200;
    var a = Math.min(0.99, cut / RATE);
    for (var m = 0; m < lenN; m++) {
      var white = Math.random() * 2 - 1;
      lp = lp + a * (white - lp);
      var envN = Math.pow(1 - m / lenN, 1.8);
      out[m] += lp * envN * recipe.noise.g;
    }
  }

  // 整体软削波
  for (var s = 0; s < n; s++) out[s] = Math.tanh(out[s] * 1.15) * 0.85;
  return out;
}

function writeWav(file, samples) {
  var n = samples.length;
  var buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(RATE, 24);
  buf.writeUInt32LE(RATE * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  for (var i = 0; i < n; i++) {
    var v = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  fs.writeFileSync(file, buf);
  return buf.length;
}

function main() {
  if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });
  var recipes = AudioMod.RECIPES;
  var names = Object.keys(recipes);
  var total = 0;
  for (var i = 0; i < names.length; i++) {
    var name = names[i];
    var samples = render(recipes[name]);
    var bytes = writeWav(path.join(OUT, name + '.wav'), samples);
    total += bytes;
    console.log('  ' + name.padEnd(10) + String((bytes / 1024).toFixed(1)).padStart(7) + ' KB');
  }
  console.log('共 ' + names.length + ' 个音效，' + (total / 1024).toFixed(1) + ' KB → ' + OUT);
}

main();

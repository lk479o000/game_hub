/**
 * 生成抖音小游戏用的轻量 WAV（浏览器端走 WebAudio 实时合成，不依赖这些文件）。
 * 运行：node tools/gen-audio.js
 */
'use strict';

var fs = require('fs');
var path = require('path');

var RATE = 22050;
var OUT = path.join(__dirname, '..', 'assets', 'audio');

function env(t, dur, attack, decay) {
  if (t < attack) return t / attack;
  return Math.max(0, Math.pow(1 - (t - attack) / Math.max(0.001, dur - attack), decay));
}

function tone(freq, dur, type, gain, slideTo) {
  var n = Math.floor(RATE * dur);
  var out = new Float32Array(n);
  var phase = 0;
  for (var i = 0; i < n; i++) {
    var t = i / RATE;
    var f = slideTo ? freq + (slideTo - freq) * (t / dur) : freq;
    phase += 2 * Math.PI * f / RATE;
    var wave;
    if (type === 'triangle') wave = 2 / Math.PI * Math.asin(Math.sin(phase));
    else if (type === 'saw') wave = 2 * ((phase / (2 * Math.PI)) % 1) - 1;
    else if (type === 'square') wave = Math.sin(phase) >= 0 ? 1 : -1;
    else wave = Math.sin(phase);
    out[i] = wave * env(t, dur, 0.008, 1.7) * gain;
  }
  return out;
}

function noise(dur, gain, cutoff) {
  var n = Math.floor(RATE * dur);
  var out = new Float32Array(n);
  var prev = 0;
  var alpha = Math.min(1, 2 * Math.PI * cutoff / RATE);
  for (var i = 0; i < n; i++) {
    var t = i / RATE;
    var white = Math.random() * 2 - 1;
    prev += alpha * (white - prev);
    out[i] = prev * env(t, dur, 0.004, 2.2) * gain;
  }
  return out;
}

function mix(parts) {
  var len = 0;
  var i;
  for (i = 0; i < parts.length; i++) len = Math.max(len, parts[i].length);
  var out = new Float32Array(len);
  for (i = 0; i < parts.length; i++) {
    for (var j = 0; j < parts[i].length; j++) out[j] += parts[i][j];
  }
  return out;
}

function at(samples, offsetSec) {
  var pad = Math.floor(offsetSec * RATE);
  var out = new Float32Array(samples.length + pad);
  out.set(samples, pad);
  return out;
}

function writeWav(name, samples) {
  var n = samples.length;
  var buffer = Buffer.alloc(44 + n * 2);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + n * 2, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(RATE, 24);
  buffer.writeUInt32LE(RATE * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(n * 2, 40);
  for (var i = 0; i < n; i++) {
    var v = Math.max(-1, Math.min(1, samples[i]));
    buffer.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  fs.writeFileSync(path.join(OUT, name + '.wav'), buffer);
  console.log(name + '.wav  ' + (buffer.length / 1024).toFixed(1) + 'KB');
}

fs.mkdirSync(OUT, { recursive: true });

writeWav('slap', mix([noise(0.14, 0.55, 1100), tone(120, 0.16, 'sine', 0.55, 46)]));
writeWav('crit', mix([noise(0.1, 0.38, 2600), at(tone(880, 0.22, 'triangle', 0.42, 1560), 0), at(tone(1320, 0.18, 'sine', 0.22, 1980), 0.03)]));
writeWav('upgrade', mix([tone(523, 0.12, 'triangle', 0.35), at(tone(659, 0.12, 'triangle', 0.35), 0.07), at(tone(784, 0.2, 'triangle', 0.4), 0.14)]));
writeWav('clear', mix([tone(523, 0.22, 'triangle', 0.35), at(tone(659, 0.22, 'triangle', 0.35), 0.09), at(tone(784, 0.24, 'triangle', 0.38), 0.18), at(tone(1046, 0.32, 'triangle', 0.4), 0.27)]));
writeWav('fail', mix([tone(392, 0.24, 'saw', 0.32, 330), at(tone(262, 0.38, 'saw', 0.3, 196), 0.12)]));
writeWav('tap', tone(640, 0.06, 'square', 0.18, 420));

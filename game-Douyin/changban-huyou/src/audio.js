/**
 * 程序化音效：合成 PCM → 16bit WAV → base64
 * 不依赖任何音频素材文件，浏览器与抖音小游戏共用同一套波形。
 */
(function (root, factory) {
  'use strict';
  var mod = factory();
  if (typeof module === 'object' && module.exports) module.exports = mod;
  root.CBH = root.CBH || {};
  root.CBH.AudioKit = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

  function base64FromBytes(bytes) {
    var out = '';
    var i;
    for (i = 0; i + 2 < bytes.length; i += 3) {
      var n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
      out += BASE64_CHARS[(n >> 18) & 63] + BASE64_CHARS[(n >> 12) & 63] +
        BASE64_CHARS[(n >> 6) & 63] + BASE64_CHARS[n & 63];
    }
    var rem = bytes.length - i;
    if (rem === 1) {
      var a = bytes[i] << 16;
      out += BASE64_CHARS[(a >> 18) & 63] + BASE64_CHARS[(a >> 12) & 63] + '==';
    } else if (rem === 2) {
      var b = (bytes[i] << 16) | (bytes[i + 1] << 8);
      out += BASE64_CHARS[(b >> 18) & 63] + BASE64_CHARS[(b >> 12) & 63] +
        BASE64_CHARS[(b >> 6) & 63] + '=';
    }
    return out;
  }

  function encodeWav(samples, sampleRate) {
    var n = samples.length;
    var buffer = new ArrayBuffer(44 + n * 2);
    var view = new DataView(buffer);
    function writeStr(offset, str) {
      for (var i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    }
    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + n * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);       // PCM
    view.setUint16(22, 1, true);       // mono
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, n * 2, true);
    for (var i = 0; i < n; i++) {
      var s = Math.max(-1, Math.min(1, samples[i]));
      view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
    return new Uint8Array(buffer);
  }

  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }

  function makeBuffer(seconds, sampleRate) {
    return new Float32Array(Math.max(1, Math.floor(seconds * sampleRate)));
  }

  function addTone(buf, sampleRate, opt) {
    var freq = opt.freq;
    var dur = Math.min(opt.dur, buf.length / sampleRate);
    var start = Math.floor((opt.start || 0) * sampleRate);
    var gain = opt.gain == null ? 0.5 : opt.gain;
    var type = opt.type || 'sine';
    var attack = opt.attack == null ? 0.005 : opt.attack;
    var release = opt.release == null ? dur : opt.release;
    var sweep = opt.sweep || 0;
    var phase = 0;
    var count = Math.floor(dur * sampleRate);
    for (var i = 0; i < count; i++) {
      var t = i / sampleRate;
      var p = t / dur;
      var f = freq + sweep * p;
      phase += (2 * Math.PI * f) / sampleRate;
      var env = 1;
      if (t < attack) env = t / attack;
      if (t > dur - release) env = Math.max(0, (dur - t) / release);
      var wave;
      if (type === 'square') wave = Math.sin(phase) >= 0 ? 1 : -1;
      else if (type === 'saw') wave = ((phase / (2 * Math.PI)) % 1) * 2 - 1;
      else if (type === 'triangle') wave = Math.asin(Math.sin(phase)) * (2 / Math.PI);
      else wave = Math.sin(phase);
      var idx = start + i;
      if (idx >= 0 && idx < buf.length) buf[idx] += wave * gain * env;
    }
  }

  function addNoise(buf, sampleRate, opt) {
    var dur = Math.min(opt.dur, buf.length / sampleRate);
    var start = Math.floor((opt.start || 0) * sampleRate);
    var gain = opt.gain == null ? 0.4 : opt.gain;
    var lowpass = opt.lowpass == null ? 0.5 : opt.lowpass;
    var decay = opt.decay == null ? 3 : opt.decay;
    var last = 0;
    var count = Math.floor(dur * sampleRate);
    for (var i = 0; i < count; i++) {
      var t = i / sampleRate;
      var white = Math.random() * 2 - 1;
      last = last + lowpass * (white - last);
      var env = Math.exp(-decay * (t / dur));
      var idx = start + i;
      if (idx >= 0 && idx < buf.length) buf[idx] += last * gain * env;
    }
  }

  function addThump(buf, sampleRate, start, gain) {
    addTone(buf, sampleRate, { freq: 150, sweep: -100, dur: 0.18, gain: gain, type: 'sine', release: 0.16, start: start });
    addNoise(buf, sampleRate, { dur: 0.08, gain: gain * 0.4, lowpass: 0.25, decay: 5, start: start });
  }

  var SYNTHS = {
    slash: function (sr) {
      var b = makeBuffer(0.18, sr);
      addNoise(b, sr, { dur: 0.16, gain: 0.34, lowpass: 0.65, decay: 4 });
      addTone(b, sr, { freq: 900, sweep: -620, dur: 0.14, gain: 0.13, type: 'triangle', release: 0.12 });
      return b;
    },
    hit: function (sr) {
      var b = makeBuffer(0.12, sr);
      addThump(b, sr, 0, 0.42);
      addNoise(b, sr, { dur: 0.06, gain: 0.2, lowpass: 0.8, decay: 8 });
      return b;
    },
    crit: function (sr) {
      var b = makeBuffer(0.2, sr);
      addThump(b, sr, 0, 0.5);
      addTone(b, sr, { freq: 1400, sweep: -500, dur: 0.16, gain: 0.18, type: 'square', release: 0.14 });
      return b;
    },
    hurt: function (sr) {
      var b = makeBuffer(0.3, sr);
      addTone(b, sr, { freq: 240, sweep: -150, dur: 0.28, gain: 0.32, type: 'saw', release: 0.24 });
      addNoise(b, sr, { dur: 0.12, gain: 0.18, lowpass: 0.3, decay: 4 });
      return b;
    },
    adou: function (sr) {
      var b = makeBuffer(0.62, sr);
      addTone(b, sr, { freq: 880, dur: 0.55, gain: 0.22, type: 'sine', release: 0.52 });
      addTone(b, sr, { freq: 1320, dur: 0.45, gain: 0.13, type: 'sine', start: 0.03, release: 0.42 });
      addThump(b, sr, 0, 0.25);
      return b;
    },
    arrow: function (sr) {
      var b = makeBuffer(0.14, sr);
      addNoise(b, sr, { dur: 0.12, gain: 0.16, lowpass: 0.85, decay: 6 });
      addTone(b, sr, { freq: 1800, sweep: -1100, dur: 0.1, gain: 0.07, type: 'sine', release: 0.09 });
      return b;
    },
    dash: function (sr) {
      var b = makeBuffer(0.26, sr);
      addNoise(b, sr, { dur: 0.24, gain: 0.28, lowpass: 0.35, decay: 2.5 });
      addTone(b, sr, { freq: 420, sweep: 320, dur: 0.2, gain: 0.1, type: 'triangle', release: 0.18 });
      return b;
    },
    shield: function (sr) {
      var b = makeBuffer(0.6, sr);
      addTone(b, sr, { freq: 523, dur: 0.55, gain: 0.16, type: 'sine', release: 0.5 });
      addTone(b, sr, { freq: 784, dur: 0.5, gain: 0.12, type: 'sine', start: 0.04, release: 0.46 });
      addTone(b, sr, { freq: 1046, dur: 0.4, gain: 0.08, type: 'sine', start: 0.08, release: 0.36 });
      return b;
    },
    pickup: function (sr) {
      var b = makeBuffer(0.22, sr);
      addTone(b, sr, { freq: 880, dur: 0.1, gain: 0.18, type: 'sine', release: 0.08 });
      addTone(b, sr, { freq: 1318, dur: 0.12, gain: 0.16, type: 'sine', start: 0.08, release: 0.1 });
      return b;
    },
    upgrade: function (sr) {
      var b = makeBuffer(0.6, sr);
      var notes = [523, 659, 784, 1046];
      for (var i = 0; i < notes.length; i++) {
        addTone(b, sr, { freq: notes[i], dur: 0.16, gain: 0.15, type: 'triangle', start: i * 0.09, release: 0.14 });
      }
      return b;
    },
    boss: function (sr) {
      var b = makeBuffer(0.9, sr);
      addTone(b, sr, { freq: 68, sweep: 12, dur: 0.85, gain: 0.4, type: 'saw', release: 0.7, attack: 0.04 });
      addNoise(b, sr, { dur: 0.7, gain: 0.14, lowpass: 0.12, decay: 1.2 });
      return b;
    },
    win: function (sr) {
      var b = makeBuffer(1.15, sr);
      var notes = [523, 659, 784, 1046, 1318];
      for (var i = 0; i < notes.length; i++) {
        addTone(b, sr, { freq: notes[i], dur: 0.4, gain: 0.16, type: 'triangle', start: i * 0.13, release: 0.36 });
      }
      addTone(b, sr, { freq: 262, dur: 0.9, gain: 0.12, type: 'sine', release: 0.8 });
      return b;
    },
    lose: function (sr) {
      var b = makeBuffer(1.1, sr);
      var notes = [392, 330, 262, 196];
      for (var i = 0; i < notes.length; i++) {
        addTone(b, sr, { freq: notes[i], dur: 0.36, gain: 0.18, type: 'saw', start: i * 0.18, release: 0.3 });
      }
      return b;
    },
    click: function (sr) {
      var b = makeBuffer(0.07, sr);
      addTone(b, sr, { freq: 720, sweep: -180, dur: 0.06, gain: 0.18, type: 'square', release: 0.05 });
      return b;
    },
    warn: function (sr) {
      var b = makeBuffer(0.16, sr);
      addTone(b, sr, { freq: 320, dur: 0.08, gain: 0.16, type: 'square', release: 0.07 });
      addTone(b, sr, { freq: 270, dur: 0.08, gain: 0.16, type: 'square', start: 0.08, release: 0.07 });
      return b;
    },
    shout: function (sr) {
      var b = makeBuffer(0.52, sr);
      addTone(b, sr, { freq: 168, sweep: -66, dur: 0.44, gain: 0.32, type: 'saw', release: 0.36, attack: 0.02 });
      addTone(b, sr, { freq: 252, sweep: -20, dur: 0.3, gain: 0.12, type: 'square', start: 0.04, release: 0.24 });
      addNoise(b, sr, { dur: 0.28, gain: 0.15, lowpass: 0.2, decay: 2.6 });
      return b;
    },
    // 路线质变：比三选一更「厚」的一记上行五度，让质变听得出是质变
    evolve: function (sr) {
      var b = makeBuffer(1.0, sr);
      var notes = [392, 523, 659, 784];
      for (var i = 0; i < notes.length; i++) {
        addTone(b, sr, { freq: notes[i], dur: 0.3, gain: 0.17, type: 'triangle', start: i * 0.1, release: 0.26 });
      }
      addTone(b, sr, { freq: 196, dur: 0.8, gain: 0.14, type: 'sine', release: 0.7 });
      addNoise(b, sr, { dur: 0.18, gain: 0.08, lowpass: 0.3, decay: 2.2 });
      return b;
    },
    // 首领阶段切换：低音炮 + 金属噪声，配合大字横幅
    phase: function (sr) {
      var b = makeBuffer(0.85, sr);
      addTone(b, sr, { freq: 110, sweep: -34, dur: 0.7, gain: 0.34, type: 'saw', release: 0.6, attack: 0.02 });
      addTone(b, sr, { freq: 165, sweep: 20, dur: 0.32, gain: 0.14, type: 'square', start: 0.06, release: 0.26 });
      addNoise(b, sr, { dur: 0.5, gain: 0.16, lowpass: 0.16, decay: 1.6 });
      return b;
    },
    // 重击：更低更闷的一记，前面留一小段「抬枪」的空拍，听感上比普通横扫重一档
    heavy: function (sr) {
      var b = makeBuffer(0.34, sr);
      addNoise(b, sr, { dur: 0.1, gain: 0.1, lowpass: 0.9, decay: 5 });
      addThump(b, sr, 0.05, 0.6);
      addTone(b, sr, { freq: 96, sweep: -46, dur: 0.24, gain: 0.34, type: 'saw', start: 0.05, release: 0.2 });
      addTone(b, sr, { freq: 620, sweep: -380, dur: 0.12, gain: 0.12, type: 'triangle', start: 0.05, release: 0.1 });
      return b;
    },
    // 眩晕：短促的金属「铛」，和重击区分开，玩家能听出「这一下打停了」
    stun: function (sr) {
      var b = makeBuffer(0.26, sr);
      addTone(b, sr, { freq: 1180, dur: 0.22, gain: 0.14, type: 'sine', release: 0.2 });
      addTone(b, sr, { freq: 1770, dur: 0.16, gain: 0.08, type: 'sine', start: 0.01, release: 0.14 });
      addNoise(b, sr, { dur: 0.05, gain: 0.1, lowpass: 0.9, decay: 8 });
      return b;
    }
  };

  /**
   * 生成所有音效。返回 { name: { wav: Uint8Array, base64, duration } }
   */
  function buildBank(sampleRate) {
    var sr = sampleRate || 22050;
    var bank = {};
    Object.keys(SYNTHS).forEach(function (name) {
      var samples = SYNTHS[name](sr);
      var wav = encodeWav(samples, sr);
      bank[name] = {
        wav: wav,
        base64: base64FromBytes(wav),
        duration: samples.length / sr
      };
    });
    return bank;
  }

  function wavDataUri(sound) {
    return 'data:audio/wav;base64,' + sound.base64;
  }

  return {
    encodeWav: encodeWav,
    base64FromBytes: base64FromBytes,
    buildBank: buildBank,
    wavDataUri: wavDataUri,
    SYNTH_NAMES: Object.keys(SYNTHS)
  };
});

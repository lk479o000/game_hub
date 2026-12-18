;(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.BD = root.BD || {}; root.BD.Audio = factory(); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function create(platform, enabled) {
    var on = enabled !== false;
    var ctx = null;
    function ac() {
      if (ctx) return ctx;
      var AC = typeof AudioContext !== 'undefined' ? AudioContext : (typeof webkitAudioContext !== 'undefined' ? webkitAudioContext : null);
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
      return ctx;
    }
    function beep(freq, dur, type, gain) {
      if (!on) return;
      var c = ac(); if (!c) return;
      var o = c.createOscillator();
      var g = c.createGain();
      o.type = type || 'sine';
      o.frequency.value = freq;
      g.gain.value = gain || 0.04;
      o.connect(g); g.connect(c.destination);
      o.start();
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + (dur || 0.08));
      o.stop(c.currentTime + (dur || 0.08) + 0.02);
    }
    return {
      setEnabled: function (v) { on = !!v; },
      enabled: function () { return on; },
      recruit: function () { beep(420, 0.06, 'triangle'); },
      merge: function () { beep(660, 0.1, 'square', 0.05); },
      hit: function () { beep(180, 0.04, 'sawtooth', 0.03); },
      win: function () { beep(520, 0.12); setTimeout(function () { beep(720, 0.15); }, 100); },
      lose: function () { beep(200, 0.2, 'sawtooth', 0.04); },
      click: function () { beep(380, 0.04, 'sine', 0.03); }
    };
  }

  return { create: create };
});

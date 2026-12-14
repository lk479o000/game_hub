/**
 * 音效库：统一 play/setMuted/unlock 接口，具体播放交给平台 backend。
 * backend 需实现 play(name, options)；可选 unlock()、setVolume(0..1)。
 * 内置节流，避免群怪受击时同一音效叠几百层导致卡顿。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./manifest'));
  } else {
    root.EmberWatch = root.EmberWatch || {};
    root.EmberWatch.AudioBank = factory(root.EmberWatch.AudioManifest);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Manifest) {
  'use strict';

  var THROTTLE = {
    step: 0.14,
    hit: 0.045,
    kill: 0.05,
    spear: 0.06,
    bow: 0.04,
    flame: 0.08,
    herb: 0.1,
    campfire: 0.12,
    hero_monster: 0.3,
    hero_sigil: 0.3,
    hero_campfire: 0.35,
    charge: 0.1,
    haste: 0.2,
    frost: 0.2,
    click: 0.03
  };

  function AudioBank(backend) {
    this.backend = backend || { play: function () {} };
    this.muted = false;
    this.lastPlay = {};
  }

  AudioBank.prototype.setMuted = function (muted) {
    this.muted = !!muted;
    if (this.backend.setVolume) {
      this.backend.setVolume(this.muted ? 0 : Manifest.volume);
    }
  };

  AudioBank.prototype.unlock = function () {
    if (this.backend.unlock) this.backend.unlock();
  };

  AudioBank.prototype.play = function (name, options) {
    if (this.muted) return false;
    var now = Date.now() / 1000;
    var gap = THROTTLE[name] || 0.02;
    if (this.lastPlay[name] && now - this.lastPlay[name] < gap) return false;
    this.lastPlay[name] = now;
    try {
      var opts = options || {};
      if (opts.gain === undefined) opts.gain = (Manifest.gain && Manifest.gain[name]) || 1;
      this.backend.play(name, opts);
      return true;
    } catch (error) {
      return false;
    }
  };

  AudioBank.THROTTLE = THROTTLE;
  return AudioBank;
}));

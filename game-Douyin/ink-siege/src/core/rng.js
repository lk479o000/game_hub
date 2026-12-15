/**
 * 确定性随机：同一 seed 下整局战斗、AI 决策、美术笔触完全可复现。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.InkSiege = root.InkSiege || {};
    root.InkSiege.Rng = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function hash(str) {
    var h = 2166136261 >>> 0;
    var s = String(str);
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function Rng(seed) {
    this.state = (seed >>> 0) || 0x9e3779b9;
  }

  Rng.create = function (seed) {
    if (seed instanceof Rng) return new Rng(seed.state);
    return new Rng(typeof seed === 'string' ? hash(seed) : seed);
  };

  Rng.prototype.next = function () {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    var t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  Rng.prototype.range = function (min, max) {
    return min + (max - min) * this.next();
  };

  Rng.prototype.int = function (min, max) {
    return Math.floor(this.range(min, max + 1));
  };

  Rng.prototype.pick = function (list) {
    if (!list || !list.length) return null;
    return list[Math.floor(this.next() * list.length) % list.length];
  };

  Rng.prototype.chance = function (p) {
    return this.next() < p;
  };

  Rng.prototype.shuffle = function (list) {
    var out = list.slice();
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(this.next() * (i + 1));
      var tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  };

  return { create: Rng.create, Rng: Rng, hash: hash };
}));

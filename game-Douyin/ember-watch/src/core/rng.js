/**
 * 确定性随机数（mulberry32）。同一 seed + 同一操作序列 = 同一局结果。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.EmberWatch = root.EmberWatch || {};
    root.EmberWatch.Rng = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function Rng(seed) {
    this.seed = seed >>> 0;
    this.state = this.seed;
  }

  Rng.prototype.reset = function (seed) {
    if (seed !== undefined) this.seed = seed >>> 0;
    this.state = this.seed;
    return this;
  };

  /** [0, 1) */
  Rng.prototype.next = function () {
    this.state = (this.state + 0x6D2B79F5) >>> 0;
    var t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  Rng.prototype.range = function (min, max) {
    return min + this.next() * (max - min);
  };

  Rng.prototype.int = function (maxExclusive) {
    return Math.floor(this.next() * maxExclusive);
  };

  Rng.prototype.pick = function (list) {
    return list[this.int(list.length)];
  };

  return Rng;
}));

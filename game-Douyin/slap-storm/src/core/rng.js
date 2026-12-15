/**
 * 可复现随机数（mulberry32）。同种子 + 同输入 = 同结果，测试依赖这一点。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.SlapStorm = root.SlapStorm || {};
    root.SlapStorm.RNG = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function RNG(seed) {
    this.seed = (seed >>> 0) || 0x9e3779b9;
    this.state = this.seed;
    this.calls = 0;
  }

  RNG.prototype.next = function () {
    this.calls += 1;
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    var t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  RNG.prototype.range = function (min, max) {
    return min + (max - min) * this.next();
  };

  RNG.prototype.int = function (min, max) {
    return Math.floor(this.range(min, max + 1));
  };

  RNG.prototype.chance = function (p) {
    return this.next() < p;
  };

  RNG.prototype.pick = function (list) {
    if (!list || !list.length) return null;
    return list[this.int(0, list.length - 1)];
  };

  RNG.prototype.weighted = function (entries) {
    var total = 0;
    var i;
    for (i = 0; i < entries.length; i++) total += Math.max(0, entries[i].weight);
    if (total <= 0) return null;
    var roll = this.next() * total;
    var acc = 0;
    for (i = 0; i < entries.length; i++) {
      acc += Math.max(0, entries[i].weight);
      if (roll <= acc) return entries[i];
    }
    return entries[entries.length - 1];
  };

  return RNG;
}));

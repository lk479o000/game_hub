/**
 * 确定性伪随机（mulberry32）。
 * 战斗层所有随机都必须走这里，保证同一 seed 下战局完全可复现，单测与模拟才能断言。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.ZiBing = root.ZiBing || {};
    root.ZiBing.RNG = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function hashSeed(seed) {
    var h = 2166136261 >>> 0;
    var str = String(seed === undefined ? 1 : seed);
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function RNG(seed) {
    this.seed = hashSeed(seed);
    this.state = this.seed;
    this.calls = 0;
  }

  RNG.prototype.next = function () {
    this.calls++;
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    var t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  RNG.prototype.range = function (min, max) {
    return min + this.next() * (max - min);
  };

  RNG.prototype.int = function (min, max) {
    return Math.floor(this.range(min, max + 1));
  };

  RNG.prototype.pick = function (list) {
    if (!list || !list.length) return null;
    return list[Math.min(list.length - 1, Math.floor(this.next() * list.length))];
  };

  RNG.prototype.chance = function (p) {
    return this.next() < p;
  };

  return RNG;
}));

/**
 * 可复现随机数（mulberry32）。核心逻辑不允许直接使用 Math.random，
 * 这样单测、数值模拟和「同种子不同皮肤」对比才能成立。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.InkLanes = root.InkLanes || {};
    root.InkLanes.Rng = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function create(seed) {
    var a = (Number(seed) || 1) >>> 0;
    function next() {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    next.range = function (lo, hi) { return lo + next() * (hi - lo); };
    next.int = function (lo, hi) { return Math.floor(lo + next() * (hi - lo + 1)); };
    next.pick = function (list) { return list[Math.floor(next() * list.length)]; };
    return next;
  }

  return { create: create };
}));

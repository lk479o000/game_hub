/**
 * 可复现随机数：mulberry32
 */
(function (root, factory) {
  'use strict';
  var mod = factory();
  if (typeof module === 'object' && module.exports) module.exports = mod;
  root.CBH = root.CBH || {};
  root.CBH.Rng = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function create(seed) {
    var a = (seed >>> 0) || 0x9e3779b9;
    function next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    function range(min, max) { return min + next() * (max - min); }
    function int(min, max) { return Math.floor(range(min, max + 1)); }
    function pick(list) { return list[Math.floor(next() * list.length)]; }
    function shuffle(list) {
      var arr = list.slice();
      for (var i = arr.length - 1; i > 0; i--) {
        var j = Math.floor(next() * (i + 1));
        var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
      }
      return arr;
    }
    return { next: next, range: range, int: int, pick: pick, shuffle: shuffle, seed: seed >>> 0 };
  }

  return { create: create };
});

/* 确定性随机：同一 seed 可复现整局，便于 headless 测试与调平衡 */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.BMD = root.BMD || {}; root.BMD.Rng = factory(); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function createRng(seed) {
    var s = (seed >>> 0) || 1;
    function next() {
      s |= 0; s = (s + 0x6D2B79F5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    return {
      next: next,
      range: function (min, max) { return min + next() * (max - min); },
      int: function (min, max) { return Math.floor(min + next() * (max - min + 1)); },
      pick: function (arr) { return arr[Math.floor(next() * arr.length)]; },
      chance: function (p) { return next() < p; },
      weighted: function (pairs) {
        var total = 0, i;
        for (i = 0; i < pairs.length; i++) total += pairs[i][1];
        var r = next() * total;
        for (i = 0; i < pairs.length; i++) {
          r -= pairs[i][1];
          if (r <= 0) return pairs[i][0];
        }
        return pairs[pairs.length - 1][0];
      }
    };
  }

  return { create: createRng };
});

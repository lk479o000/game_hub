;(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.BD = root.BD || {}; root.BD.Fx = factory(); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function create() {
    var parts = [];
    var nums = [];
    function burst(x, y, color) {
      for (var i = 0; i < 8; i++) {
        parts.push({
          x: x, y: y,
          vx: (Math.random() - 0.5) * 120,
          vy: (Math.random() - 0.5) * 120,
          life: 0.35 + Math.random() * 0.25,
          color: color || '#a8342a'
        });
      }
      if (parts.length > 200) parts.splice(0, parts.length - 200);
    }
    function damage(x, y, n) {
      nums.push({ x: x, y: y, n: Math.round(n), life: 0.7 });
    }
    function tick(dt) {
      var i;
      for (i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.life <= 0) parts.splice(i, 1);
      }
      for (i = nums.length - 1; i >= 0; i--) {
        var d = nums[i];
        d.life -= dt; d.y -= 30 * dt;
        if (d.life <= 0) nums.splice(i, 1);
      }
    }
    function draw(ctx) {
      var i;
      for (i = 0; i < parts.length; i++) {
        var p = parts[i];
        ctx.globalAlpha = Math.max(0, p.life * 2);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
      }
      ctx.globalAlpha = 1;
      for (i = 0; i < nums.length; i++) {
        var d = nums[i];
        ctx.globalAlpha = Math.min(1, d.life * 2);
        ctx.fillStyle = '#a8342a';
        ctx.font = 'bold 18px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('-' + d.n, d.x, d.y);
      }
      ctx.globalAlpha = 1;
    }
    return { burst: burst, damage: damage, tick: tick, draw: draw };
  }

  return { create: create };
});

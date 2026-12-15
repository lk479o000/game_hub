/* 打击感：粒子、伤害数字、冲击环、震屏 */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../core/config.js'), require('./art.js'));
  else { root.BMD = root.BMD || {}; root.BMD.Fx = factory(root.BMD.Config, root.BMD.Art); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C, A) {
  'use strict';

  var MAX_P = 240;

  function createFx() {
    var particles = [];
    var numbers = [];
    var rings = [];
    var shakeAmt = 0;
    var shakeT = 0;
    var banner = null;
    var flash = 0;

    function push(p) {
      if (particles.length >= MAX_P) particles.shift();
      particles.push(p);
    }

    function inkBurst(x, y, n, color, power) {
      n = n || 8;
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2;
        var sp = (power || 90) * (0.4 + Math.random());
        push({
          x: x, y: y,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30,
          life: 0.35 + Math.random() * 0.4, maxLife: 0.75,
          size: 2 + Math.random() * 4, color: color || 'rgba(43,33,24,0.8)',
          grav: 220, type: 'dot'
        });
      }
    }

    function embers(x, y, n) {
      n = n || 10;
      for (var i = 0; i < n; i++) {
        push({
          x: x + (Math.random() - 0.5) * 26, y: y + (Math.random() - 0.5) * 26,
          vx: (Math.random() - 0.5) * 40, vy: -50 - Math.random() * 90,
          life: 0.5 + Math.random() * 0.5, maxLife: 1,
          size: 2 + Math.random() * 3.5, color: i % 3 === 0 ? '#f2d27a' : '#d8662f',
          grav: -30, type: 'ember'
        });
      }
    }

    function goldBurst(x, y, n) {
      for (var i = 0; i < (n || 10); i++) {
        var a = -Math.PI / 2 + (Math.random() - 0.5) * 1.8;
        var sp = 70 + Math.random() * 110;
        push({
          x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: 0.5 + Math.random() * 0.5, maxLife: 1,
          size: 2.5 + Math.random() * 3, color: '#d9ae52', grav: 260, type: 'dot'
        });
      }
    }

    function damageNumber(x, y, value, color, size) {
      if (numbers.length > 40) numbers.shift();
      numbers.push({
        x: x + (Math.random() - 0.5) * 10, y: y,
        text: String(value), life: 0.72, maxLife: 0.72,
        color: color || '#8f2a20', size: size || 22,
        vy: -58, vx: (Math.random() - 0.5) * 26
      });
    }

    // 合成浮字：比伤害数字飘得慢、留得久，用来念出「都伯 → 校尉」与「提纯」。
    function popText(x, y, text, color, size) {
      if (numbers.length > 40) numbers.shift();
      numbers.push({
        x: x, y: y, text: String(text), life: 1.0, maxLife: 1.0,
        color: color || '#8f2a20', size: size || 20, vy: -38, vx: 0
      });
    }

    function ring(x, y, color, maxR, width) {
      rings.push({ x: x, y: y, r: 6, maxR: maxR || 46, life: 0.45, maxLife: 0.45, color: color || 'rgba(168,52,42,0.8)', width: width || 4 });
    }

    function shake(amount) {
      shakeAmt = Math.min(22, Math.max(shakeAmt, amount));
      shakeT = 0.28;
    }

    function whiteFlash(a) { flash = Math.max(flash, a); }

    function showBanner(textStr, sub, color) {
      banner = { text: textStr, sub: sub || '', life: 2.0, maxLife: 2.0, color: color || A.P.seal };
    }

    function update(dt) {
      var i;
      for (i = particles.length - 1; i >= 0; i--) {
        var p = particles[i];
        p.life -= dt;
        if (p.life <= 0) { particles.splice(i, 1); continue; }
        p.vy += p.grav * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.97;
      }
      for (i = numbers.length - 1; i >= 0; i--) {
        var n = numbers[i];
        n.life -= dt;
        if (n.life <= 0) { numbers.splice(i, 1); continue; }
        n.y += n.vy * dt;
        n.x += n.vx * dt;
        n.vy += 90 * dt;
      }
      for (i = rings.length - 1; i >= 0; i--) {
        var r = rings[i];
        r.life -= dt;
        if (r.life <= 0) { rings.splice(i, 1); continue; }
        var k = 1 - r.life / r.maxLife;
        r.r = 6 + r.maxR * k;
      }
      if (shakeT > 0) {
        shakeT -= dt;
        shakeAmt *= Math.pow(0.02, dt);
        if (shakeT <= 0) shakeAmt = 0;
      }
      if (flash > 0) flash = Math.max(0, flash - dt * 3.4);
      if (banner) {
        banner.life -= dt;
        if (banner.life <= 0) banner = null;
      }
    }

    function shakeOffset(time) {
      if (shakeAmt <= 0.1) return { x: 0, y: 0 };
      return {
        x: Math.sin(time * 97) * shakeAmt,
        y: Math.cos(time * 83) * shakeAmt * 0.7
      };
    }

    function drawParticles(ctx) {
      var i;
      for (i = 0; i < rings.length; i++) {
        var r = rings[i];
        var a = Math.max(0, r.life / r.maxLife);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = r.width * a;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      for (i = 0; i < particles.length; i++) {
        var p = particles[i];
        var la = Math.max(0, Math.min(1, p.life / 0.5));
        ctx.save();
        ctx.globalAlpha = la;
        ctx.fillStyle = p.color;
        if (p.type === 'ember') {
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, p.size * 0.8, p.size * 1.6, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    function drawNumbers(ctx) {
      for (var i = 0; i < numbers.length; i++) {
        var n = numbers[i];
        var k = Math.max(0, n.life / n.maxLife);
        var scale = 0.8 + (1 - k) * 0.5;
        ctx.save();
        ctx.globalAlpha = Math.min(1, k * 1.6);
        ctx.translate(n.x, n.y);
        ctx.scale(scale, scale);
        A.text(ctx, n.text, 0, 0, n.size, n.color, {
          stroke: 'rgba(250,242,225,0.85)', strokeWidth: 4, weight: '700'
        });
        ctx.restore();
      }
    }

    function drawFlash(ctx) {
      if (flash <= 0.01) return;
      ctx.save();
      ctx.globalAlpha = Math.min(0.6, flash);
      ctx.fillStyle = '#fff7e0';
      ctx.fillRect(0, 0, C.VIEW.w, C.VIEW.h);
      ctx.restore();
    }

    return {
      inkBurst: inkBurst, embers: embers, goldBurst: goldBurst,
      damageNumber: damageNumber, popText: popText, ring: ring, shake: shake, whiteFlash: whiteFlash,
      showBanner: showBanner, update: update, shakeOffset: shakeOffset,
      drawParticles: drawParticles, drawNumbers: drawNumbers, drawFlash: drawFlash,
      get banner() { return banner; },
      clear: function () { particles.length = 0; numbers.length = 0; rings.length = 0; banner = null; shakeAmt = 0; }
    };
  }

  return { create: createFx };
});

/**
 * 视觉反馈（粒子 / 飘字 / 光环 / 震屏），只接收屏幕坐标，不参与规则。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.EmberWatch = root.EmberWatch || {};
    root.EmberWatch.Effects = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function font(size, weight) {
    return (weight || '600') + ' ' + size + 'px "Noto Sans CJK SC","PingFang SC","Microsoft YaHei",sans-serif';
  }

  var MAX_PARTICLES = 240;

  function Effects() {
    this.particles = [];
    this.texts = [];
    this.rings = [];
    this.flashAlpha = 0;
    this.flashColor = '255,90,70';
    this.shake = 0;
    this.time = 0;
  }

  Effects.prototype.clear = function () {
    this.particles.length = 0;
    this.texts.length = 0;
    this.rings.length = 0;
    this.flashAlpha = 0;
    this.shake = 0;
  };

  Effects.prototype.addParticle = function (p) {
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
    this.particles.push(p);
  };

  Effects.prototype.sparks = function (x, y, color, count, power) {
    count = count || 5;
    power = power || 90;
    for (var i = 0; i < count; i++) {
      var angle = Math.random() * Math.PI * 2;
      var speed = power * (0.4 + Math.random() * 0.8);
      this.addParticle({
        x: x, y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 20,
        life: 0.3 + Math.random() * 0.25,
        maxLife: 0.55,
        size: 1.5 + Math.random() * 2,
        color: color || '#ffd98a',
        gravity: 140,
        additive: true
      });
    }
  };

  Effects.prototype.puff = function (x, y, color, count, power) {
    count = count || 8;
    power = power || 55;
    for (var i = 0; i < count; i++) {
      var angle = Math.random() * Math.PI * 2;
      var speed = power * (0.3 + Math.random());
      this.addParticle({
        x: x + (Math.random() - 0.5) * 10,
        y: y + (Math.random() - 0.5) * 10,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 15,
        life: 0.4 + Math.random() * 0.4,
        maxLife: 0.8,
        size: 3 + Math.random() * 5,
        color: color || '#c9b98d',
        gravity: -20,
        additive: false
      });
    }
  };

  Effects.prototype.death = function (x, y, color, scale) {
    var k = scale || 1;
    this.sparks(x, y, color, Math.round(10 * k), 150 * k);
    this.puff(x, y, 'rgba(90,110,60,0.8)', Math.round(5 * k), 40 * k);
    this.ring(x, y, 26 * k, color || '#b9d070', 0.35 + 0.1 * k, 2);
    if (k >= 1.5) {
      for (var i = 0; i < Math.round(4 * k); i++) {
        var angle = Math.random() * Math.PI * 2;
        this.addParticle({
          x: x, y: y,
          vx: Math.cos(angle) * (40 + Math.random() * 60),
          vy: Math.sin(angle) * (30 + Math.random() * 50) - 40,
          life: 0.5 + Math.random() * 0.4,
          maxLife: 0.9,
          size: 2.5 + Math.random() * 3,
          color: color,
          gravity: 120,
          additive: true
        });
      }
    }
  };

  /** 篝火余烬：缓慢上升的橙色火星 */
  Effects.prototype.embers = function (x, y, count) {
    var n = count || 5;
    for (var i = 0; i < n; i++) {
      this.addParticle({
        x: x + (Math.random() - 0.5) * 26,
        y: y + (Math.random() - 0.5) * 14,
        vx: (Math.random() - 0.5) * 26,
        vy: -30 - Math.random() * 55,
        life: 0.5 + Math.random() * 0.55,
        maxLife: 1.05,
        size: 1.2 + Math.random() * 2,
        color: Math.random() < 0.5 ? '#ffb04a' : '#ffd98a',
        gravity: -14,
        additive: true
      });
    }
  };

  Effects.prototype.heal = function (x, y) {
    for (var i = 0; i < 7; i++) {
      this.addParticle({
        x: x + (Math.random() - 0.5) * 50,
        y: y + (Math.random() - 0.5) * 30,
        vx: (Math.random() - 0.5) * 18,
        vy: -35 - Math.random() * 45,
        life: 0.5 + Math.random() * 0.5,
        maxLife: 1,
        size: 2 + Math.random() * 2.5,
        color: '#a8f0a0',
        gravity: -20,
        additive: true
      });
    }
  };

  Effects.prototype.ring = function (x, y, maxR, color, duration, width) {
    this.rings.push({
      x: x, y: y, r: 6, maxR: maxR,
      life: duration || 0.4,
      maxLife: duration || 0.4,
      color: color || '#ffcf7a',
      width: width || 3
    });
  };

  Effects.prototype.text = function (x, y, text, color, size, vy) {
    if (this.texts.length > 40) this.texts.shift();
    this.texts.push({
      x: x + (Math.random() - 0.5) * 8,
      y: y,
      text: text,
      color: color || '#fff3cf',
      size: size || 13,
      vy: vy === undefined ? -46 : vy,
      life: 0.75,
      maxLife: 0.75
    });
  };

  Effects.prototype.shakeBy = function (amount) {
    this.shake = Math.min(12, this.shake + amount);
  };

  Effects.prototype.flash = function (alpha, color) {
    this.flashAlpha = Math.min(0.5, this.flashAlpha + alpha);
    if (color) this.flashColor = color;
  };

  Effects.prototype.getShake = function () {
    if (this.shake <= 0.01) return { x: 0, y: 0 };
    var a = this.shake;
    return {
      x: (Math.random() - 0.5) * a,
      y: (Math.random() - 0.5) * a
    };
  };

  Effects.prototype.update = function (dt) {
    this.time += dt;
    this.shake *= Math.pow(0.0025, dt);
    this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.9);

    var i;
    for (i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.gravity || 0) * dt;
      p.vx *= Math.pow(0.2, dt);
    }

    for (i = this.texts.length - 1; i >= 0; i--) {
      var t = this.texts[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.texts.splice(i, 1);
        continue;
      }
      t.y += t.vy * dt;
      t.vy *= Math.pow(0.4, dt);
    }

    for (i = this.rings.length - 1; i >= 0; i--) {
      var r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.rings.splice(i, 1);
        continue;
      }
      var progress = 1 - r.life / r.maxLife;
      r.r = 6 + (r.maxR - 6) * (1 - Math.pow(1 - progress, 2));
    }
  };

  Effects.prototype.draw = function (ctx) {
    var i;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < this.rings.length; i++) {
      var ring = this.rings[i];
      var alpha = Math.max(0, ring.life / ring.maxLife);
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = ring.width * alpha + 0.5;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];
      if (!p.additive) continue;
      var lifeRatio = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = lifeRatio;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + lifeRatio * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    for (i = 0; i < this.particles.length; i++) {
      var q = this.particles[i];
      if (q.additive) continue;
      var qr = Math.max(0, q.life / q.maxLife);
      ctx.globalAlpha = qr * 0.55;
      ctx.fillStyle = q.color;
      ctx.beginPath();
      ctx.arc(q.x, q.y, q.size * (0.5 + (1 - qr) * 0.8), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (i = 0; i < this.texts.length; i++) {
      var t = this.texts[i];
      var tr = Math.max(0, t.life / t.maxLife);
      ctx.globalAlpha = Math.min(1, tr * 1.6);
      ctx.font = font(t.size, '700');
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(28,20,10,0.85)';
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.restore();
  };

  return Effects;
}));

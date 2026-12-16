/**
 * 打击感：粒子、飘字、冲击环、道具能量吸收。
 * 只消费 Battle 抛出的事件，不反向改逻辑。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./draw.js'));
  else {
    root.InkLanes = root.InkLanes || {};
    root.InkLanes.Effects = factory(root.InkLanes.Draw);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Draw) {
  'use strict';

  var MAX_PARTICLES = 260;

  function Effects() {
    this.skin = null;
    this.t = 0;
    this.particles = [];
    this.rings = [];
    this.texts = [];
  }

  Effects.prototype.setSkin = function (skin) { this.skin = skin; };

  Effects.prototype.reset = function () {
    this.t = 0;
    this.particles.length = 0;
    this.rings.length = 0;
    this.texts.length = 0;
  };

  Effects.prototype.style = function () {
    return (this.skin && this.skin.particle) || { ink: true, crit: '#b98a2e', break: '#a5352c', absorb: '#8a7a5c', kill: '#2b2722' };
  };

  Effects.prototype.push = function (p) {
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
    this.particles.push(p);
  };

  Effects.prototype.burst = function (x, y, color, count, power) {
    var st = this.style();
    var kind = st.ink ? 'ink' : (st.gold ? 'gold' : 'paper');
    var palette = [color];
    if (kind === 'paper') palette = [st.break, st.crit, '#4a2f1d', '#2f3b52', '#f6dda0'];
    for (var i = 0; i < count; i++) {
      var a = Math.random() * Math.PI * 2;
      var sp = (0.6 + Math.random() * 1.6) * (power || 100);
      this.push({
        kind: kind,
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 8,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 30,
        g: kind === 'paper' ? 260 : 380,
        life: 0.35 + Math.random() * 0.45,
        maxLife: 0.8,
        size: 1.6 + Math.random() * 2.6,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 12,
        color: palette[Math.floor(Math.random() * palette.length)]
      });
    }
  };

  Effects.prototype.ring = function (x, y, color, maxR, life) {
    this.rings.push({ x: x, y: y, r: 2, maxR: maxR, life: life || 0.4, maxLife: life || 0.4, color: color });
  };

  Effects.prototype.text = function (x, y, str, color, size, pop) {
    this.texts.push({
      x: x, y: y, text: str, color: color, size: size || 18,
      life: 0.8, maxLife: 0.8, pop: pop === undefined ? 1 : pop
    });
  };

  Effects.prototype.handleEvent = function (ev, battle) {
    var st = this.style();
    if (!ev) return;
    if (ev.type === 'hit') {
      this.burst(ev.x, ev.y, ev.crit ? st.crit : st.kill, ev.crit ? 10 : 5, ev.crit ? 140 : 80);
      if (ev.crit) {
        this.ring(ev.x, ev.y, st.crit, 26, 0.32);
        this.text(ev.x, ev.y - 10, '暴击 ' + Math.round(ev.dmg), '#ffd66e', 20, 1.18);
      }
    } else if (ev.type === 'kill') {
      this.burst(ev.x, ev.y, ev.boss ? st.crit : st.kill, ev.boss ? 30 : 11, ev.boss ? 220 : 110);
      this.ring(ev.x, ev.y, ev.boss ? st.crit : st.break, ev.boss ? 90 : 30, ev.boss ? 0.8 : 0.35);
      if (ev.boss) this.text(ev.x, ev.y - 40, '魔将破', '#ffd66e', 24, 1.25);
    } else if (ev.type === 'break') {
      this.burst(ev.x, ev.y, st.break, 18, 150);
      this.ring(ev.x, ev.y, st.crit, 42, 0.5);
      var hero = battle.hero;
      for (var i = 0; i < 7; i++) {
        this.push({
          kind: 'mote',
          x: ev.x + (Math.random() - 0.5) * 20,
          y: ev.y + (Math.random() - 0.5) * 20,
          vx: 0, vy: 0, g: 0,
          tx: hero.x, ty: 760,
          delay: i * 0.05,
          life: 0.9, maxLife: 0.9,
          size: 2.4 + Math.random() * 2,
          rot: 0, vr: 0,
          color: st.absorb
        });
      }
      this.text(hero.x, 736, ev.name || '增益', '#ffe3a0', 16, 1.2);
    } else if (ev.type === 'fire') {
      this.push({
        kind: 'muzzle',
        x: ev.x, y: ev.y,
        vx: (Math.random() - 0.5) * 40, vy: -60 - Math.random() * 60,
        g: 0, life: 0.16, maxLife: 0.16,
        size: 2.2, rot: 0, vr: 0,
        color: st.crit
      });
    } else if (ev.type === 'defeat') {
      this.burst(ev.x, 804, st.break, 24, 180);
      this.ring(ev.x, 806, st.break, 120, 0.9);
    } else if (ev.type === 'revive') {
      this.ring(battle.hero.x, 760, '#ffe3a0', 140, 0.9);
      this.text(battle.hero.x, 720, '再守一阵', '#ffe3a0', 22, 1.25);
    }
  };

  Effects.prototype.update = function (dt) {
    this.t += dt;
    var i;
    for (i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i];
      if (p.delay > 0) {
        p.delay -= dt;
        continue;
      }
      p.life -= dt;
      if (p.kind === 'mote') {
        var dx = p.tx - p.x;
        var dy = p.ty - p.y;
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d < 9) {
          this.particles.splice(i, 1);
          continue;
        }
        var k = Math.min(1, dt * 6);
        p.x += dx * k;
        p.y += dy * k;
      } else {
        p.vy += p.g * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
      }
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (i = this.rings.length - 1; i >= 0; i--) {
      var r = this.rings[i];
      r.life -= dt;
      r.r += (r.maxR - r.r) * Math.min(1, dt * 7);
      if (r.life <= 0) this.rings.splice(i, 1);
    }
    for (i = this.texts.length - 1; i >= 0; i--) {
      var t = this.texts[i];
      t.life -= dt;
      t.y -= dt * 34;
      if (t.life <= 0) this.texts.splice(i, 1);
    }
  };

  Effects.prototype.draw = function (ctx) {
    var i;
    ctx.save();
    for (i = 0; i < this.rings.length; i++) {
      var r = this.rings[i];
      var a = Math.max(0, r.life / r.maxLife);
      ctx.globalAlpha = a * 0.7;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];
      if (p.delay > 0) continue;
      var alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = Math.min(1, alpha * 1.4);
      ctx.fillStyle = p.color;
      if (p.kind === 'ink') {
        if (p.size > 3) {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillRect(-p.size, -0.8, p.size * 2, 1.6);
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.7, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (p.kind === 'gold') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
        if (p.size > 2.6) {
          ctx.globalAlpha *= 0.55;
          ctx.fillStyle = '#7a5218';
          ctx.fillRect(-0.8, -0.8, 1.6, 1.6);
        }
        ctx.restore();
      } else if (p.kind === 'paper') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.beginPath();
        ctx.moveTo(-p.size, -p.size * 0.6);
        ctx.lineTo(p.size, 0);
        ctx.lineTo(-p.size * 0.4, p.size * 0.8);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (p.kind === 'mote') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = alpha * 0.4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'muzzle') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    for (i = 0; i < this.texts.length; i++) {
      var t = this.texts[i];
      var life = Math.max(0, t.life / t.maxLife);
      var pop = 1 + (1 - life) * 0.12 * t.pop;
      ctx.save();
      ctx.globalAlpha = Math.min(1, life * 2);
      ctx.translate(t.x, t.y);
      ctx.scale(pop, pop);
      ctx.font = '700 ' + t.size + 'px ' + Draw.FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(28,20,12,0.65)';
      ctx.strokeText(t.text, 0, 0);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  };

  return Effects;
}));

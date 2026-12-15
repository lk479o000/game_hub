/**
 * 战斗反馈特效：水墨飞溅、伤害数字、刀光、屏幕震动、红色暗角。
 * 纯表现层，只消费规则层事件。
 */
(function (root, factory) {
  'use strict';
  var mod = factory();
  if (typeof module === 'object' && module.exports) module.exports = mod;
  root.CBH = root.CBH || {};
  root.CBH.Fx = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var TAU = Math.PI * 2;
  function rnd(a, b) { return a + Math.random() * (b - a); }

  function Fx() {
    // 玩家设置：关闭震屏 / 关闭伤害数字时只保留必要反馈
    this.settings = { audio: true, shake: true, damage: true };
    this.reset();
  }

  Fx.prototype.shakeOn = function () {
    return !this.settings || this.settings.shake !== false;
  };

  Fx.prototype.addShake = function (n) {
    if (!this.shakeOn()) return;
    this.shake = Math.max(this.shake, n * 0.75);
  };

  Fx.prototype.reset = function () {
    this.particles = [];
    this.floaters = [];
    this.slashes = [];
    this.rings = [];
    this.afterimages = [];
    this.shake = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.flash = 0;
    this.flashColor = '#fff4d8';
    this.vignette = 0;
    this.vignetteColor = 'rgba(150,20,16,1)';
    this.time = 0;
  };

  Fx.prototype.addParticles = function (x, y, count, opt) {
    opt = opt || {};
    for (var i = 0; i < count; i++) {
      var ang = opt.angle != null ? opt.angle + rnd(-1.2, 1.2) : rnd(0, TAU);
      var spd = rnd(opt.speedMin || 40, opt.speedMax || 180);
      var life = rnd(opt.lifeMin || 0.25, opt.lifeMax || 0.6);
      this.particles.push({
        x: x + rnd(-4, 4),
        y: y + rnd(-4, 4),
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (opt.lift || 0),
        life: life,
        maxLife: life,
        size: rnd(opt.sizeMin || 2, opt.sizeMax || 6),
        color: opt.color || '#241c17',
        gravity: opt.gravity == null ? 120 : opt.gravity,
        shape: opt.shape || 'dot',
        spin: rnd(-8, 8),
        rot: rnd(0, TAU)
      });
    }
  };

  Fx.prototype.addFloater = function (x, y, text, opt) {
    opt = opt || {};
    var life = opt.life || 0.78;
    this.floaters.push({
      x: x + rnd(-6, 6),
      y: y,
      vy: opt.vy == null ? -62 : opt.vy,
      life: life,
      maxLife: life,
      text: text,
      color: opt.color || '#3a241b',
      size: opt.size || 26,
      bold: !!opt.bold,
      kind: opt.kind || 'text',
      amount: opt.amount || 0,
      crit: !!opt.crit
    });
  };

  /** 伤害数字：同目标短时间内的数字合并，并限制同屏数量，避免刷屏 */
  Fx.prototype.addDamageFloater = function (x, y, amount, crit, heavy) {
    if (this.settings && this.settings.damage === false) return;
    var i;
    for (i = this.floaters.length - 1; i >= 0; i--) {
      var f = this.floaters[i];
      if (f.kind !== 'damage' || f.life < 0.25) continue;
      if (Math.hypot(f.x - x, f.y - y) > 34) continue;
      f.amount += amount;
      f.heavy = f.heavy || heavy;
      f.text = (f.heavy ? '重' : '') + f.amount;
      f.crit = f.crit || crit;
      f.size = Math.min(44, (f.heavy ? 34 : f.crit ? 30 : 23) + Math.min(8, f.amount / 45));
      f.life = f.maxLife = 0.7;
      return;
    }
    var count = 0;
    for (i = 0; i < this.floaters.length; i++) {
      if (this.floaters[i].kind === 'damage') count++;
    }
    if (count >= 6) return;
    this.addFloater(x, y, (heavy ? '重' : '') + amount, {
      color: heavy ? '#8f2c20' : crit ? '#b13a24' : '#2c211a',
      size: heavy ? 34 : crit ? 32 : 23,
      bold: crit || heavy,
      kind: 'damage',
      amount: amount,
      crit: crit
    });
  };

  Fx.prototype.addRing = function (x, y, r0, r1, opt) {
    opt = opt || {};
    var life = opt.life || 0.4;
    this.rings.push({
      x: x, y: y, r0: r0, r1: r1,
      life: life, maxLife: life,
      color: opt.color || 'rgba(60,40,28,0.7)',
      width: opt.width || 4
    });
  };

  Fx.prototype.handle = function (events) {
    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      switch (ev.type) {
        case 'slash':
          this.slashes.push({
            x: ev.x, y: ev.y, angle: ev.angle, range: ev.range || 100,
            arc: ev.arc || 2.2, life: 0.2, maxLife: 0.2
          });
          this.addParticles(ev.x + Math.cos(ev.angle) * 30, ev.y + Math.sin(ev.angle) * 30,
            ev.hits ? 5 : 2, { color: 'rgba(60,48,38,0.55)', speedMax: 120, sizeMax: 4, lifeMax: 0.3, gravity: 20 });
          if (ev.hits) this.addShake(2.5);
          break;
        case 'damage':
          this.addDamageFloater(ev.x, ev.y, ev.amount, ev.crit, ev.heavy);
          this.addParticles(ev.x, ev.y + 10, ev.heavy ? 11 : ev.crit ? 7 : 3, {
            color: ev.heavy ? '#8f2c20' : ev.crit ? '#8f2c20' : 'rgba(52,38,28,0.7)',
            speedMax: ev.heavy ? 210 : 120, sizeMax: ev.heavy ? 8 : 5,
            lifeMax: 0.4, gravity: 240
          });
          if (ev.heavy) {
            this.addRing(ev.x, ev.y + 6, 8, 46, { color: 'rgba(163,52,42,0.65)', life: 0.26, width: 5 });
            this.addShake(8);
          } else if (ev.crit) this.addShake(4);
          break;
        case 'heavyWindup':
          this.addRing(ev.x, ev.y, 20, 34, { color: 'rgba(224,181,88,0.55)', life: 0.18, width: 3 });
          break;
        case 'heavySlash':
          this.slashes.push({
            x: ev.x, y: ev.y, angle: ev.angle, range: ev.range || 120,
            arc: ev.arc || 2.6, life: 0.26, maxLife: 0.26, heavy: true
          });
          this.addParticles(ev.x + Math.cos(ev.angle) * 46, ev.y + Math.sin(ev.angle) * 46,
            ev.hits ? 12 : 4, {
              color: 'rgba(120,60,30,0.7)', speedMax: 240, sizeMax: 7, lifeMax: 0.4, gravity: 60
            });
          this.addRing(ev.x, ev.y, 26, 108, { color: 'rgba(198,151,63,0.7)', life: 0.32, width: 6 });
          if (ev.hits) this.addShake(12);
          break;
        case 'bannerVolley':
          this.addParticles(ev.x, ev.y, 10, {
            color: 'rgba(182,64,47,0.85)', speedMax: 180, sizeMax: 5, lifeMax: 0.4, gravity: 120
          });
          break;
        case 'bossDrum':
          this.addRing(ev.x, ev.y, 24, 120, { color: 'rgba(163,52,42,0.7)', life: 0.5, width: 6 });
          this.addShake(9);
          break;
        case 'bannerSpawn':
          this.addRing(ev.x, ev.y, 18, 86, { color: 'rgba(200,161,58,0.75)', life: 0.55, width: 5 });
          this.addParticles(ev.x, ev.y, 10, {
            color: 'rgba(200,161,58,0.9)', speedMax: 120, sizeMax: 5, lifeMax: 0.6, gravity: 60
          });
          break;
        case 'bannerBreak':
          this.addRing(ev.x, ev.y, 18, 132, { color: 'rgba(163,52,42,0.8)', life: 0.46, width: 7 });
          this.addParticles(ev.x, ev.y, 18, {
            color: 'rgba(141,42,32,0.9)', speedMax: 260, sizeMax: 8, lifeMax: 0.7, gravity: 200
          });
          this.addShake(10);
          break;
        case 'stun':
          this.addRing(ev.x, ev.y, 16, 44, { color: 'rgba(200,161,58,0.8)', life: 0.3, width: 4 });
          this.addParticles(ev.x, ev.y - 14, 4, {
            color: 'rgba(200,161,58,0.9)', speedMax: 90, sizeMax: 4, lifeMax: 0.45, gravity: -40
          });
          break;
        case 'footstep':
          this.addParticles(ev.x, ev.y + 16, 1, {
            color: 'rgba(120,96,70,0.45)', speedMax: ev.run ? 52 : 30, sizeMax: 3.4, lifeMax: 0.26, gravity: -6
          });
          break;
        case 'enemyDeath':
          this.addParticles(ev.x, ev.y, ev.boss ? 34 : ev.enemyType === 'shield' ? 16 : 10, {
            color: ev.enemyType === 'archer' ? 'rgba(120,80,40,0.75)' : 'rgba(70,35,28,0.75)',
            speedMax: ev.boss ? 300 : 180, sizeMax: ev.boss ? 10 : 6, lifeMax: 0.8, gravity: 160
          });
          this.addRing(ev.x, ev.y, 6, ev.boss ? 150 : 34, {
            color: 'rgba(70,40,30,0.5)', life: ev.boss ? 0.8 : 0.32, width: ev.boss ? 8 : 3
          });
          if (ev.boss) this.addShake(26);
          break;
        case 'playerHurt':
          this.addParticles(ev.x, ev.y, 10, {
            color: 'rgba(160,38,28,0.85)', speedMax: 200, sizeMax: 7, lifeMax: 0.5, gravity: 260
          });
          this.addFloater(ev.x, ev.y - 26, '-' + Math.round(ev.amount), { color: '#a02a20', size: 24 });
          this.addShake(9);
          this.flash = Math.max(this.flash, 0.16);
          this.flashColor = 'rgba(190,40,28,0.75)';
          break;
        case 'adouHurt':
          this.addParticles(ev.x, ev.y, 20, {
            color: 'rgba(214,164,64,0.9)', speedMax: 240, sizeMax: 7, lifeMax: 0.7, gravity: 80
          });
          this.addRing(ev.x, ev.y, 10, 90, { color: 'rgba(198,151,63,0.8)', life: 0.6, width: 5 });
          this.addFloater(ev.x, ev.y - 22, '-1 命', { color: '#a3241b', size: 24, bold: true });
          this.addShake(16);
          this.vignette = 1;
          this.vignetteColor = 'rgba(150,20,16,1)';
          this.flash = Math.max(this.flash, 0.2);
          this.flashColor = 'rgba(190,40,28,0.55)';
          break;
        case 'taunt':
          this.addRing(ev.x, ev.y, 24, ev.radius || 250, {
            color: 'rgba(163,52,42,0.75)', life: 0.55, width: 6
          });
          this.addRing(ev.x, ev.y, 12, 90, { color: 'rgba(198,151,63,0.8)', life: 0.4, width: 4 });
          this.addShake(6);
          break;
        case 'chargeStart':
          this.addParticles(ev.x, ev.y, 10, {
            color: 'rgba(110,70,40,0.8)', speedMax: 200, sizeMax: 5, lifeMax: 0.4,
            angle: ev.angle + Math.PI, gravity: 40
          });
          break;
        case 'chargeHit':
          this.addShake(10);
          this.addRing(ev.x, ev.y, 8, 42, { color: 'rgba(163,52,42,0.7)', life: 0.3, width: 4 });
          break;
        case 'arrowBlock':
          this.addParticles(ev.x, ev.y, 6, {
            color: 'rgba(70,50,32,0.7)', speedMax: 150, sizeMax: 4, lifeMax: 0.35, gravity: 220
          });
          this.addShake(3);
          break;
        case 'arrowHitAdou':
          this.addParticles(ev.x, ev.y, 8, {
            color: 'rgba(198,151,63,0.8)', speedMax: 160, sizeMax: 5, lifeMax: 0.5, gravity: 120
          });
          break;
        case 'bossSlam':
          this.addRing(ev.x, ev.y, 10, ev.radius || 140, {
            color: 'rgba(120,34,24,0.65)', life: 0.55, width: 7
          });
          this.addParticles(ev.x, ev.y, 18, {
            color: 'rgba(60,32,24,0.75)', speedMax: 260, sizeMax: 8, lifeMax: 0.7, gravity: 100
          });
          this.addShake(ev.elite ? 11 : 18);
          break;
        case 'bossVolley':
          this.addRing(ev.x, ev.y, 20, 100, { color: 'rgba(120,34,24,0.5)', life: 0.45, width: 5 });
          this.addShake(6);
          break;
        case 'bossPhase':
          this.addShake(16);
          this.addRing(ev.x, ev.y, 20, 220, { color: 'rgba(150,40,28,0.7)', life: 0.9, width: 10 });
          this.flash = Math.max(this.flash, 0.18);
          this.flashColor = 'rgba(140,24,18,0.55)';
          break;
        case 'bossDown':
          this.flash = Math.max(this.flash, 0.6);
          this.flashColor = 'rgba(248,240,220,0.9)';
          this.addShake(30);
          break;
        case 'shield':
          this.addRing(ev.x, ev.y, 18, 66, { color: 'rgba(78,116,140,0.9)', life: 0.5, width: 5 });
          this.addParticles(ev.x, ev.y, 12, {
            color: 'rgba(110,160,180,0.9)', speedMax: 140, sizeMax: 5, lifeMax: 0.6, gravity: -30
          });
          break;
        case 'shieldAbsorb':
          this.addParticles(ev.x, ev.y, 6, {
            color: 'rgba(120,170,190,0.9)', speedMax: 120, sizeMax: 4, lifeMax: 0.3, gravity: 0
          });
          this.addShake(3);
          break;
        case 'shieldBreak':
          this.addRing(ev.x, ev.y, 26, 80, { color: 'rgba(120,170,190,0.7)', life: 0.45, width: 4 });
          break;
        case 'dash':
          this.addShake(5);
          this.addParticles(ev.x, ev.y, 12, {
            color: 'rgba(90,110,130,0.65)', speedMax: 220, sizeMax: 6, lifeMax: 0.5, gravity: 30,
            angle: ev.angle + Math.PI
          });
          break;
        case 'dashTrail':
          this.afterimages.push({ x: ev.x, y: ev.y, angle: ev.angle, life: 0.3, maxLife: 0.3 });
          break;
        case 'adouHeal':
          this.addFloater(ev.x, ev.y - 18, '+1 命', { color: '#a97a26', size: 20 });
          this.addParticles(ev.x, ev.y, 8, {
            color: 'rgba(198,151,63,0.85)', speedMax: 110, sizeMax: 4, lifeMax: 0.6, gravity: -30
          });
          break;
        case 'dropCollect':
          this.addFloater(ev.x, ev.y - 10, ev.label || '拾取', {
            color: ev.drop === 'heart' ? '#b07c25' : ev.drop === 'coin' ? '#8a6a20' : '#4c6a4f',
            size: 22
          });
          this.addParticles(ev.x, ev.y, 8, {
            color: 'rgba(198,151,63,0.85)', speedMax: 130, sizeMax: 4, lifeMax: 0.5, gravity: -20
          });
          break;
        case 'upgradeChosen':
          this.addRing(360, 640, 20, 300, { color: 'rgba(198,151,63,0.55)', life: 0.7, width: 6 });
          break;
        case 'revive':
          this.flash = 0.55;
          this.flashColor = 'rgba(248,236,200,0.95)';
          break;
        default:
          break;
      }
    }
  };

  Fx.prototype.update = function (dt) {
    if (dt > 0.05) dt = 0.05;
    this.time += dt;
    var i;

    for (i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) { this.particles.splice(i, 1); continue; }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-1.6 * dt);
      p.rot += p.spin * dt;
    }

    for (i = this.floaters.length - 1; i >= 0; i--) {
      var f = this.floaters[i];
      f.life -= dt;
      if (f.life <= 0) { this.floaters.splice(i, 1); continue; }
      f.y += f.vy * dt;
      f.vy *= Math.exp(-2.4 * dt);
    }

    for (i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].life -= dt;
      if (this.slashes[i].life <= 0) this.slashes.splice(i, 1);
    }

    for (i = this.rings.length - 1; i >= 0; i--) {
      this.rings[i].life -= dt;
      if (this.rings[i].life <= 0) this.rings.splice(i, 1);
    }

    for (i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].life -= dt;
      if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
    }

    this.shake *= Math.exp(-9 * dt);
    if (this.shake < 0.2) this.shake = 0;
    this.shakeX = this.shake ? (Math.random() * 2 - 1) * this.shake : 0;
    this.shakeY = this.shake ? (Math.random() * 2 - 1) * this.shake : 0;
    this.flash = Math.max(0, this.flash - dt * 2.4);
    this.vignette = Math.max(0, this.vignette - dt * 1.6);
  };

  Fx.prototype.drawWorld = function (ctx) {
    var i;
    for (i = 0; i < this.afterimages.length; i++) {
      var ai = this.afterimages[i];
      var ap = ai.life / ai.maxLife;
      ctx.save();
      ctx.globalAlpha = ap * 0.22;
      ctx.fillStyle = '#7d9bb0';
      ctx.beginPath();
      ctx.arc(ai.x, ai.y, 20, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    for (i = 0; i < this.slashes.length; i++) {
      var s = this.slashes[i];
      var t = 1 - s.life / s.maxLife;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.globalAlpha = (1 - t) * 0.85;
      ctx.strokeStyle = s.heavy ? '#f6dfa4' : '#fbf2dc';
      ctx.lineWidth = (s.heavy ? 14 : 9) * (1 - t * 0.5);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, s.range * (0.72 + t * 0.35), -s.arc / 2, s.arc / 2);
      ctx.stroke();
      ctx.globalAlpha = (1 - t) * 0.5;
      ctx.strokeStyle = s.heavy ? '#c8901f' : '#8fa9bd';
      ctx.lineWidth = s.heavy ? 5 : 3;
      ctx.beginPath();
      ctx.arc(0, 0, s.range * (0.62 + t * 0.34), -s.arc / 2, s.arc / 2);
      ctx.stroke();
      ctx.restore();
    }

    for (i = 0; i < this.rings.length; i++) {
      var r = this.rings[i];
      var rt = 1 - r.life / r.maxLife;
      ctx.save();
      ctx.globalAlpha = 1 - rt;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width * (1 - rt * 0.5);
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * rt, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    for (i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];
      var pt = p.life / p.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt);
      ctx.fillStyle = p.color;
      if (p.shape === 'shard') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillRect(-p.size, -p.size * 0.3, p.size * 2, p.size * 0.6);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + pt * 0.6), 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    for (i = 0; i < this.floaters.length; i++) {
      var f = this.floaters[i];
      var ft = f.life / f.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.min(1, ft * 2);
      ctx.fillStyle = f.color;
      ctx.font = (f.bold ? 'bold ' : '') + f.size + 'px "Noto Serif CJK SC", "Songti SC", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }
  };

  Fx.prototype.drawOverlay = function (ctx, w, h) {
    if (this.vignette > 0) {
      var grad = ctx.createRadialGradient(w / 2, h / 2, h * 0.22, w / 2, h / 2, h * 0.72);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, this.vignetteColor);
      ctx.save();
      ctx.globalAlpha = this.vignette * 0.55;
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
    if (this.flash > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.7, this.flash);
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  };

  return { Fx: Fx };
});

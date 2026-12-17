/**
 * 打击感：粒子、飘字、冲击环、道具能量吸收。
 * 只消费 Battle 抛出的事件，不反向改逻辑。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./draw.js'), require('../core/pool.js'));
  else {
    root.InkLanes = root.InkLanes || {};
    root.InkLanes.Effects = factory(root.InkLanes.Draw, root.InkLanes.Pool);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Draw, Pool) {
  'use strict';

  var MAX_PARTICLES = 260;

  /** 道具施放特效键：Config.BUFFS[*].fx 必须落在这里，审计单测会逐个校验 */
  var SUPPORTED_FX = [
    'buffBurst', 'critRing', 'slowField', 'freezeField', 'clearWave',
    'shieldRing', 'summonRing', 'boltStrike', 'coinBurst'
  ];

  function Effects() {
    this.skin = null;
    this.t = 0;
    this.particles = [];
    this.rings = [];
    this.texts = [];
    this.particlePool = new Pool(function () { return {}; }, function (o) { o.life = 0; }, 300);
    this.textPool = new Pool(function () { return {}; }, function (o) { o.life = 0; }, 40);
  }

  Effects.prototype.setSkin = function (skin) { this.skin = skin; };

  Effects.prototype.reset = function () {
    this.t = 0;
    while (this.particles.length) this.particlePool.release(this.particles.pop());
    this.rings.length = 0;
    while (this.texts.length) this.textPool.release(this.texts.pop());
  };

  Effects.prototype.style = function () {
    return (this.skin && this.skin.particle) || { ink: true, crit: '#b98a2e', break: '#a5352c', absorb: '#8a7a5c', kill: '#2b2722' };
  };

  Effects.prototype.push = function (data) {
    if (this.particles.length >= MAX_PARTICLES) {
      var old = this.particles.shift();
      this.particlePool.release(old);
    }
    var p = this.particlePool.acquire();
    for (var k in data) p[k] = data[k];
    this.particles.push(p);
  };

  Effects.prototype.removeParticle = function (i) {
    var p = this.particles[i];
    var last = this.particles.pop();
    if (i < this.particles.length) this.particles[i] = last;
    this.particlePool.release(p);
  };

  Effects.prototype.removeText = function (i) {
    var t = this.texts[i];
    var last = this.texts.pop();
    if (i < this.texts.length) this.texts[i] = last;
    this.textPool.release(t);
  };

  Effects.prototype.stats = function () {
    return {
      particles: this.particles.length, particlePool: this.particlePool.stats(),
      texts: this.texts.length, textPool: this.textPool.stats(),
      rings: this.rings.length
    };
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

  Effects.prototype.text = function (x, y, str, color, size, pop, life) {
    if (this.texts.length >= 30) {
      var old = this.texts.shift();
      this.textPool.release(old);
    }
    var t = this.textPool.acquire();
    t.x = x; t.y = y; t.text = str; t.color = color; t.size = size || 18;
    var dur = life || 0.8;
    t.life = dur; t.maxLife = dur; t.pop = pop === undefined ? 1 : pop;
    this.texts.push(t);
  };

  /** 死亡笔画逐笔飞散：把字拆成有粗细的笔画抛出去（水墨皮肤专用）
   *  dirs 可选：按笔画绑定部位给方向，传了就按方向飞，不传才随机 */
  Effects.prototype.strokeBurst = function (x, y, color, count, power, dirs) {
    for (var i = 0; i < count; i++) {
      var d = dirs && dirs.length ? dirs[i % dirs.length] : null;
      var a = Math.random() * Math.PI * 2;
      var sp = (0.5 + Math.random() * 1.3) * (power || 120);
      var vx = d ? d[0] * sp * (0.85 + Math.random() * 0.5) : Math.cos(a) * sp;
      var vy = d ? d[1] * sp * (0.85 + Math.random() * 0.5) - 40 : Math.sin(a) * sp - 60;
      this.push({
        kind: 'stroke',
        x: x + (Math.random() - 0.5) * 12,
        y: y + (Math.random() - 0.5) * 12,
        vx: vx,
        vy: vy,
        g: 420,
        life: 0.5 + Math.random() * 0.4,
        maxLife: 0.9,
        size: 3 + Math.random() * 4,
        len: 5 + Math.random() * 6,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 16,
        color: color
      });
    }
  };

  /** 道具施放动画：每个 fx 键一套，飘字带上真实数值描述 */
  Effects.prototype.buffFx = function (ev, battle) {
    var hero = battle.hero;
    var st = this.style();
    var fx = ev.fx || 'buffBurst';
    var color = ev.color || st.crit;
    if (fx === 'buffBurst') {
      this.burst(hero.x, hero.y - 26, color, 10, 120);
      this.ring(hero.x, hero.y - 26, color, 34, 0.4);
    } else if (fx === 'critRing') {
      this.ring(hero.x, hero.y - 20, '#ffd66e', 56, 0.5);
      this.burst(hero.x, hero.y - 20, '#ffd66e', 12, 150);
    } else if (fx === 'slowField') {
      this.ring(240, 430, '#8fd8e8', 150, 0.7);
      this.ring(240, 430, '#8fd8e8', 96, 0.9);
    } else if (fx === 'freezeField') {
      this.ring(240, 300, '#dfe8ea', 180, 0.8);
      this.burst(240, 300, '#dfe8ea', 16, 100);
    } else if (fx === 'clearWave') {
      this.ring(240, 420, '#a5522c', 260, 0.85);
      this.ring(240, 420, '#ffd66e', 180, 0.6);
      this.burst(240, 420, '#a5352c', 26, 220);
      if (st.strokes) this.strokeBurst(240, 420, '#a5352c', 12, 200);
    } else if (fx === 'shieldRing') {
      this.ring(hero.x, hero.y - 16, '#9fe8d8', 70, 0.6);
      this.burst(hero.x, hero.y - 16, '#9fe8d8', 8, 80);
    } else if (fx === 'summonRing') {
      this.ring(hero.x, hero.y - 42, color, 80, 0.6);
      this.burst(hero.x, hero.y - 42, color, 14, 130);
    } else if (fx === 'boltStrike') {
      this.push({
        kind: 'bolt', x: 240, y: 250, vx: 0, vy: 0, g: 0,
        life: 0.34, maxLife: 0.34, size: 3, rot: 0, vr: 0, color: '#cfe6ff'
      });
      this.ring(240, 400, '#cfe6ff', 200, 0.5);
    } else if (fx === 'coinBurst') {
      this.burst(hero.x, hero.y - 30, '#ffd66e', 12, 110);
      this.ring(hero.x, hero.y - 30, '#ffd66e', 44, 0.45);
    }
    // 唯一飘字：名称 + 效果；比旧版更久，避免「两行叠字看不清」
    this.text(hero.x, 728, ev.name + ' · ' + (ev.desc || ''), color, 16, 1.12, 1.55);
  };

  function Config_BuffColor(id) {
    var C = (typeof root !== 'undefined' && root.InkLanes && root.InkLanes.Config) || null;
    if (C && C.BUFFS && C.BUFFS[id]) return C.BUFFS[id].color;
    return null;
  }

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
      if (st.strokes) {
        var dirs = this.skin && this.skin.deathVectors ? this.skin.deathVectors(ev.glyph) : null;
        this.strokeBurst(ev.x, ev.y, ev.boss ? st.crit : st.kill, ev.boss ? 14 : 8, ev.boss ? 200 : 130, dirs);
      }
      this.ring(ev.x, ev.y, ev.boss ? st.crit : st.break, ev.boss ? 90 : 30, ev.boss ? 0.8 : 0.35);
      if (ev.boss) this.text(ev.x, ev.y - 40, '魔将破', '#ffd66e', 24, 1.25);
    } else if (ev.type === 'break') {
      this.burst(ev.x, ev.y, st.break, 18, 150);
      if (st.strokes) this.strokeBurst(ev.x, ev.y, st.break, 6, 130);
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
      // 名称飘字交给随后的 buff 事件，避免「增益」与「裂帛 · 弹道+1」叠两行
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
    } else if (ev.type === 'explode') {
      this.ring(ev.x, ev.y, st.crit, ev.radius || 58, 0.34);
      this.burst(ev.x, ev.y, st.break, 12, 120);
    } else if (ev.type === 'heal') {
      this.ring(battle.hero.x, 760, '#9fe8d8', 90, 0.55);
      this.text(battle.hero.x, 724, '回春 · 护盾', '#9fe8d8', 16, 1.15);
    } else if (ev.type === 'doubleFire') {
      this.ring(battle.hero.x, 760, '#ffd66e', 120, 0.7);
      this.text(battle.hero.x, 714, '双倍火力', '#ffd66e', 22, 1.25);
    } else if (ev.type === 'perk') {
      this.ring(battle.hero.x, 760, '#ffe3a0', 100, 0.6);
    } else if (ev.type === 'buff') {
      this.buffFx(ev, battle);
    } else if (ev.type === 'summon') {
      this.ring(ev.x, ev.y, '#e2b34a', 56, 0.5);
      this.text(ev.x, ev.y - 26, ev.name + ' 入场', '#ffe3a0', 15, 1.2);
    } else if (ev.type === 'summonFire') {
      this.push({
        kind: 'muzzle', x: ev.x, y: ev.y,
        vx: (Math.random() - 0.5) * 30, vy: -50 - Math.random() * 40,
        g: 0, life: 0.14, maxLife: 0.14, size: 1.8, rot: 0, vr: 0, color: '#e2b34a'
      });
    } else if (ev.type === 'summonEnd') {
      this.burst(ev.x, ev.y, '#e2b34a', 6, 70);
    } else if (ev.type === 'clear') {
      this.ring(ev.x, ev.y, '#ffd66e', 240, 0.7);
      this.text(240, 470, '清墨 · 清屏 ' + (ev.killed || 0), '#ffd66e', 22, 1.25);
    } else if (ev.type === 'bolt') {
      this.text(240, 360, '雷罚 ' + ev.dmg + ' × ' + (ev.hit || 0), '#cfe6ff', 18, 1.2);
    } else if (ev.type === 'bossSummon') {
      this.ring(ev.x, ev.y, '#8f2f26', 78, 0.55);
      this.text(ev.x, ev.y - 46, '唤潮 · 召来 ' + ev.n, '#e2b34a', 15, 1.2);
    } else if (ev.type === 'bossAim') {
      this.bossAim = { x: ev.x, y: ev.y, aimX: ev.aimX, t: ev.warn || 0.9, max: ev.warn || 0.9 };
      this.text(ev.aimX, ev.y + 30, '墨罚射线', '#c33a2a', 14, Math.min(1, ev.warn || 0.9));
    } else if (ev.type === 'bossBeam') {
      this.bossAim = null;
      this.ring(ev.x, 800, '#c33a2a', 64, 0.5);
      this.burst(ev.x, 796, '#c33a2a', 10, 150);
    } else if (ev.type === 'suppress' && ev.beam) {
      this.text(ev.x, 700, ev.seal ? '封印 · 无法开火' : '压制', '#c33a2a', 18, 0.9);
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
          this.removeParticle(i);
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
      if (p.life <= 0) this.removeParticle(i);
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
      if (t.life <= 0) this.removeText(i);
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
      } else if (p.kind === 'stroke') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.lineCap = 'round';
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.beginPath();
        ctx.moveTo(-p.len / 2, 0);
        ctx.quadraticCurveTo(0, -p.size * 0.6, p.len / 2, 0);
        ctx.stroke();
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
      } else if (p.kind === 'bolt') {
        ctx.save();
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.globalAlpha = Math.min(1, alpha * 1.2);
        ctx.beginPath();
        ctx.moveTo(p.x, 120);
        for (var yy = 120; yy < 580; yy += 34) {
          ctx.lineTo(p.x + Math.sin(yy * 0.07 + p.life * 30) * 16, yy);
        }
        ctx.stroke();
        ctx.restore();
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

  Effects.SUPPORTED_FX = SUPPORTED_FX;
  return Effects;
}));

/**
 * 立体感场景渲染：透视地台、纵深排序、小人、投影、巴掌下落与冲击形变、粒子。
 * 所有坐标先走 geom.js 的针孔投影，再按 z 从远到近绘制。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('../core/config.js'), require('./geom.js'));
  } else {
    root.SlapStorm = root.SlapStorm || {};
    root.SlapStorm.World = factory(root.SlapStorm.Config, root.SlapStorm.Geom);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (CONFIG, Geom) {
  'use strict';

  var WORLD = CONFIG.world;
  var PALM = CONFIG.palm;
  var FONT = '"PingFang SC", "Noto Sans CJK SC", "Microsoft YaHei", system-ui, sans-serif';

  var TYPE_COLORS = {
    normal: { body: '#66d4ff', dark: '#2b6f9c', skin: '#ffd8b6', glow: '#bff0ff' },
    runner: { body: '#ffb057', dark: '#a85a18', skin: '#ffd8b6', glow: '#ffe0a8' },
    rich: { body: '#ffd75e', dark: '#b07a0d', skin: '#ffe2bd', glow: '#fff2b0' },
    tank: { body: '#c79bff', dark: '#6b3fa0', skin: '#f0c9a6', glow: '#e6d2ff' },
    boss: { body: '#ff5e78', dark: '#8c1f33', skin: '#ffd8b6', glow: '#ffb0c0' }
  };

  function hexToRgb(hex) {
    var h = String(hex || '#ffffff').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return {
      r: parseInt(h.slice(0, 2), 16) || 255,
      g: parseInt(h.slice(2, 4), 16) || 255,
      b: parseInt(h.slice(4, 6), 16) || 255
    };
  }

  function rgba(hex, alpha) {
    var c = hexToRgb(hex);
    return 'rgba(' + c.r + ',' + c.g + ',' + c.b + ',' + alpha + ')';
  }

  function roundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  function easeOutBack(t) {
    var c1 = 1.70158;
    var c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  function World(platform, layout) {
    this.ctx = platform.ctx;
    this.platform = platform;
    this.layout = layout;
    this.camera = layout.camera;
    this.time = 0;
    this.shake = 0;
    this.splats = [];
    this.shockwaves = [];
    this.particles = [];
    this.coins = [];
    this.floaters = [];
    this.flashes = [];
    this.manuals = [];
    this.aim = null;
    this.palmVisual = {};
    this.specks = [];
    var seed = 1337;
    function rnd() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    for (var i = 0; i < 30; i++) {
      this.specks.push({
        x: rnd(),
        y: rnd(),
        r: 0.6 + rnd() * 1.5,
        phase: rnd() * Math.PI * 2,
        speed: 0.2 + rnd() * 0.5
      });
    }
  }

  World.prototype.resize = function (layout) {
    this.layout = layout;
    this.camera = layout.camera;
  };

  World.prototype.emit = function (event) {
    if (!event) return;
    if (event.type === 'slap') {
      this.onSlap(event);
    } else if (event.type === 'manual') {
      this.onManual(event);
    } else if (event.type === 'kill') {
      this.onKill(event);
    } else if (event.type === 'escape') {
      this.onEscape(event);
    } else if (event.type === 'upgrade') {
      this.confetti(this.layout.width / 2, this.layout.arena.y + this.layout.arena.h * 0.4, 10, '#ffd75e');
    } else if (event.type === 'achievement') {
      this.confetti(this.layout.width / 2, this.layout.arena.y + 60, 26, '#7fffe0');
      this.addShake(3);
    } else if (event.type === 'bossSpawn') {
      this.addShake(6);
    } else if (event.type === 'bossDown') {
      this.addShake(11);
      this.flashScreen('#ffe9a8', 0.22, 0.26);
      this.confetti(this.layout.width / 2, this.layout.arena.y + this.layout.arena.h * 0.45, 30, '#ff9fb0');
    } else if (event.type === 'bossShieldDown') {
      this.addShake(8);
      this.flashScreen('#bfe3ff', 0.24, 0.3);
      var sp = this.camera.project(event.x, 0, event.z);
      for (var q = 0; q < 16; q++) {
        var ang = Math.PI * 2 * (q / 16);
        this.particles.push({
          x: sp.x + Math.cos(ang) * 12,
          y: sp.y - 20,
          vx: Math.cos(ang) * 60,
          vy: Math.sin(ang) * 40 - 20,
          g: 120,
          r: 2,
          life: 0.5,
          max: 0.6,
          color: '#bfe3ff'
        });
      }
    } else if (event.type === 'guardHit') {
      this.addShake(6);
      this.flashScreen('#ff6f8f', 0.16, 0.22);
    } else if (event.type === 'prestige') {
      this.addShake(8);
      this.flashScreen('#ffe9a8', 0.28, 0.4);
      this.confetti(this.layout.width / 2, this.layout.arena.y + 60, 36, '#8fffd8');
    } else if (event.type === 'levelClear') {
      this.addShake(9);
      this.confetti(this.layout.width / 2, this.layout.arena.y + 46, 34, '#8fffd8');
    } else if (event.type === 'levelFail') {
      this.addShake(5);
      this.flashScreen('#ff6f8f', 0.2, 0.32);
    }
  };

  World.prototype.addShake = function (amount) {
    this.shake = Math.max(this.shake, amount);
  };

  World.prototype.flashScreen = function (color, alpha, life) {
    this.flashes.push({ t: 0, life: life || 0.2, color: color, alpha: alpha || 0.2 });
  };

  // 手动补掌：轻掌 / 重掌两档，落点叠两层冲击环 + 残影手掌
  World.prototype.onManual = function (event) {
    var p = this.camera.project(event.x, 0, event.z);
    var heavy = event.power === 2;
    this.addShake(heavy ? 10 : 4.5);
    this.manuals.push({
      x: event.x,
      z: event.z,
      t: 0,
      life: heavy ? 0.4 : 0.3,
      power: heavy ? 2 : 1
    });
    this.shockwaves.push({
      x: event.x, z: event.z, t: 0, life: heavy ? 0.5 : 0.38,
      radius: 0.4, power: heavy ? 1.9 : 1.0, color: heavy ? '#ffd76a' : '#bff3ff'
    });
    if (heavy) {
      this.shockwaves.push({
        x: event.x, z: event.z, t: -0.06, life: 0.62,
        radius: 0.5, power: 2.5, color: '#ff9fb0'
      });
    }
    var count = heavy ? 20 : 9;
    for (var i = 0; i < count; i++) {
      var angle = Math.PI * 2 * (i / count) + (i % 3) * 0.15;
      var speed = (heavy ? 46 : 26) + (i % 5) * 13;
      this.particles.push({
        x: p.x + Math.cos(angle) * 10,
        y: p.y - 3,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed * 0.42 - (heavy ? 34 : 18),
        g: 160,
        r: 1.5 + (i % 3) * 1.2,
        life: 0.32 + (i % 4) * 0.07,
        max: 0.62,
        color: heavy ? '#ffe9a8' : '#d8f4ff'
      });
    }
    if (event.crits > 0) {
      this.flashScreen('#fff2c0', 0.16, 0.16);
      this.addShake(3);
    }
  };

  World.prototype.onSlap = function (event) {
    var p = this.camera.project(event.x, 0, event.z);
    this.addShake(event.empty ? 1.4 : Math.min(7, 2.4 + event.kills * 0.6));
    if (event.crits > 0) {
      this.addShake(2);
      this.flashScreen('#fff2c0', 0.12, 0.12);
    }
    this.shockwaves.push({
      x: event.x,
      z: event.z,
      t: 0,
      life: 0.42,
      radius: 0.3,
      power: event.empty ? 0.5 : 1.2,
      color: event.crits > 0 ? '#ffe066' : '#ffc7dc'
    });
    var count = event.empty ? 6 : 10 + Math.min(10, event.kills * 2);
    for (var i = 0; i < count; i++) {
      var angle = Math.PI * 2 * (i / count) + (i % 3) * 0.2;
      var speed = 22 + (i % 5) * 12;
      this.particles.push({
        x: p.x + Math.cos(angle) * 8,
        y: p.y - 2,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed * 0.45 - 20,
        g: 120,
        r: 1.6 + (i % 3) * 1.1,
        life: 0.34 + (i % 4) * 0.06,
        max: 0.6,
        color: event.empty ? '#a99bb5' : '#ffe0b8'
      });
    }
  };

  World.prototype.onKill = function (event) {
    var type = TYPE_COLORS[event.typeId] || TYPE_COLORS.normal;
    var p = this.camera.project(event.x, 0, event.z);
    this.splats.push({
      x: event.x,
      z: event.z,
      t: 0,
      life: 1.5,
      color: type.body,
      dark: type.dark,
      size: event.crit ? 1.25 : 1
    });
    var n = event.crit ? 8 : 4;
    for (var i = 0; i < n; i++) {
      this.coins.push({
        sx: p.x + (i % 3 - 1) * 6,
        sy: p.y - 10 - (i % 2) * 6,
        tx: this.layout.hud.gold.x + 32,
        ty: this.layout.hud.gold.y + 21,
        delay: i * 0.035,
        t: 0,
        arc: 34 + i * 9,
        size: 3.4 + (i % 2) * 0.9,
        crit: !!event.crit
      });
    }
    this.floaters.push({
      x: p.x,
      y: p.y - 34 * (p.s / 80),
      text: '+' + event.gold,
      color: event.crit ? '#ffe066' : '#ffe9b0',
      size: event.crit ? 20 : 14,
      t: 0,
      life: event.crit ? 1.1 : 0.8,
      vy: event.crit ? 44 : 32
    });
    if (event.crit) {
      this.floaters.push({
        x: p.x,
        y: p.y - 58 * (p.s / 80),
        text: '暴击!',
        color: '#ff7fb2',
        size: 13,
        t: 0,
        life: 1.0,
        vy: 26
      });
      this.addShake(8);
      this.flashScreen('#fff2c0', 0.2, 0.18);
    }
  };

  World.prototype.onEscape = function (event) {
    var p = this.camera.project(event.x, 0, 0.12);
    this.floaters.push({
      x: p.x,
      y: p.y - 22,
      text: '溜了',
      color: '#9aa7c7',
      size: 12,
      t: 0,
      life: 0.7,
      vy: 18
    });
    for (var i = 0; i < 4; i++) {
      this.particles.push({
        x: p.x,
        y: p.y,
        vx: (i - 1.5) * 12,
        vy: -8 - i * 3,
        g: 40,
        r: 1.4,
        life: 0.35,
        max: 0.45,
        color: '#7c88a8'
      });
    }
  };

  World.prototype.confetti = function (x, y, count, color) {
    for (var i = 0; i < count; i++) {
      this.particles.push({
        x: x + (i % 8 - 3.5) * 16,
        y: y,
        vx: (i % 7 - 3) * 16,
        vy: -90 - (i % 5) * 28,
        g: 260,
        r: 1.6 + (i % 3),
        life: 0.6 + (i % 4) * 0.12,
        max: 1,
        color: color
      });
    }
  };

  World.prototype.update = function (dt, game) {
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 26);
    var i;
    for (i = this.splats.length - 1; i >= 0; i--) {
      this.splats[i].t += dt;
      if (this.splats[i].t >= this.splats[i].life) this.splats.splice(i, 1);
    }
    for (i = this.shockwaves.length - 1; i >= 0; i--) {
      this.shockwaves[i].t += dt;
      if (this.shockwaves[i].t >= this.shockwaves[i].life) this.shockwaves.splice(i, 1);
    }
    for (i = this.particles.length - 1; i >= 0; i--) {
      var pt = this.particles[i];
      pt.life -= dt;
      pt.vy += pt.g * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
    for (i = this.coins.length - 1; i >= 0; i--) {
      var c = this.coins[i];
      if (c.delay > 0) {
        c.delay -= dt;
        continue;
      }
      c.t += dt * 1.7;
      if (c.t >= 1) this.coins.splice(i, 1);
    }
    for (i = this.floaters.length - 1; i >= 0; i--) {
      var f = this.floaters[i];
      f.t += dt;
      f.y -= f.vy * dt;
      if (f.t >= f.life) this.floaters.splice(i, 1);
    }
    for (i = this.flashes.length - 1; i >= 0; i--) {
      this.flashes[i].t += dt;
      if (this.flashes[i].t >= this.flashes[i].life) this.flashes.splice(i, 1);
    }
    for (i = this.manuals.length - 1; i >= 0; i--) {
      this.manuals[i].t += dt;
      if (this.manuals[i].t >= this.manuals[i].life) this.manuals.splice(i, 1);
    }
    if (game) {
      for (var key in this.palmVisual) {
        if (!Object.prototype.hasOwnProperty.call(this.palmVisual, key)) continue;
        var exists = false;
        for (i = 0; i < game.palms.length; i++) if (String(game.palms[i].id) === key) exists = true;
        if (!exists) delete this.palmVisual[key];
      }
    }
    if (this.particles.length > 260) this.particles.splice(0, this.particles.length - 260);
  };

  /* ------------------------------------------------------------------ *
   * 背景与地台
   * ------------------------------------------------------------------ */

  World.prototype.drawSky = function (game) {
    var ctx = this.ctx;
    var W = this.layout.width;
    var H = this.layout.height;
    var cam = this.camera;
    var sky = ctx.createLinearGradient(0, this.layout.arena.y, 0, H);
    sky.addColorStop(0, '#080b18');
    sky.addColorStop(0.42, '#141a33');
    sky.addColorStop(0.74, '#2a1c33');
    sky.addColorStop(1, '#3a2033');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    var glow = ctx.createRadialGradient(cam.cx, cam.horizon + 20, 8, cam.cx, cam.horizon + 30, W * 0.72);
    glow.addColorStop(0, 'rgba(255,150,190,0.20)');
    glow.addColorStop(0.45, 'rgba(180,90,190,0.10)');
    glow.addColorStop(1, 'rgba(10,10,25,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, this.layout.arena.y, W, this.layout.arena.h);

    // 远景悬浮光尘，制造空气透视
    for (var i = 0; i < this.specks.length; i++) {
      var sp = this.specks[i];
      var x = sp.x * W + Math.sin(this.time * sp.speed + sp.phase) * 10;
      var y = this.layout.arena.y + 8 + sp.y * (cam.horizon - this.layout.arena.y + 40);
      ctx.fillStyle = 'rgba(255,205,225,' + (0.1 + 0.16 * (0.5 + 0.5 * Math.sin(this.time * 1.3 + sp.phase))) + ')';
      ctx.beginPath();
      ctx.arc(x, y, sp.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 两侧灯笼
    this.drawLantern(20, cam.horizon - 18, 0.8);
    this.drawLantern(W - 20, cam.horizon - 26, 0.62);
  };

  World.prototype.drawLantern = function (x, y, scale) {
    var ctx = this.ctx;
    var sway = Math.sin(this.time * 1.2 + x) * 3;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,180,200,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y - 34 * scale);
    ctx.quadraticCurveTo(x + sway, y - 20 * scale, x + sway, y - 8 * scale);
    ctx.stroke();
    var g = ctx.createRadialGradient(x + sway, y, 1, x + sway, y, 20 * scale);
    g.addColorStop(0, 'rgba(255,230,160,0.9)');
    g.addColorStop(0.4, 'rgba(255,150,120,0.45)');
    g.addColorStop(1, 'rgba(255,120,120,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x + sway, y, 20 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffcf9a';
    ctx.beginPath();
    ctx.ellipse(x + sway, y, 5.5 * scale, 7.5 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,40,50,0.6)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  };

  World.prototype.groundCorners = function () {
    var cam = this.camera;
    var hw = WORLD.halfWidth;
    return {
      nearL: cam.project(-hw, 0, 0),
      nearR: cam.project(hw, 0, 0),
      farR: cam.project(hw, 0, WORLD.depth),
      farL: cam.project(-hw, 0, WORLD.depth)
    };
  };

  World.prototype.drawGround = function (game) {
    var ctx = this.ctx;
    var cam = this.camera;
    var c = this.groundCorners();
    var thickness = Math.max(10, (c.nearR.y - c.farR.y) * 0.09);

    // 侧面厚度
    ctx.fillStyle = '#1a1526';
    ctx.beginPath();
    ctx.moveTo(c.nearL.x, c.nearL.y);
    ctx.lineTo(c.nearR.x, c.nearR.y);
    ctx.lineTo(c.nearR.x, c.nearR.y + thickness);
    ctx.lineTo(c.nearL.x, c.nearL.y + thickness);
    ctx.closePath();
    ctx.fill();
    var side = ctx.createLinearGradient(0, c.nearR.y, 0, c.nearR.y + thickness);
    side.addColorStop(0, '#4d3550');
    side.addColorStop(1, '#1d1424');
    ctx.fillStyle = side;
    ctx.beginPath();
    ctx.moveTo(c.nearL.x, c.nearL.y);
    ctx.lineTo(c.nearR.x, c.nearR.y);
    ctx.lineTo(c.nearR.x, c.nearR.y + thickness);
    ctx.lineTo(c.nearL.x, c.nearL.y + thickness);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#241a30';
    ctx.beginPath();
    ctx.moveTo(c.nearL.x, c.nearL.y);
    ctx.lineTo(c.farL.x, c.farL.y);
    ctx.lineTo(c.farL.x, c.farL.y + thickness * 0.45);
    ctx.lineTo(c.nearL.x, c.nearL.y + thickness);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(c.nearR.x, c.nearR.y);
    ctx.lineTo(c.farR.x, c.farR.y);
    ctx.lineTo(c.farR.x, c.farR.y + thickness * 0.45);
    ctx.lineTo(c.nearR.x, c.nearR.y + thickness);
    ctx.closePath();
    ctx.fill();

    // 台面
    var top = ctx.createLinearGradient(0, c.farR.y, 0, c.nearR.y);
    top.addColorStop(0, '#3c2b4b');
    top.addColorStop(0.45, '#5a3d55');
    top.addColorStop(1, '#7b5057');
    ctx.fillStyle = top;
    ctx.beginPath();
    ctx.moveTo(c.nearL.x, c.nearL.y);
    ctx.lineTo(c.nearR.x, c.nearR.y);
    ctx.lineTo(c.farR.x, c.farR.y);
    ctx.lineTo(c.farL.x, c.farL.y);
    ctx.closePath();
    ctx.fill();

    // 透视棋盘格
    var x0 = -WORLD.halfWidth;
    var stepX = 0.55;
    var stepZ = 0.6;
    var xi = 0;
    for (var x = x0; x < WORLD.halfWidth - 0.001; x += stepX, xi++) {
      var zi = 0;
      for (var z = 0; z < WORLD.depth - 0.001; z += stepZ, zi++) {
        if ((xi + zi) % 2 !== 0) continue;
        var p1 = cam.project(x, 0, z + stepZ);
        var p2 = cam.project(Math.min(WORLD.halfWidth, x + stepX), 0, z + stepZ);
        var p3 = cam.project(Math.min(WORLD.halfWidth, x + stepX), 0, z);
        var p4 = cam.project(x, 0, z);
        ctx.fillStyle = 'rgba(255,232,200,0.045)';
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.lineTo(p3.x, p3.y);
        ctx.lineTo(p4.x, p4.y);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 网格线
    ctx.strokeStyle = 'rgba(255,220,210,0.09)';
    ctx.lineWidth = 1;
    for (var gx = -WORLD.halfWidth; gx <= WORLD.halfWidth + 0.01; gx += 0.55) {
      var a = cam.project(gx, 0, 0);
      var b = cam.project(gx, 0, WORLD.depth);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    for (var gz = 0; gz <= WORLD.depth + 0.01; gz += 0.6) {
      var l = cam.project(-WORLD.halfWidth, 0, gz);
      var r = cam.project(WORLD.halfWidth, 0, gz);
      ctx.beginPath();
      ctx.moveTo(l.x, l.y);
      ctx.lineTo(r.x, r.y);
      ctx.stroke();
    }

    // 区域限定关：高亮可计分区域，区域外击杀不计进度
    if (game && game.mode === 'level' && game.zone) this.drawZone(game.zone);

    // 中央暖光
    var center = cam.project(0, 0, 2.3);
    var spot = ctx.createRadialGradient(center.x, center.y, 4, center.x, center.y, this.layout.width * 0.46);
    spot.addColorStop(0, 'rgba(255,210,150,0.22)');
    spot.addColorStop(0.55, 'rgba(255,150,120,0.07)');
    spot.addColorStop(1, 'rgba(255,120,120,0)');
    ctx.fillStyle = spot;
    ctx.beginPath();
    ctx.ellipse(center.x, center.y, this.layout.width * 0.46, (c.nearR.y - c.farR.y) * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();

    // 边缘高光
    ctx.strokeStyle = 'rgba(255,190,150,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(c.nearL.x, c.nearL.y);
    ctx.lineTo(c.nearR.x, c.nearR.y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,160,200,0.24)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(c.nearL.x, c.nearL.y);
    ctx.lineTo(c.farL.x, c.farL.y);
    ctx.lineTo(c.farR.x, c.farR.y);
    ctx.lineTo(c.nearR.x, c.nearR.y);
    ctx.stroke();

    // 前缘亮线
    ctx.strokeStyle = 'rgba(255,235,210,0.7)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(c.nearL.x + 4, c.nearL.y + 1);
    ctx.lineTo(c.nearR.x - 4, c.nearR.y + 1);
    ctx.stroke();
  };

  World.prototype.drawZone = function (zone) {
    var ctx = this.ctx;
    var cam = this.camera;
    var x0 = Math.max(-WORLD.halfWidth, zone.xMin);
    var x1 = Math.min(WORLD.halfWidth, zone.xMax);
    var z0 = Math.max(0.05, zone.zMin);
    var z1 = Math.min(WORLD.depth, zone.zMax);
    var a = cam.project(x0, 0, z1);
    var b = cam.project(x1, 0, z1);
    var c = cam.project(x1, 0, z0);
    var d = cam.project(x0, 0, z0);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.lineTo(d.x, d.y);
    ctx.closePath();
    var pulse = 0.16 + 0.06 * Math.sin(this.time * 3.2);
    ctx.fillStyle = 'rgba(255,207,92,' + pulse + ')';
    ctx.fill();
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = 'rgba(255,220,130,0.85)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.setLineDash([]);
    var mid = cam.project((x0 + x1) / 2, 0, (z0 + z1) / 2);
    ctx.font = '800 9px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,238,190,0.9)';
    ctx.fillText('计分区 · ' + (zone.name || ''), mid.x, mid.y - 4);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.restore();
  };

  World.prototype.drawGuard = function (game) {
    var ctx = this.ctx;
    var cam = this.camera;
    var p = cam.project(0, 0, 0.5);
    var s = p.s;
    var h = 1.05 * s;
    var w = 0.5 * s;

    ctx.save();
    var glow = ctx.createRadialGradient(p.x, p.y - h * 0.5, 2, p.x, p.y - h * 0.5, w * 2.2);
    glow.addColorStop(0, 'rgba(127,255,224,0.22)');
    glow.addColorStop(1, 'rgba(127,255,224,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(p.x - w * 2.2, p.y - h * 1.4, w * 4.4, h * 1.8);

    ctx.fillStyle = '#2c3b45';
    roundRect(ctx, p.x - w / 2, p.y - h, w, h, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(143,255,216,0.7)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = 'rgba(143,255,216,0.22)';
    roundRect(ctx, p.x - w / 2 + 3, p.y - h + 3, w - 6, h - 6, 4);
    ctx.fill();
    ctx.fillStyle = '#8fffd8';
    ctx.font = '800 ' + Math.max(9, Math.round(w * 0.5)) + 'px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('牌', p.x, p.y - h * 0.52);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    var max = Math.max(1, game.guardMaxHp || 1);
    var hp = Math.max(0, game.guardHp || 0);
    var bw = Math.max(42, w * 1.9);
    var bx = p.x - bw / 2;
    var by = p.y - h - 14;
    ctx.fillStyle = 'rgba(12,20,26,0.85)';
    roundRect(ctx, bx - 2, by - 2, bw + 4, 8, 4);
    ctx.fill();
    ctx.fillStyle = hp > max * 0.4 ? '#8fffd8' : '#ff8fa8';
    roundRect(ctx, bx, by, Math.max(2, bw * (hp / max)), 4, 2);
    ctx.fill();
    ctx.font = '700 8px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#dffcf2';
    ctx.fillText('牌坊 ' + hp + '/' + max, p.x, by - 8);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.restore();
  };

  World.prototype.drawGates = function (game) {
    var ctx = this.ctx;
    var cam = this.camera;
    for (var i = 0; i < WORLD.laneX.length; i++) {
      var x = WORLD.laneX[i];
      var base = cam.project(x, 0, WORLD.depth - 0.05);
      var s = base.s;
      var w = 0.66 * s;
      var h = 1.25 * s;
      var topY = base.y - h;
      var glow = ctx.createRadialGradient(base.x, topY + h * 0.45, 2, base.x, topY + h * 0.45, w * 1.6);
      glow.addColorStop(0, 'rgba(255,170,220,0.24)');
      glow.addColorStop(1, 'rgba(255,120,180,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(base.x - w * 1.6, topY - 10, w * 3.2, h + 24);

      ctx.fillStyle = '#241a38';
      roundRect(ctx, base.x - w / 2, topY + w * 0.3, w, h - w * 0.3, 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(120,80,180,0.32)';
      roundRect(ctx, base.x - w / 2 + 2, topY + w * 0.3 + 2, w - 4, h - w * 0.3 - 4, 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(base.x, topY + w * 0.34, w / 2, Math.PI, 0);
      ctx.fillStyle = '#32204a';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,170,220,0.5)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = 'rgba(255,210,240,0.55)';
      ctx.beginPath();
      ctx.arc(base.x, topY + w * 0.34, Math.max(1.5, w * 0.09), 0, Math.PI * 2);
      ctx.fill();
    }
  };

  /* ------------------------------------------------------------------ *
   * 小人
   * ------------------------------------------------------------------ */

  World.prototype.drawVillagerShadow = function (v) {
    var ctx = this.ctx;
    var cam = this.camera;
    var p = cam.project(v.x, 0, v.z);
    var pop = Math.min(1, v.popT / CONFIG.villager.spawnPopTime);
    var k = p.s * (0.2 + 0.8 * pop);
    ctx.fillStyle = 'rgba(20,8,24,0.34)';
    ctx.beginPath();
    ctx.ellipse(p.x + k * 0.05, p.y + 1, k * 0.24, k * 0.075, 0, 0, Math.PI * 2);
    ctx.fill();
  };

  World.prototype.drawVillager = function (v, game) {
    var ctx = this.ctx;
    var cam = this.camera;
    var p = cam.project(v.x, 0, v.z);
    var popT = Math.min(1, v.popT / CONFIG.villager.spawnPopTime);
    var pop = popT < 1 ? easeOutBack(popT) : 1;
    var scale = v.scale || 1;
    var s = p.s * pop * scale;
    if (s <= 0.01) return;
    var type = TYPE_COLORS[v.type] || TYPE_COLORS.normal;
    var bob = Math.abs(Math.sin(v.walkPhase)) * 0.018;
    var swing = Math.sin(v.walkPhase) * 0.06;

    if (v.isBoss) {
      var aura = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, p.s * 0.9);
      aura.addColorStop(0, 'rgba(255,90,120,0.32)');
      aura.addColorStop(0.6, 'rgba(255,80,110,0.12)');
      aura.addColorStop(1, 'rgba(255,60,90,0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 1, p.s * 0.85, p.s * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
      if (v.shield > 0) {
        var sr = p.s * (0.46 + 0.02 * Math.sin(this.time * 6));
        ctx.strokeStyle = 'rgba(191,227,255,0.85)';
        ctx.lineWidth = Math.max(1.2, p.s * 0.012);
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.ellipse(p.x, p.y - p.s * 0.34, sr, sr * 1.08, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(191,227,255,0.16)';
        ctx.fill();
      }
      this.drawBossBar(v, p, s);
    }

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(s, s);

    // 腿
    ctx.strokeStyle = type.dark;
    ctx.lineCap = 'round';
    ctx.lineWidth = 0.055;
    ctx.beginPath();
    ctx.moveTo(-0.055, -0.14);
    ctx.lineTo(-0.07 + swing, -0.005);
    ctx.moveTo(0.055, -0.14);
    ctx.lineTo(0.07 - swing, -0.005);
    ctx.stroke();

    // 身体
    var bodyGrad = ctx.createLinearGradient(0, -0.46, 0, -0.1);
    bodyGrad.addColorStop(0, type.body);
    bodyGrad.addColorStop(1, type.dark);
    ctx.fillStyle = bodyGrad;
    var bw = v.isBoss ? 0.52 : (v.type === 'tank' ? 0.36 : 0.28);
    roundRect(ctx, -bw / 2, -0.44 - bob, bw, 0.31, 0.09);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,16,40,0.45)';
    ctx.lineWidth = 0.015;
    ctx.stroke();

    // 手臂
    ctx.strokeStyle = type.skin;
    ctx.lineWidth = 0.042;
    ctx.beginPath();
    ctx.moveTo(-bw / 2 + 0.02, -0.36 - bob);
    ctx.lineTo(-bw / 2 - 0.07, -0.22 - bob + swing * 0.6);
    ctx.moveTo(bw / 2 - 0.02, -0.36 - bob);
    ctx.lineTo(bw / 2 + 0.07, -0.22 - bob - swing * 0.6);
    ctx.stroke();

    // 头
    var headY = -0.54 - bob;
    var headR = v.isBoss ? 0.135 : 0.105;
    var headGrad = ctx.createRadialGradient(-0.03, headY - 0.03, 0.01, 0, headY, headR);
    headGrad.addColorStop(0, '#fff1de');
    headGrad.addColorStop(0.55, type.skin);
    headGrad.addColorStop(1, '#d89572');
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.arc(0, headY, headR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,16,40,0.28)';
    ctx.lineWidth = 0.012;
    ctx.stroke();

    // 头发
    ctx.fillStyle = v.type === 'rich' ? '#5a3a12' : '#2b2436';
    ctx.beginPath();
    ctx.arc(0, headY - 0.012, headR * 0.98, Math.PI * 1.06, Math.PI * 1.94);
    ctx.fill();

    // 眼睛
    ctx.fillStyle = '#2a2035';
    ctx.beginPath();
    ctx.arc(-0.034, headY + 0.005, 0.014, 0, Math.PI * 2);
    ctx.arc(0.034, headY + 0.005, 0.014, 0, Math.PI * 2);
    ctx.fill();

    // 类型装饰
    if (v.type === 'rich') {
      ctx.fillStyle = '#ffe37a';
      ctx.beginPath();
      ctx.moveTo(-0.075, headY - 0.09);
      ctx.lineTo(-0.045, headY - 0.155);
      ctx.lineTo(-0.015, headY - 0.095);
      ctx.lineTo(0.015, headY - 0.16);
      ctx.lineTo(0.045, headY - 0.09);
      ctx.lineTo(0.075, headY - 0.15);
      ctx.lineTo(0.08, headY - 0.06);
      ctx.lineTo(-0.08, headY - 0.06);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,210,0.9)';
      ctx.beginPath();
      ctx.arc(-0.13, headY + 0.04, 0.012, 0, Math.PI * 2);
      ctx.arc(0.14, headY - 0.06, 0.008, 0, Math.PI * 2);
      ctx.fill();
    } else if (v.type === 'tank') {
      ctx.fillStyle = 'rgba(70,50,110,0.85)';
      roundRect(ctx, -bw / 2 - 0.01, -0.32 - bob, bw + 0.02, 0.1, 0.03);
      ctx.fill();
      ctx.strokeStyle = 'rgba(240,220,255,0.5)';
      ctx.lineWidth = 0.01;
      ctx.stroke();
    } else if (v.type === 'runner') {
      ctx.fillStyle = '#ff5e78';
      roundRect(ctx, -headR, headY - 0.055, headR * 2, 0.035, 0.016);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,220,180,0.5)';
      ctx.lineWidth = 0.012;
      ctx.beginPath();
      ctx.moveTo(-0.18, -0.28 - bob);
      ctx.lineTo(-0.26, -0.3 - bob);
      ctx.moveTo(-0.17, -0.2 - bob);
      ctx.lineTo(-0.24, -0.2 - bob);
      ctx.stroke();
    } else if (v.isBoss) {
      // 金色王冠
      ctx.fillStyle = '#ffd45e';
      ctx.beginPath();
      ctx.moveTo(-0.115, headY - 0.085);
      ctx.lineTo(-0.075, headY - 0.2);
      ctx.lineTo(-0.035, headY - 0.11);
      ctx.lineTo(0, headY - 0.22);
      ctx.lineTo(0.035, headY - 0.11);
      ctx.lineTo(0.075, headY - 0.2);
      ctx.lineTo(0.115, headY - 0.085);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,70,0,0.55)';
      ctx.lineWidth = 0.012;
      ctx.stroke();
      // 怒眉
      ctx.strokeStyle = 'rgba(40,10,20,0.9)';
      ctx.lineWidth = 0.018;
      ctx.beginPath();
      ctx.moveTo(-0.06, headY - 0.025);
      ctx.lineTo(-0.02, headY + 0.005);
      ctx.moveTo(0.06, headY - 0.025);
      ctx.lineTo(0.02, headY + 0.005);
      ctx.stroke();
    }
    if (v.hitT > 0) {
      ctx.globalAlpha = Math.min(0.8, v.hitT / CONFIG.villager.hitFlashTime);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, headY, headR * 1.05, 0, Math.PI * 2);
      ctx.fill();
      roundRect(ctx, -bw / 2, -0.44 - bob, bw, 0.31, 0.09);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // 血条（壮汉 / Boss）
    if (v.maxHp > 1) {
      var w = v.isBoss ? 0.46 : 0.24;
      var barH = v.isBoss ? 0.045 : 0.032;
      ctx.fillStyle = 'rgba(20,10,30,0.65)';
      roundRect(ctx, -w / 2, headY - 0.22, w, barH, barH / 2);
      ctx.fill();
      ctx.fillStyle = v.isBoss ? '#ff6b8b' : '#ff8fa8';
      roundRect(ctx, -w / 2, headY - 0.22, w * Math.max(0, v.hp / v.maxHp), barH, barH / 2);
      ctx.fill();
    }

    ctx.restore();
  };

  World.prototype.drawBossBar = function (v, p, s) {
    var ctx = this.ctx;
    var w = Math.max(112, Math.min(180, p.s * 1.4));
    var h = 11;
    var x = p.x - w / 2;
    var y = p.y - Math.max(74, s * 1.35) - h;
    ctx.fillStyle = 'rgba(14,10,24,0.82)';
    roundRect(ctx, x - 3, y - 3, w + 6, h + 6, 6);
    ctx.fill();
    var g = ctx.createLinearGradient(x, y, x + w, y);
    if (v.shield > 0) {
      g.addColorStop(0, '#7fc8ff');
      g.addColorStop(1, '#bfe3ff');
    } else {
      g.addColorStop(0, '#ff5e78');
      g.addColorStop(0.6, '#ff9f6a');
      g.addColorStop(1, '#ffd45e');
    }
    ctx.fillStyle = g;
    var ratio = v.shield > 0
      ? (v.maxShield > 0 ? v.shield / v.maxShield : 0)
      : Math.max(0, v.hp / v.maxHp);
    roundRect(ctx, x, y, Math.max(2, w * ratio), h, 4);
    ctx.fill();
    ctx.font = '800 8px ' + FONT;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe3ea';
    ctx.fillText('BOSS', x, y - 8);
    ctx.textAlign = 'right';
    ctx.fillText(v.shield > 0
      ? '盾 ' + Math.ceil(v.shield) + ' / ' + (v.maxShield || 0)
      : Math.ceil(v.hp) + ' / ' + v.maxHp, x + w, y - 8);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  };

  /* ------------------------------------------------------------------ *
   * 巴巴掌
   * ------------------------------------------------------------------ */

  World.prototype.palmY = function (palm) {
    if (!palm.active) return PALM.hoverY + Math.sin(palm.bob) * 0.06;
    var u = Math.min(1, palm.t / palm.anim);
    var fall = PALM.fallPortion;
    if (u < fall) {
      var k = u / fall;
      return PALM.startY * (1 - Math.pow(k, 2.15));
    }
    var r = (u - fall) / (1 - fall);
    return PALM.hoverY * Math.pow(Math.max(0, r), 0.62);
  };

  World.prototype.drawPalmShadow = function (palm, x, z, y, s) {
    var ctx = this.ctx;
    var cam = this.camera;
    var ground = cam.project(x, 0, z);
    var lift = Math.max(0, y);
    var radius = (0.42 + lift * 0.1) * ground.s;
    var alpha = Math.max(0.05, 0.32 - lift * 0.075);
    var g = ctx.createRadialGradient(ground.x, ground.y, 1, ground.x, ground.y, radius);
    g.addColorStop(0, 'rgba(25,5,25,' + alpha + ')');
    g.addColorStop(0.65, 'rgba(25,5,25,' + alpha * 0.55 + ')');
    g.addColorStop(1, 'rgba(25,5,25,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(ground.x, ground.y, radius, radius * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
  };

  World.prototype.drawPalm = function (palm, game, dt) {
    var ctx = this.ctx;
    var cam = this.camera;
    var skin = game.skinDef();
    var targetLaneX = WORLD.laneX[palm.lane] + palm.offset;
    var key = String(palm.id);
    var vis = this.palmVisual[key];
    if (!vis) {
      vis = { x: targetLaneX };
      this.palmVisual[key] = vis;
    }
    if (palm.active) {
      vis.x += (palm.targetX - vis.x) * Math.min(1, dt * 22);
    } else {
      vis.x += (targetLaneX - vis.x) * Math.min(1, dt * 5);
    }
    var y = this.palmY(palm);
    var z = palm.active ? palm.targetZ : (palm.homeZ || 2.65);
    var pos = cam.project(vis.x, y, z);
    var s = pos.s;
    var u = palm.active ? Math.min(1, palm.t / palm.anim) : 0;
    var fall = PALM.fallPortion;

    this.drawPalmShadow(palm, vis.x, z, y, s);

    // 下落时的残影
    if (palm.active && u < fall && u > 0.18) {
      for (var g = 1; g <= 2; g++) {
        var gy = y + g * 0.28;
        var gp = cam.project(vis.x, gy, z);
        ctx.save();
        ctx.globalAlpha = 0.1 * (1 - g * 0.28);
        ctx.translate(gp.x, gp.y);
        ctx.scale(gp.s, gp.s);
        this.drawHandShape(ctx, skin);
        ctx.restore();
      }
    }

    var squash = 1;
    var stretch = 1;
    if (palm.active) {
      if (u < fall) {
        var k = u / fall;
        stretch = 1 + 0.12 * k;
        squash = 1 - 0.06 * k;
      } else {
        var r = (u - fall) / (1 - fall);
        var impact = Math.max(0, 1 - r * 5);
        squash = 1 + 0.42 * impact;
        stretch = 1 - 0.38 * impact;
      }
    }

    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.scale(s * squash, s * stretch);
    var rot = palm.active ? Math.sin(u * Math.PI * 2) * 0.04 : Math.sin(palm.bob) * 0.02;
    ctx.rotate(rot);
    this.drawHandShape(ctx, skin);
    ctx.restore();

    if (palm.active && u >= fall && u < fall + 0.16) {
      var gpos = cam.project(vis.x, 0, z);
      var k2 = (u - fall) / 0.16;
      ctx.strokeStyle = 'rgba(255,240,210,' + (0.7 * (1 - k2)) + ')';
      ctx.lineWidth = 2.6 * (1 - k2) + 0.6;
      ctx.beginPath();
      ctx.ellipse(gpos.x, gpos.y, (0.55 + k2 * 0.85) * gpos.s, (0.18 + k2 * 0.3) * gpos.s, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  };

  World.prototype.drawHandShape = function (ctx, skin) {
    // 以手腕底部为原点，向上绘制；1 单位约等于 1 个世界单位
    var w = 0.44;
    var palmTop = -0.98;
    var palmBottom = -0.18;

    // 前臂
    var sleeve = ctx.createLinearGradient(-w / 2, -1.75, w / 2, -0.8);
    sleeve.addColorStop(0, skin.sleeveDark);
    sleeve.addColorStop(0.55, skin.sleeve);
    sleeve.addColorStop(1, skin.sleeveDark);
    ctx.fillStyle = sleeve;
    roundRect(ctx, -w / 2, -1.9, w, 1.16, 0.14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,8,30,0.55)';
    ctx.lineWidth = 0.03;
    ctx.stroke();

    // 袖口
    ctx.fillStyle = skin.palmDark;
    roundRect(ctx, -w / 2 - 0.05, -0.98, w + 0.1, 0.17, 0.08);
    ctx.fill();

    // 手指（先画，掌心压在上面）
    var fingers = [
      { x: -0.33, len: 0.5, ang: -0.22, wid: 0.16 },
      { x: -0.11, len: 0.6, ang: -0.07, wid: 0.17 },
      { x: 0.11, len: 0.58, ang: 0.06, wid: 0.17 },
      { x: 0.32, len: 0.48, ang: 0.2, wid: 0.15 }
    ];
    var i;
    for (i = 0; i < fingers.length; i++) {
      var f = fingers[i];
      ctx.save();
      ctx.translate(f.x, palmTop + 0.06);
      ctx.rotate(f.ang);
      var fg = ctx.createLinearGradient(0, 0, 0, -f.len);
      fg.addColorStop(0, skin.palmDark);
      fg.addColorStop(0.45, skin.palm);
      fg.addColorStop(1, skin.palmLight);
      ctx.fillStyle = fg;
      roundRect(ctx, -f.wid / 2, -f.len, f.wid, f.len + 0.1, f.wid / 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(60,12,30,0.35)';
      ctx.lineWidth = 0.022;
      ctx.stroke();
      // 指甲
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.ellipse(0, -f.len + 0.06, f.wid * 0.26, f.wid * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 拇指
    ctx.save();
    ctx.translate(-w / 2 + 0.02, palmTop + 0.34);
    ctx.rotate(-0.72);
    var tg = ctx.createLinearGradient(0, 0, 0, -0.34);
    tg.addColorStop(0, skin.palmDark);
    tg.addColorStop(0.6, skin.palm);
    tg.addColorStop(1, skin.palmLight);
    ctx.fillStyle = tg;
    roundRect(ctx, -0.09, -0.34, 0.18, 0.48, 0.09);
    ctx.fill();
    ctx.strokeStyle = 'rgba(60,12,30,0.35)';
    ctx.lineWidth = 0.022;
    ctx.stroke();
    ctx.restore();

    // 掌心
    var pg = ctx.createRadialGradient(-0.16, palmTop + 0.24, 0.04, 0, palmTop + 0.4, 0.55);
    pg.addColorStop(0, skin.palmLight);
    pg.addColorStop(0.5, skin.palm);
    pg.addColorStop(1, skin.palmDark);
    ctx.fillStyle = pg;
    roundRect(ctx, -0.45, palmTop, 0.9, palmBottom - palmTop + 0.02, 0.24);
    ctx.fill();
    ctx.strokeStyle = 'rgba(60,12,30,0.45)';
    ctx.lineWidth = 0.03;
    ctx.stroke();

    // 掌心高光
    ctx.fillStyle = 'rgba(255,255,255,0.24)';
    ctx.beginPath();
    ctx.ellipse(-0.15, palmTop + 0.25, 0.17, 0.1, -0.5, 0, Math.PI * 2);
    ctx.fill();

    // 掌纹
    ctx.strokeStyle = 'rgba(120,30,55,0.28)';
    ctx.lineWidth = 0.016;
    ctx.beginPath();
    ctx.moveTo(-0.2, palmTop + 0.4);
    ctx.quadraticCurveTo(0.05, palmTop + 0.5, 0.24, palmTop + 0.36);
    ctx.moveTo(-0.12, palmTop + 0.54);
    ctx.quadraticCurveTo(0.08, palmTop + 0.62, 0.2, palmTop + 0.52);
    ctx.stroke();

    // 光晕
    ctx.strokeStyle = rgba(skin.glow, 0.32);
    ctx.lineWidth = 0.05;
    ctx.beginPath();
    ctx.ellipse(0, palmTop + 0.4, 0.52, 0.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  };

  /* ------------------------------------------------------------------ *
   * 地面特效
   * ------------------------------------------------------------------ */

  World.prototype.drawGroundEffects = function () {
    var ctx = this.ctx;
    var cam = this.camera;
    var i;
    for (i = 0; i < this.splats.length; i++) {
      var sp = this.splats[i];
      var p = cam.project(sp.x, 0, sp.z);
      var k = (1 - sp.t / sp.life);
      var s = p.s * sp.size;
      ctx.fillStyle = rgba(sp.dark, 0.28 * k);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 1, 0.36 * s, 0.115 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rgba(sp.color, 0.32 * k);
      ctx.beginPath();
      ctx.ellipse(p.x - 0.04 * s, p.y - 0.01, 0.22 * s, 0.06 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      for (var j = 0; j < 3; j++) {
        var ang = j * 2.2 + sp.x;
        ctx.fillStyle = rgba(sp.dark, 0.2 * k);
        ctx.beginPath();
        ctx.ellipse(p.x + Math.cos(ang) * 0.26 * s, p.y + Math.sin(ang) * 0.07 * s, 0.07 * s, 0.025 * s, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (i = 0; i < this.shockwaves.length; i++) {
      var sw = this.shockwaves[i];
      var sp2 = cam.project(sw.x, 0, sw.z);
      var t = sw.t / sw.life;
      var alpha = (1 - t) * 0.75;
      var radius = (0.35 + t * 1.25 * sw.power) * sp2.s;
      ctx.strokeStyle = rgba(sw.color, alpha);
      ctx.lineWidth = Math.max(1, (1 - t) * 4 * (sp2.s / 70));
      ctx.beginPath();
      ctx.ellipse(sp2.x, sp2.y, radius, radius * 0.33, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,' + (alpha * 0.45) + ')';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(sp2.x, sp2.y, radius * 0.72, radius * 0.24, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  };

  World.prototype.drawEffects = function () {
    var ctx = this.ctx;
    var i;
    for (i = 0; i < this.particles.length; i++) {
      var pt = this.particles[i];
      var a = Math.max(0, Math.min(1, pt.life / pt.max));
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (i = 0; i < this.coins.length; i++) {
      var c = this.coins[i];
      if (c.delay > 0) continue;
      var t = Math.min(1, c.t);
      var mx = (c.sx + c.tx) / 2;
      var my = Math.min(c.sy, c.ty) - c.arc;
      var x = (1 - t) * (1 - t) * c.sx + 2 * (1 - t) * t * mx + t * t * c.tx;
      var y = (1 - t) * (1 - t) * c.sy + 2 * (1 - t) * t * my + t * t * c.ty;
      var r = c.size * (1 - t * 0.45);
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, 0.72 + 0.28 * Math.abs(Math.cos(t * 12)));
      ctx.fillStyle = c.crit ? '#ffe066' : '#ffcf5c';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(150,85,10,0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.arc(-r * 0.3, -r * 0.3, r * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (i = 0; i < this.floaters.length; i++) {
      var f = this.floaters[i];
      var alpha2 = f.t < 0.1 ? f.t / 0.1 : Math.max(0, 1 - (f.t - 0.1) / (f.life - 0.1));
      ctx.globalAlpha = alpha2;
      ctx.font = '700 ' + f.size + 'px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(30,10,25,0.75)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  };

  /* ------------------------------------------------------------------ *
   * 手动补掌 / 落点指示
   * ------------------------------------------------------------------ */

  World.prototype.drawManualHands = function (game) {
    var ctx = this.ctx;
    var cam = this.camera;
    var skin = game.skinDef();
    for (var i = 0; i < this.manuals.length; i++) {
      var m = this.manuals[i];
      var u = Math.min(1, m.t / m.life);
      var fallPhase = 0.42;
      var y;
      if (u < fallPhase) {
        var k = u / fallPhase;
        y = 2.5 * (1 - Math.pow(k, 2.2));
      } else {
        y = 0.1 + (u - fallPhase) * 0.5;
      }
      var pos = cam.project(m.x, Math.max(0.02, y), m.z);
      var scale = (m.power === 2 ? 1.28 : 0.94) * (1 - u * 0.06);
      var alpha = 0.62 * (1 - u * 0.72);

      // 残影：两层逐渐变淡的手掌
      for (var g = 2; g >= 1; g--) {
        var gp = cam.project(m.x, Math.max(0.02, y + g * 0.3), m.z);
        ctx.save();
        ctx.globalAlpha = alpha * (0.3 - g * 0.08);
        ctx.translate(gp.x, gp.y);
        ctx.scale(gp.s * scale, gp.s * scale * 0.94);
        this.drawHandShape(ctx, skin);
        ctx.restore();
      }

      var squash = u < fallPhase ? 1 + 0.08 * (u / fallPhase) :
        1 + 0.32 * Math.max(0, 1 - (u - fallPhase) * 5);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(pos.x, pos.y);
      ctx.scale(pos.s * scale * squash, pos.s * scale * (2 - squash) * 0.9);
      this.drawHandShape(ctx, skin);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  };

  World.prototype.drawAim = function (state) {
    var aim = this.aim;
    if (!aim) return;
    var ctx = this.ctx;
    var cam = this.camera;
    var p = cam.project(aim.x, 0, aim.z);
    var s = p.s;
    var charged = !!aim.charged;
    var ratio = Math.max(0, Math.min(1, (aim.held || 0) / CONFIG.manual.holdTime));

    ctx.save();
    // 外圈：虚线落点
    ctx.strokeStyle = charged ? 'rgba(255,214,110,0.92)' : 'rgba(160,235,255,0.78)';
    ctx.lineWidth = charged ? 2.4 : 1.7;
    if (ctx.setLineDash) ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 0.62 * s, 0.21 * s, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (ctx.setLineDash) ctx.setLineDash([]);

    // 内圈：范围填充
    ctx.fillStyle = charged ? 'rgba(255,196,90,0.18)' : 'rgba(120,220,255,0.12)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 0.46 * s, 0.155 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // 蓄力进度环
    if (ratio > 0) {
      ctx.strokeStyle = charged ? '#ffd45e' : 'rgba(140,230,255,0.9)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 0.62 * s, 0.21 * s, 0,
        -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.stroke();
    }

    // 十字准星
    ctx.strokeStyle = charged ? 'rgba(255,230,160,0.85)' : 'rgba(180,240,255,0.6)';
    ctx.lineWidth = 1.2;
    var tick = 0.1 * s;
    ctx.beginPath();
    ctx.moveTo(p.x - tick, p.y);
    ctx.lineTo(p.x + tick, p.y);
    ctx.moveTo(p.x, p.y - tick * 0.34);
    ctx.lineTo(p.x, p.y + tick * 0.34);
    ctx.stroke();

    if (charged) {
      ctx.font = '800 9px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffe9a8';
      ctx.fillText('重掌', p.x, p.y - 0.34 * s);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
    }
    ctx.restore();
  };

  /* ------------------------------------------------------------------ *
   * 主绘制
   * ------------------------------------------------------------------ */

  World.prototype.render = function (game, dt, state) {
    var ctx = this.ctx;
    var layout = this.layout;
    var cam = this.camera;
    this.aim = state && state.aim ? state.aim : null;

    ctx.fillStyle = '#080b18';
    ctx.fillRect(0, 0, layout.width, layout.height);

    var shakeX = 0;
    var shakeY = 0;
    if (this.shake > 0.05) {
      shakeX = Math.sin(this.time * 87) * this.shake;
      shakeY = Math.cos(this.time * 73) * this.shake * 0.6;
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, layout.arena.y - 24, layout.width, layout.arena.h + 30);
    ctx.clip();

    this.drawSky(game);

    ctx.save();
    ctx.translate(shakeX, shakeY);
    this.drawGround(game);
    this.drawGates(game);
    if (game.mode === 'level' && game.level && game.level.goal.type === 'protect') {
      this.drawGuard(game);
    }
    this.drawGroundEffects();
    this.drawAim(state);

    var i;
    var sorted = game.villagers.slice().sort(function (a, b) { return b.z - a.z; });
    for (i = 0; i < sorted.length; i++) this.drawVillagerShadow(sorted[i]);
    for (i = 0; i < sorted.length; i++) this.drawVillager(sorted[i], game);

    var palms = game.palms.slice().sort(function (a, b) {
      return (b.active ? b.targetZ : (b.homeZ || 2.65)) - (a.active ? a.targetZ : (a.homeZ || 2.65));
    });
    for (i = 0; i < palms.length; i++) this.drawPalm(palms[i], game, dt);
    this.drawManualHands(game);
    ctx.restore();

    // 全屏闪白 / 闪红（暴击、Boss、失败）
    for (i = 0; i < this.flashes.length; i++) {
      var fl = this.flashes[i];
      var fa = (1 - fl.t / fl.life) * (fl.alpha || 0.2);
      ctx.fillStyle = rgba(fl.color, fa);
      ctx.fillRect(0, layout.arena.y - 20, layout.width, layout.arena.h + 26);
    }

    // 暗角
    var vig = ctx.createRadialGradient(layout.width / 2, layout.arena.y + layout.arena.h * 0.55, layout.width * 0.25, layout.width / 2, layout.arena.y + layout.arena.h * 0.55, layout.width * 0.82);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(5,4,18,0.5)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, layout.arena.y, layout.width, layout.arena.h);
    ctx.restore();

    // 金币与飘字不裁切，允许飞向顶部金币栏
    ctx.save();
    ctx.translate(shakeX, shakeY);
    this.drawEffects();
    ctx.restore();
  };

  return World;
}));

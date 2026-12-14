/**
 * 程序化水墨渲染：所有角色、背景、UI 全部由 Canvas 路径绘制。
 * 不使用任何外部图片素材；同一套代码运行在浏览器与抖音小游戏。
 */
(function (root, factory) {
  'use strict';
  var mod = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  root.CBH = root.CBH || {};
  root.CBH.Renderer = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  var hasNode = typeof module === 'object' && module.exports && typeof require === 'function';
  var Config = hasNode ? require('./config.js') : root.CBH.Config;
  var Layout = hasNode ? require('./layout.js') : root.CBH.Layout;

  var TAU = Math.PI * 2;
  var FONT = '"Noto Serif CJK SC", "Noto Serif SC", "Songti SC", "STSong", serif';
  var SANS = '"Noto Sans CJK SC", "PingFang SC", sans-serif';

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function roundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function fillRound(ctx, x, y, w, h, r, fill) {
    roundRect(ctx, x, y, w, h, r);
    ctx.fillStyle = fill;
    ctx.fill();
  }

  // 粗略的“毛笔边缘”矩形：四边轻微抖动
  function brushRect(ctx, x, y, w, h, fill, seed) {
    var s = seed || 1;
    ctx.beginPath();
    ctx.moveTo(x + Math.sin(s) * 2, y + Math.cos(s * 1.7) * 2);
    for (var i = 1; i <= 8; i++) {
      var px = x + (w * i) / 8;
      ctx.lineTo(px, y + Math.sin(s + i * 1.3) * 2.2);
    }
    for (var j = 1; j <= 5; j++) {
      var py = y + (h * j) / 5;
      ctx.lineTo(x + w + Math.cos(s + j * 1.1) * 2.4, py);
    }
    for (var k = 7; k >= 0; k--) {
      ctx.lineTo(x + (w * k) / 8, y + h + Math.sin(s + k * 0.9) * 2);
    }
    for (var m = 4; m >= 0; m--) {
      ctx.lineTo(x + Math.cos(s + m * 1.4) * 2, y + (h * m) / 5);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function Renderer(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.viewW = 720;
    this.viewH = 1280;
    this.dpr = 1;
    this.scale = 1;
    this.offsetX = 0;
    this.offsetY = 0;
    this.time = 0;
    this.mountainTop = this.makeRidge(160, 0.9, 1.2);
    this.mountainMid = this.makeRidge(215, 1.5, 2.4);
    this.speckles = this.makeSpeckles(150, 11);
    this.fibers = this.makeFibers(46, 7);
    this.grass = this.makeGrass(38, 19);
    this.clouds = [
      { x: 90, y: 300, w: 190, s: 0.9, v: 6 },
      { x: 470, y: 220, w: 150, s: 1.1, v: 4 },
      { x: 250, y: 520, w: 130, s: 0.7, v: 8 }
    ];
  }

  Renderer.prototype.makeRidge = function (baseY, amp, freq) {
    var pts = [];
    for (var i = 0; i <= 24; i++) {
      var x = (720 * i) / 24;
      var y = baseY +
        Math.sin(i * 0.7 * freq) * 18 * amp +
        Math.sin(i * 0.23 * freq + 1.7) * 30 * amp +
        Math.cos(i * 0.41) * 10;
      pts.push({ x: x, y: y });
    }
    return pts;
  };

  Renderer.prototype.makeSpeckles = function (count, seed) {
    var out = [];
    for (var i = 0; i < count; i++) {
      var n = Math.sin(i * 12.9898 + seed) * 43758.5453;
      var n2 = Math.sin(i * 78.233 + seed * 3) * 12345.6789;
      var fx = n - Math.floor(n);
      var fy = n2 - Math.floor(n2);
      out.push({
        x: 30 + fx * 660,
        y: 120 + fy * 1050,
        r: 0.6 + ((i * 7) % 10) / 8,
        a: 0.04 + ((i * 13) % 7) / 100
      });
    }
    return out;
  };

  Renderer.prototype.makeFibers = function (count, seed) {
    var out = [];
    for (var i = 0; i < count; i++) {
      var n = Math.sin(i * 91.7 + seed) * 23421.631;
      var f = n - Math.floor(n);
      var y = 40 + f * 1200;
      out.push({ x: 20 + ((i * 37) % 680), y: y, len: 40 + ((i * 23) % 160), a: 0.03 + ((i * 11) % 5) / 120 });
    }
    return out;
  };

  Renderer.prototype.makeGrass = function (count, seed) {
    var out = [];
    for (var i = 0; i < count; i++) {
      var n = Math.sin(i * 33.3 + seed) * 9876.543;
      var f = n - Math.floor(n);
      out.push({
        x: 70 + f * 580,
        y: 250 + ((i * 91) % 880),
        h: 8 + ((i * 17) % 12),
        lean: ((i % 5) - 2) * 0.2
      });
    }
    return out;
  };

  Renderer.prototype.resize = function (viewW, viewH, dpr) {
    this.viewW = viewW;
    this.viewH = viewH;
    this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.floor(viewW * dpr));
    this.canvas.height = Math.max(1, Math.floor(viewH * dpr));
    this.scale = Math.min(viewW / Config.LOGICAL.width, viewH / Config.LOGICAL.height);
    this.offsetX = (viewW - Config.LOGICAL.width * this.scale) / 2;
    this.offsetY = (viewH - Config.LOGICAL.height * this.scale) / 2;
  };

  Renderer.prototype.screenToLogical = function (clientX, clientY) {
    return {
      x: (clientX - this.offsetX) / this.scale,
      y: (clientY - this.offsetY) / this.scale
    };
  };

  Renderer.prototype.render = function (app) {
    var ctx = this.ctx;
    var dt = app.frameDt || 0.016;
    this.time += dt;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#171310';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    var s = this.scale * this.dpr;
    ctx.setTransform(s, 0, 0, s, this.offsetX * this.dpr, this.offsetY * this.dpr);

    if (app.screen === 'menu') {
      this.drawMenu(app);
      if (app.settingsOpen) this.drawSettings(app);
      return;
    }
    if (app.screen === 'tutorial') {
      this.drawTutorial(app);
      if (app.settingsOpen) this.drawSettings(app);
      return;
    }

    var core = app.core;
    var shake = app.fx.shakeX || 0;
    var shakeY = app.fx.shakeY || 0;
    ctx.save();
    ctx.translate(shake, shakeY);

    this.drawBackdrop(core);
    this.drawArenaFloor(core);
    this.drawWarnings(core);
    this.drawDrops(core);
    this.drawEnemies(core);
    // 阿斗后画，保证护幼目标永远不会被赵云/敌人完全挡住
    this.drawPlayer(core);
    this.drawAdou(core);
    this.drawProjectiles(core);
    app.fx.drawWorld(ctx);
    this.drawWaveBanner(core);
    ctx.restore();

    app.fx.drawOverlay(ctx, Config.LOGICAL.width, Config.LOGICAL.height);
    this.drawHud(app);

    if (core.state === 'paused') this.drawPause(app);
    else if (core.state === 'upgrade') this.drawUpgrade(app);
    else if (core.state === 'win') this.drawResult(app, true);
    else if (core.state === 'lose') this.drawResult(app, false);

    if (app.mockAd && app.mockAd.active) this.drawMockAd(app);
    this.drawToast(app);
    if (app.settingsOpen) this.drawSettings(app);
  };

  /* ------------------------------ 背景 ------------------------------ */

  Renderer.prototype.drawBackdrop = function (core) {
    var ctx = this.ctx;
    var w = Config.LOGICAL.width;
    var h = Config.LOGICAL.height;

    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#efe2c6');
    bg.addColorStop(0.45, '#ead9b8');
    bg.addColorStop(1, '#dcc59c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 纸纤维
    ctx.save();
    ctx.strokeStyle = 'rgba(92,66,42,0.10)';
    ctx.lineWidth = 1;
    for (var i = 0; i < this.fibers.length; i++) {
      var f = this.fibers[i];
      ctx.globalAlpha = f.a * 4;
      ctx.beginPath();
      ctx.moveTo(f.x, f.y);
      ctx.lineTo(f.x + f.len, f.y + Math.sin(i) * 3);
      ctx.stroke();
    }
    ctx.restore();

    // 远山
    this.drawRidge(this.mountainTop, 'rgba(98,104,92,0.18)', 0);
    this.drawRidge(this.mountainMid, 'rgba(76,80,70,0.22)', 60);

    // 红日
    ctx.save();
    var sunGrad = ctx.createRadialGradient(566, 232, 6, 566, 232, 78);
    sunGrad.addColorStop(0, 'rgba(166,52,38,0.34)');
    sunGrad.addColorStop(0.75, 'rgba(166,52,38,0.16)');
    sunGrad.addColorStop(1, 'rgba(166,52,38,0)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(566, 232, 78, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(154,50,36,0.42)';
    ctx.beginPath();
    ctx.arc(566, 232, 40, 0, TAU);
    ctx.fill();
    ctx.restore();

    // 云带
    ctx.save();
    for (var c = 0; c < this.clouds.length; c++) {
      var cl = this.clouds[c];
      var cx = ((cl.x + this.time * cl.v) % 900) - 90;
      this.drawCloud(cx, cl.y, cl.w, cl.s);
    }
    ctx.restore();

    // 纸面斑点
    for (var p = 0; p < this.speckles.length; p++) {
      var sp = this.speckles[p];
      ctx.fillStyle = 'rgba(86,62,40,' + sp.a + ')';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r, 0, TAU);
      ctx.fill();
    }

    // 四周压暗
    var vig = ctx.createRadialGradient(w / 2, h / 2, h * 0.32, w / 2, h / 2, h * 0.78);
    vig.addColorStop(0, 'rgba(40,28,18,0)');
    vig.addColorStop(1, 'rgba(40,28,18,0.30)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  };

  Renderer.prototype.drawRidge = function (pts, color, offsetY) {
    var ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 420);
    for (var i = 0; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y + offsetY);
    }
    ctx.lineTo(720, 460);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  };

  Renderer.prototype.drawCloud = function (x, y, w, scale) {
    var ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = 0.13;
    ctx.fillStyle = '#6f6a58';
    var puffs = [
      { dx: 0, dy: 0, r: 30 },
      { dx: 34, dy: -10, r: 24 },
      { dx: 64, dy: 4, r: 28 },
      { dx: 98, dy: -2, r: 20 }
    ];
    for (var i = 0; i < puffs.length; i++) {
      ctx.beginPath();
      ctx.arc(x + puffs[i].dx * scale, y + puffs[i].dy * scale, puffs[i].r * scale * (w / 130), 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  };

  Renderer.prototype.drawArenaFloor = function (core) {
    var ctx = this.ctx;
    var a = Config.ARENA;

    ctx.save();
    ctx.beginPath();
    roundRect(ctx, a.left, a.top, a.right - a.left, a.bottom - a.top, 26);
    var g = ctx.createLinearGradient(0, a.top, 0, a.bottom);
    g.addColorStop(0, 'rgba(246,236,215,0.92)');
    g.addColorStop(0.55, 'rgba(238,224,196,0.92)');
    g.addColorStop(1, 'rgba(224,204,168,0.94)');
    ctx.fillStyle = g;
    ctx.fill();

    // 细密地纹
    ctx.clip();
    ctx.strokeStyle = 'rgba(120,92,60,0.045)';
    ctx.lineWidth = 1;
    for (var i = 0; i < 11; i++) {
      ctx.beginPath();
      ctx.arc(360, 640, 70 + i * 42, 0, TAU);
      ctx.stroke();
    }    for (var gi = 0; gi < this.grass.length; gi++) {
      var gr = this.grass[gi];
      ctx.strokeStyle = 'rgba(92,110,74,0.20)';
      ctx.beginPath();
      ctx.moveTo(gr.x, gr.y);
      ctx.quadraticCurveTo(gr.x + gr.lean * 20, gr.y - gr.h * 0.6, gr.x + gr.lean * 26, gr.y - gr.h);
      ctx.stroke();
    }
    // 淡淡的水渍
    for (var k = 0; k < 4; k++) {
      ctx.fillStyle = 'rgba(120,100,70,0.05)';
      ctx.beginPath();
      ctx.arc(150 + k * 170, 420 + (k % 2) * 420, 70 + k * 15, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // 战场边框：双线 + 毛笔角
    ctx.save();
    ctx.strokeStyle = 'rgba(74,54,38,0.55)';
    ctx.lineWidth = 3;
    roundRect(ctx, a.left, a.top, a.right - a.left, a.bottom - a.top, 26);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(74,54,38,0.22)';
    ctx.lineWidth = 1;
    roundRect(ctx, a.left + 8, a.top + 8, a.right - a.left - 16, a.bottom - a.top - 16, 22);
    ctx.stroke();

    var corners = [
      [a.left + 26, a.top + 26], [a.right - 26, a.top + 26],
      [a.left + 26, a.bottom - 26], [a.right - 26, a.bottom - 26]
    ];
    for (var ci = 0; ci < corners.length; ci++) {
      ctx.fillStyle = 'rgba(163,52,42,0.55)';
      ctx.beginPath();
      ctx.arc(corners[ci][0], corners[ci][1], 5, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  };

  /* ------------------------------ 实体 ------------------------------ */

  Renderer.prototype.drawWarnings = function (core) {
    var ctx = this.ctx;
    for (var i = 0; i < core.enemies.length; i++) {
      var e = core.enemies[i];
      if (e.spawning > 0) {
        var t = 1 - e.spawning / (e.type === 'boss' ? 1.4 : Config.SPAWN_WARN);
        ctx.save();
        ctx.globalAlpha = 0.45 + Math.sin(this.time * 12) * 0.15;
        ctx.strokeStyle = e.type === 'boss' ? 'rgba(150,30,22,0.9)' : 'rgba(120,50,38,0.75)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(e.x, e.y, (e.radius + 18) * (1.2 - t * 0.4), 0, TAU);
        ctx.stroke();
        ctx.setLineDash([6, 8]);
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius + 34, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(120,40,30,0.75)';
        ctx.font = 'bold 18px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(e.def.glyph, e.x, e.y + 1);
        ctx.restore();
      }
      if (e.windup > 0 && (e.type === 'shield' || e.type === 'boss')) {
        var radius = e.type === 'shield' ? e.def.slam.radius : (e.telegraphRadius || e.def.sweep.radius);
        var total = e.type === 'shield' ? e.def.slam.windup : (e.windupTotal || 0.9);
        var p = 1 - e.windup / total;
        ctx.save();
        ctx.globalAlpha = 0.16 + p * 0.18;
        ctx.fillStyle = '#a3241b';
        ctx.beginPath();
        ctx.arc(e.x, e.y, radius * clamp(p, 0.2, 1), 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 0.55;
        ctx.strokeStyle = 'rgba(163,36,27,0.9)';
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 7]);
        ctx.beginPath();
        ctx.arc(e.x, e.y, radius, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
      if (e.type === 'archer' && e.aim > 0) {
        var target = e.preferAdou ? core.adou : core.player;
        ctx.save();
        ctx.globalAlpha = 0.35;
        ctx.strokeStyle = '#8a4a2a';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 9]);
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(target.x, target.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
      // 轻骑冲锋道：方向锁定 + 红条填充，提示向侧面闪
      if (e.type === 'charge' && e.chargeState === 'windup') {
        var cfg = e.def.charge;
        var prog = 1 - clamp(e.chargeWindup / cfg.windup, 0, 1);
        this.drawLane(e.x, e.y, e.chargeDirX, e.chargeDirY,
          cfg.speed * cfg.duration, cfg.laneWidth, prog);
      }
      // 首领冲锋前同样给出直线预警
      if (e.type === 'boss' && e.windup > 0 && e.patternType === 'charge') {
        var bprog = 1 - clamp(e.windup / (e.windupTotal || 0.62), 0, 1);
        this.drawLane(e.x, e.y, e.chargeDirX, e.chargeDirY,
          e.def.charge.speed * e.def.charge.duration, e.def.charge.radius * 2, bprog);
      }
      // 猎幼兵标记：让玩家知道谁在追阿斗
      if (e.type !== 'archer' && e.type !== 'boss' && core.targetIsAdou(e) &&
          Math.hypot(e.x - core.adou.x, e.y - core.adou.y) < 320) {
        ctx.save();
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = 'rgba(163,52,42,0.85)';
        ctx.beginPath();
        ctx.moveTo(e.x, e.y - e.radius - 10);
        ctx.lineTo(e.x - 5, e.y - e.radius - 19);
        ctx.lineTo(e.x + 5, e.y - e.radius - 19);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(163,52,42,0.9)';
        ctx.font = 'bold 10px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('幼', e.x, e.y - e.radius - 26);
        ctx.restore();
      }
    }
  };

  /** 冲锋直线预警：底条 + 进度填充 + 箭头 */
  Renderer.prototype.drawLane = function (x, y, dx, dy, length, width, progress) {
    var ctx = this.ctx;
    var ang = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.globalAlpha = 0.20 + progress * 0.28;
    ctx.fillStyle = '#a3241b';
    ctx.fillRect(0, -width / 2, length, width);
    ctx.globalAlpha = 0.4 + progress * 0.4;
    ctx.fillStyle = 'rgba(200,52,38,0.55)';
    ctx.fillRect(0, -width / 2, length * progress, width);
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = 'rgba(163,36,27,0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 8]);
    ctx.strokeRect(0, -width / 2, length, width);
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(163,36,27,0.9)';
    ctx.beginPath();
    ctx.moveTo(length + 12, 0);
    ctx.lineTo(length - 4, -width / 2 - 8);
    ctx.lineTo(length - 4, width / 2 + 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  Renderer.prototype.drawDrops = function (core) {
    var ctx = this.ctx;
    for (var i = 0; i < core.drops.length; i++) {
      var d = core.drops[i];
      var bob = Math.sin(d.bob || this.time * 3) * 4;
      ctx.save();
      ctx.translate(d.x, d.y + bob);
      ctx.scale(1.15, 1.15);
      ctx.fillStyle = 'rgba(40,30,20,0.14)';
      ctx.beginPath();
      ctx.arc(0, 16, 12, 0, TAU);
      ctx.fill();
      if (d.type === 'heal') {
        ctx.fillStyle = '#f6ecd2';
        ctx.strokeStyle = '#a5763c';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 13, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#b98a48';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-7, -2);
        ctx.quadraticCurveTo(0, -8, 7, -2);
        ctx.moveTo(-7, 5);
        ctx.quadraticCurveTo(0, 11, 7, 5);
        ctx.stroke();
      } else if (d.type === 'coin') {
        ctx.fillStyle = '#d8ad52';
        ctx.strokeStyle = '#89621f';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f4e6b8';
        ctx.fillRect(-4, -4, 8, 8);
        ctx.strokeStyle = '#89621f';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-4, -4, 8, 8);
      } else {
        ctx.fillStyle = '#d8ad52';
        ctx.beginPath();
        ctx.moveTo(0, 10);
        ctx.bezierCurveTo(-18, -4, -10, -16, 0, -6);
        ctx.bezierCurveTo(10, -16, 18, -4, 0, 10);
        ctx.fill();
        ctx.strokeStyle = '#8c5f1c';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    }
  };

  Renderer.prototype.drawEnemies = function (core) {
    var ctx = this.ctx;
    var sorted = core.enemies.slice().sort(function (a, b) { return a.y - b.y; });
    for (var i = 0; i < sorted.length; i++) {
      var e = sorted[i];
      if (e.spawning > 0) continue;
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.scale(1.18, 1.18);
      var ang = Math.atan2(core.player.y - e.y, core.player.x - e.x);
      // 影子
      ctx.fillStyle = 'rgba(40,30,20,0.18)';
      ctx.beginPath();
      ctx.ellipse(0, e.radius * 0.72, e.radius * 0.95, e.radius * 0.4, 0, 0, TAU);
      ctx.fill();
      if (e.flash > 0) ctx.globalAlpha = 0.96;
      if (e.type === 'spear') this.drawSpearEnemy(e, ang);
      else if (e.type === 'archer') this.drawArcherEnemy(e, ang);
      else if (e.type === 'shield') this.drawShieldEnemy(e, ang);
      else if (e.type === 'boss') this.drawBoss(e, ang);
      if (e.flash > 0) {
        ctx.globalAlpha = 0.7;
        ctx.fillStyle = '#fff6e2';
        ctx.beginPath();
        ctx.arc(0, 0, e.radius * 0.9, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      if (e.type !== 'boss') {
        this.drawEnemyHpBar(e);
      }
    }
  };

  Renderer.prototype.drawEnemyHpBar = function (e) {
    if (e.hp >= e.maxHp) return;
    var ctx = this.ctx;
    var w = e.radius * 2;
    var x = e.x - w / 2;
    var y = e.y - e.radius - 13;
    ctx.save();
    ctx.fillStyle = 'rgba(48,32,24,0.35)';
    ctx.fillRect(x, y, w, 4);
    ctx.fillStyle = e.type === 'shield' ? '#8c6b2c' : '#a3342a';
    ctx.fillRect(x, y, w * clamp(e.hp / e.maxHp, 0, 1), 4);
    ctx.restore();
  };

  Renderer.prototype.drawSpearEnemy = function (e, ang) {
    var ctx = this.ctx;
    var r = e.radius;
    ctx.save();
    ctx.rotate(ang + Math.PI / 2);
    // 披风 / 身体
    ctx.fillStyle = '#7b3028';
    ctx.beginPath();
    ctx.moveTo(-r * 0.75, r * 0.7);
    ctx.quadraticCurveTo(0, r * 1.55, r * 0.75, r * 0.7);
    ctx.lineTo(r * 0.55, -r * 0.2);
    ctx.lineTo(-r * 0.55, -r * 0.2);
    ctx.closePath();
    ctx.fill();
    // 肩甲
    ctx.fillStyle = '#5f3a30';
    ctx.beginPath();
    ctx.arc(-r * 0.72, -r * 0.1, r * 0.34, 0, TAU);
    ctx.arc(r * 0.72, -r * 0.1, r * 0.34, 0, TAU);
    ctx.fill();
    // 头
    ctx.fillStyle = '#d8bfa0';
    ctx.beginPath();
    ctx.arc(0, -r * 0.38, r * 0.46, 0, TAU);
    ctx.fill();
    // 头盔
    ctx.fillStyle = '#4a2b24';
    ctx.beginPath();
    ctx.arc(0, -r * 0.44, r * 0.5, Math.PI, TAU);
    ctx.fill();
    ctx.fillStyle = '#8d3a2f';
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.18);
    ctx.lineTo(r * 0.16, -r * 0.55);
    ctx.lineTo(-r * 0.16, -r * 0.55);
    ctx.closePath();
    ctx.fill();
    // 枪
    ctx.strokeStyle = '#5b3b26';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(r * 0.55, r * 0.1);
    ctx.lineTo(r * 0.55, -r * 1.45);
    ctx.stroke();
    ctx.fillStyle = '#c9c2b2';
    ctx.beginPath();
    ctx.moveTo(r * 0.55, -r * 1.9);
    ctx.lineTo(r * 0.7, -r * 1.35);
    ctx.lineTo(r * 0.4, -r * 1.35);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // 胸前字
    ctx.save();
    ctx.fillStyle = 'rgba(246,232,206,0.9)';
    ctx.font = 'bold 13px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('枪', 0, 2);
    ctx.restore();
  };

  Renderer.prototype.drawArcherEnemy = function (e, ang) {
    var ctx = this.ctx;
    var r = e.radius;
    ctx.save();
    ctx.rotate(ang + Math.PI / 2);
    ctx.fillStyle = '#8a5a2d';
    ctx.beginPath();
    ctx.moveTo(-r * 0.7, r * 0.65);
    ctx.quadraticCurveTo(0, r * 1.4, r * 0.7, r * 0.65);
    ctx.lineTo(r * 0.5, -r * 0.15);
    ctx.lineTo(-r * 0.5, -r * 0.15);
    ctx.closePath();
    ctx.fill();
    // 兜帽
    ctx.fillStyle = '#6e4524';
    ctx.beginPath();
    ctx.arc(0, -r * 0.35, r * 0.52, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#e0c7a6';
    ctx.beginPath();
    ctx.arc(0, -r * 0.28, r * 0.31, 0, TAU);
    ctx.fill();
    // 弓
    ctx.strokeStyle = '#4d3120';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(r * 0.72, -r * 0.2, r * 0.85, -1.25, 1.25);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(70,48,30,0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(r * 0.97, -r * 1.02);
    ctx.lineTo(r * 0.97, r * 0.62);
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.fillStyle = 'rgba(246,232,206,0.9)';
    ctx.font = 'bold 12px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('弓', 0, 3);
    ctx.restore();
  };

  Renderer.prototype.drawShieldEnemy = function (e, ang) {
    var ctx = this.ctx;
    var r = e.radius;
    ctx.save();
    ctx.rotate(ang + Math.PI / 2);
    ctx.fillStyle = '#57453a';
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, r * 0.7);
    ctx.quadraticCurveTo(0, r * 1.25, r * 0.85, r * 0.7);
    ctx.lineTo(r * 0.7, -r * 0.35);
    ctx.lineTo(-r * 0.7, -r * 0.35);
    ctx.closePath();
    ctx.fill();
    // 头盔
    ctx.fillStyle = '#3e3128';
    ctx.beginPath();
    ctx.arc(0, -r * 0.45, r * 0.46, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#c8a67a';
    ctx.beginPath();
    ctx.arc(0, -r * 0.38, r * 0.26, 0, TAU);
    ctx.fill();
    // 大盾
    ctx.fillStyle = '#6f5a43';
    ctx.strokeStyle = '#3f3125';
    ctx.lineWidth = 3;
    roundRect(ctx, -r * 1.05, -r * 1.0, r * 2.1, r * 1.55, r * 0.34);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(214,190,150,0.45)';
    ctx.lineWidth = 2;
    roundRect(ctx, -r * 0.82, -r * 0.78, r * 1.64, r * 1.12, r * 0.24);
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.fillStyle = '#e8d4ac';
    ctx.font = 'bold 16px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('盾', 0, -e.radius * 0.2);
    ctx.restore();
  };

  Renderer.prototype.drawBoss = function (e, ang) {
    var ctx = this.ctx;
    var r = e.radius;
    var pulse = 1 + Math.sin(this.time * 3) * 0.03;
    ctx.save();
    ctx.rotate(ang + Math.PI / 2);
    ctx.scale(pulse * 1.06, pulse * 1.06);
    // 双旗
    ctx.strokeStyle = '#3a201a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-r * 0.95, r * 0.2);
    ctx.lineTo(-r * 0.95, -r * 1.8);
    ctx.moveTo(r * 0.95, r * 0.2);
    ctx.lineTo(r * 0.95, -r * 1.7);
    ctx.stroke();
    ctx.fillStyle = 'rgba(122,32,26,0.9)';
    ctx.beginPath();
    ctx.moveTo(-r * 0.95, -r * 1.75);
    ctx.lineTo(-r * 1.75, -r * 1.35);
    ctx.lineTo(-r * 0.95, -r * 1.0);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(r * 0.95, -r * 1.65);
    ctx.lineTo(r * 1.7, -r * 1.28);
    ctx.lineTo(r * 0.95, -r * 0.92);
    ctx.closePath();
    ctx.fill();
    // 披风
    ctx.fillStyle = '#4a1c18';
    ctx.beginPath();
    ctx.moveTo(-r * 0.95, r * 0.55);
    ctx.quadraticCurveTo(0, r * 1.7, r * 0.95, r * 0.55);
    ctx.lineTo(r * 0.7, -r * 0.5);
    ctx.lineTo(-r * 0.7, -r * 0.5);
    ctx.closePath();
    ctx.fill();
    // 肩甲
    ctx.fillStyle = '#3c2a21';
    ctx.beginPath();
    ctx.arc(-r * 0.82, -r * 0.2, r * 0.4, 0, TAU);
    ctx.arc(r * 0.82, -r * 0.2, r * 0.4, 0, TAU);
    ctx.fill();
    // 头盔
    ctx.fillStyle = '#2d1c17';
    ctx.beginPath();
    ctx.arc(0, -r * 0.52, r * 0.52, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#c9a878';
    ctx.beginPath();
    ctx.arc(0, -r * 0.44, r * 0.3, 0, TAU);
    ctx.fill();
    // 角
    ctx.fillStyle = '#8c6a3c';
    ctx.beginPath();
    ctx.moveTo(-r * 0.36, -r * 0.9);
    ctx.quadraticCurveTo(-r * 0.85, -r * 1.5, -r * 0.25, -r * 1.28);
    ctx.quadraticCurveTo(-r * 0.42, -r * 1.08, -r * 0.2, -r * 0.95);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(r * 0.36, -r * 0.9);
    ctx.quadraticCurveTo(r * 0.85, -r * 1.5, r * 0.25, -r * 1.28);
    ctx.quadraticCurveTo(r * 0.42, -r * 1.08, r * 0.2, -r * 0.95);
    ctx.closePath();
    ctx.fill();
    // 大刀
    ctx.strokeStyle = '#4a3020';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(r * 0.7, r * 0.4);
    ctx.lineTo(r * 0.7, -r * 1.55);
    ctx.stroke();
    ctx.fillStyle = '#b7b0a1';
    ctx.beginPath();
    ctx.moveTo(r * 0.7, -r * 2.05);
    ctx.quadraticCurveTo(r * 1.5, -r * 1.6, r * 0.7, -r * 1.15);
    ctx.quadraticCurveTo(r * 0.92, -r * 1.6, r * 0.7, -r * 2.05);
    ctx.fill();
    ctx.restore();

    // 血条
    var w = 120;
    ctx.save();
    ctx.fillStyle = 'rgba(40,24,18,0.55)';
    ctx.fillRect(e.x - w / 2, e.y - r - 34, w, 6);
    ctx.fillStyle = '#a3342a';
    ctx.fillRect(e.x - w / 2, e.y - r - 34, w * clamp(e.hp / e.maxHp, 0, 1), 6);
    ctx.fillStyle = 'rgba(56,32,24,0.9)';
    ctx.font = 'bold 14px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('曹军都督', e.x, e.y - r - 42);
    ctx.restore();
  };

  Renderer.prototype.drawAdou = function (core) {
    var ctx = this.ctx;
    var a = core.adou;
    var bob = Math.sin(this.time * 3.4) * 3;
    ctx.save();
    ctx.translate(a.x, a.y + bob);
    ctx.scale(1.25, 1.25);
    if (a.invuln > 0) ctx.globalAlpha = 0.55 + Math.sin(this.time * 30) * 0.2;

    // 金色光晕
    var glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 34);
    glow.addColorStop(0, 'rgba(232,200,120,0.45)');
    glow.addColorStop(1, 'rgba(232,200,120,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, TAU);
    ctx.fill();

    // 襁褓
    ctx.fillStyle = '#f4e3bc';
    ctx.strokeStyle = '#b98c46';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.quadraticCurveTo(16, -12, 13, 8);
    ctx.quadraticCurveTo(0, 18, -13, 8);
    ctx.quadraticCurveTo(-16, -12, 0, -16);
    ctx.fill();
    ctx.stroke();
    // 婴儿脸
    ctx.fillStyle = '#f0cfa2';
    ctx.beginPath();
    ctx.arc(0, -4, 8.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#4a3124';
    ctx.beginPath();
    ctx.arc(-3.2, -6, 1.4, 0, TAU);
    ctx.arc(3.2, -6, 1.4, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#9c5f42';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, -1.5, 3.4, 0.2, Math.PI - 0.2);
    ctx.stroke();
    // 红绳
    ctx.strokeStyle = '#a3342a';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-12, 2);
    ctx.quadraticCurveTo(0, 7, 12, 2);
    ctx.stroke();
    ctx.restore();

    // 命中光点
    if (a.invuln > 0.45) {
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#c6973f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(a.x, a.y + bob, 20 + (1 - a.invuln) * 20, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    var labelX = Math.max(Config.ARENA.left + 52, Math.min(Config.ARENA.right - 52, a.x));
    var labelY = Math.min(a.y + 70, 1170);
    ctx.fillStyle = 'rgba(90,62,36,0.7)';
    ctx.font = 'bold 11px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('阿斗', labelX, a.y + 38);
    ctx.restore();

    // 阿斗命数直接画在脚下：不会被赵云的身体挡住
    var hearts = a.max;
    var pipW = 13;
    var startX = labelX - (hearts - 1) * pipW / 2;
    for (var i = 0; i < hearts; i++) {
      this.drawHeart(startX + i * pipW, a.y + 52, 5.4, i < a.hearts ? '#b68630' : 'rgba(90,70,50,0.28)');
    }

    // 危险状态：红环 + 文字，让“护幼目标快没了”一眼可见
    if (core.adouDanger) {
      var pulse = 0.5 + Math.sin(this.time * 8) * 0.5;
      ctx.save();
      ctx.globalAlpha = 0.35 + pulse * 0.45;
      ctx.strokeStyle = '#b3301f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(a.x, a.y, 26 + pulse * 5, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = 'rgba(163,52,42,0.92)';
      ctx.font = 'bold 12px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText(a.hearts <= 2 ? '阿斗危！' : '阿斗被围', labelX, labelY);
      ctx.restore();
    }
  };

  Renderer.prototype.drawPlayer = function (core) {
    var ctx = this.ctx;
    var p = core.player;
    ctx.save();
    if (p.invuln > 0 && p.dashTimer <= 0) {
      ctx.globalAlpha = 0.55 + Math.sin(this.time * 36) * 0.28;
    }
    ctx.translate(p.x, p.y);
    ctx.scale(1.45, 1.45);

    // 影子
    ctx.fillStyle = 'rgba(36,28,20,0.20)';
    ctx.beginPath();
    ctx.ellipse(0, 15, 19, 7, 0, 0, TAU);
    ctx.fill();

    // 护盾
    if (p.shieldHp > 0) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = '#7fa8bf';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 27 + Math.sin(this.time * 5) * 2, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = '#9fc4d8';
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    var moving = p.moveX || p.moveY;
    var bob = moving ? Math.sin(p.walkPhase) * 1.4 : 0;
    ctx.translate(0, bob);
    ctx.rotate(p.face + Math.PI / 2);

    // 白袍双飘带（朝身后，即 +y 方向）
    ctx.fillStyle = 'rgba(247,240,222,0.94)';
    ctx.strokeStyle = 'rgba(150,120,80,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.quadraticCurveTo(-17, 12, -19, 24);
    ctx.quadraticCurveTo(-12, 27, -8, 20);
    ctx.quadraticCurveTo(-6, 12, -3, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.quadraticCurveTo(17, 12, 19, 24);
    ctx.quadraticCurveTo(12, 27, 8, 20);
    ctx.quadraticCurveTo(6, 12, 3, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 战靴
    ctx.fillStyle = '#2e3c47';
    ctx.beginPath();
    ctx.ellipse(-6, 16, 4.2, 6.2, 0.18, 0, TAU);
    ctx.ellipse(6, 16, 4.2, 6.2, -0.18, 0, TAU);
    ctx.fill();

    // 战甲
    var armor = ctx.createLinearGradient(0, -8, 0, 12);
    armor.addColorStop(0, '#5b7f96');
    armor.addColorStop(1, '#395a70');
    ctx.fillStyle = armor;
    ctx.beginPath();
    ctx.moveTo(-9, -7);
    ctx.quadraticCurveTo(0, -11, 9, -7);
    ctx.lineTo(8, 10);
    ctx.quadraticCurveTo(0, 13, -8, 10);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(214,190,150,0.5)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 肩甲
    ctx.fillStyle = '#31536a';
    ctx.beginPath();
    ctx.arc(-10, -3, 5.5, 0, TAU);
    ctx.arc(10, -3, 5.5, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(200,180,140,0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(-10, -3, 5.5, -0.5, 2.2);
    ctx.arc(10, -3, 5.5, 1.2, 3.9);
    ctx.stroke();

    // 腰带
    ctx.fillStyle = '#c6973f';
    ctx.fillRect(-8, 7, 16, 3);
    ctx.fillStyle = '#7d5b24';
    ctx.fillRect(-2, 7, 4, 3);

    // 头盔与面甲
    ctx.fillStyle = '#d7c3a2';
    ctx.beginPath();
    ctx.arc(0, -12, 7.4, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#4e7289';
    ctx.beginPath();
    ctx.arc(0, -14, 8.2, Math.PI, TAU);
    ctx.fill();
    ctx.fillStyle = '#2f4c5f';
    ctx.beginPath();
    ctx.arc(0, -14.5, 8.2, Math.PI, TAU);
    ctx.fill();
    ctx.strokeStyle = '#c9a25c';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-8, -13);
    ctx.lineTo(8, -13);
    ctx.stroke();
    // 护颊
    ctx.fillStyle = '#3d5d72';
    ctx.fillRect(-8.2, -13, 2.6, 6);
    ctx.fillRect(5.6, -13, 2.6, 6);

    // 白缨
    ctx.strokeStyle = '#fbf6e8';
    ctx.lineWidth = 2.2;
    for (var i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 3, -21);
      ctx.quadraticCurveTo(i * 8, -31, i * 12, -24);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(190,170,130,0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, -14, 8.8, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();

    // 长枪
    ctx.strokeStyle = '#6b4a2c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(11, 12);
    ctx.lineTo(11, -34);
    ctx.stroke();
    ctx.fillStyle = '#8a6236';
    ctx.fillRect(9.6, -34, 2.8, 5);
    ctx.fillStyle = '#dc8743';
    ctx.beginPath();
    ctx.moveTo(11, -47);
    ctx.lineTo(15.5, -33);
    ctx.lineTo(6.5, -33);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#a3342a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(11, -31);
    ctx.quadraticCurveTo(2, -27, 4, -20);
    ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1;
  };

  Renderer.prototype.drawProjectiles = function (core) {
    var ctx = this.ctx;
    for (var i = 0; i < core.projectiles.length; i++) {
      var pr = core.projectiles[i];
      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.rotate(pr.angle);
      ctx.scale(1.15, 1.15);
      ctx.strokeStyle = 'rgba(90,60,36,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.lineTo(6, 0);
      ctx.stroke();
      ctx.fillStyle = '#5a3c24';
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(3, -4);
      ctx.lineTo(3, 4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(180,60,40,0.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-16, 0);
      ctx.lineTo(-22, -4);
      ctx.moveTo(-16, 0);
      ctx.lineTo(-22, 4);
      ctx.stroke();
      ctx.restore();
    }
  };

  /* ------------------------------ HUD ------------------------------ */

  Renderer.prototype.drawHud = function (app) {
    var ctx = this.ctx;
    var core = app.core;
    var p = core.player;

    // 顶部横幅
    var topGrad = ctx.createLinearGradient(0, 0, 0, 128);
    topGrad.addColorStop(0, 'rgba(44,32,24,0.16)');
    topGrad.addColorStop(1, 'rgba(44,32,24,0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, 720, 130);

    // 赵云血条
    ctx.save();
    ctx.fillStyle = 'rgba(48,32,24,0.82)';
    ctx.font = 'bold 15px ' + FONT;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('赵云', 44, 40);
    var barX = 92, barY = 31, barW = 212, barH = 17;
    fillRound(ctx, barX, barY, barW, barH, 6, 'rgba(38,26,20,0.55)');
    var hpRatio = clamp(p.hp / core.stats.maxHp, 0, 1);
    var hpGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    hpGrad.addColorStop(0, hpRatio < 0.35 ? '#c04a32' : '#a3342a');
    hpGrad.addColorStop(1, hpRatio < 0.35 ? '#d2603c' : '#c25a3c');
    fillRound(ctx, barX, barY, Math.max(2, barW * hpRatio), barH, 6, hpGrad);
    if (p.shieldHp > 0) {
      var sh = clamp(p.shieldHp / (Config.PLAYER.shield.amount + core.stats.shieldAmount), 0, 1);
      fillRound(ctx, barX, barY + barH + 3, barW * sh, 3, 2, 'rgba(120,168,190,0.9)');
    }
    ctx.fillStyle = 'rgba(248,240,220,0.85)';
    ctx.font = '11px ' + SANS;
    ctx.textAlign = 'right';
    ctx.fillText(Math.ceil(p.hp) + ' / ' + core.stats.maxHp, barX + barW - 4, barY + barH / 2 + 0.5);
    ctx.restore();

    // 波次
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(58,40,28,0.9)';
    ctx.font = 'bold 22px ' + FONT;
    ctx.fillText('第 ' + core.wave + ' / ' + Config.WAVES.length + ' 波', 360, 40);
    ctx.fillStyle = 'rgba(90,66,44,0.8)';
    ctx.font = '13px ' + FONT;
    ctx.fillText(core.waveName || '', 360, 61);
    // build 路线：让三选一的结果在战斗中可见
    var route = core.buildRoute();
    var picks = route.counts.attack + route.counts.defense + route.counts.escort;
    ctx.fillStyle = 'rgba(120,86,56,0.7)';
    ctx.font = '11px ' + FONT;
    ctx.fillText(picks ? ('路线 ' + route.name + ' · ' + route.counts.attack + '/' + route.counts.defense + '/' + route.counts.escort) : '路线 未定 · 破阵/铁壁/护幼', 360, 80);
    ctx.restore();

    // 暂停按钮
    var pause = Layout.L.pause;
    ctx.save();
    ctx.fillStyle = 'rgba(52,36,26,0.55)';
    ctx.beginPath();
    ctx.arc(pause.x, pause.y, pause.r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(246,236,214,0.75)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(248,240,222,0.95)';
    ctx.fillRect(pause.x - 6, pause.y - 8, 4, 16);
    ctx.fillRect(pause.x + 2, pause.y - 8, 4, 16);
    ctx.restore();

    // 阿斗命数：残血时闪红提示
    ctx.save();
    var danger = core.adouDanger && core.adou.hearts <= 2;
    var pulse = danger ? 0.6 + Math.sin(this.time * 9) * 0.4 : 1;
    ctx.fillStyle = danger ? 'rgba(150,32,24,' + (0.65 + pulse * 0.35) + ')' : 'rgba(70,50,34,0.85)';
    ctx.font = 'bold 14px ' + FONT;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('阿斗', 44, 82);
    var hx = 92;
    for (var i = 0; i < core.adou.max; i++) {
      var filled = i < core.adou.hearts;
      var hcolor = filled ? (danger ? 'rgba(200,52,38,' + (0.55 + pulse * 0.45) + ')' : '#b68630') : 'rgba(90,70,50,0.22)';
      this.drawHeart(hx + i * 25, 82, 9, hcolor);
    }
    if (danger) {
      ctx.fillStyle = 'rgba(163,52,42,0.95)';
      ctx.font = 'bold 12px ' + FONT;
      ctx.fillText('危', hx + core.adou.max * 25 + 4, 82);
    }
    // 军功
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(70,50,34,0.85)';
    ctx.font = 'bold 14px ' + FONT;
    ctx.fillText('军功 ' + core.score, 676, 82);
    ctx.restore();

    // 首领血条
    var boss = null;
    for (var b = 0; b < core.enemies.length; b++) {
      if (core.enemies[b].type === 'boss' && core.enemies[b].spawning <= 0) { boss = core.enemies[b]; break; }
    }
    if (boss) {
      ctx.save();
      var bx = 120, bw = 480, by = 104;
      ctx.fillStyle = 'rgba(44,28,22,0.18)';
      fillRound(ctx, bx, by, bw, 9, 4, 'rgba(44,28,22,0.28)');
      fillRound(ctx, bx, by, bw * clamp(boss.hp / boss.maxHp, 0, 1), 9, 4, '#8c2a21');
      ctx.fillStyle = 'rgba(64,42,30,0.8)';
      ctx.font = '11px ' + FONT;
      ctx.textAlign = 'center';
      var phaseInfo = (Config.ENEMIES.boss.phases || [])[boss.phase - 1] || { name: '' };
      ctx.fillText('曹军都督 · 第 ' + boss.phase + ' 阶段 ' + (phaseInfo.name || ''), 360, 126);
      ctx.restore();
    }

    if (core.state !== 'win' && core.state !== 'lose') {
      this.drawSkills(app);
      this.drawJoystick(app);
    }
  };

  Renderer.prototype.drawSkills = function (app) {
    var ctx = this.ctx;
    var core = app.core;
    var p = core.player;
    var skills = [
      {
        key: 'dash', c: Layout.L.dash, glyph: '突', label: '突刺',
        cd: p.dashCd, max: Config.PLAYER.dash.cooldown * core.stats.dashCdMul,
        color: '#c6973f'
      },
      {
        key: 'shield', c: Layout.L.shield, glyph: '守', label: '护心镜',
        cd: p.shieldCd, max: Config.PLAYER.shield.cooldown * core.stats.shieldCdMul,
        color: '#7fa8bf'
      },
      {
        key: 'taunt', c: Layout.L.taunt, glyph: '喝', label: '威喝',
        cd: p.tauntCd, max: Config.PLAYER.taunt.cooldown,
        color: '#b5544a'
      }
    ];
    for (var i = 0; i < skills.length; i++) {
      var s = skills[i];
      var pressed = app.pressedSkill && app.pressedSkill[s.key] > 0;
      var r = s.c.r * (pressed ? 0.93 : 1);
      var ready = s.cd <= 0;
      ctx.save();
      ctx.translate(s.c.x, s.c.y);

      ctx.fillStyle = 'rgba(40,29,22,0.62)';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fill();
      // 冷却结束的呼吸光圈：明确“可以按了”
      if (ready) {
        ctx.save();
        ctx.globalAlpha = 0.22 + Math.sin(this.time * 3) * 0.12;
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, r + 6, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = ready ? s.color : 'rgba(150,130,104,0.55)';
      ctx.lineWidth = ready ? 3 : 2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.stroke();

      if (!ready) {
        var ratio = clamp(s.cd / s.max, 0, 1);
        ctx.fillStyle = 'rgba(18,14,10,0.55)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, r - 2, -Math.PI / 2, -Math.PI / 2 + TAU * ratio);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(248,240,222,0.9)';
        ctx.font = 'bold 26px ' + SANS;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(Math.ceil(s.cd).toString(), 0, 0);
      } else {
        ctx.fillStyle = s.key === 'dash' ? '#f0d18a' : s.key === 'taunt' ? '#f0b9a8' : '#b9d8e6';
        ctx.font = 'bold 30px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(s.glyph, 0, -2);
      }

      ctx.fillStyle = 'rgba(248,240,222,0.9)';
      ctx.font = 'bold 13px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(s.label, 0, r - 13);
      ctx.restore();
    }

    // 威喝生效时，赵云身上的红色咆哮环
    if (core.tauntTimer > 0) {
      ctx.save();
      ctx.globalAlpha = 0.75;
      ctx.strokeStyle = 'rgba(163,52,42,0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 46 + Math.sin(this.time * 8) * 4, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  };

  Renderer.prototype.drawJoystick = function (app) {
    if (!app.input) return;
    var j = app.input.getJoystickDraw();
    if (!j) return;
    var ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.strokeStyle = 'rgba(70,52,36,0.5)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(j.ox, j.oy, 58, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = 'rgba(70,52,36,0.10)';
    ctx.beginPath();
    ctx.arc(j.ox, j.oy, 58, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(70,52,36,0.32)';
    ctx.beginPath();
    ctx.arc(j.ox + j.dx, j.oy + j.dy, 24, 0, TAU);
    ctx.fill();
    ctx.restore();
  };

  Renderer.prototype.drawHeart = function (x, y, s, color) {
    var ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, s * 0.85);
    ctx.bezierCurveTo(-s * 1.5, -s * 0.2, -s * 0.75, -s * 1.15, 0, -s * 0.4);
    ctx.bezierCurveTo(s * 0.75, -s * 1.15, s * 1.5, -s * 0.2, 0, s * 0.85);
    ctx.fill();
    ctx.restore();
  };

  Renderer.prototype.drawWaveBanner = function (core) {
    if (core.waveBanner <= 0) return;
    var ctx = this.ctx;
    var t = core.waveBanner;
    var alpha = t > 2 ? (2.4 - t) / 0.4 : Math.min(1, t / 0.6);
    alpha = clamp(alpha, 0, 1);
    var comp = Config.waveComposition(core.wave);
    ctx.save();
    ctx.globalAlpha = alpha * 0.96;
    ctx.translate(360, 330);
    var w = 430 + Math.sin((2.4 - t) * 3) * 6;
    brushRect(ctx, -w / 2, -76, w, 164, 'rgba(42,28,20,0.86)', 2.2);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f5e9cd';
    ctx.font = 'bold 32px ' + FONT;
    ctx.textBaseline = 'middle';
    ctx.fillText(core.waveName, 0, -44);
    ctx.fillStyle = 'rgba(230,206,150,0.9)';
    ctx.font = '14px ' + FONT;
    ctx.fillText(core.waveTip || '', 0, -12);

    // 波次预告：敌人构成 + 数量
    var chipW = 78;
    var totalW = comp.length * chipW;
    for (var i = 0; i < comp.length; i++) {
      var c = comp[i];
      var cx = -totalW / 2 + chipW / 2 + i * chipW;
      ctx.fillStyle = c.type === 'boss' ? 'rgba(163,52,42,0.55)' : 'rgba(246,236,214,0.14)';
      fillRound(ctx, cx - chipW / 2 + 4, 18, chipW - 8, 44, 10, c.type === 'boss' ? 'rgba(163,52,42,0.55)' : 'rgba(246,236,214,0.14)');
      ctx.fillStyle = '#f2e2be';
      ctx.font = 'bold 18px ' + FONT;
      ctx.fillText(c.glyph, cx - 12, 40);
      ctx.fillStyle = 'rgba(232,200,120,0.95)';
      ctx.font = 'bold 15px ' + FONT;
      ctx.fillText('×' + c.count, cx + 16, 40);
    }
    if (!comp.length) {
      ctx.fillStyle = 'rgba(232,200,120,0.9)';
      ctx.font = '13px ' + FONT;
      ctx.fillText('清空来敌即可突围', 0, 40);
    }
    if (core.wave >= Config.WAVES.length) {
      ctx.fillStyle = 'rgba(240,150,130,0.95)';
      ctx.font = 'bold 12px ' + FONT;
      ctx.fillText('首领战：看清红圈与冲锋直线', 0, 70);
    }
    ctx.restore();
  };

  /* ------------------------------ 菜单 / 引导 ------------------------------ */

  Renderer.prototype.drawMenu = function (app) {
    var ctx = this.ctx;
    this.drawBackdrop(app.core);
    // 水墨圆
    ctx.save();
    ctx.strokeStyle = 'rgba(50,38,28,0.22)';
    ctx.lineWidth = 40;
    ctx.beginPath();
    ctx.arc(360, 520, 220, -0.5, 3.7);
    ctx.stroke();
    ctx.restore();

    // 主角与阿斗插画
    this.drawHeroIllustration(360, 610);

    // 标题
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(40,28,20,0.92)';
    ctx.font = 'bold 82px ' + FONT;
    ctx.textBaseline = 'middle';
    ctx.fillText('长坂护幼', 360, 260);
    ctx.fillStyle = 'rgba(140,48,36,0.9)';
    ctx.font = 'bold 18px ' + FONT;
    ctx.fillText('赵 云 · 阿 斗 · 突 围', 360, 330);
    ctx.fillStyle = 'rgba(90,66,44,0.75)';
    ctx.font = '15px ' + FONT;
    ctx.fillText('原创竖屏动作护幼切片', 360, 368);
    ctx.restore();

    // 印章
    ctx.save();
    ctx.translate(600, 306);
    ctx.rotate(-0.06);
    ctx.fillStyle = 'rgba(163,52,42,0.82)';
    ctx.fillRect(-26, -26, 52, 52);
    ctx.strokeStyle = 'rgba(248,238,214,0.8)';
    ctx.lineWidth = 2;
    ctx.strokeRect(-26, -26, 52, 52);
    ctx.fillStyle = 'rgba(248,238,214,0.95)';
    ctx.font = 'bold 16px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('原', 0, -10);
    ctx.fillText('创', 0, 10);
    ctx.restore();

    this.drawMenuInfo(app);
  };

  Renderer.prototype.drawHeroIllustration = function (cx, cy) {
    var ctx = this.ctx;
    ctx.save();
    ctx.translate(cx, cy);

    // 地面墨迹
    ctx.fillStyle = 'rgba(60,44,30,0.08)';
    ctx.beginPath();
    ctx.ellipse(0, 168, 180, 34, 0, 0, TAU);
    ctx.fill();

    // 赵云大剪影（背面持枪，白袍翻卷）
    ctx.save();
    ctx.translate(-16, 4);
    ctx.scale(2.3, 2.3);
    ctx.rotate(0.04);

    // 翻卷白袍
    ctx.fillStyle = '#f7f0dd';
    ctx.beginPath();
    ctx.moveTo(-13, -8);
    ctx.quadraticCurveTo(-36, 16, -40, 52);
    ctx.quadraticCurveTo(-36, 78, -16, 76);
    ctx.quadraticCurveTo(-20, 54, -6, 30);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(13, -8);
    ctx.quadraticCurveTo(32, 20, 34, 54);
    ctx.quadraticCurveTo(30, 72, 14, 72);
    ctx.quadraticCurveTo(16, 46, 6, 26);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,94,60,0.45)';
    ctx.lineWidth = 0.9;
    ctx.stroke();

    // 战靴
    ctx.fillStyle = '#2b3944';
    ctx.beginPath();
    ctx.ellipse(-9, 74, 6, 10, 0.1, 0, TAU);
    ctx.ellipse(9, 74, 6, 10, -0.1, 0, TAU);
    ctx.fill();

    // 战甲
    var armor = ctx.createLinearGradient(0, -10, 0, 52);
    armor.addColorStop(0, '#5d8299');
    armor.addColorStop(1, '#33566c');
    ctx.fillStyle = armor;
    ctx.beginPath();
    ctx.moveTo(-14, -8);
    ctx.quadraticCurveTo(0, -16, 14, -8);
    ctx.lineTo(11, 50);
    ctx.quadraticCurveTo(0, 56, -11, 50);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(214,190,150,0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 肩甲
    ctx.fillStyle = '#2d4b60';
    ctx.beginPath();
    ctx.arc(-16, 0, 8, 0, TAU);
    ctx.arc(16, 0, 8, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(220,198,158,0.6)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(-16, 0, 8, -0.6, 2.4);
    ctx.arc(16, 0, 8, 0.8, 3.8);
    ctx.stroke();

    // 腰带
    ctx.fillStyle = '#c6973f';
    ctx.fillRect(-12, 34, 24, 5);
    ctx.fillStyle = '#7d5b24';
    ctx.fillRect(-3, 34, 6, 5);

    // 头盔
    ctx.fillStyle = '#d8c3a0';
    ctx.beginPath();
    ctx.arc(0, -24, 10, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#4d6f86';
    ctx.beginPath();
    ctx.arc(0, -27, 11, Math.PI, TAU);
    ctx.fill();
    ctx.fillStyle = '#c9a25c';
    ctx.fillRect(-11, -26, 22, 2.2);
    ctx.fillStyle = '#3d5d72';
    ctx.fillRect(-11, -24, 3.4, 8);
    ctx.fillRect(7.6, -24, 3.4, 8);

    // 白缨
    ctx.strokeStyle = '#fbf6e8';
    ctx.lineWidth = 2.6;
    for (var i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 4, -36);
      ctx.quadraticCurveTo(i * 12, -58, i * 20, -48);
      ctx.stroke();
    }

    // 长枪
    ctx.strokeStyle = '#6b4a2c';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(20, 66);
    ctx.lineTo(13, -56);
    ctx.stroke();
    ctx.fillStyle = '#8a6236';
    ctx.fillRect(11.4, -56, 3.2, 8);
    ctx.fillStyle = '#dc8743';
    ctx.beginPath();
    ctx.moveTo(13, -78);
    ctx.lineTo(19, -56);
    ctx.lineTo(7, -56);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#a3342a';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(13, -54);
    ctx.quadraticCurveTo(2, -46, 5, -34);
    ctx.stroke();
    ctx.restore();

    // 阿斗光团
    ctx.save();
    ctx.translate(96, 76);
    var glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 70);
    glow.addColorStop(0, 'rgba(232,196,110,0.55)');
    glow.addColorStop(1, 'rgba(232,196,110,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 70, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#f4e3bc';
    ctx.strokeStyle = '#b98c46';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, 30, 36, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#efcea1';
    ctx.beginPath();
    ctx.arc(0, -10, 14, 0, TAU);
    ctx.fill();
    // 襁褓布纹
    ctx.strokeStyle = 'rgba(185,140,70,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-22, 6);
    ctx.quadraticCurveTo(0, 14, 22, 6);
    ctx.moveTo(-19, 18);
    ctx.quadraticCurveTo(0, 25, 19, 18);
    ctx.stroke();
    // 小手
    ctx.fillStyle = '#efcea1';
    ctx.beginPath();
    ctx.arc(-24, -2, 5, 0, TAU);
    ctx.arc(24, -2, 5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#4a3124';
    ctx.beginPath();
    ctx.arc(-5, -12, 2.2, 0, TAU);
    ctx.arc(5, -12, 2.2, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#9c5f42';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, -6, 5, 0.2, Math.PI - 0.2);
    ctx.stroke();
    // 冲天小辫
    ctx.strokeStyle = '#5a3a26';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.quadraticCurveTo(4, -32, 0, -36);
    ctx.stroke();
    ctx.strokeStyle = '#a3342a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-26, 8);
    ctx.quadraticCurveTo(0, 16, 26, 8);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  };

  Renderer.prototype.drawMenuInfo = function (app) {
    var ctx = this.ctx;
    var L = Layout.L.menu;

    // 难度三选一
    var diffs = Config.DIFFICULTIES;
    for (var i = 0; i < diffs.length; i++) {
      var r = Layout.difficultyRect(i);
      var on = app.difficultyId === diffs[i].id;
      ctx.save();
      fillRound(ctx, r.x, r.y, r.w, r.h, 12, on ? 'rgba(48,32,22,0.92)' : 'rgba(248,238,216,0.72)');
      ctx.strokeStyle = on ? 'rgba(201,151,63,0.95)' : 'rgba(96,70,44,0.4)';
      ctx.lineWidth = on ? 2.5 : 1.5;
      roundRect(ctx, r.x + 1, r.y + 1, r.w - 2, r.h - 2, 11);
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = on ? '#f6ecd2' : '#4a3424';
      ctx.font = 'bold 20px ' + FONT;
      ctx.fillText(diffs[i].name, r.x + r.w / 2, r.y + r.h / 2 - 6);
      ctx.fillStyle = on ? 'rgba(228,198,136,0.9)' : 'rgba(110,84,56,0.7)';
      ctx.font = '11px ' + FONT;
      ctx.fillText(diffs[i].sub, r.x + r.w / 2, r.y + r.h / 2 + 12);
      ctx.restore();
    }

    // 主要按钮
    this.drawButton(L.start, '开始突围', {
      primary: true, sub: '6 波 · 1 首领 · 三选一'
    }, function () {});

    // 玩法说明
    this.drawButton(L.howto, '玩法说明', { small: true });

    // 纪录：最高军功 / 最快通关 / 最佳评级（按当前难度）
    var rec = (app.records && app.records[app.difficultyId]) || { best: 0, bestTime: 0, bestRating: '' };
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(80,58,40,0.8)';
    ctx.font = '13px ' + FONT;
    var timeTxt = rec.bestTime ? (Math.floor(rec.bestTime / 60) + ':' + (rec.bestTime % 60 < 10 ? '0' : '') + (rec.bestTime % 60).toFixed(1)) : '--';
    ctx.fillText('最高军功 ' + rec.best + '　·　最快通关 ' + timeTxt + '　·　最佳 ' + (rec.bestRating || '--'), 360, 1070);
    ctx.fillStyle = 'rgba(110,86,60,0.55)';
    ctx.font = '11px ' + FONT;
    ctx.fillText('原创程序化美术 · 非商业玩法切片 · 无真实广告/支付', 360, 1210);
    ctx.restore();

    this.drawAudioButton(L.audio, app.audioEnabled);
    this.drawSettingsButton(L.settings);
  };

  Renderer.prototype.drawSettingsButton = function (c) {
    var ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(52,38,28,0.5)';
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(246,236,214,0.7)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(248,240,222,0.95)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(c.x, c.y, 8, 0, TAU);
    ctx.stroke();
    for (var i = 0; i < 6; i++) {
      var a = i * Math.PI / 3;
      ctx.beginPath();
      ctx.moveTo(c.x + Math.cos(a) * 8, c.y + Math.sin(a) * 8);
      ctx.lineTo(c.x + Math.cos(a) * 12, c.y + Math.sin(a) * 12);
      ctx.stroke();
    }
    ctx.restore();
  };

  Renderer.prototype.drawSettings = function (app) {
    var ctx = this.ctx;
    var S = Layout.L.settings;
    var p = S.panel;
    ctx.save();
    ctx.fillStyle = 'rgba(24,18,13,0.72)';
    ctx.fillRect(0, 0, 720, 1280);
    this.drawPanel(p.x, p.y, p.w, p.h, '设 置');

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(96,70,44,0.8)';
    ctx.font = '13px ' + FONT;
    ctx.textBaseline = 'middle';
    ctx.fillText('按需开关，降低长时间游玩的干扰', 360, 462);

    var rows = [
      { key: 'audio', rect: S.audio, label: '音效', desc: '程序化音效与预警提示音' },
      { key: 'shake', rect: S.shake, label: '屏幕震动', desc: '受击/首领技能的镜头震动' },
      { key: 'damage', rect: S.damage, label: '伤害数字', desc: '关闭后仅保留血条与刀光' }
    ];
    ctx.textAlign = 'left';
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      var cy = row.rect.y + row.rect.h / 2;
      ctx.fillStyle = '#3a281c';
      ctx.font = 'bold 21px ' + FONT;
      ctx.fillText(row.label, p.x + 42, cy - 8);
      ctx.fillStyle = 'rgba(96,72,48,0.75)';
      ctx.font = '12px ' + FONT;
      ctx.fillText(row.desc, p.x + 42, cy + 14);

      var on = app.settings[row.key] !== false;
      var r = row.rect;
      fillRound(ctx, r.x, r.y, r.w, r.h, r.h / 2, on ? 'rgba(163,52,42,0.92)' : 'rgba(150,130,108,0.32)');
      ctx.strokeStyle = on ? 'rgba(120,34,26,0.9)' : 'rgba(110,90,70,0.5)';
      ctx.lineWidth = 1.5;
      roundRect(ctx, r.x, r.y, r.w, r.h, r.h / 2);
      ctx.stroke();
      var knobX = on ? r.x + r.w - r.h / 2 : r.x + r.h / 2;
      ctx.fillStyle = '#f8eed8';
      ctx.beginPath();
      ctx.arc(knobX, cy, r.h / 2 - 4, 0, TAU);
      ctx.fill();
      ctx.fillStyle = on ? 'rgba(248,238,216,0.95)' : 'rgba(80,60,44,0.8)';
      ctx.font = 'bold 12px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText(on ? '开' : '关', on ? r.x + 26 : r.x + r.w - 26, cy);
      ctx.textAlign = 'left';
    }

    this.drawButton(S.close, '完成', { primary: true });
    ctx.fillStyle = 'rgba(120,92,64,0.6)';
    ctx.font = '11px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('设置保存在本地（浏览器 localStorage / 抖音 storage）', 360, 872);
    ctx.restore();
  };

  Renderer.prototype.drawButton = function (rect, label, opt, cb) {
    opt = opt || {};
    var ctx = this.ctx;
    var x = rect.x, y = rect.y, w = rect.w, h = rect.h;
    var grd = ctx.createLinearGradient(0, y, 0, y + h);
    if (opt.primary) {
      grd.addColorStop(0, '#3d2b20');
      grd.addColorStop(1, '#241a13');
    } else {
      grd.addColorStop(0, 'rgba(250,242,224,0.92)');
      grd.addColorStop(1, 'rgba(232,214,182,0.92)');
    }
    ctx.save();
    ctx.shadowColor = 'rgba(40,28,18,0.25)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 4;
    fillRound(ctx, x, y, w, h, opt.small ? 22 : 14, grd);
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = opt.primary ? 'rgba(201,151,63,0.9)' : 'rgba(90,66,44,0.55)';
    ctx.lineWidth = 2;
    roundRect(ctx, x + 1, y + 1, w - 2, h - 2, opt.small ? 21 : 13);
    ctx.stroke();
    ctx.fillStyle = opt.primary ? '#f7edd6' : '#4a3424';
    ctx.font = 'bold ' + (opt.small ? 20 : 26) + 'px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + h / 2 + (opt.sub ? -7 : 0));
    if (opt.sub) {
      ctx.fillStyle = 'rgba(232,200,120,0.85)';
      ctx.font = '12px ' + FONT;
      ctx.fillText(opt.sub, x + w / 2, y + h / 2 + 18);
    }
    ctx.restore();
    if (typeof cb === 'function') cb();
  };

  Renderer.prototype.drawAudioButton = function (c, enabled) {
    var ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(52,38,28,0.5)';
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(246,236,214,0.7)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(248,240,222,0.95)';
    ctx.fillStyle = 'rgba(248,240,222,0.95)';
    ctx.lineWidth = 2;
    // 小喇叭
    ctx.beginPath();
    ctx.moveTo(c.x - 9, c.y - 4);
    ctx.lineTo(c.x - 4, c.y - 4);
    ctx.lineTo(c.x + 1, c.y - 9);
    ctx.lineTo(c.x + 1, c.y + 9);
    ctx.lineTo(c.x - 4, c.y + 4);
    ctx.lineTo(c.x - 9, c.y + 4);
    ctx.closePath();
    ctx.fill();
    if (enabled) {
      ctx.beginPath();
      ctx.arc(c.x + 3, c.y, 7, -0.8, 0.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(c.x + 3, c.y, 12, -0.7, 0.7);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#d07a5f';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(c.x + 5, c.y - 7);
      ctx.lineTo(c.x + 15, c.y + 7);
      ctx.moveTo(c.x + 15, c.y - 7);
      ctx.lineTo(c.x + 5, c.y + 7);
      ctx.stroke();
    }
    ctx.restore();
  };

  Renderer.prototype.drawTutorial = function (app) {
    var ctx = this.ctx;
    this.drawBackdrop(app.core);
    ctx.save();
    ctx.fillStyle = 'rgba(30,22,16,0.55)';
    ctx.fillRect(0, 0, 720, 1280);

    fillRound(ctx, 42, 190, 636, 986, 24, 'rgba(244,234,212,0.98)');
    ctx.strokeStyle = 'rgba(90,62,40,0.6)';
    ctx.lineWidth = 2.5;
    roundRect(ctx, 42, 190, 636, 986, 24);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#3a281c';
    ctx.font = 'bold 42px ' + FONT;
    ctx.textBaseline = 'middle';
    ctx.fillText('长坂突围 · 军令', 360, 270);

    ctx.strokeStyle = 'rgba(163,52,42,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(230, 312);
    ctx.lineTo(490, 312);
    ctx.stroke();

    var items = [
      { n: '一', t: '拖动屏幕移动赵云', d: '长枪会自动横扫身边敌人，无需连点；技能可边拖边按。' },
      { n: '二', t: '阿斗会跟着你，也会被追杀', d: '头顶「幼」标记的敌人专门追阿斗；阿斗残血会亮红环。' },
      { n: '三', t: '三个技能各有用处', d: '突刺穿阵、护心镜挡箭、威喝把敌人从阿斗身边拉走。' },
      { n: '四', t: '三选一有得有失', d: '进攻更快但更脆、生存更稳、护幼更安心；每波压力有起伏。' }
    ];
    ctx.textAlign = 'left';
    for (var i = 0; i < items.length; i++) {
      var y = 366 + i * 150;
      ctx.fillStyle = 'rgba(163,52,42,0.9)';
      ctx.beginPath();
      ctx.arc(104, y + 12, 22, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#f4e6c8';
      ctx.font = 'bold 18px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText(items[i].n, 104, y + 13);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#3a281c';
      ctx.font = 'bold 22px ' + FONT;
      ctx.fillText(items[i].t, 146, y + 4);
      ctx.fillStyle = 'rgba(82,62,44,0.86)';
      ctx.font = '15px ' + FONT;
      this.wrapText(items[i].d, 146, y + 38, 470, 24, 2);
    }

    this.drawButton(Layout.L.tutorial.go, '开始突围', { primary: true });
    this.drawButton(Layout.L.tutorial.back, '返回', { small: true });
    ctx.restore();
  };

  Renderer.prototype.wrapText = function (text, x, y, maxW, lineH, maxLines) {
    var ctx = this.ctx;
    var line = '';
    var lines = 0;
    for (var i = 0; i < text.length; i++) {
      var test = line + text[i];
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, x, y);
        line = text[i];
        lines++;
        y += lineH;
        if (lines >= maxLines - 1) break;
      } else {
        line = test;
      }
    }
    if (line && lines < maxLines) ctx.fillText(line, x, y);
  };

  /* ------------------------------ 暂停 / 升级 / 结算 ------------------------------ */

  Renderer.prototype.drawPanel = function (x, y, w, h, title) {
    var ctx = this.ctx;
    ctx.save();
    fillRound(ctx, x, y, w, h, 22, 'rgba(244,234,212,0.985)');
    ctx.strokeStyle = 'rgba(80,56,38,0.55)';
    ctx.lineWidth = 2.5;
    roundRect(ctx, x, y, w, h, 22);
    ctx.stroke();
    if (title) {
      ctx.fillStyle = '#3a281c';
      ctx.font = 'bold 34px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, x + w / 2, y + 62);
    }
    ctx.restore();
  };

  Renderer.prototype.drawPause = function (app) {
    var ctx = this.ctx;
    var L = Layout.L.pauseMenu;
    ctx.save();
    ctx.fillStyle = 'rgba(28,20,14,0.60)';
    ctx.fillRect(0, 0, 720, 1280);

    this.drawPanel(150, 470, 420, 420, '暂 停');
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(90,66,44,0.8)';
    ctx.font = '14px ' + FONT;
    ctx.fillText('长坂坡上，且歇一息', 360, 568);
    var route = app.core.buildRoute();
    ctx.fillStyle = 'rgba(110,80,52,0.7)';
    ctx.font = '11px ' + FONT;
    ctx.fillText('路线 ' + route.name + ' · 进 ' + route.counts.attack + ' / 守 ' + route.counts.defense + ' / 护 ' + route.counts.escort, 360, 590);

    this.drawButton(L.resume, '继续战斗', { primary: true });
    this.drawButton(L.restart, '重新开始', { small: true });
    this.drawButton(L.home, '返回首页', { small: true });
    this.drawAudioButton(L.audio, app.audioEnabled);
    this.drawSettingsButton(L.settings);
    ctx.restore();
  };

  Renderer.prototype.drawUpgrade = function (app) {
    var ctx = this.ctx;
    var core = app.core;
    ctx.save();
    ctx.fillStyle = 'rgba(26,18,13,0.68)';
    ctx.fillRect(0, 0, 720, 1280);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f4e6c8';
    ctx.font = 'bold 40px ' + FONT;
    ctx.textBaseline = 'middle';
    ctx.fillText('择 一 精 进', 360, 300);
    ctx.fillStyle = 'rgba(226,200,150,0.85)';
    ctx.font = '15px ' + FONT;
    ctx.fillText('第 ' + core.wave + ' 波已破 · 有得有失，按路线取舍', 360, 342);
    var routeNow = core.buildRoute();
    ctx.fillStyle = 'rgba(232,200,140,0.7)';
    ctx.font = '12px ' + FONT;
    ctx.fillText('当前路线 ' + routeNow.name + '（进 ' + routeNow.counts.attack + ' / 守 ' + routeNow.counts.defense + ' / 护 ' + routeNow.counts.escort + '）', 360, 364);

    var catNames = { attack: '进攻', defense: '生存', escort: '护幼' };
    var catColors = { attack: '#a3342a', defense: '#3d6484', escort: '#8a6a20' };
    for (var i = 0; i < core.upgradeChoices.length; i++) {
      var id = core.upgradeChoices[i];
      var up = null;
      for (var j = 0; j < Config.UPGRADES.length; j++) {
        if (Config.UPGRADES[j].id === id) { up = Config.UPGRADES[j]; break; }
      }
      if (!up) continue;
      var r = Layout.upgradeCardRect(i);
      var hover = app.hoverUpgrade === i;
      ctx.save();
      if (hover) {
        ctx.translate(0, -3);
      }
      fillRound(ctx, r.x, r.y, r.w, r.h, 16, hover ? 'rgba(252,244,226,1)' : 'rgba(246,236,216,0.98)');
      ctx.strokeStyle = catColors[up.cat] || '#5a3a24';
      ctx.lineWidth = hover ? 3.5 : 2;
      roundRect(ctx, r.x + 1, r.y + 1, r.w - 2, r.h - 2, 15);
      ctx.stroke();
      // 左侧色条
      fillRound(ctx, r.x + 14, r.y + 16, 8, r.h - 32, 4, catColors[up.cat] || '#5a3a24');
      // 印章
      ctx.fillStyle = catColors[up.cat] || '#5a3a24';
      ctx.beginPath();
      ctx.arc(r.x + 86, r.y + 62, 34, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#f8eed8';
      ctx.font = 'bold 30px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(up.glyph, r.x + 86, r.y + 64);
      // 文案
      ctx.textAlign = 'left';
      ctx.fillStyle = '#38261a';
      ctx.font = 'bold 27px ' + FONT;
      ctx.fillText(up.name, r.x + 140, r.y + 44);
      ctx.fillStyle = catColors[up.cat] || '#5a3a24';
      ctx.font = 'bold 13px ' + FONT;
      ctx.fillText(catNames[up.cat] || '', r.x + 148, r.y + 74);
      // 收益
      ctx.fillStyle = 'rgba(52,90,62,0.95)';
      ctx.font = 'bold 15px ' + FONT;
      ctx.fillText('＋ ' + up.up, r.x + 140, r.y + 105);
      // 代价
      ctx.fillStyle = 'rgba(150,52,40,0.92)';
      ctx.font = '14px ' + FONT;
      ctx.fillText('－ ' + up.down, r.x + 140, r.y + 134);
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(130,96,62,0.6)';
      ctx.font = '12px ' + FONT;
      ctx.fillText('点击选择', r.x + r.w - 22, r.y + r.h - 14);
      ctx.restore();
    }
    ctx.restore();
  };

  Renderer.prototype.drawResult = function (app, win) {
    var ctx = this.ctx;
    var core = app.core;
    var rating = core.ratingInfo();
    var letter = rating.letter;
    var ratingColor = letter === 'S' ? '#b3301f' : letter === 'A' ? '#a3342a' : letter === 'B' ? '#8a6a20' : letter === 'C' ? '#6a6a5a' : '#5a4a3a';
    var sourceText = {
      arrow: '阿斗被流矢射中，最后一命耗尽',
      spear: '阿斗被枪兵追上，最后一命耗尽',
      charge: '阿斗被轻骑冲锋撞倒',
      boss: '阿斗被都督贴身击倒',
      sweep: '阿斗被都督横扫波及',
      slam: '阿斗被盾卫的盾击波及',
      shield: '阿斗被盾卫贴身击倒',
      shieldBreak: '阿斗受创过重',
      unknown: '阿斗受创过重'
    };
    var loseDetail = sourceText[core.lastAdouSource] || '阿斗受创过重';
    ctx.save();
    ctx.fillStyle = win ? 'rgba(28,22,14,0.62)' : 'rgba(34,14,12,0.70)';
    ctx.fillRect(0, 0, 720, 1280);

    this.drawPanel(90, 300, 540, 780, win ? '突 围 成 功' : '护 幼 失 守');

    ctx.textAlign = 'center';
    ctx.fillStyle = win ? 'rgba(120,88,36,0.95)' : 'rgba(140,44,34,0.95)';
    ctx.font = 'bold 17px ' + FONT;
    ctx.textBaseline = 'middle';
    ctx.fillText(win ? '长坂坡上，银枪破阵，阿斗无恙' : (core.lastLoseReason === 'adou' ? loseDetail : '赵云力竭，突围失败'), 360, 400);
    ctx.fillStyle = 'rgba(110,84,58,0.8)';
    ctx.font = '12px ' + FONT;
    ctx.fillText('难度 ' + (Config.getDifficulty(core.difficultyId).name) + ' · 路线 ' + core.buildRoute().name +
      ' · 进 ' + core.buildTags.attack + ' / 守 ' + core.buildTags.defense + ' / 护 ' + core.buildTags.escort, 360, 426);

    // 评级印章
    ctx.save();
    ctx.fillStyle = ratingColor;
    ctx.globalAlpha = 0.92;
    ctx.beginPath();
    ctx.arc(205, 486, 40, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(248,238,214,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(205, 486, 40, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = '#f8eed8';
    ctx.font = 'bold 46px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText(letter, 205, 488);
    ctx.fillStyle = 'rgba(110,84,58,0.75)';
    ctx.font = '11px ' + FONT;
    ctx.fillText(win ? '通关评级' : '未通关评级', 205, 542);
    ctx.restore();

    // 统计
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(70,50,34,0.92)';
    ctx.font = 'bold 22px ' + FONT;
    ctx.fillText('军功 ' + core.score, 268, 462);
    var t = Math.floor(core.time);
    var mm = Math.floor(t / 60);
    var ss = t % 60;
    ctx.font = '14px ' + FONT;
    ctx.fillStyle = 'rgba(92,70,50,0.85)';
    ctx.fillText('时间 ' + mm + ':' + (ss < 10 ? '0' : '') + ss + '　·　斩敌 ' + core.killCount + '　·　第 ' + core.wave + ' 波', 268, 496);
    ctx.fillText('阿斗 ' + core.adou.hearts + '/' + core.adou.max + ' 命　·　赵云 ' + Math.ceil(core.player.hp) + '/' + core.stats.maxHp, 268, 524);

    // 本地纪录（当前难度）
    var rec = (app.records && app.records[core.difficultyId]) || { best: 0, bestTime: 0, bestRating: '' };
    var fastest = rec.bestTime ? (Math.floor(rec.bestTime / 60) + '分' + (rec.bestTime % 60).toFixed(1) + '秒') : '--';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(96,72,48,0.85)';
    ctx.font = '13px ' + FONT;
    ctx.fillText('本难度纪录：最高军功 ' + rec.best + '　·　最快通关 ' + fastest + '　·　最佳 ' + (rec.bestRating || '--'), 360, 566);

    if (app.newRecord) {
      ctx.fillStyle = 'rgba(163,52,42,0.95)';
      ctx.font = 'bold 16px ' + FONT;
      ctx.fillText('新纪录！', 360, 594);
    } else if (!win && core.lastLoseReason === 'adou') {
      ctx.fillStyle = 'rgba(140,90,50,0.85)';
      ctx.font = '12px ' + FONT;
      ctx.fillText('提示：威喝能把追阿斗的敌人拉走，护心镜可挡箭', 360, 594);
    }

    var R = Layout.L.result;
    if (win) {
      this.drawButton(R.restart, '再来一局', { primary: true, sub: 'R 键快速重开' });
      this.drawButton(R.home, '返回首页', { small: true });
      if (!app.adCoinsUsed) {
        this.drawButton({ x: 140, y: 760, w: 440, h: 46 }, '看广告 · 军功翻倍（Mock）', { small: true });
      }
    } else {
      if (!core.reviveUsed) {
        this.drawButton(R.revive, '看广告 · 原地复活（Mock）', { primary: true });
      } else if (!app.adCoinsUsed) {
        this.drawButton(R.adCoins, '看广告 · 军功翻倍（Mock）', { small: true });
      }
      this.drawButton(R.restart, '重新突围', { small: true, sub: 'R 键快速重开' });
      this.drawButton(R.home, '返回首页', { small: true });
    }

    ctx.fillStyle = 'rgba(120,92,64,0.55)';
    ctx.font = '11px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('Mock 商业化：模拟倒计时，不请求真实广告，不产生支付', 360, 1062);
    ctx.restore();
  };

  Renderer.prototype.drawMockAd = function (app) {
    var ctx = this.ctx;
    var ad = app.mockAd;
    ctx.save();
    ctx.fillStyle = 'rgba(12,10,8,0.90)';
    ctx.fillRect(0, 0, 720, 1280);
    this.drawPanel(100, 320, 520, 730, '模拟广告');

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(163,52,42,0.9)';
    ctx.font = 'bold 16px ' + FONT;
    ctx.textBaseline = 'middle';
    ctx.fillText('MOCK · 不接入真实广告 SDK', 360, 428);

    // 播放框
    ctx.fillStyle = 'rgba(52,38,28,0.92)';
    fillRound(ctx, 160, 462, 400, 226, 14, 'rgba(44,32,24,0.92)');
    ctx.strokeStyle = 'rgba(201,151,63,0.6)';
    ctx.lineWidth = 2;
    roundRect(ctx, 160, 462, 400, 226, 14);
    ctx.stroke();

    var remain = Math.max(0, Math.ceil(ad.remain || 0));
    ctx.fillStyle = '#f2e4c4';
    ctx.font = 'bold 46px ' + FONT;
    ctx.fillText(remain > 0 ? String(remain) : '✓', 360, 552);
    ctx.fillStyle = 'rgba(226,200,150,0.8)';
    ctx.font = '15px ' + FONT;
    ctx.fillText(ad.kind === 'revive' ? '复活奖励准备中' : '军功翻倍奖励准备中', 360, 600);

    // 进度条
    ctx.fillStyle = 'rgba(240,230,208,0.25)';
    fillRound(ctx, 200, 632, 320, 8, 4, 'rgba(240,230,208,0.25)');
    fillRound(ctx, 200, 632, 320 * clamp(1 - remain / (ad.total || 3), 0, 1), 8, 4, '#c6973f');

    ctx.fillStyle = 'rgba(120,92,64,0.8)';
    ctx.font = '13px ' + FONT;
    ctx.fillText('真实产品需接入抖音激励视频并校验回调', 360, 724);
    ctx.fillText('此处仅演示商业化占位与奖励发放', 360, 748);

    if (remain <= 0) {
      this.drawButton(Layout.L.mockAd.skip, '领取奖励', { primary: true });
    }
    ctx.restore();
  };

  Renderer.prototype.drawToast = function (app) {
    if (!app.toast || app.toast.t <= 0) return;
    if (app.settingsOpen) return;
    if (app.mockAd && app.mockAd.active) return;
    if (app.core && (app.core.state === 'win' || app.core.state === 'lose' || app.core.state === 'paused')) return;
    var ctx = this.ctx;
    var alpha = clamp(app.toast.t / 0.3, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    var text = app.toast.text;
    ctx.font = '15px ' + FONT;
    var w = Math.min(560, ctx.measureText(text).width + 56);
    fillRound(ctx, 360 - w / 2, 986, w, 44, 22, 'rgba(42,30,22,0.86)');
    ctx.fillStyle = '#f4e6c8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 360, 1009);
    ctx.restore();
  };

  return { Renderer: Renderer };
});

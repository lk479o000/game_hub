/**
 * Canvas 渲染层：原创手绘卡通风格（俯视森林 / 篝火 / 守夜人 / 苔团小怪）。
 * 只读取 app 与 battle 的公开状态，不修改规则。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('../core/config'), require('./layout'), require('../core/rng'));
  } else {
    root.EmberWatch = root.EmberWatch || {};
    root.EmberWatch.Painter = factory(
      root.EmberWatch.Config,
      root.EmberWatch.Layout,
      root.EmberWatch.Rng
    );
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (C, UI, Rng) {
  'use strict';

  var W = C.WIDTH;
  var H = C.HEIGHT;
  var P = C.COLORS;

  /* ------------------------------ 基础工具 ------------------------------ */

  function font(size, weight) {
    return (weight || '600') + ' ' + size + 'px "Noto Sans CJK SC","PingFang SC","Microsoft YaHei",sans-serif';
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    var radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function fillRoundRect(ctx, x, y, w, h, r, fill) {
    roundRectPath(ctx, x, y, w, h, r);
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function strokeRoundRect(ctx, x, y, w, h, r, stroke, width) {
    roundRectPath(ctx, x, y, w, h, r);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width || 1;
    ctx.stroke();
  }

  function txt(ctx, str, x, y, size, color, align, weight, stroke) {
    ctx.font = font(size, weight || '600');
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    if (stroke) {
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = stroke;
      ctx.strokeText(str, x, y);
    }
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }

  function alphaColor(hex, alpha) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var r = parseInt(h.substring(0, 2), 16);
    var g = parseInt(h.substring(2, 4), 16);
    var b = parseInt(h.substring(4, 6), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  /* ------------------------------ 静态装饰 ------------------------------ */

  var deco = buildDecor();

  function buildDecor() {
    var rng = new Rng(20241214);
    var blades = [];
    var patches = [];
    var stones = [];
    var fireflies = [];
    var i;
    for (i = 0; i < 150; i++) {
      blades.push({
        x: rng.range(0, W),
        y: rng.range(100, H),
        len: rng.range(3, 8),
        angle: rng.range(-0.6, 0.6),
        tone: rng.int(3)
      });
    }
    for (i = 0; i < 16; i++) {
      patches.push({
        x: rng.range(10, W - 10),
        y: rng.range(90, H - 40),
        rx: rng.range(24, 80),
        ry: rng.range(12, 40),
        alpha: rng.range(0.03, 0.08)
      });
    }
    for (i = 0; i < 10; i++) {
      stones.push({
        x: rng.range(16, W - 16),
        y: rng.range(120, H - 70),
        r: rng.range(2, 5),
        tone: rng.int(2)
      });
    }
    for (i = 0; i < 16; i++) {
      fireflies.push({
        x: rng.range(20, W - 20),
        y: rng.range(120, H - 110),
        phase: rng.range(0, Math.PI * 2),
        speed: rng.range(0.25, 0.65),
        radius: rng.range(1.2, 2.6)
      });
    }
    return { blades: blades, patches: patches, stones: stones, fireflies: fireflies };
  }

  /* ------------------------------ 背景 ------------------------------ */

  var bgCache = null;

  function groundPaint(ctx) {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#4f6f31');
    g.addColorStop(0.32, '#3d5823');
    g.addColorStop(0.72, '#30471b');
    g.addColorStop(1, '#203213');
    ctx.fillStyle = g;
    ctx.fillRect(-24, -24, W + 48, H + 48);

    // 中央暖光
    var pool = ctx.createRadialGradient(UI.center.x, UI.center.y - 10, 50, UI.center.x, UI.center.y, 380);
    pool.addColorStop(0, 'rgba(190,215,120,0.18)');
    pool.addColorStop(0.55, 'rgba(130,160,70,0.06)');
    pool.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = pool;
    ctx.fillRect(0, 0, W, H);

    var i;
    for (i = 0; i < deco.patches.length; i++) {
      var patch = deco.patches[i];
      ctx.fillStyle = 'rgba(16,30,10,' + patch.alpha + ')';
      ctx.beginPath();
      ctx.ellipse(patch.x, patch.y, patch.rx, patch.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 草叶
    for (i = 0; i < deco.blades.length; i++) {
      var b = deco.blades[i];
      var tone = b.tone === 0 ? 'rgba(126,160,78,0.32)'
        : (b.tone === 1 ? 'rgba(88,122,52,0.38)' : 'rgba(54,80,34,0.45)');
      ctx.strokeStyle = tone;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x + Math.sin(b.angle) * b.len, b.y - Math.cos(b.angle) * b.len);
      ctx.stroke();
    }

    // 小石头
    for (i = 0; i < deco.stones.length; i++) {
      var s = deco.stones[i];
      ctx.fillStyle = s.tone === 0 ? 'rgba(104,108,88,0.55)' : 'rgba(76,78,62,0.55)';
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, s.r, s.r * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(180,186,160,0.22)';
      ctx.beginPath();
      ctx.ellipse(s.x - s.r * 0.25, s.y - s.r * 0.25, s.r * 0.5, s.r * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 棋盘下的踩踏空地
    var dirt = ctx.createRadialGradient(UI.center.x, UI.center.y, 40, UI.center.x, UI.center.y, 215);
    dirt.addColorStop(0, 'rgba(78,62,34,0.34)');
    dirt.addColorStop(0.7, 'rgba(58,48,26,0.22)');
    dirt.addColorStop(1, 'rgba(40,34,18,0)');
    ctx.fillStyle = dirt;
    ctx.beginPath();
    ctx.ellipse(UI.center.x, UI.center.y + 6, 208, 196, 0, 0, Math.PI * 2);
    ctx.fill();

    // 顶部树冠
    var trees = [
      [-18, 18, 1.15], [34, 6, 1.0], [96, 16, 1.2], [162, 0, 0.95],
      [222, 14, 1.25], [292, 4, 1.05], [354, 18, 1.2], [418, 6, 1.0],
      [476, 22, 1.2], [520, 8, 1.1]
    ];
    for (i = 0; i < trees.length; i++) {
      drawTree(ctx, trees[i][0], trees[i][1], trees[i][2], i % 2);
    }

    // 左右边缘树影
    drawTree(ctx, -16, 236, 0.95, 0);
    drawTree(ctx, 496, 262, 1.0, 1);
    drawTree(ctx, -20, 438, 0.85, 1);
    drawTree(ctx, 500, 468, 0.9, 0);
    drawBush(ctx, 26, 162, 0.65);
    drawBush(ctx, 454, 188, 0.6);
    drawBush(ctx, 12, 620, 0.7);
    drawBush(ctx, 470, 596, 0.65);

    // 底部灌木
    drawBush(ctx, 8, 838, 1.3);
    drawBush(ctx, 474, 846, 1.4);
    drawBush(ctx, 60, 862, 1.0);
    drawBush(ctx, 420, 868, 1.05);

    // 暗角
    var vignette = ctx.createRadialGradient(W / 2, H * 0.46, 230, W / 2, H * 0.46, 620);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(0.72, 'rgba(6,14,4,0.28)');
    vignette.addColorStop(1, 'rgba(4,10,3,0.62)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, W, H);
  }

  function drawTree(ctx, x, y, scale, variant) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    // 树干
    ctx.fillStyle = '#2a1d12';
    ctx.beginPath();
    ctx.moveTo(-5, 32);
    ctx.lineTo(-3, 2);
    ctx.lineTo(3, 2);
    ctx.lineTo(6, 32);
    ctx.closePath();
    ctx.fill();
    // 树冠（三层深浅）
    var blobs = [
      [-20, 8, 24], [14, 4, 26], [-2, -12, 28], [26, 16, 20], [-28, 20, 20]
    ];
    var i;
    for (i = 0; i < blobs.length; i++) {
      ctx.fillStyle = variant === 0 ? '#17260f' : '#14230d';
      ctx.beginPath();
      ctx.arc(blobs[i][0], blobs[i][1], blobs[i][2], 0, Math.PI * 2);
      ctx.fill();
    }
    for (i = 0; i < 3; i++) {
      ctx.fillStyle = 'rgba(46,74,32,0.75)';
      ctx.beginPath();
      ctx.arc(blobs[i][0] - 3, blobs[i][1] - 5, blobs[i][2] * 0.62, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(74,104,48,0.35)';
    ctx.beginPath();
    ctx.arc(-4, -20, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBush(ctx, x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#15230e';
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.arc(24, 6, 20, 0, Math.PI * 2);
    ctx.arc(-22, 8, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(43,70,28,0.7)';
    ctx.beginPath();
    ctx.arc(-6, -8, 15, 0, Math.PI * 2);
    ctx.arc(18, -2, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function ensureBackground(app) {
    if (bgCache) return bgCache;
    if (!app || !app.adapter || !app.adapter.createCanvas) return null;
    var canvas = app.adapter.createCanvas();
    if (!canvas) return null;
    canvas.width = W * 2;
    canvas.height = H * 2;
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.scale(2, 2);
    groundPaint(ctx);
    bgCache = canvas;
    return bgCache;
  }

  function drawBackground(ctx, app) {
    var canvas = ensureBackground(app);
    if (canvas) {
      ctx.drawImage(canvas, -20, -20, W + 40, H + 40);
    } else {
      groundPaint(ctx);
    }
  }

  function drawFireflies(ctx, t) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < deco.fireflies.length; i++) {
      var f = deco.fireflies[i];
      var x = f.x + Math.sin(t * f.speed + f.phase) * 16;
      var y = f.y + Math.cos(t * f.speed * 0.7 + f.phase) * 11;
      var glow = 0.25 + 0.4 * (0.5 + 0.5 * Math.sin(t * 1.6 + f.phase));
      ctx.globalAlpha = glow;
      ctx.fillStyle = '#d9f28a';
      ctx.beginPath();
      ctx.arc(x, y, f.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = glow * 0.18;
      ctx.beginPath();
      ctx.arc(x, y, f.radius * 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /* ------------------------------ 篝火 / 火焰 ------------------------------ */

  function flamePath(ctx, cx, baseY, width, height, wobble) {
    ctx.beginPath();
    ctx.moveTo(cx - width / 2, baseY);
    ctx.bezierCurveTo(
      cx - width / 2, baseY - height * 0.42,
      cx - width * 0.2 + wobble, baseY - height * 0.68,
      cx + wobble * 0.6, baseY - height
    );
    ctx.bezierCurveTo(
      cx + width * 0.2 + wobble, baseY - height * 0.68,
      cx + width / 2, baseY - height * 0.42,
      cx + width / 2, baseY
    );
    ctx.quadraticCurveTo(cx, baseY + height * 0.16, cx - width / 2, baseY);
    ctx.closePath();
  }

  function drawFire(ctx, x, y, scale, t, glowScale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // 地面光晕
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var glow = ctx.createRadialGradient(0, -8, 3, 0, -8, 64 * (glowScale || 1));
    glow.addColorStop(0, 'rgba(255,186,90,0.45)');
    glow.addColorStop(0.45, 'rgba(255,126,44,0.18)');
    glow.addColorStop(1, 'rgba(255,90,20,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -8, 64 * (glowScale || 1), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 石圈
    var i;
    for (i = 0; i < 8; i++) {
      var angle = (i / 8) * Math.PI * 2;
      var sx = Math.cos(angle) * 28;
      var sy = Math.sin(angle) * 17 + 5;
      ctx.fillStyle = i % 2 === 0 ? '#6a6555' : '#555146';
      ctx.beginPath();
      ctx.ellipse(sx, sy, 6, 4.2, angle, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(190,184,158,0.4)';
      ctx.beginPath();
      ctx.ellipse(sx - 1.2, sy - 1.2, 3.4, 2.1, angle, 0, Math.PI * 2);
      ctx.fill();
    }

    // 木柴
    ctx.fillStyle = '#3a2717';
    ctx.save();
    ctx.rotate(-0.4);
    fillRoundRect(ctx, -18, -2, 36, 6, 3, '#3a2717');
    ctx.restore();
    ctx.save();
    ctx.rotate(0.45);
    fillRoundRect(ctx, -17, 0, 34, 6, 3, '#4a311c');
    ctx.restore();

    // 火焰三层
    var wob = Math.sin(t * 7.2) * 2.2;
    var wob2 = Math.sin(t * 9.6 + 1.2) * 1.6;
    ctx.fillStyle = 'rgba(255,108,32,0.9)';
    flamePath(ctx, 0, 4, 30, 52 + Math.sin(t * 5) * 4, wob);
    ctx.fill();
    ctx.fillStyle = '#ffb04a';
    flamePath(ctx, 0, 4, 20, 38 + Math.sin(t * 6.4 + 0.6) * 3, wob2);
    ctx.fill();
    ctx.fillStyle = '#ffe8a3';
    flamePath(ctx, 0, 3, 11, 22 + Math.sin(t * 8.4 + 1.4) * 2, wob2 * 0.7);
    ctx.fill();

    // 火星
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < 6; i++) {
      var phase = t * (0.8 + i * 0.13) + i * 2.1;
      var fy = -((phase % 2.4) / 2.4) * 70 - 8;
      var fx = Math.sin(phase * 2.2) * (6 + i * 2);
      ctx.globalAlpha = 0.6 * (1 - (-fy - 8) / 80);
      ctx.fillStyle = i % 2 ? '#ffd68a' : '#ff9a45';
      ctx.beginPath();
      ctx.arc(fx, fy, 1.4 + (i % 3) * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.restore();
  }

  /* ------------------------------ 守夜人 ------------------------------ */

  function drawHero(ctx, x, y, scale, t, opts) {
    opts = opts || {};
    var facing = opts.facing === -1 ? -1 : 1;
    var walk = opts.walk || 0;
    var moving = !!opts.moving;
    var react = (opts.reaction && opts.reactionT > 0) ? opts.reaction : null;
    var phase = moving ? walk * 9 : t * 2.1;
    var bob = moving ? Math.abs(Math.sin(phase)) * 2.2 : Math.sin(t * 2.1) * 1.6;
    var thrust = react === 'monster'
      ? Math.sin(Math.min(1, (1 - (opts.reactionT || 0)) * 2.2) * Math.PI)
      : 0;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale * facing, scale);
    ctx.translate(thrust * 2, bob);

    // 影子
    ctx.fillStyle = 'rgba(10,18,8,0.4)';
    ctx.beginPath();
    ctx.ellipse(0, 24 - bob, 18, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // 长矛（突刺时前送）
    ctx.save();
    ctx.rotate(-0.18 - thrust * 0.5);
    ctx.translate(thrust * 16, 0);
    ctx.strokeStyle = '#6b4a2a';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-15, 20);
    ctx.lineTo(-11, -40);
    ctx.stroke();
    ctx.fillStyle = '#c9d7dd';
    ctx.beginPath();
    ctx.moveTo(-11, -40);
    ctx.lineTo(-16, -52);
    ctx.lineTo(-6, -50);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8d9ba1';
    ctx.beginPath();
    ctx.moveTo(-11, -40);
    ctx.lineTo(-6, -50);
    ctx.lineTo(-9, -44);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 突刺速度线
    if (thrust > 0.25) {
      ctx.save();
      ctx.globalAlpha = thrust * 0.8;
      ctx.strokeStyle = '#dff2ff';
      ctx.lineWidth = 2;
      for (var l = 0; l < 3; l++) {
        ctx.beginPath();
        ctx.moveTo(22 + l * 3, -18 + l * 10);
        ctx.lineTo(34 + thrust * 8 + l * 3, -18 + l * 10);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 披风
    var cloak = ctx.createLinearGradient(0, -26, 0, 24);
    cloak.addColorStop(0, '#4a5f8e');
    cloak.addColorStop(1, '#26324f');
    ctx.fillStyle = cloak;
    ctx.strokeStyle = '#182038';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-5, -18);
    ctx.bezierCurveTo(-20, -8, -22, 14, -18, 22);
    ctx.quadraticCurveTo(0, 28, 18, 22);
    ctx.bezierCurveTo(22, 14, 20, -8, 5, -18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 脚（走路交替）
    var swing = moving ? Math.sin(phase) : 0;
    ctx.fillStyle = '#2b2119';
    ctx.beginPath();
    ctx.ellipse(-7, 23 + Math.max(0, swing) * 2.4, 6, 4, 0, 0, Math.PI * 2);
    ctx.ellipse(7, 23 + Math.max(0, -swing) * 2.4, 6, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // 围巾
    ctx.fillStyle = '#e0a04a';
    ctx.beginPath();
    ctx.ellipse(0, -11, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    var scarfSwing = moving ? Math.sin(phase * 0.8) * 3 : 0;
    ctx.fillStyle = '#c98533';
    ctx.beginPath();
    ctx.moveTo(9, -11);
    ctx.quadraticCurveTo(17 + scarfSwing, -6, 14 + scarfSwing, 4);
    ctx.lineTo(9, 2);
    ctx.quadraticCurveTo(12, -4, 7, -8);
    ctx.closePath();
    ctx.fill();

    // 兜帽
    ctx.fillStyle = '#3c5079';
    ctx.strokeStyle = '#182038';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -20, 14, Math.PI * 0.95, Math.PI * 2.05);
    ctx.quadraticCurveTo(10, -8, 0, -7);
    ctx.quadraticCurveTo(-10, -8, -14, -18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 脸
    ctx.fillStyle = '#f1c9a3';
    ctx.beginPath();
    ctx.ellipse(0, -18, 9.5, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2a1c14';
    ctx.beginPath();
    ctx.arc(-3.6, -19, 1.5, 0, Math.PI * 2);
    ctx.arc(3.6, -19, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(226,120,90,0.5)';
    ctx.beginPath();
    ctx.arc(-5.8, -15.5, 2.2, 0, Math.PI * 2);
    ctx.arc(5.8, -15.5, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // 提灯：经过符印时高举，光变强
    var lanternY = react === 'sigil' ? -26 : 6;
    var lanternX = 19;
    ctx.strokeStyle = '#26324f';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(10, -8);
    ctx.lineTo(17, react === 'sigil' ? -16 : 2);
    ctx.stroke();

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var lg = ctx.createRadialGradient(lanternX, lanternY, 2, lanternX, lanternY, react === 'sigil' ? 40 : 26);
    lg.addColorStop(0, 'rgba(255,220,130,' + (react === 'sigil' ? 0.95 : 0.75) + ')');
    lg.addColorStop(1, 'rgba(255,180,70,0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(lanternX, lanternY, react === 'sigil' ? 40 : 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    fillRoundRect(ctx, 15, lanternY - 5, 8, 10, 2.5, '#f2c766');
    ctx.strokeStyle = '#7a4a1e';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(15.5, lanternY - 4.5, 7, 9);
    ctx.beginPath();
    ctx.arc(19, lanternY - 6, 3, Math.PI, 0);
    ctx.stroke();

    // 另一只手：靠近篝火时向前取暖
    ctx.strokeStyle = '#26324f';
    ctx.beginPath();
    ctx.moveTo(-10, -7);
    if (react === 'campfire') {
      ctx.lineTo(-4, -16);
    } else {
      ctx.lineTo(-14, 3);
    }
    ctx.stroke();

    if (react === 'campfire') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var warm = ctx.createRadialGradient(-2, -12, 2, -2, -12, 30);
      warm.addColorStop(0, 'rgba(255,190,90,0.4)');
      warm.addColorStop(1, 'rgba(255,150,60,0)');
      ctx.fillStyle = warm;
      ctx.beginPath();
      ctx.arc(-2, -12, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  /* ------------------------------ 敌人 ------------------------------ */

  function drawTierAura(ctx, sx, sy, r, tier, t, id) {
    var boss = tier === 'boss';
    var pulse = 0.5 + 0.5 * Math.sin(t * (boss ? 4.5 : 3) + id);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.1 + 0.09 * pulse;
    ctx.fillStyle = boss ? '#d4573f' : '#e0a94f';
    ctx.beginPath();
    ctx.ellipse(sx, sy + r * 0.35, r * (boss ? 2.1 : 1.5), r * (boss ? 1.35 : 0.95),
      0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = boss ? 'rgba(255,140,100,0.55)' : 'rgba(255,214,130,0.42)';
    ctx.lineWidth = boss ? 2 : 1.4;
    ctx.beginPath();
    ctx.ellipse(sx, sy + r * 0.55, r * (boss ? 1.8 : 1.3), r * (boss ? 0.75 : 0.5), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawEnemy(ctx, app, enemy, sx, sy) {
    var t = app.time;
    var r = enemy.radius * UI.worldScale;
    var tier = enemy.tier || 'normal';
    var flash = app.hitFlashes && app.hitFlashes[enemy.id] > t;
    var bob = Math.sin(t * 7 + enemy.id * 1.7) * (enemy.type === 'spore' ? 4 : 1.8);
    var lunge = enemy.atkAnim > 0 ? Math.sin((1 - enemy.atkAnim / 0.34) * Math.PI) * 5 : 0;
    var center = UI.worldToScreen(0, 0);
    var ang = Math.atan2(center.y - sy, center.x - sx);

    if (tier !== 'normal') drawTierAura(ctx, sx, sy, r, tier, t, enemy.id);

    ctx.save();
    ctx.translate(sx + Math.cos(ang) * lunge, sy + Math.sin(ang) * lunge + bob);
    if (enemy.knockAnim > 0) {
      ctx.rotate(Math.sin(enemy.knockAnim * 46) * 0.09);
    }

    // 影子
    ctx.fillStyle = 'rgba(8,16,6,0.42)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.8 - bob, r * 0.9, r * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();

    if (enemy.type === 'runner') drawRunner(ctx, r, enemy, t);
    else if (enemy.type === 'brute') drawBrute(ctx, r, enemy, t);
    else if (enemy.type === 'spore') drawSpore(ctx, r, enemy, t);
    else if (enemy.type === 'shaman') drawShaman(ctx, r, enemy, t);
    else if (enemy.type === 'treant') drawTreant(ctx, r, enemy, t);
    else drawMite(ctx, r, enemy, t);

    // 贴脸燃烧
    if (enemy.state === 'attack') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.3 + 0.2 * Math.sin(t * 12 + enemy.id);
      ctx.fillStyle = '#ff9a45';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.55, r * 0.95, r * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (flash) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.34;
      ctx.fillStyle = '#fff6d8';
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.9, r * 1.02, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();

    // 血条：普通怪受伤后显示，精英/首领常驻
    if (enemy.hp < enemy.maxHp || tier !== 'normal') {
      var ratio = Math.max(0, enemy.hp / enemy.maxHp);
      var bw = Math.max(26, r * 2.3) * (tier === 'boss' ? 1.45 : (tier === 'elite' ? 1.16 : 1));
      var bx = sx - bw / 2;
      var by = sy - r * 1.85 + bob;
      fillRoundRect(ctx, bx - 1, by - 1, bw + 2, 7, 3.5, 'rgba(16,12,8,0.78)');
      var barColor = tier === 'boss' ? '#e2694f'
        : (tier === 'elite' ? '#e8b955' : (ratio > 0.45 ? '#a8d66a' : '#e2834c'));
      fillRoundRect(ctx, bx, by, bw * ratio, 5, 2.5, barColor);
      if (tier !== 'normal') {
        txt(ctx, tier === 'boss' ? '首领' : '精英', sx, by - 9, 8.5,
          tier === 'boss' ? '#ffb49a' : '#ffdd9a', 'center', '700', 'rgba(20,12,6,0.7)');
      }
    }
  }

  function drawMite(ctx, r, enemy, t) {
    // 身体
    var g = ctx.createLinearGradient(0, -r, 0, r);
    g.addColorStop(0, '#8fa84f');
    g.addColorStop(1, '#5b7330');
    ctx.fillStyle = g;
    ctx.strokeStyle = '#2c3a1a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.05, r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // 苔点
    ctx.fillStyle = 'rgba(58,80,32,0.8)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.4, -r * 0.2, r * 0.22, r * 0.14, 0.4, 0, Math.PI * 2);
    ctx.ellipse(r * 0.35, r * 0.25, r * 0.18, r * 0.12, -0.3, 0, Math.PI * 2);
    ctx.fill();
    // 叶子耳朵
    ctx.fillStyle = '#7ea342';
    ctx.strokeStyle = '#2c3a1a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(-r * 0.55, -r * 0.95, r * 0.24, r * 0.5, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(r * 0.5, -r * 0.9, r * 0.22, r * 0.45, 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // 眼睛
    ctx.fillStyle = '#f7f2dd';
    ctx.beginPath();
    ctx.arc(-r * 0.3, -r * 0.15, r * 0.3, 0, Math.PI * 2);
    ctx.arc(r * 0.32, -r * 0.15, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#221b12';
    ctx.beginPath();
    ctx.arc(-r * 0.24, -r * 0.13, r * 0.14, 0, Math.PI * 2);
    ctx.arc(r * 0.38, -r * 0.13, r * 0.14, 0, Math.PI * 2);
    ctx.fill();
    // 嘴
    ctx.strokeStyle = '#2c3a1a';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, r * 0.3, r * 0.28, 0.15, Math.PI - 0.15);
    ctx.stroke();
    // 脚
    ctx.fillStyle = '#4d6429';
    ctx.beginPath();
    ctx.ellipse(-r * 0.5, r * 0.92, r * 0.24, r * 0.14, 0, 0, Math.PI * 2);
    ctx.ellipse(r * 0.5, r * 0.92, r * 0.24, r * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawRunner(ctx, r, enemy, t) {
    var facing = enemy.x >= 0 ? -1 : 1;
    ctx.scale(facing, 1);
    var wag = Math.sin(t * 9 + enemy.id) * 4;
    // 尾巴
    ctx.strokeStyle = '#a85f28';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.8, 0);
    ctx.quadraticCurveTo(-r * 1.5, -r * 0.4 + wag, -r * 1.15, -r * 1.1 + wag);
    ctx.stroke();
    ctx.strokeStyle = '#d98a3f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-r * 0.8, 0);
    ctx.quadraticCurveTo(-r * 1.4, -r * 0.35 + wag, -r * 1.1, -r * 1.0 + wag);
    ctx.stroke();
    // 身体
    var g = ctx.createLinearGradient(0, -r, 0, r);
    g.addColorStop(0, '#e8a258');
    g.addColorStop(1, '#c07430');
    ctx.fillStyle = g;
    ctx.strokeStyle = '#5e3214';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.1, r * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // 耳朵
    ctx.fillStyle = '#c07430';
    ctx.beginPath();
    ctx.moveTo(-r * 0.5, -r * 0.6);
    ctx.lineTo(-r * 0.75, -r * 1.35);
    ctx.lineTo(-r * 0.05, -r * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(r * 0.25, -r * 0.7);
    ctx.lineTo(r * 0.42, -r * 1.3);
    ctx.lineTo(r * 0.75, -r * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 面部
    ctx.fillStyle = '#f2d2a2';
    ctx.beginPath();
    ctx.ellipse(r * 0.45, r * 0.08, r * 0.45, r * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    // 眼睛
    ctx.fillStyle = '#241a10';
    ctx.beginPath();
    ctx.arc(r * 0.28, -r * 0.2, r * 0.11, 0, Math.PI * 2);
    ctx.arc(r * 0.65, -r * 0.16, r * 0.11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8c3a1e';
    ctx.beginPath();
    ctx.arc(r * 0.86, r * 0.1, r * 0.1, 0, Math.PI * 2);
    ctx.fill();
    // 腿
    ctx.strokeStyle = '#8c4f22';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-r * 0.45, r * 0.6);
    ctx.lineTo(-r * 0.5, r * 1.05);
    ctx.moveTo(r * 0.42, r * 0.6);
    ctx.lineTo(r * 0.5, r * 1.05);
    ctx.stroke();
  }

  function drawBrute(ctx, r, enemy, t) {
    var bob = Math.sin(t * 4 + enemy.id) * 1.2;
    ctx.translate(0, bob);
    // 身体
    var g = ctx.createLinearGradient(0, -r, 0, r);
    g.addColorStop(0, '#8d8672');
    g.addColorStop(1, '#5d5748');
    ctx.fillStyle = g;
    ctx.strokeStyle = '#2b2820';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.15, r * 0.92, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // 岩石背甲
    ctx.fillStyle = '#a39a83';
    ctx.strokeStyle = '#3b372d';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-r * 0.9, -r * 0.25);
    ctx.lineTo(-r * 0.5, -r * 0.95);
    ctx.lineTo(r * 0.15, -r * 1.05);
    ctx.lineTo(r * 0.75, -r * 0.55);
    ctx.lineTo(r * 0.55, -r * 0.05);
    ctx.lineTo(-r * 0.2, 0.05 * r);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 裂纹
    ctx.strokeStyle = 'rgba(62,58,46,0.7)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.4, -r * 0.85);
    ctx.lineTo(-r * 0.15, -r * 0.45);
    ctx.lineTo(-r * 0.3, -r * 0.2);
    ctx.moveTo(r * 0.3, -r * 0.75);
    ctx.lineTo(r * 0.2, -r * 0.4);
    ctx.stroke();
    // 脸
    ctx.fillStyle = '#6e6754';
    ctx.strokeStyle = '#2b2820';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.3, r * 0.55, r * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // 眼睛
    ctx.fillStyle = '#e05a3a';
    ctx.beginPath();
    ctx.arc(-r * 0.2, r * 0.22, r * 0.1, 0, Math.PI * 2);
    ctx.arc(r * 0.2, r * 0.22, r * 0.1, 0, Math.PI * 2);
    ctx.fill();
    // 獠牙
    ctx.fillStyle = '#f3ead2';
    ctx.beginPath();
    ctx.moveTo(-r * 0.25, r * 0.52);
    ctx.lineTo(-r * 0.15, r * 0.8);
    ctx.lineTo(-r * 0.05, r * 0.52);
    ctx.closePath();
    ctx.moveTo(r * 0.25, r * 0.52);
    ctx.lineTo(r * 0.15, r * 0.8);
    ctx.lineTo(r * 0.05, r * 0.52);
    ctx.closePath();
    ctx.fill();
    // 手臂
    ctx.fillStyle = '#6e6754';
    ctx.beginPath();
    ctx.ellipse(-r * 1.0, r * 0.25, r * 0.28, r * 0.4, 0.3, 0, Math.PI * 2);
    ctx.ellipse(r * 1.0, r * 0.25, r * 0.28, r * 0.4, -0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSpore(ctx, r, enemy, t) {
    var flap = Math.sin(t * 15 + enemy.id) * 0.55;
    ctx.save();
    ctx.globalAlpha = 0.74;
    ctx.fillStyle = '#c8a6e6';
    ctx.strokeStyle = '#6d4a94';
    ctx.lineWidth = 1.4;
    ctx.save();
    ctx.rotate(-0.5 - flap);
    ctx.beginPath();
    ctx.ellipse(-r * 0.95, -r * 0.35, r * 0.95, r * 0.45, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.rotate(0.5 + flap);
    ctx.beginPath();
    ctx.ellipse(r * 0.95, -r * 0.35, r * 0.95, r * 0.45, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    var g = ctx.createLinearGradient(0, -r, 0, r);
    g.addColorStop(0, '#d8bdf0');
    g.addColorStop(1, '#8c6cb4');
    ctx.fillStyle = g;
    ctx.strokeStyle = '#4c3268';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.62, r * 0.88, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#6d4a94';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-r * 0.2, -r * 0.7);
    ctx.quadraticCurveTo(-r * 0.5, -r * 1.3, -r * 0.9, -r * 1.2);
    ctx.moveTo(r * 0.2, -r * 0.7);
    ctx.quadraticCurveTo(r * 0.5, -r * 1.3, r * 0.9, -r * 1.2);
    ctx.stroke();

    ctx.fillStyle = '#f7f2dd';
    ctx.beginPath();
    ctx.arc(-r * 0.22, -r * 0.1, r * 0.2, 0, Math.PI * 2);
    ctx.arc(r * 0.22, -r * 0.1, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2a1c34';
    ctx.beginPath();
    ctx.arc(-r * 0.2, -r * 0.1, r * 0.1, 0, Math.PI * 2);
    ctx.arc(r * 0.24, -r * 0.1, r * 0.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(210,170,240,0.7)';
    for (var i = 0; i < 4; i++) {
      var a = t * 1.6 + i * 1.9;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 1.5, Math.sin(a * 0.8) * r * 0.9 + r * 0.2, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawShaman(ctx, r, enemy, t) {
    var float = Math.sin(t * 3 + enemy.id) * 2;
    ctx.translate(0, float);

    // 法杖
    ctx.strokeStyle = '#4a3626';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(r * 0.85, r * 1.0);
    ctx.lineTo(r * 0.7, -r * 1.1);
    ctx.stroke();

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var orb = ctx.createRadialGradient(r * 0.7, -r * 1.25, 1, r * 0.7, -r * 1.25, r * 0.85);
    orb.addColorStop(0, 'rgba(210,180,255,0.95)');
    orb.addColorStop(1, 'rgba(120,80,200,0)');
    ctx.fillStyle = orb;
    ctx.beginPath();
    ctx.arc(r * 0.7, -r * 1.25, r * 0.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    var g = ctx.createLinearGradient(0, -r, 0, r);
    g.addColorStop(0, '#6b4f96');
    g.addColorStop(1, '#3c2b5c');
    ctx.fillStyle = g;
    ctx.strokeStyle = '#241a38';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.75, r);
    ctx.quadraticCurveTo(-r * 0.9, -r * 0.4, -r * 0.4, -r * 0.95);
    ctx.quadraticCurveTo(0, -r * 1.25, r * 0.4, -r * 0.95);
    ctx.quadraticCurveTo(r * 0.9, -r * 0.4, r * 0.75, r);
    ctx.quadraticCurveTo(0, r * 1.15, -r * 0.75, r);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1e1530';
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.45, r * 0.42, r * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = '#ffe07a';
    ctx.beginPath();
    ctx.arc(-r * 0.16, -r * 0.46, r * 0.09, 0, Math.PI * 2);
    ctx.arc(r * 0.16, -r * 0.46, r * 0.09, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = '#5a436f';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.5, -r * 0.1);
    ctx.lineTo(-r * 0.95, r * 0.25);
    ctx.stroke();
  }

  function drawTreant(ctx, r, enemy, t) {
    var sway = Math.sin(t * 1.6 + enemy.id) * 0.05;
    ctx.rotate(sway);

    ctx.strokeStyle = '#3f2d1c';
    ctx.lineWidth = r * 0.22;
    ctx.lineCap = 'round';
    for (var i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(0, r * 0.7);
      ctx.lineTo(i * r * 0.45, r * 1.15);
      ctx.stroke();
    }

    var g = ctx.createLinearGradient(-r * 0.5, 0, r * 0.5, 0);
    g.addColorStop(0, '#5a452c');
    g.addColorStop(0.45, '#7a5f3c');
    g.addColorStop(1, '#3f2f1e');
    ctx.fillStyle = g;
    ctx.strokeStyle = '#2a1e12';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-r * 0.55, r * 0.75);
    ctx.lineTo(-r * 0.42, -r * 0.45);
    ctx.lineTo(r * 0.42, -r * 0.45);
    ctx.lineTo(r * 0.55, r * 0.75);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    var blobs = [
      [-r * 0.55, -r * 0.85, r * 0.5],
      [0, -r * 1.15, r * 0.62],
      [r * 0.55, -r * 0.85, r * 0.5]
    ];
    for (i = 0; i < blobs.length; i++) {
      ctx.fillStyle = i === 1 ? '#2f4a26' : '#263d1f';
      ctx.beginPath();
      ctx.arc(blobs[i][0], blobs[i][1], blobs[i][2], 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(86,124,60,0.5)';
    ctx.beginPath();
    ctx.arc(-r * 0.2, -r * 1.25, r * 0.34, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = '#ff6a3a';
    ctx.beginPath();
    ctx.arc(-r * 0.2, -r * 0.3, r * 0.11, 0, Math.PI * 2);
    ctx.arc(r * 0.2, -r * 0.3, r * 0.11, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = '#2a1e12';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.22, r * 0.25);
    ctx.quadraticCurveTo(0, r * 0.42, r * 0.22, r * 0.25);
    ctx.stroke();
  }

  /* ------------------------------ 结界 / 棋盘 ------------------------------ */

  function drawBarrier(ctx, t) {
    var half = C.LEAK_RADIUS * UI.worldScale;
    ctx.save();
    ctx.translate(UI.center.x, UI.center.y);
    ctx.strokeStyle = 'rgba(232,185,85,' + (0.1 + 0.04 * Math.sin(t * 1.6)) + ')';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 11]);
    ctx.lineDashOffset = -t * 14;
    roundRectPath(ctx, -half, -half, half * 2, half * 2, 30);
    ctx.stroke();
    ctx.setLineDash([]);
    // 四角符印
    ctx.fillStyle = 'rgba(232,185,85,0.16)';
    var corners = [[-half, -half], [half, -half], [-half, half], [half, half]];
    for (var i = 0; i < corners.length; i++) {
      ctx.save();
      ctx.translate(corners[i][0], corners[i][1]);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-3, -3, 6, 6);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawBoard(ctx, app) {
    var battle = app.battle;
    var y = UI.board;
    // 底座阴影
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 26;
    ctx.shadowOffsetY = 12;
    fillRoundRect(ctx, y.x - 10, y.y - 10, y.size + 20, y.size + 20, 22, 'rgba(24,20,13,0.78)');
    ctx.restore();
    ctx.strokeStyle = 'rgba(118,92,54,0.6)';
    ctx.lineWidth = 2;
    strokeRoundRect(ctx, y.x - 10, y.y - 10, y.size + 20, y.size + 20, 22, 'rgba(118,92,54,0.6)', 2);

    var mergeable = {};
    var pairs = battle.board.mergeablePairs();
    for (var p = 0; p < pairs.length; p++) {
      mergeable[pairs[p][0]] = true;
      mergeable[pairs[p][1]] = true;
    }

    for (var i = 0; i < 9; i++) {
      var rect = UI.cellRect(i);
      if (battle.board.isCampfire(i)) {
        drawCampfireCell(ctx, rect, app);
      } else {
        drawTile(ctx, rect, i, battle, mergeable, app);
      }
    }

    // 选中框
    if (app.selection !== null && app.selection !== undefined && app.selection >= 0) {
      var sel = UI.cellRect(app.selection);
      strokeRoundRect(ctx, sel.x - 2, sel.y - 2, sel.w + 4, sel.h + 4, 14,
        'rgba(255,235,170,0.95)', 2.5);
    }

    // 拖拽目标高亮
    if (app.drag && app.drag.moved && app.hoverCell >= 0) {
      var hover = UI.cellRect(app.hoverCell);
      var can = battle.board.canMerge(app.drag.from, app.hoverCell)
        || battle.board.at(app.hoverCell) === null;
      strokeRoundRect(ctx, hover.x - 2, hover.y - 2, hover.w + 4, hover.h + 4, 14,
        can ? 'rgba(150,238,150,0.9)' : 'rgba(226,90,76,0.9)', 2.5);
    }

    // 不灭火种：篝火外的火焰领域
    var items = battle.board.items();
    for (var f = 0; f < items.length; f++) {
      if (items[f].item.type !== 'flame') continue;
      var flameStats = C.itemStats('flame', items[f].item.level);
      var fc = UI.worldToScreen(0, 0);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(255,150,70,' + (0.13 + 0.05 * Math.sin(app.time * 2.2)) + ')';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 10]);
      ctx.lineDashOffset = -app.time * 20;
      ctx.beginPath();
      ctx.arc(fc.x, fc.y, flameStats.radius * UI.worldScale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  function drawTile(ctx, rect, index, battle, mergeable, app) {
    var item = battle.board.at(index);
    var t = app.time;

    if (!item) {
      fillRoundRect(ctx, rect.x, rect.y, rect.w, rect.h, 13, '#2b2419');
      strokeRoundRect(ctx, rect.x, rect.y, rect.w, rect.h, 13, 'rgba(86,68,42,0.9)', 1.6);
      fillRoundRect(ctx, rect.x + 3, rect.y + 3, rect.w - 6, rect.h * 0.34, 10, 'rgba(255,255,255,0.035)');
      // 加号
      ctx.strokeStyle = 'rgba(150,126,86,0.75)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(rect.x + rect.w / 2 - 11, rect.y + rect.h / 2);
      ctx.lineTo(rect.x + rect.w / 2 + 11, rect.y + rect.h / 2);
      ctx.moveTo(rect.x + rect.w / 2, rect.y + rect.h / 2 - 11);
      ctx.lineTo(rect.x + rect.w / 2, rect.y + rect.h / 2 + 11);
      ctx.stroke();
      // 价格
      txt(ctx, battle.buyCost() + ' 余烬', rect.x + rect.w / 2, rect.y + rect.h - 13, 9.5,
        'rgba(186,164,120,0.75)', 'center', '600');
      return;
    }

    var def = C.ITEMS[item.type];
    var stats = C.itemStats(item.type, item.level);
    var grad = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h);
    grad.addColorStop(0, def.color);
    grad.addColorStop(0.65, def.dark);
    grad.addColorStop(1, def.dark);

    var pulse = mergeable[index] ? 0.55 + 0.45 * Math.sin(t * 5) : 0;
    roundRectPath(ctx, rect.x, rect.y, rect.w, rect.h, 13);
    ctx.fillStyle = grad;
    ctx.fill();
    if (pulse) {
      // 用描边代替 shadowBlur，低端机上更省
      ctx.save();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = 'rgba(255,226,150,' + (0.3 + pulse * 0.45) + ')';
      ctx.stroke();
      ctx.restore();
    }

    // 内层高光
    fillRoundRect(ctx, rect.x + 3, rect.y + 3, rect.w - 6, rect.h * 0.3, 10, 'rgba(255,255,255,0.12)');
    strokeRoundRect(ctx, rect.x, rect.y, rect.w, rect.h, 13,
      mergeable[index] ? 'rgba(255,226,150,0.9)' : alphaColor(def.accent, 0.4), 1.6);

    // 图标
    drawItemIcon(ctx, item.type, rect.x + rect.w / 2, rect.y + rect.h / 2 - 3, 44, false);

    // 攻击动作（突刺 / 拉弓 / 火环 / 治疗脉冲）
    var anim = app.attackAnims && app.attackAnims[index];
    if (anim) drawAttackAnim(ctx, rect, anim);

    // 等级
    fillRoundRect(ctx, rect.x + 6, rect.y + 6, 29, 16, 8, 'rgba(20,15,9,0.82)');
    txt(ctx, item.level + '阶', rect.x + 20.5, rect.y + 14.5, 9.5, def.accent, 'center', '700');

    // 冷却条
    if (item.cd > 0 && stats.cooldown > 0) {
      var ratio = C.clamp(item.cd / stats.cooldown, 0, 1);
      fillRoundRect(ctx, rect.x + 6, rect.y + rect.h - 8, rect.w - 12, 4, 2, 'rgba(16,12,8,0.55)');
      fillRoundRect(ctx, rect.x + 6, rect.y + rect.h - 8, (rect.w - 12) * (1 - ratio), 4, 2,
        alphaColor(def.accent, 0.85));
    }
  }

  function drawCampfireCell(ctx, rect, app) {
    var battle = app.battle;
    fillRoundRect(ctx, rect.x, rect.y, rect.w, rect.h, 14, '#2a2118');
    strokeRoundRect(ctx, rect.x, rect.y, rect.w, rect.h, 14, 'rgba(140,108,62,0.75)', 2);
    fillRoundRect(ctx, rect.x + 4, rect.y + 4, rect.w - 8, rect.h - 8, 11, 'rgba(58,45,28,0.55)');

    drawFire(ctx, rect.x + rect.w / 2, rect.y + rect.h / 2 + 22, 1.0, app.time, 0.85);

    // 篝火血条
    var ratio = C.clamp(battle.baseHp / battle.maxHp, 0, 1);
    var bw = rect.w - 26;
    var bx = rect.x + 13;
    var by = rect.y + 9;
    fillRoundRect(ctx, bx, by, bw, 6, 3, 'rgba(14,11,7,0.8)');
    fillRoundRect(ctx, bx, by, bw * ratio, 6, 3,
      ratio > 0.35 ? '#8ed46f' : '#e2694f');

    // 月光草治疗脉冲：以篝火为中心的绿色光晕
    for (var cell in app.attackAnims) {
      var anim = app.attackAnims[cell];
      if (anim.type !== 'herb') continue;
      var k = 1 - anim.life / anim.maxLife;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.55 * (1 - k);
      ctx.strokeStyle = '#9cf0a4';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(rect.x + rect.w / 2, rect.y + rect.h / 2, 16 + k * 54, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  /* ------------------------------ 道具图标 ------------------------------ */

  function drawItemIcon(ctx, type, cx, cy, size, faint) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalAlpha = faint ? 0.55 : 1;
    var s = size / 44;
    ctx.scale(s, s);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (type === 'spear') {
      ctx.save();
      ctx.rotate(-0.72);
      fillRoundRect(ctx, -19, -2, 34, 4, 2, '#8a5a30');
      ctx.fillStyle = '#5f3a1c';
      ctx.fillRect(-12, -3.2, 4, 6.4);
      ctx.fillRect(6, -3.2, 4, 6.4);
      ctx.fillStyle = '#d6e6ef';
      ctx.beginPath();
      ctx.moveTo(15, -8);
      ctx.lineTo(28, 0);
      ctx.lineTo(15, 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#9db8c8';
      ctx.beginPath();
      ctx.moveTo(15, 0);
      ctx.lineTo(28, 0);
      ctx.lineTo(15, 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (type === 'bow') {
      ctx.save();
      ctx.rotate(-0.62);
      ctx.strokeStyle = '#f0d594';
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.arc(0, 0, 17, -Math.PI * 0.68, Math.PI * 0.68);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,246,218,0.85)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(13.5, -10.4);
      ctx.lineTo(13.5, 10.4);
      ctx.stroke();
      ctx.strokeStyle = '#b98a44';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(17, 0);
      ctx.stroke();
      ctx.fillStyle = '#ffeec2';
      ctx.beginPath();
      ctx.moveTo(20, 0);
      ctx.lineTo(13, -4);
      ctx.lineTo(13, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (type === 'flame') {
      ctx.save();
      ctx.translate(0, 3);
      ctx.fillStyle = '#ff8a3c';
      flamePath(ctx, 0, 10, 22, 34, Math.sin(1.2) * 1.5);
      ctx.fill();
      ctx.fillStyle = '#ffc35e';
      flamePath(ctx, 0, 9, 14, 24, Math.sin(2.4) * 1.2);
      ctx.fill();
      ctx.fillStyle = '#fff0b8';
      flamePath(ctx, 0, 8, 8, 15, Math.sin(3.4) * 0.8);
      ctx.fill();
      ctx.restore();
    } else if (type === 'herb') {
      ctx.strokeStyle = '#3f8a4c';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, 16);
      ctx.quadraticCurveTo(-2, 2, 0, -8);
      ctx.stroke();
      ctx.fillStyle = '#8fdd8c';
      ctx.strokeStyle = '#2d6b38';
      ctx.lineWidth = 1.2;
      var leaves = [[-9, -8, -0.7], [9, -6, 0.7], [-7, 3, -0.35], [8, 5, 0.4]];
      for (var i = 0; i < leaves.length; i++) {
        ctx.save();
        ctx.translate(leaves[i][0], leaves[i][1]);
        ctx.rotate(leaves[i][2]);
        ctx.beginPath();
        ctx.ellipse(0, 0, 8, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#e6ffcf';
      ctx.beginPath();
      ctx.arc(0, -11, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /* ------------------------------ 战斗场景 ------------------------------ */

  function drawProjectiles(ctx, battle) {
    for (var i = 0; i < battle.projectiles.length; i++) {
      var p = battle.projectiles[i];
      var pos = UI.worldToScreen(p.x, p.y);
      var angle = Math.atan2(p.ty - p.y, p.tx - p.x);
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(angle);
      if (p.kind === 'bow') {
        // 月牙拖尾 + 月牙箭头
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(255,226,150,0.32)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(-6, 0, 8, -1.1, 1.1);
        ctx.stroke();
        ctx.restore();
        ctx.strokeStyle = '#ffe9b8';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-10, 0);
        ctx.lineTo(4, 0);
        ctx.stroke();
        ctx.fillStyle = '#fff3ca';
        ctx.beginPath();
        ctx.arc(5, 0, 3.4, -1.2, 1.2);
        ctx.lineTo(2, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        // 长矛：直线蓝色拖尾
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var trail = ctx.createLinearGradient(-30, 0, 6, 0);
        trail.addColorStop(0, 'rgba(120,190,255,0)');
        trail.addColorStop(0.6, 'rgba(120,190,255,0.35)');
        trail.addColorStop(1, 'rgba(200,235,255,0.9)');
        ctx.strokeStyle = trail;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(-30, 0);
        ctx.lineTo(6, 0);
        ctx.stroke();
        ctx.restore();
        ctx.strokeStyle = '#e8f6ff';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-10, 0);
        ctx.lineTo(5, 0);
        ctx.stroke();
        ctx.fillStyle = '#e8f6ff';
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(3, -3);
        ctx.lineTo(3, 3);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /** 四类符印的独立攻击动作（画在格子上，配合弹道/光环） */
  function drawAttackAnim(ctx, rect, anim) {
    var k = 1 - anim.life / anim.maxLife;
    var cx = rect.x + rect.w / 2;
    var cy = rect.y + rect.h / 2 - 3;
    ctx.save();
    if (anim.type === 'spear') {
      var thrust = Math.sin(Math.min(1, k * 1.5) * Math.PI);
      ctx.translate(cx, cy);
      ctx.rotate(anim.angle);
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(215,239,255,' + (0.75 * (1 - k)) + ')';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(4, 0);
      ctx.lineTo(22 + thrust * 30, 0);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.5 * (1 - k)) + ')';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(8, -3);
      ctx.lineTo(18 + thrust * 26, -3);
      ctx.moveTo(8, 3);
      ctx.lineTo(18 + thrust * 26, 3);
      ctx.stroke();
    } else if (anim.type === 'bow') {
      ctx.translate(cx, cy);
      ctx.rotate(anim.angle);
      ctx.strokeStyle = 'rgba(255,232,170,' + (0.7 * (1 - k)) + ')';
      ctx.lineWidth = 2;
      for (var a = -1; a <= 1; a++) {
        ctx.beginPath();
        ctx.arc(6, a * 7, 12, -0.9, 0.9);
        ctx.stroke();
      }
    } else if (anim.type === 'flame') {
      ctx.strokeStyle = 'rgba(255,160,80,' + (0.6 * (1 - k)) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 18 + k * 26, 0, Math.PI * 2);
      ctx.stroke();
    } else if (anim.type === 'herb') {
      ctx.strokeStyle = 'rgba(150,240,160,' + (0.55 * (1 - k)) + ')';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 20 + k * 22, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBattleScene(ctx, app) {
    var battle = app.battle;
    if (!battle) return;
    drawBarrier(ctx, app.time);
    drawBoard(ctx, app);

    // 敌人按纵坐标排序，靠下的在前面
    var list = battle.enemies.slice().sort(function (a, b) { return a.y - b.y; });
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      var pos = UI.worldToScreen(e.x, e.y);
      drawEnemy(ctx, app, e, pos.x, pos.y);
    }

    var hero = battle.hero;
    if (hero) {
      var heroPos = UI.worldToScreen(hero.x, hero.y);
      var reactionT = hero.reactionTimer > 0
        ? C.clamp(hero.reactionTimer / (C.HERO.pause + 0.24), 0, 1) : 0;
      drawHero(ctx, heroPos.x, heroPos.y, 0.96, app.time, {
        facing: hero.facing,
        walk: hero.walk,
        moving: hero.moving,
        reaction: hero.reaction,
        reactionT: reactionT
      });
      if (app.heroPulse) {
        var pk = app.heroPulse.life / app.heroPulse.maxLife;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = pk * 0.5;
        ctx.strokeStyle = app.heroPulse.kind === 'monster' ? '#ffd08a'
          : (app.heroPulse.kind === 'sigil' ? '#cfe8ff' : '#ffb06a');
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(app.heroPulse.x, app.heroPulse.y - 6, 22 + (1 - pk) * 16, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
    drawProjectiles(ctx, battle);

    // 拖拽幽灵
    if (app.drag && app.drag.moved) {
      var from = UI.cellRect(app.drag.from);
      ctx.save();
      ctx.globalAlpha = 0.4;
      fillRoundRect(ctx, from.x, from.y, from.w, from.h, 13, 'rgba(20,15,9,0.9)');
      ctx.restore();
      var item = battle.board.at(app.drag.from);
      if (item) {
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.5)';
        ctx.shadowBlur = 12;
        ctx.shadowOffsetY = 6;
        var def = C.ITEMS[item.type];
        fillRoundRect(ctx, app.drag.x - 36, app.drag.y - 36, 72, 72, 14, alphaColor(def.dark, 0.92));
        ctx.restore();
        drawItemIcon(ctx, item.type, app.drag.x, app.drag.y - 3, 48, false);
        fillRoundRect(ctx, app.drag.x - 36, app.drag.y - 36, 72, 72, 14, 'rgba(255,255,255,0)');
        strokeRoundRect(ctx, app.drag.x - 36, app.drag.y - 36, 72, 72, 14,
          alphaColor(def.accent, 0.75), 2);
      }
    }
  }

  /* ------------------------------ HUD ------------------------------ */

  function drawCoinIcon(ctx, x, y, r) {
    var g = ctx.createLinearGradient(x, y - r, x, y + r);
    g.addColorStop(0, '#ffe08a');
    g.addColorStop(1, '#c9922e');
    ctx.fillStyle = g;
    ctx.strokeStyle = '#7a5417';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(122,84,23,0.6)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.68, 0, Math.PI * 2);
    ctx.stroke();
    // 小火焰纹
    ctx.fillStyle = '#8a5f1c';
    ctx.beginPath();
    ctx.moveTo(x, y - r * 0.5);
    ctx.quadraticCurveTo(x + r * 0.35, y, x, y + r * 0.4);
    ctx.quadraticCurveTo(x - r * 0.35, y, x, y - r * 0.5);
    ctx.fill();
  }

  function drawHornIcon(ctx, x, y, scale, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // 弯曲的号角管
    ctx.beginPath();
    ctx.moveTo(-12, 5);
    ctx.quadraticCurveTo(-3, 8, 5, 1);
    ctx.stroke();
    // 喇叭口
    ctx.beginPath();
    ctx.moveTo(3, 2);
    ctx.lineTo(13, -6);
    ctx.quadraticCurveTo(15, -4, 14, 1);
    ctx.lineTo(11, 7);
    ctx.quadraticCurveTo(9, 10, 5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(20,16,10,0.35)';
    ctx.beginPath();
    ctx.ellipse(12.5, 0.5, 1.6, 4.6, -0.45, 0, Math.PI * 2);
    ctx.fill();
    // 吹嘴
    fillRoundRect(ctx, -15, 1, 6, 7, 3, color);
    // 声波
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.8;
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.arc(6, 0, 12, -0.75, 0.55);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(5, 0, 17, -0.7, 0.45);
    ctx.globalAlpha = 0.35;
    ctx.stroke();
    ctx.restore();
  }

  function drawHud(ctx, app) {
    var battle = app.battle;
    // 顶部渐变
    var g = ctx.createLinearGradient(0, 0, 0, 148);
    g.addColorStop(0, 'rgba(9,14,7,0.82)');
    g.addColorStop(0.62, 'rgba(9,14,7,0.38)');
    g.addColorStop(1, 'rgba(9,14,7,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, 148);

    // 标题
    txt(ctx, '第 1 夜 · 林间篝火', 18, 30, 15, '#f4e6c6', 'left', '700', 'rgba(12,10,6,0.7)');
    txt(ctx, '最高波次 ' + battle.waveCleared + '/' + C.TOTAL_WAVES, 462, 30, 12, '#e6c479', 'right', '600');
    txt(ctx, '击杀 ' + battle.kills, 164, 30, 9.5, 'rgba(226,212,180,0.55)', 'left', '600');

    // 波次节点
    var track = UI.hud.waveTrack;
    for (var i = 0; i < C.TOTAL_WAVES; i++) {
      var cx = track.x + i * track.spacing;
      if (i > 0) {
        var prevX = track.x + (i - 1) * track.spacing;
        ctx.strokeStyle = i <= battle.waveCleared ? 'rgba(140,196,96,0.75)' : 'rgba(72,66,48,0.8)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(prevX + 12, track.y);
        ctx.lineTo(cx - 12, track.y);
        ctx.stroke();
      }
      var done = i < battle.waveCleared;
      var current = !done && i === Math.min(battle.wave, C.TOTAL_WAVES) - 1
        && battle.state !== 'victory';
      ctx.beginPath();
      ctx.arc(cx, track.y, current ? 12.5 : 11, 0, Math.PI * 2);
      if (done) {
        ctx.fillStyle = '#5f9a46';
        ctx.fill();
        ctx.strokeStyle = '#a8d878';
      } else if (current) {
        var pulse = 0.6 + 0.4 * Math.sin(app.time * 4);
        ctx.fillStyle = '#d9a63f';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,226,150,' + pulse + ')';
        ctx.lineWidth = 2.5;
      } else {
        ctx.fillStyle = '#2b2a20';
        ctx.fill();
        ctx.strokeStyle = 'rgba(110,100,72,0.7)';
        ctx.lineWidth = 1.5;
      }
      ctx.stroke();
      txt(ctx, done ? '✓' : String(i + 1), cx, track.y + 0.5, done ? 12 : 10.5,
        done ? '#16300f' : (current ? '#33240a' : '#9a8c6c'), 'center', '700');
    }

    // 金币
    var coin = UI.hud.coin;
    fillRoundRect(ctx, coin.x, coin.y, coin.w, coin.h, 19, 'rgba(30,24,15,0.9)');
    strokeRoundRect(ctx, coin.x, coin.y, coin.w, coin.h, 19, 'rgba(150,118,64,0.55)', 1.5);
    drawCoinIcon(ctx, coin.x + 22, coin.y + coin.h / 2, 12);
    txt(ctx, String(battle.coins), coin.x + 41, coin.y + coin.h / 2 + 1, 17, '#ffe6a8', 'left', '700');

    // 暂停
    var pause = UI.hud.pause;
    fillRoundRect(ctx, pause.x, pause.y, pause.w, pause.h, 19, 'rgba(30,24,15,0.9)');
    strokeRoundRect(ctx, pause.x, pause.y, pause.w, pause.h, 19, 'rgba(150,118,64,0.5)', 1.2);
    ctx.fillStyle = '#e9d5a6';
    ctx.fillRect(pause.x + 15, pause.y + 12, 3.5, 14);
    ctx.fillRect(pause.x + 22, pause.y + 12, 3.5, 14);

    // 速度
    var speed = UI.hud.speed;
    var active = app.speed > 1;
    fillRoundRect(ctx, speed.x, speed.y, speed.w, speed.h, 19,
      active ? 'rgba(122,88,30,0.95)' : 'rgba(30,24,15,0.9)');
    strokeRoundRect(ctx, speed.x, speed.y, speed.w, speed.h, 19,
      active ? 'rgba(255,214,120,0.85)' : 'rgba(150,118,64,0.55)', 1.4);
    ctx.fillStyle = active ? '#ffe9b0' : '#d8c69c';
    ctx.beginPath();
    ctx.moveTo(speed.x + 20, speed.y + 13);
    ctx.lineTo(speed.x + 27, speed.y + 19);
    ctx.lineTo(speed.x + 20, speed.y + 25);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(speed.x + 28, speed.y + 13);
    ctx.lineTo(speed.x + 35, speed.y + 19);
    ctx.lineTo(speed.x + 28, speed.y + 25);
    ctx.closePath();
    ctx.fill();
    txt(ctx, 'x' + app.speed, speed.x + 55, speed.y + speed.h / 2 + 1, 15,
      active ? '#ffe9b0' : '#d8c69c', 'center', '700');

    // 波次状态（顶部，避免遮挡下方出场的敌人）
    drawWaveStatus(ctx, app);

    // 首领血条
    var boss = battle.boss ? battle.boss() : null;
    if (boss) {
      var bossW = 258;
      var bossX = W / 2 - bossW / 2;
      var bossY = 138;
      fillRoundRect(ctx, bossX - 2, bossY - 2, bossW + 4, 12, 6, 'rgba(14,10,7,0.8)');
      var bossRatio = C.clamp(boss.hp / boss.maxHp, 0, 1);
      var bossGrad = ctx.createLinearGradient(bossX, 0, bossX + bossW, 0);
      bossGrad.addColorStop(0, '#e2694f');
      bossGrad.addColorStop(1, '#f2a15d');
      fillRoundRect(ctx, bossX, bossY, bossW * bossRatio, 8, 4, bossGrad);
      txt(ctx, '首领 · ' + boss.name, W / 2, bossY - 11, 10, '#ffc3a4',
        'center', '700', 'rgba(20,10,6,0.85)');
    }

    // 号角
    drawHornButton(ctx, app);

    // 篝火血球
    drawBaseOrb(ctx, app);

    // 提示
    drawHint(ctx, app);
  }

  function drawHornButton(ctx, app) {
    var h = UI.horn;
    var ready = app.battle.hornCooldown <= 0;
    ctx.save();
    if (ready) {
      ctx.shadowColor = 'rgba(255,196,90,0.55)';
      ctx.shadowBlur = 16;
    }
    fillRoundRect(ctx, h.x - h.r, h.y - h.r, h.r * 2, h.r * 2, h.r, 'rgba(32,26,17,0.92)');
    ctx.restore();
    strokeRoundRect(ctx, h.x - h.r, h.y - h.r, h.r * 2, h.r * 2, h.r,
      ready ? 'rgba(232,185,85,0.75)' : 'rgba(112,96,66,0.55)', 2);

    drawHornIcon(ctx, h.x, h.y - 1, 1.0, ready ? '#f1d190' : 'rgba(170,154,120,0.6)');

    if (!ready) {
      var ratio = app.battle.hornCooldown / C.HORN_COOLDOWN;
      ctx.save();
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r - 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.lineTo(h.x, h.y);
      ctx.closePath();
      ctx.fillStyle = 'rgba(8,10,6,0.62)';
      ctx.fill();
      ctx.restore();
      txt(ctx, Math.ceil(app.battle.hornCooldown) + 's', h.x, h.y, 12, '#e6d6b0', 'center', '700');
    }
    txt(ctx, '号角', h.x, h.y + h.r + 11, 9,
      ready ? 'rgba(240,214,150,0.9)' : 'rgba(170,154,120,0.55)', 'center', '600');
  }

  function drawBaseOrb(ctx, app) {
    var o = UI.baseOrb;
    var battle = app.battle;
    var ratio = C.clamp(battle.baseHp / battle.maxHp, 0, 1);
    var low = ratio < 0.35;
    var color = low ? '#e2644a' : '#8ed46f';
    var colorDark = low ? '#7c241c' : '#2e5c24';

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var glow = ctx.createRadialGradient(o.x, o.y, 8, o.x, o.y, 62);
    glow.addColorStop(0, low ? 'rgba(226,90,70,0.32)' : 'rgba(130,210,100,0.28)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(o.x, o.y, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = 'rgba(18,24,14,0.92)';
    ctx.beginPath();
    ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(150,210,120,0.35)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(o.x, o.y, o.r - 5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(o.x, o.y, o.r - 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
    ctx.stroke();

    drawFire(ctx, o.x, o.y + 11, 0.44, app.time, 0.62);

    txt(ctx, String(Math.ceil(battle.baseHp)), o.x, o.y + 17, 10.5, color, 'center', '700');
    txt(ctx, '篝火', o.x, o.y + o.r + 11, 9.5, 'rgba(226,212,180,0.85)', 'center', '600');
  }

  function drawWaveStatus(ctx, app) {
    var w = UI.hud.waveStatus;
    var battle = app.battle;
    var status = battle.state === 'prep'
      ? Math.max(0, Math.ceil(battle.phaseTimer)) + ' 秒后进攻'
      : '剩余 ' + battle.waveRemaining();
    var text = '第 ' + battle.wave + '/' + C.TOTAL_WAVES + ' 波 · ' + status;
    txt(ctx, text, w.x, w.y, 10.5,
      battle.state === 'prep' ? '#e8c77f' : 'rgba(232,220,190,0.88)',
      'center', '600', 'rgba(10,8,5,0.7)');

    var progress = battle.state === 'prep'
      ? 1 - C.clamp(battle.phaseTimer / (battle.wave === 1 ? C.PREP_FIRST : C.PREP_TIME), 0, 1)
      : battle.waveProgress();
    fillRoundRect(ctx, w.x - w.barW / 2, w.barY, w.barW, 3.5, 2, 'rgba(60,50,32,0.75)');
    fillRoundRect(ctx, w.x - w.barW / 2, w.barY, w.barW * progress, 3.5, 2,
      battle.state === 'prep' ? '#d4a74e' : '#8fc96b');
  }

  function drawHint(ctx, app) {
    var tips = [
      '点空格子 ＋ 召唤守夜符（消耗余烬币）',
      '拖动两个同种同阶符印，合成为更高阶',
      '守住六波夜袭 · 危急时吹响号角减速敌人'
    ];
    var text = tips[C.clamp(app.tipStage, 0, 2)];
    var y = UI.hint.y;
    ctx.save();
    ctx.font = font(11.5, '600');
    var w = ctx.measureText(text).width + 26;
    fillRoundRect(ctx, W / 2 - w / 2, y - 15, w, 28, 14, 'rgba(16,14,9,0.55)');
    ctx.restore();
    txt(ctx, text, W / 2, y, 11.5, 'rgba(232,220,188,0.88)', 'center', '600');
  }

  /* ------------------------------ 通用 UI 组件 ------------------------------ */

  function drawButton(ctx, rect, label, variant) {
    var radius = Math.min(rect.h / 2, 18);
    ctx.save();
    if (variant === 'primary') {
      ctx.shadowColor = 'rgba(232,160,50,0.45)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 5;
      var g = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h);
      g.addColorStop(0, '#f6cf74');
      g.addColorStop(1, '#c9902c');
      fillRoundRect(ctx, rect.x, rect.y, rect.w, rect.h, radius, g);
      ctx.restore();
      strokeRoundRect(ctx, rect.x, rect.y, rect.w, rect.h, radius, 'rgba(255,238,178,0.85)', 1.6);
      fillRoundRect(ctx, rect.x + 2, rect.y + 2, rect.w - 4, rect.h * 0.42, radius, 'rgba(255,255,255,0.18)');
      txt(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1, 19, '#2c1e09', 'center', '700');
    } else {
      fillRoundRect(ctx, rect.x, rect.y, rect.w, rect.h, radius, 'rgba(34,28,19,0.9)');
      strokeRoundRect(ctx, rect.x, rect.y, rect.w, rect.h, radius, 'rgba(200,160,86,0.55)', 1.4);
      txt(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1, 16, '#efdcb3', 'center', '600');
      ctx.restore();
    }
  }

  function drawPanel(ctx, rect) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 30;
    ctx.shadowOffsetY = 14;
    var g = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h);
    g.addColorStop(0, '#352a1d');
    g.addColorStop(0.5, '#281f16');
    g.addColorStop(1, '#1d1710');
    fillRoundRect(ctx, rect.x, rect.y, rect.w, rect.h, 24, g);
    ctx.restore();

    strokeRoundRect(ctx, rect.x, rect.y, rect.w, rect.h, 24, 'rgba(214,172,90,0.6)', 2);
    strokeRoundRect(ctx, rect.x + 7, rect.y + 7, rect.w - 14, rect.h - 14, 18,
      'rgba(255,232,180,0.08)', 1);

    // 四角菱形装饰
    var corners = [
      [rect.x + 18, rect.y + 18], [rect.x + rect.w - 18, rect.y + 18],
      [rect.x + 18, rect.y + rect.h - 18], [rect.x + rect.w - 18, rect.y + rect.h - 18]
    ];
    for (var i = 0; i < corners.length; i++) {
      ctx.save();
      ctx.translate(corners[i][0], corners[i][1]);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = 'rgba(232,185,85,0.5)';
      ctx.fillRect(-3.2, -3.2, 6.4, 6.4);
      ctx.restore();
    }
  }

  function drawSectionTitle(ctx, text, y, color) {
    ctx.save();
    ctx.strokeStyle = 'rgba(210,170,90,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(88, y);
    ctx.lineTo(196, y);
    ctx.moveTo(284, y);
    ctx.lineTo(392, y);
    ctx.stroke();
    ctx.restore();
    txt(ctx, text, 240, y, 12, color || 'rgba(230,196,120,0.9)', 'center', '600');
  }

  /* ------------------------------ 开始页 ------------------------------ */

  function drawStartScene(ctx, app) {
    // 大篝火 + 守夜人
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var glow = ctx.createRadialGradient(240, 430, 10, 240, 430, 200);
    glow.addColorStop(0, 'rgba(255,180,80,0.16)');
    glow.addColorStop(1, 'rgba(255,120,30,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(240, 430, 200, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    drawFire(ctx, 240, 452, 1.55, app.time, 1.6);
    drawHero(ctx, 318, 470, 1.15, app.time, { facing: -1, moving: false });

    // 两只探头的小怪
    var mite = { id: 901, type: 'mite', x: -6, y: 2, radius: 0.16, hp: 10, maxHp: 10 };
    var runner = { id: 902, type: 'runner', x: 6, y: 2, radius: 0.13, hp: 10, maxHp: 10 };
    drawEnemy(ctx, app, mite, 128, 512);
    drawEnemy(ctx, app, runner, 362, 526);

    // 标题
    var titleY = 184;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = font(13, '600');
    ctx.fillStyle = 'rgba(232,196,120,0.75)';
    var letters = 'EMBER  WATCH';
    var spacing = 3;
    var widths = [];
    var totalW = 0;
    for (var i = 0; i < letters.length; i++) {
      widths.push(ctx.measureText(letters[i]).width);
      totalW += widths[i] + spacing;
    }
    var lx = 240 - totalW / 2;
    for (i = 0; i < letters.length; i++) {
      ctx.fillText(letters[i], lx + widths[i] / 2, 130);
      lx += widths[i] + spacing;
    }
    ctx.restore();

    ctx.save();
    ctx.shadowColor = 'rgba(255,150,50,0.5)';
    ctx.shadowBlur = 26;
    txt(ctx, '篝火守夜人', 240, titleY, 46, '#ffe9b0', 'center', '700', 'rgba(40,22,10,0.9)');
    ctx.restore();
    txt(ctx, '合成符印 · 守住六波长夜', 240, 226, 13.5, 'rgba(226,212,176,0.82)', 'center', '600');

    // 最高分
    fillRoundRect(ctx, 130, 266, 220, 38, 19, 'rgba(24,20,13,0.72)');
    strokeRoundRect(ctx, 130, 266, 220, 38, 19, 'rgba(200,160,86,0.4)', 1.2);
    var bestText = app.best > 0 ? '最佳守夜 ' + app.best : '还没有守夜记录';
    txt(ctx, bestText, 240, 285, 13, app.best > 0 ? '#f0d08a' : 'rgba(206,190,158,0.7)', 'center', '600');

    // 按钮
    drawButton(ctx, UI.start.play, '开始守夜', 'primary');
    drawButton(ctx, UI.start.guide, '玩法说明', 'ghost');

    txt(ctx, '原创竖屏小游戏 · 触屏操作', 240, 810, 10, 'rgba(206,190,158,0.5)', 'center', '600');
    txt(ctx, 'v' + C.VERSION, 240, 830, 9, 'rgba(206,190,158,0.32)', 'center', '600');

    drawSoundToggle(ctx, app);
  }

  function drawSoundToggle(ctx, app) {
    var s = UI.start.sound;
    ctx.save();
    fillRoundRect(ctx, s.x - s.r, s.y - s.r, s.r * 2, s.r * 2, s.r, 'rgba(24,20,13,0.7)');
    strokeRoundRect(ctx, s.x - s.r, s.y - s.r, s.r * 2, s.r * 2, s.r, 'rgba(200,160,86,0.4)', 1.2);
    ctx.strokeStyle = '#dfc793';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(s.x - 7, s.y - 3);
    ctx.lineTo(s.x - 3, s.y - 3);
    ctx.lineTo(s.x + 2, s.y - 8);
    ctx.lineTo(s.x + 2, s.y + 8);
    ctx.lineTo(s.x - 3, s.y + 3);
    ctx.lineTo(s.x - 7, s.y + 3);
    ctx.closePath();
    ctx.stroke();
    if (app.muted) {
      ctx.strokeStyle = '#d98a70';
      ctx.beginPath();
      ctx.moveTo(s.x + 6, s.y - 5);
      ctx.lineTo(s.x + 12, s.y + 5);
      ctx.moveTo(s.x + 12, s.y - 5);
      ctx.lineTo(s.x + 6, s.y + 5);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(s.x + 3, s.y, 6, -0.9, 0.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(s.x + 3, s.y, 10, -0.9, 0.9);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* ------------------------------ 引导页 ------------------------------ */

  function drawGuide(ctx, app) {
    ctx.fillStyle = 'rgba(6,10,4,0.66)';
    ctx.fillRect(0, 0, W, H);
    var panel = UI.guide.panel;
    drawPanel(ctx, panel);

    txt(ctx, '守夜指南', 240, 142, 25, '#f2d79a', 'center', '700', 'rgba(30,20,8,0.8)');
    txt(ctx, '三步学会在篝火旁活下去', 240, 172, 11.5, 'rgba(214,194,154,0.7)', 'center', '600');

    var steps = [
      {
        num: '1',
        title: '点空格子，召唤守夜符',
        desc: '消耗余烬币，随机获得矛 / 弓 / 火种 / 月光草'
      },
      {
        num: '2',
        title: '拖动同种同阶，合成升阶',
        desc: '两枚相同符印叠在一起，威力大幅提升（最高 5 阶）'
      },
      {
        num: '3',
        title: '守住六波夜袭',
        desc: '敌人冲撞结界会灼伤篝火；危急时按号角减速全场'
      }
    ];

    for (var i = 0; i < steps.length; i++) {
      var y = 214 + i * 64;
      ctx.fillStyle = 'rgba(20,16,10,0.6)';
      ctx.beginPath();
      ctx.arc(78, y + 6, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(232,185,85,0.55)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      txt(ctx, steps[i].num, 78, y + 7, 16, '#f0cf8b', 'center', '700');
      txt(ctx, steps[i].title, 108, y, 14.5, '#f1e3c4', 'left', '700');
      txt(ctx, steps[i].desc, 108, y + 20, 10.5, 'rgba(200,184,150,0.78)', 'left', '500');
    }

    drawSectionTitle(ctx, '四类守夜符', 396);

    var cards = [
      { type: 'spear', name: '守夜矛', tag: '单体穿刺', x: 56, y: 416 },
      { type: 'bow', name: '月牙弓', tag: '快速连射', x: 240, y: 416 },
      { type: 'flame', name: '不灭火种', tag: '范围灼烧', x: 56, y: 490 },
      { type: 'herb', name: '月光草', tag: '修复篝火', x: 240, y: 490 }
    ];
    for (i = 0; i < cards.length; i++) {
      var c = cards[i];
      fillRoundRect(ctx, c.x, c.y, 184, 62, 12, 'rgba(28,23,15,0.82)');
      strokeRoundRect(ctx, c.x, c.y, 184, 62, 12, 'rgba(130,104,60,0.4)', 1);
      var def = C.ITEMS[c.type];
      fillRoundRect(ctx, c.x + 8, c.y + 8, 46, 46, 10, alphaColor(def.dark, 0.9));
      drawItemIcon(ctx, c.type, c.x + 31, c.y + 31, 36, false);
      txt(ctx, c.name, c.x + 64, c.y + 22, 13, def.accent, 'left', '700');
      txt(ctx, c.tag, c.x + 64, c.y + 42, 10, 'rgba(202,186,150,0.7)', 'left', '500');
    }

    txt(ctx, '合成会消耗材料，规划好 8 个格子的空间', 240, 590, 10.5,
      'rgba(226,196,138,0.75)', 'center', '600');

    drawButton(ctx, UI.guide.start, '知道了，开始守夜', 'primary');
    txt(ctx, '返回', UI.guide.back.x + UI.guide.back.w / 2, UI.guide.back.y + 15,
      13, 'rgba(214,194,154,0.7)', 'center', '600');
  }

  /* ------------------------------ 结算 / 暂停 ------------------------------ */

  function drawResult(ctx, app) {
    var summary = app.lastSummary || { score: 0, kills: 0, wavesCleared: 0, baseHp: 0, maxHp: 100 };
    ctx.fillStyle = 'rgba(5,9,4,0.7)';
    ctx.fillRect(0, 0, W, H);

    var panel = UI.result.panel;
    drawPanel(ctx, panel);

    var victory = summary.victory;
    var titleColor = victory ? '#a8e07a' : '#e08a70';
    if (victory) {
      ctx.save();
      ctx.shadowColor = 'rgba(150,220,110,0.45)';
      ctx.shadowBlur = 22;
      txt(ctx, '守夜成功', 240, 214, 32, titleColor, 'center', '700', 'rgba(20,30,10,0.85)');
      ctx.restore();
      txt(ctx, '六波夜袭被你和篝火一起熬过去了', 240, 248, 11.5,
        'rgba(214,226,186,0.75)', 'center', '600');
    } else {
      ctx.save();
      ctx.shadowColor = 'rgba(220,90,60,0.4)';
      ctx.shadowBlur = 22;
      txt(ctx, '篝火熄灭', 240, 214, 32, titleColor, 'center', '700', 'rgba(34,14,8,0.85)');
      ctx.restore();
      txt(ctx, '夜袭还没结束，下一次守得更久一点', 240, 248, 11.5,
        'rgba(220,196,178,0.72)', 'center', '600');
    }

    if (app.isNewBest) {
      fillRoundRect(ctx, 178, 266, 124, 24, 12, 'rgba(210,160,60,0.22)');
      strokeRoundRect(ctx, 178, 266, 124, 24, 12, 'rgba(232,185,85,0.6)', 1);
      txt(ctx, '新纪录！', 240, 279, 12, '#ffdc8f', 'center', '700');
    }

    txt(ctx, '本局得分', 240, 308, 11, 'rgba(200,184,150,0.7)', 'center', '600');
    ctx.save();
    ctx.shadowColor = 'rgba(255,190,90,0.35)';
    ctx.shadowBlur = 16;
    txt(ctx, String(summary.score), 240, 344, 38, '#ffe6a8', 'center', '700');
    ctx.restore();

    // 分隔线
    ctx.strokeStyle = 'rgba(190,156,90,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(90, 378);
    ctx.lineTo(390, 378);
    ctx.stroke();

    var stats = [
      { label: '抵达波次', value: summary.waveReached + ' / ' + C.TOTAL_WAVES },
      { label: '击杀', value: String(summary.kills) },
      { label: '剩余篝火', value: Math.ceil(summary.baseHp) + ' / ' + summary.maxHp }
    ];
    for (var i = 0; i < stats.length; i++) {
      var cx = 118 + i * 122;
      txt(ctx, stats[i].value, cx, 414, 18, '#f2e2bc', 'center', '700');
      txt(ctx, stats[i].label, cx, 438, 10, 'rgba(196,180,148,0.66)', 'center', '500');
    }

    txt(ctx, '最佳守夜 ' + app.best, 240, 482, 11.5, '#dfbd7a', 'center', '600');
    if (app.best > 0 && summary.score < app.best) {
      txt(ctx, '还差 ' + (app.best - summary.score) + ' 分追平纪录', 240, 504, 9.5,
        'rgba(200,184,150,0.55)', 'center', '500');
    }

    drawButton(ctx, UI.result.again, '再来一局', 'primary');
    drawButton(ctx, UI.result.home, '返回首页', 'ghost');
  }

  function drawPause(ctx, app) {
    ctx.fillStyle = 'rgba(5,9,4,0.62)';
    ctx.fillRect(0, 0, W, H);
    var panel = UI.pause.panel;
    drawPanel(ctx, panel);
    txt(ctx, '暂停', 240, 298, 28, '#f2d79a', 'center', '700');
    txt(ctx, '夜风暂时停了下来', 240, 330, 11.5, 'rgba(206,190,158,0.68)', 'center', '600');
    drawButton(ctx, UI.pause.resume, '继续守夜', 'primary');
    drawButton(ctx, UI.pause.restart, '重新开始', 'ghost');
    drawButton(ctx, UI.pause.home, '返回首页', 'ghost');
  }

  /* ------------------------------ 主渲染 ------------------------------ */

  function render(ctx, app) {
    var shake = app.effects.getShake();

    ctx.save();
    ctx.translate(shake.x, shake.y);
    drawBackground(ctx, app);
    drawFireflies(ctx, app.time);

    if (app.screen === 'start') {
      drawStartScene(ctx, app);
    } else if (app.screen === 'guide') {
      drawStartScene(ctx, app);
      drawGuide(ctx, app);
    } else {
      drawBattleScene(ctx, app);
      ctx.restore();
      app.effects.draw(ctx);
      if (app.screen === 'playing') {
        drawHud(ctx, app);
      }
      if (app.paused && app.screen === 'playing') {
        drawPause(ctx, app);
      }
      if (app.screen === 'result') {
        drawResult(ctx, app);
      }
      if (app.toast) drawToast(ctx, app);
      return;
    }
    ctx.restore();

    app.effects.draw(ctx);
    if (app.screen === 'guide') {
      // 引导页保留开始页按钮的可读性，不额外绘制 HUD
    }
    if (app.toast) drawToast(ctx, app);
  }

  function drawToast(ctx, app) {
    var toast = app.toast;
    var alpha = Math.min(1, toast.life / 0.3);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = font(12.5, '600');
    var w = ctx.measureText(toast.text).width + 34;
    fillRoundRect(ctx, W / 2 - w / 2, 742, w, 34, 17, 'rgba(18,14,9,0.92)');
    strokeRoundRect(ctx, W / 2 - w / 2, 742, w, 34, 17,
      toast.tone === 'warn' ? 'rgba(226,120,90,0.6)' : 'rgba(200,160,86,0.5)', 1);
    txt(ctx, toast.text, W / 2, 759, 12.5,
      toast.tone === 'warn' ? '#f0b49e' : '#f0dda8', 'center', '600');
    ctx.restore();
  }

  return {
    render: render,
    drawItemIcon: drawItemIcon,
    drawButton: drawButton,
    font: font
  };
}));

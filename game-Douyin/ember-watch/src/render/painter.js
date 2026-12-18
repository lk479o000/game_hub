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

  /**
   * 折行：中文按字符宽度折，最多 maxLines 行，最后一行超出补省略号。
   * 只用于携带界面的关卡说明（v2.11 的 tip 变长，单行会被画布裁掉）。
   */
  function wrapText(ctx, str, maxWidth, size, weight, maxLines) {
    ctx.font = font(size, weight || '600');
    var lines = [];
    var line = '';
    var cut = false;
    for (var i = 0; i < str.length; i++) {
      var test = line + str[i];
      if (ctx.measureText(test).width > maxWidth && line) {
        if (lines.length === maxLines - 1) { cut = true; break; }
        lines.push(line);
        line = str[i];
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    if (cut) {
      var last = lines[maxLines - 1] || '';
      while (last && ctx.measureText(last + '…').width > maxWidth) last = last.slice(0, -1);
      lines[maxLines - 1] = last + '…';
    }
    return lines;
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

  function groundPaint(ctx, bleedX, bleedY) {
    var bx = bleedX || 0;
    var by = bleedY || 0;
    var g = ctx.createLinearGradient(0, -by, 0, H + by);
    g.addColorStop(0, '#4f6f31');
    g.addColorStop(0.32, '#3d5823');
    g.addColorStop(0.72, '#30471b');
    g.addColorStop(1, '#203213');
    ctx.fillStyle = g;
    ctx.fillRect(-24 - bx, -24 - by, W + 48 + bx * 2, H + 48 + by * 2);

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

    // 左右边缘树影（四面出怪：侧面的怪物也从这条树线里走出来）
    drawTree(ctx, -16, 236, 0.95, 0);
    drawTree(ctx, 496, 262, 1.0, 1);
    drawTree(ctx, -20, 438, 0.85, 1);
    drawTree(ctx, 500, 468, 0.9, 0);
    drawTree(ctx, -18, 560, 0.9, 0);
    drawTree(ctx, 498, 586, 0.95, 1);
    drawBush(ctx, 26, 162, 0.65);
    drawBush(ctx, 454, 188, 0.6);
    drawBush(ctx, 12, 620, 0.7);
    drawBush(ctx, 470, 596, 0.65);
    drawBush(ctx, 22, 340, 0.6);
    drawBush(ctx, 458, 380, 0.62);

    // 底部树线（下侧出怪的入口）
    drawBush(ctx, 40, 694, 0.9);
    drawBush(ctx, 150, 700, 0.8);
    drawBush(ctx, 300, 698, 0.85);
    drawBush(ctx, 440, 692, 0.9);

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

  /** 逻辑画布 + 黑边（全面屏上下多出来的部分），背景与遮罩都按这块铺 */
  function viewportRect(app) {
    var bx = Math.max(0, (app && app.view && app.view.bleedX) || 0);
    var by = Math.max(0, (app && app.view && app.view.bleedY) || 0);
    return { x: -bx, y: -by, w: W + bx * 2, h: H + by * 2 };
  }

  function drawBackground(ctx, app) {
    var canvas = ensureBackground(app);
    var view = (app && app.view) || {};
    var bleedX = Math.max(0, view.bleedX || 0);
    var bleedY = Math.max(0, view.bleedY || 0);
    if (canvas) {
      // cover：等比放大到刚好盖住「画布 + 黑边」，多出来的部分裁掉，森林不会被拉变形
      var vw = W + bleedX * 2;
      var vh = H + bleedY * 2;
      var k = Math.max(vw / (W + 40), vh / (H + 40));
      var dw = (W + 40) * k;
      var dh = (H + 40) * k;
      ctx.drawImage(canvas, (W - dw) / 2, (H - dh) / 2, dw, dh);
    } else {
      groundPaint(ctx, bleedX, bleedY);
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

  /**
   * 层级形状码：普通不画，精英菱形，首领六边冠。
   * 颜色只作辅助 —— 灰度/红绿色盲下也能靠轮廓分出三档。
   */
  function drawTierMark(ctx, r, tier) {
    if (tier === 'normal') return;
    var boss = tier === 'boss';
    var s = boss ? 6.2 : 4.9;
    ctx.save();
    ctx.translate(0, r * (boss ? 1.5 : 1.34));
    ctx.fillStyle = boss ? '#d4573f' : '#e0a94f';
    ctx.strokeStyle = 'rgba(20,14,8,0.88)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    if (boss) {
      for (var i = 0; i < 6; i++) {
        var a = -Math.PI / 2 + i * Math.PI / 3;
        var px = Math.cos(a) * s * 1.25;
        var py = Math.sin(a) * s;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
    } else {
      ctx.moveTo(0, -s);
      ctx.lineTo(s * 0.9, 0);
      ctx.lineTo(0, s);
      ctx.lineTo(-s * 0.9, 0);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,246,216,0.92)';
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawEnemy(ctx, app, enemy, sx, sy) {
    var t = app.time;
    var r = enemy.radius * UI.worldScale;
    var tier = enemy.tier || 'normal';
    var flash = app.hitFlashes && app.hitFlashes[enemy.id] > t;
    // 走路摆动的时钟与位移同速（v2.13 放慢），否则减速后会「打滑」
    var bob = Math.sin(t * 7 * C.PACE.enemyAnim + enemy.id * 1.7) * (enemy.type === 'spore' ? 4 : 1.8);
    var lunge = enemy.atkAnim > 0 ? Math.sin((1 - enemy.atkAnim / 0.34) * Math.PI) * 5 : 0;
    var center = UI.worldToScreen(0, 0);
    var ang = Math.atan2(center.y - sy, center.x - sx);

    if (tier !== 'normal') drawTierAura(ctx, sx, sy, r, tier, t, enemy.id);

    // 精英词缀（v2.14）：外圈彩色环 + 头顶单字标识，玩家能一眼看出该用哪种解法
    if (enemy.affix && C.ELITE_AFFIXES[enemy.affix]) {
      var affixDef = C.ELITE_AFFIXES[enemy.affix];
      ctx.save();
      ctx.strokeStyle = affixDef.color;
      ctx.globalAlpha = 0.55 + 0.25 * Math.sin(t * 6 + enemy.id);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, r + 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // L2 夜袭冲锋：被点名侧的怪有红色冲锋环
    if (enemy.charged) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,120,70,' + (0.5 + 0.3 * Math.sin(t * 10 + enemy.id)) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, r + 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // L4 寒霜易感：没被冻住的怪画速度线
    if (enemy.rushing) {
      ctx.save();
      ctx.strokeStyle = 'rgba(170,220,255,0.55)';
      ctx.lineWidth = 1.4;
      for (var rl = 0; rl < 3; rl++) {
        var off = (t * 90 + rl * 7) % 16;
        ctx.beginPath();
        ctx.moveTo(sx - r * 0.6 - off, sy - r + rl * 5);
        ctx.lineTo(sx - r * 0.6 - off - 6, sy - r + rl * 5);
        ctx.stroke();
      }
      ctx.restore();
    }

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
    else if (enemy.type === 'grub') drawGrub(ctx, r, enemy, t);
    else if (enemy.type === 'brute') drawBrute(ctx, r, enemy, t);
    else if (enemy.type === 'spore') drawSpore(ctx, r, enemy, t);
    else if (enemy.type === 'shaman') drawShaman(ctx, r, enemy, t);
    else if (enemy.type === 'treant') drawTreant(ctx, r, enemy, t);
    else if (enemy.type === 'shieldling') drawShieldling(ctx, r, enemy, t);
    else if (enemy.type === 'wisp') drawWisp(ctx, r, enemy, t);
    else drawMite(ctx, r, enemy, t);

    // 层级形状码：精英菱形 / 首领六边冠（普通不画）
    drawTierMark(ctx, r, tier);

    // 精英词缀标识（外圈环的补充：头顶一个单字，色弱也能靠字认）
    if (enemy.affix && C.ELITE_AFFIXES[enemy.affix]) {
      var affixTag = C.ELITE_AFFIXES[enemy.affix];
      txt(ctx, affixTag.label, 0, -r * 2.05, 9, affixTag.color, 'center', '700', 'rgba(14,20,10,0.75)');
    }

    // L5 结茧进度：蚀根虫头顶画一圈「茧」，冻住时变蓝并停止推进
    if (enemy.evolveAfter > 0) {
      var ratio = C.clamp((enemy.evolveTimer || 0) / enemy.evolveAfter, 0, 1);
      var ringR = r * 1.75;
      ctx.save();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = 'rgba(28,20,12,0.7)';
      ctx.beginPath();
      ctx.arc(0, 0, ringR, -Math.PI / 2, Math.PI * 1.5);
      ctx.stroke();
      ctx.strokeStyle = enemy.frozen > 0 ? 'rgba(150,215,255,0.95)' : 'rgba(226,208,140,0.95)';
      ctx.beginPath();
      ctx.arc(0, 0, ringR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.stroke();
      if (enemy.frozen > 0) {
        txt(ctx, '冻', 0, -ringR - 8, 8, '#bfe6ff', 'center', '700', 'rgba(12,22,30,0.75)');
      }
      ctx.restore();
    }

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

    // 「钉住」：被霜纹钉在地上的精英脚下有冰钉圈（状态可直接读出来）
    if ((enemy.pin || 0) > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(180,222,255,' + (0.55 + 0.3 * Math.sin(t * 10 + enemy.id)) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, r * 0.7, r * 1.05, r * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
      for (var pk = 0; pk < 4; pk++) {
        var ang = Math.PI * 0.25 + pk * Math.PI * 0.5;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * r * 0.5, r * 0.7 + Math.sin(ang) * r * 0.2);
        ctx.lineTo(Math.cos(ang) * r * 1.15, r * 0.7 + Math.sin(ang) * r * 0.5);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 「暴击」瞬间：一层金色闪边
    if ((enemy.critFlash || 0) > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = C.clamp(enemy.critFlash / 0.2, 0, 1) * 0.55;
      ctx.strokeStyle = '#ffe27a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.15, 0, Math.PI * 2);
      ctx.stroke();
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

  /**
   * 提灯人（L5 护送目标）：兜帽小人 + 提灯。
   * 走到结界边会停下「守灯火」——此时脚下画出灼烧范围，怪物围过来打他，
   * 让玩家一眼看清「护住他 = 有补给 + 有输出」。
   */
  function drawEscort(ctx, sx, sy, escort, t) {
    var lit = escort.phase === 'hold';
    // 整体放大一点：提灯人是本关的护送目标，必须比小怪更显眼
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(1.22, 1.22);
    ctx.translate(-sx, -sy);
    // 灯火范围（守灯火时）
    if (lit) {
      var rr = 26;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var glow = ctx.createRadialGradient(sx, sy - 2, 4, sx, sy - 2, rr);
      glow.addColorStop(0, 'rgba(255,214,138,0.26)');
      glow.addColorStop(0.7, 'rgba(255,180,90,0.1)');
      glow.addColorStop(1, 'rgba(255,160,70,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sx, sy - 2, rr, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.strokeStyle = 'rgba(255,214,140,' + (0.3 + 0.16 * Math.sin(t * 4)) + ')';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(sx, sy + 5, 20, 8, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // 影子
    ctx.save();
    ctx.fillStyle = 'rgba(10,14,6,0.34)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 7, 8, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
    // 斗篷
    var g = ctx.createLinearGradient(sx, sy - 12, sx, sy + 8);
    g.addColorStop(0, '#e8d8a8');
    g.addColorStop(1, '#9c7c46');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 11);
    ctx.lineTo(sx + 6.4, sy + 6);
    ctx.lineTo(sx - 6.4, sy + 6);
    ctx.closePath();
    ctx.fill();
    // 头巾
    ctx.fillStyle = '#f2e4c0';
    ctx.beginPath();
    ctx.arc(sx, sy - 8.4, 4.2, 0, Math.PI * 2);
    ctx.fill();
    // 提灯
    var lx = sx + 7;
    var ly = sy - 6;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var lg = ctx.createRadialGradient(lx, ly, 0.5, lx, ly, 9);
    lg.addColorStop(0, 'rgba(255,244,190,' + (lit ? 0.95 : 0.7) + ')');
    lg.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(lx, ly, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#ffdf9a';
    ctx.beginPath();
    ctx.arc(lx, ly, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,62,28,0.9)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(lx, ly, 3.6, 0, Math.PI * 2);
    ctx.stroke();
    // 血条
    var ratio = C.clamp(escort.hp / escort.maxHp, 0, 1);
    var bw = 26;
    fillRoundRect(ctx, sx - bw / 2 - 1, sy - 21, bw + 2, 6, 3, 'rgba(16,12,8,0.75)');
    fillRoundRect(ctx, sx - bw / 2, sy - 20, bw * ratio, 4, 2,
      escort.hitFlash > 0 ? '#ffb07a' : (ratio > 0.4 ? '#ffd88a' : '#e2834c'));
    if (lit) {
      txt(ctx, '守灯火', sx, sy - 26, 8, '#ffe3a8', 'center', '700', 'rgba(20,12,6,0.62)');
    }
    ctx.restore();
    ctx.restore();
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

  /**
   * 壳甲虫：慢速重甲。半圆甲壳 + 分节缝 + 前盾 + 六条短足。
   * 与苔团（圆团 + 叶耳 + 大眼）刻意做成不同轮廓，远看先认「壳」再认数值。
   */
  function drawShieldling(ctx, r, enemy, t) {
    var breathe = 1 + Math.sin(t * 3.2 + enemy.id) * 0.025;
    ctx.save();
    ctx.scale(1, breathe);
    // 六条短足
    ctx.strokeStyle = '#3d4a32';
    ctx.lineWidth = Math.max(1.4, r * 0.14);
    ctx.lineCap = 'round';
    for (var l = 0; l < 3; l++) {
      var ly = r * (0.2 + l * 0.26);
      var spread = r * (1.05 + l * 0.08);
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, ly);
      ctx.lineTo(-spread, ly + r * 0.22);
      ctx.moveTo(r * 0.55, ly);
      ctx.lineTo(spread, ly + r * 0.22);
      ctx.stroke();
    }
    // 甲壳主体
    var g = ctx.createLinearGradient(0, -r * 1.1, 0, r * 0.9);
    g.addColorStop(0, '#c3cdb1');
    g.addColorStop(0.55, '#93a68c');
    g.addColorStop(1, '#5f6d55');
    ctx.fillStyle = g;
    ctx.strokeStyle = '#2d3828';
    ctx.lineWidth = Math.max(1.6, r * 0.12);
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.12, r * 1.12, r * 0.92, 0, Math.PI, 0);
    ctx.lineTo(r * 1.12, r * 0.34);
    ctx.quadraticCurveTo(0, r * 0.72, -r * 1.12, r * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 三条甲缝（横向分节）
    ctx.strokeStyle = 'rgba(48,60,42,0.72)';
    ctx.lineWidth = Math.max(1, r * 0.075);
    for (var s = 0; s < 3; s++) {
      var sy = -r * 0.52 + s * r * 0.34;
      ctx.beginPath();
      ctx.moveTo(-r * (0.92 - s * 0.12), sy);
      ctx.quadraticCurveTo(0, sy + r * 0.16, r * (0.92 - s * 0.12), sy);
      ctx.stroke();
    }
    // 前盾：一块更亮的弧形护板
    ctx.fillStyle = '#aab89b';
    ctx.strokeStyle = '#35422e';
    ctx.lineWidth = Math.max(1.2, r * 0.09);
    ctx.beginPath();
    ctx.ellipse(0, r * 0.2, r * 0.52, r * 0.34, 0, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 眼睛：两只小点，藏在盾后
    ctx.fillStyle = '#f4efd8';
    ctx.beginPath();
    ctx.arc(-r * 0.2, r * 0.12, r * 0.1, 0, Math.PI * 2);
    ctx.arc(r * 0.2, r * 0.12, r * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1f2618';
    ctx.beginPath();
    ctx.arc(-r * 0.2, r * 0.12, r * 0.05, 0, Math.PI * 2);
    ctx.arc(r * 0.2, r * 0.12, r * 0.05, 0, Math.PI * 2);
    ctx.fill();
    // 甲壳高光
    ctx.strokeStyle = 'rgba(238,246,222,0.5)';
    ctx.lineWidth = Math.max(1, r * 0.06);
    ctx.beginPath();
    ctx.arc(0, -r * 0.18, r * 0.78, Math.PI * 1.12, Math.PI * 1.62);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * 游魂：快速脆皮、站得远。半透明青魂 + 破碎下摆 + 无脚。
   * 与苔团的「实心绿团 + 叶耳」形成轮廓反差，并保留悬浮感。
   */
  function drawWisp(ctx, r, enemy, t) {
    var bob = Math.sin(t * 3.6 + enemy.id * 1.3) * r * 0.14;
    ctx.save();
    ctx.translate(0, bob);
    // 外发光（不吃 shadowBlur，低端机友好）
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.22 + 0.06 * Math.sin(t * 4 + enemy.id);
    ctx.fillStyle = '#9fd8e8';
    ctx.beginPath();
    ctx.arc(0, -r * 0.15, r * 1.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // 魂体：上圆 + 两侧下垂 + 波浪破碎下摆
    ctx.globalAlpha = 0.82;
    var g = ctx.createLinearGradient(0, -r * 1.2, 0, r * 1.1);
    g.addColorStop(0, 'rgba(226,250,255,0.95)');
    g.addColorStop(0.55, 'rgba(159,216,232,0.88)');
    g.addColorStop(1, 'rgba(110,176,196,0.55)');
    ctx.fillStyle = g;
    ctx.strokeStyle = 'rgba(226,250,255,0.9)';
    ctx.lineWidth = Math.max(1.2, r * 0.08);
    ctx.beginPath();
    ctx.arc(0, -r * 0.18, r * 0.86, Math.PI, 0);
    ctx.lineTo(r * 0.86, r * 0.46);
    ctx.quadraticCurveTo(r * 0.56, r * 0.16, r * 0.34, r * 0.62);
    ctx.quadraticCurveTo(r * 0.08, r * 0.2, -r * 0.18, r * 0.66);
    ctx.quadraticCurveTo(-r * 0.44, r * 0.2, -r * 0.66, r * 0.54);
    ctx.quadraticCurveTo(-r * 0.82, r * 0.24, -r * 0.86, r * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 眼窝：两个深色空洞 + 一点冷光
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(24,52,62,0.9)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.3, -r * 0.28, r * 0.16, r * 0.22, 0, 0, Math.PI * 2);
    ctx.ellipse(r * 0.3, -r * 0.28, r * 0.16, r * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(206,248,255,0.95)';
    ctx.beginPath();
    ctx.arc(-r * 0.28, -r * 0.32, r * 0.06, 0, Math.PI * 2);
    ctx.arc(r * 0.32, -r * 0.32, r * 0.06, 0, Math.PI * 2);
    ctx.fill();
    // 两条尾丝
    ctx.strokeStyle = 'rgba(196,240,250,0.55)';
    ctx.lineWidth = Math.max(1, r * 0.07);
    for (var w = 0; w < 2; w++) {
      var wx = (w === 0 ? -1 : 1) * r * 0.34;
      ctx.beginPath();
      ctx.moveTo(wx, r * 0.45);
      ctx.quadraticCurveTo(wx + Math.sin(t * 5 + w) * r * 0.3, r * 0.9,
        wx + Math.sin(t * 5 + w) * r * 0.16, r * 1.35);
      ctx.stroke();
    }
    ctx.restore();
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

  /** 蚀根虫（L5 新怪种）：多节土色虫身 + 根须，结茧时体表泛出茧光 */
  function drawGrub(ctx, r, enemy, t) {
    var wobble = Math.sin(t * 5 + enemy.id) * 0.12;
    var cocoon = enemy.evolveAfter > 0
      ? C.clamp((enemy.evolveTimer || 0) / enemy.evolveAfter, 0, 1) : 0;
    // 根须（从地下伸出的土色触须）
    ctx.strokeStyle = 'rgba(96,66,38,0.85)';
    ctx.lineWidth = 2;
    for (var i = -1; i <= 1; i++) {
      var sway = Math.sin(t * 6 + i + enemy.id) * r * 0.25;
      ctx.beginPath();
      ctx.moveTo(i * r * 0.45, r * 0.5);
      ctx.quadraticCurveTo(i * r * 0.7 + sway, r * 0.95, i * r * 0.55 + sway, r * 1.35);
      ctx.stroke();
    }
    // 虫身（三节）
    var g = ctx.createLinearGradient(0, -r, 0, r);
    g.addColorStop(0, '#d9a878');
    g.addColorStop(1, '#8a5c36');
    ctx.fillStyle = g;
    ctx.strokeStyle = '#3d2716';
    ctx.lineWidth = 2;
    for (var s = 0; s < 3; s++) {
      var seg = r * (1 - s * 0.13);
      ctx.beginPath();
      ctx.ellipse(-r * 0.35 + s * r * 0.42, Math.sin(t * 5 + s + enemy.id) * r * 0.1,
        seg * 0.62, seg * 0.78, wobble, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // 茧光：结茧进度越高，体表越白
    if (cocoon > 0.05) {
      ctx.save();
      ctx.globalAlpha = 0.15 + 0.45 * cocoon;
      ctx.fillStyle = enemy.frozen > 0 ? '#bfe6ff' : '#f2e3b0';
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.25, r * 1.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // 眼睛
    ctx.fillStyle = '#241a10';
    ctx.beginPath();
    ctx.arc(r * 0.42, -r * 0.28, r * 0.1, 0, Math.PI * 2);
    ctx.fill();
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
    var half = (UI.layout && UI.layout.leakRadius ? UI.layout.leakRadius : C.LEAK_RADIUS)
      * UI.worldScale;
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
    // 底座：用两层圆角矩形代替 shadowBlur（软件光栅下更省帧）
    fillRoundRect(ctx, y.x - 14, y.y - 8, y.w + 28, y.h + 28, 24, 'rgba(12,10,6,0.55)');
    fillRoundRect(ctx, y.x - 10, y.y - 10, y.w + 20, y.h + 20, 22, 'rgba(24,20,13,0.9)');
    strokeRoundRect(ctx, y.x - 10, y.y - 10, y.w + 20, y.h + 20, 22, 'rgba(118,92,54,0.6)', 2);

    var mergeable = {};
    var pairs = battle.board.mergeablePairs();
    for (var p = 0; p < pairs.length; p++) {
      mergeable[pairs[p][0]] = true;
      mergeable[pairs[p][1]] = true;
    }

    for (var i = 0; i < battle.layout.size; i++) {
      var rect = UI.cellRect(i);
      if (battle.board.isBlocked(i)) {
        drawObstacleCell(ctx, rect, app);
      } else if (battle.board.isCampfire(i)) {
        drawCampfireCell(ctx, rect, app);
      } else {
        drawTile(ctx, rect, i, battle, mergeable, app);
      }
    }

    // 可合成配对：给「正交相邻」的一对画金色括号 + 左上小金点，回答「谁和谁合」。
    // 非相邻对只画虚线，避免大框把别的格子一起圈进来。
    // 同时可合的对可能很多（环廊 10 格），只画前 4 对，其余用右上角计数提示。
    var shown = Math.min(4, pairs.length);
    for (var cp = 0; cp < shown; cp++) {
      var ia = pairs[cp][0];
      var ib = pairs[cp][1];
      var ra = UI.cellRect(ia);
      var rb = UI.cellRect(ib);
      var ca = UI.cellCenter(ia);
      var cb = UI.cellCenter(ib);
      var dc = Math.abs((ia % battle.layout.cols) - (ib % battle.layout.cols));
      var dr = Math.abs(Math.floor(ia / battle.layout.cols) - Math.floor(ib / battle.layout.cols));
      ctx.save();
      if (dc + dr === 1) {
        var bx = Math.min(ra.x, rb.x) - 3;
        var by = Math.min(ra.y, rb.y) - 3;
        var bw = Math.max(ra.x + ra.w, rb.x + rb.w) - bx + 6;
        var bh = Math.max(ra.y + ra.h, rb.y + rb.h) - by + 6;
        strokeRoundRect(ctx, bx, by, bw, bh, 15, 'rgba(255,226,150,0.8)', 3);
        // 左上角一个小金点：不写字，避免压住相邻格的等级/充能标签
        ctx.fillStyle = '#ffe6a0';
        ctx.beginPath();
        ctx.arc(bx, by, 3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        var dx = cb.x - ca.x;
        var dy = cb.y - ca.y;
        ctx.strokeStyle = 'rgba(255,226,150,0.42)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(ca.x + dx * 0.3, ca.y + dy * 0.3);
        ctx.lineTo(cb.x - dx * 0.3, cb.y - dy * 0.3);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }
    if (pairs.length > shown) {
      var boardTop = UI.board.y - 14;
      fillRoundRect(ctx, UI.board.x + UI.board.w - 62, boardTop - 9, 62, 16, 8,
        'rgba(34,25,12,0.9)');
      txt(ctx, '可合 ' + pairs.length, UI.board.x + UI.board.w - 31, boardTop,
        8.5, '#ffe6a0', 'center', '700');
    }

    // 余烬祭坛：指定格上第一次买下的符印直接 2 阶（用掉后变暗）
    if (battle.altarIndex >= 0 && battle.altarIndex !== undefined) {
      var altarRect = UI.cellRect(battle.altarIndex);
      var used = !!battle.altarUsed;
      var cx = altarRect.x + altarRect.w / 2;
      var cy = altarRect.y + altarRect.h / 2;
      ctx.save();
      // 未使用时：整格铺一层暖光 + 金色符文环；用掉后只留一圈暗金
      if (!used) {
        ctx.fillStyle = 'rgba(255,196,96,0.13)';
        ctx.fillRect(altarRect.x + 2, altarRect.y + 2, altarRect.w - 4, altarRect.h - 4);
      }
      ctx.strokeStyle = used ? 'rgba(170,140,92,0.55)' : 'rgba(255,214,120,0.95)';
      ctx.lineWidth = used ? 1 : 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, altarRect.w * 0.42, 0, Math.PI * 2);
      ctx.stroke();
      for (var ar = 0; ar < 6; ar++) {
        var ang = Math.PI / 3 * ar + (battle.elapsed || 0) * 0.3;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * altarRect.w * 0.3, cy + Math.sin(ang) * altarRect.w * 0.3);
        ctx.lineTo(cx + Math.cos(ang) * altarRect.w * 0.42, cy + Math.sin(ang) * altarRect.w * 0.42);
        ctx.stroke();
      }
      ctx.restore();
      // 空着时在格子上沿标「祭坛」；放了符印就让位给图标
      if (!battle.board.at(battle.altarIndex)) {
        fillRoundRect(ctx, cx - 17, altarRect.y - 9, 34, 14, 7,
          used ? 'rgba(48,40,28,0.8)' : 'rgba(92,62,20,0.92)');
        txt(ctx, used ? '已用' : '祭坛', cx, altarRect.y + 1, 7.5,
          used ? 'rgba(214,190,150,0.7)' : '#ffe1a0', 'center', '700');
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
      var flameStats = C.sigilStats('flame', items[f].item.level);
      var fc = UI.worldToScreen(0, 0);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(255,150,70,' + (0.13 + 0.05 * Math.sin(app.time * 2.2)) + ')';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 10]);
      ctx.lineDashOffset = -app.time * 20;
      ctx.beginPath();
      ctx.arc(fc.x, fc.y, flameStats.radius * (battle.layout.reachScale || 1) * UI.worldScale,
        0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 霜纹符：冻结期间的外围霜雾
    if (battle.frostTimer > 0) {
      var frostItem = null;
      for (var z = 0; z < items.length; z++) {
        if (items[z].item.type !== 'frost') continue;
        if (!frostItem || items[z].item.level > frostItem.level) frostItem = items[z].item;
      }
      var frostStats = C.sigilStats('frost', frostItem ? frostItem.level : 1);
      var zc = UI.worldToScreen(0, 0);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.1 + 0.04 * Math.sin(app.time * 4);
      ctx.fillStyle = '#a8c8ff';
      ctx.beginPath();
      ctx.arc(zc.x, zc.y, frostStats.radius * (battle.layout.reachScale || 1) * UI.worldScale,
        0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = 'rgba(200,224,255,0.5)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 9]);
      ctx.lineDashOffset = -app.time * 26;
      ctx.beginPath();
      ctx.arc(zc.x, zc.y, frostStats.radius * (battle.layout.reachScale || 1) * UI.worldScale,
        0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  /** 障碍格：石墙 + 灌木，明确表示不可放置、不可通行 */
  function drawObstacleCell(ctx, rect, app) {
    fillRoundRect(ctx, rect.x, rect.y, rect.w, rect.h, 13, '#1d2117');
    strokeRoundRect(ctx, rect.x, rect.y, rect.w, rect.h, 13, 'rgba(96,104,74,0.8)', 1.6);
    var cx = rect.x + rect.w / 2;
    var cy = rect.y + rect.h / 2;
    // 石堆
    ctx.save();
    ctx.fillStyle = 'rgba(74,78,62,0.95)';
    ctx.beginPath();
    ctx.ellipse(cx - 8, cy + 6, 14, 9, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(96,100,80,0.95)';
    ctx.beginPath();
    ctx.ellipse(cx + 7, cy + 8, 11, 8, 0.2, 0, Math.PI * 2);
    ctx.fill();
    // 灌木
    ctx.fillStyle = '#2c4a20';
    ctx.beginPath();
    ctx.arc(cx - 2, cy - 8, 10, 0, Math.PI * 2);
    ctx.arc(cx + 9, cy - 4, 7, 0, Math.PI * 2);
    ctx.arc(cx - 11, cy - 4, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(120,170,90,0.5)';
    ctx.beginPath();
    ctx.arc(cx - 4, cy - 12, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    txt(ctx, '障碍', cx, rect.y + rect.h - 9, 8, 'rgba(150,160,130,0.6)', 'center', '600');
  }

  function drawTile(ctx, rect, index, battle, mergeable, app) {
    var item = battle.board.at(index);
    var t = app.time;
    // 格子可能比 3×3 小（4×3 布局 + 长进场路径），内部元素按比例缩放
    var k = Math.max(0.62, Math.min(1.1, rect.w / 52));

    if (!item) {
      fillRoundRect(ctx, rect.x, rect.y, rect.w, rect.h, 13, '#2b2419');
      strokeRoundRect(ctx, rect.x, rect.y, rect.w, rect.h, 13, 'rgba(86,68,42,0.9)', 1.6);
      fillRoundRect(ctx, rect.x + 3, rect.y + 3, rect.w - 6, rect.h * 0.34, 10, 'rgba(255,255,255,0.035)');
      // 加号
      ctx.strokeStyle = 'rgba(150,126,86,0.75)';
      ctx.lineWidth = 4 * k;
      ctx.lineCap = 'round';
      var plus = 11 * k;
      ctx.beginPath();
      ctx.moveTo(rect.x + rect.w / 2 - plus, rect.y + rect.h / 2);
      ctx.lineTo(rect.x + rect.w / 2 + plus, rect.y + rect.h / 2);
      ctx.moveTo(rect.x + rect.w / 2, rect.y + rect.h / 2 - plus);
      ctx.lineTo(rect.x + rect.w / 2, rect.y + rect.h / 2 + plus);
      ctx.stroke();
      // 空位提示：准备阶段显示「放 XX」/「选符印」，战斗中只提示可拖动合成
      var canPlace = battle.state === 'prep';
      var hintText = canPlace
        ? (app.shopType ? '放' + C.SIGILS[app.shopType].name : '选符印')
        : '战斗';
      txt(ctx, hintText, rect.x + rect.w / 2, rect.y + rect.h - 12, Math.max(7, 8.6 * k),
        canPlace ? (app.shopType ? 'rgba(255,226,150,0.95)' : 'rgba(186,164,120,0.72)')
          : 'rgba(150,140,120,0.45)', 'center', '600');
      if (canPlace && app.shopType) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,226,150,' + (0.25 + 0.2 * Math.sin(t * 5)) + ')';
        ctx.lineWidth = 1.6;
        roundRectPath(ctx, rect.x + 2, rect.y + 2, rect.w - 4, rect.h - 4, 11);
        ctx.stroke();
        ctx.restore();
      }
      return;
    }

    var def = C.SIGILS[item.type];
    var rarity = C.rarityOf(item.type);
    var stats = C.sigilStats(item.type, item.level);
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
    // 稀有度边框：白绿蓝橙红彩各有颜色，一眼能分出品质
    strokeRoundRect(ctx, rect.x, rect.y, rect.w, rect.h, 13,
      mergeable[index] ? 'rgba(255,226,150,0.9)'
        : alphaColor(rarity ? rarity.ring : def.accent, rarity && rarity.index >= 2 ? 0.8 : 0.5),
      rarity && rarity.index >= 3 ? 2.2 : 1.6);

    // 图标
    drawItemIcon(ctx, item.type, rect.x + rect.w / 2, rect.y + rect.h / 2 - 4,
      Math.round(34 * k), false);

    // 攻击动作（突刺 / 连射 / 火环 / 治疗脉冲 / 疾行 / 冻结）
    var anim = app.attackAnims && app.attackAnims[index];
    if (anim) drawAttackAnim(ctx, rect, anim);

    // 等级 + 稀有度（底色按稀有度着色，白…彩一眼可读）
    var levelW = 34 * k;
    var levelH = 14 * k;
    fillRoundRect(ctx, rect.x + 4, rect.y + 4, levelW, levelH, 7 * k,
      rarity ? alphaColor(rarity.color, 0.28) : 'rgba(20,15,9,0.82)');
    txt(ctx, (rarity ? rarity.name : '') + item.level + '阶',
      rect.x + 4 + levelW / 2, rect.y + 4 + levelH / 2, Math.max(7.5, 9.5 * k),
      rarity ? rarity.ring : def.accent, 'center', '700', 'rgba(16,12,7,0.85)');

    // 充能进度：need 段小格 + 右上角 x/need
    var need = stats.need;
    var charge = C.clamp(item.charge || 0, 0, need);
    var full = charge >= need;
    var barX = rect.x + 6;
    var barW = rect.w - 12;
    var barY = rect.y + rect.h - 9;
    var gap = 2;
    var segW = (barW - (need - 1) * gap) / need;
    fillRoundRect(ctx, barX - 1, barY - 1, barW + 2, 7, 3.5, 'rgba(10,8,6,0.6)');
    for (var s = 0; s < need; s++) {
      var filled = s < charge;
      fillRoundRect(ctx, barX + s * (segW + gap), barY, segW, 5, 2.5,
        filled ? (full ? '#a8e2ff' : def.accent) : 'rgba(64,58,44,0.75)');
    }
    var chargeW = 24 * k;
    var chargeH = 14 * k;
    fillRoundRect(ctx, rect.x + rect.w - chargeW - 5, rect.y + 4, chargeW, chargeH, 7 * k,
      'rgba(20,15,9,0.8)');
    txt(ctx, charge + '/' + need, rect.x + rect.w - chargeW / 2 - 5,
      rect.y + 4 + chargeH / 2, Math.max(7.5, 9.8 * k),
      full ? '#c8ecff' : 'rgba(198,232,246,0.92)', 'center', '700', 'rgba(12,10,6,0.8)');

    // 被空投箱压住：整格变暗 + 倒计时，明确告诉玩家「这枚暂时不充能」
    if (item.lockTimer > 0) {
      fillRoundRect(ctx, rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2, 12,
        'rgba(18,14,10,0.62)');
      var lockW = 50 * Math.max(0.8, k);
      fillRoundRect(ctx, rect.x + rect.w / 2 - lockW / 2, rect.y + rect.h / 2 - 10, lockW, 20, 10,
        'rgba(96,62,30,0.94)');
      txt(ctx, '堵塞 ' + Math.ceil(item.lockTimer) + 's', rect.x + rect.w / 2,
        rect.y + rect.h / 2, Math.max(7, 9 * k), '#ffd79a', 'center', '700');
    }

    // 满充待发：整格描边呼吸（青色，与「可合成」的金色区分）
    if (full) {
      ctx.save();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = 'rgba(150,225,255,' + (0.35 + 0.3 * Math.sin(t * 6)) + ')';
      roundRectPath(ctx, rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2, 12);
      ctx.stroke();
      ctx.restore();
    }

    // 踩格瞬间的充能脉冲
    var cp = app.chargePulse && app.chargePulse[index];
    if (cp) {
      var pk = 1 - cp.life / cp.maxLife;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (1 - pk) * (cp.full ? 0.85 : 0.5);
      ctx.strokeStyle = cp.full ? '#bfe9ff' : def.accent;
      ctx.lineWidth = cp.full ? 3 : 2;
      ctx.beginPath();
      ctx.arc(rect.x + rect.w / 2, rect.y + rect.h / 2, (10 + pk * 26) * k, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawCampfireCell(ctx, rect, app) {
    var battle = app.battle;
    var k = Math.max(0.62, Math.min(1.1, rect.w / 52));
    fillRoundRect(ctx, rect.x, rect.y, rect.w, rect.h, 14, '#2a2118');
    strokeRoundRect(ctx, rect.x, rect.y, rect.w, rect.h, 14, 'rgba(140,108,62,0.75)', 2);
    fillRoundRect(ctx, rect.x + 4, rect.y + 4, rect.w - 8, rect.h - 8, 11, 'rgba(58,45,28,0.55)');

    drawFire(ctx, rect.x + rect.w / 2, rect.y + rect.h / 2 + 22 * k, k, app.time, 0.85);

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
    } else if (type === 'haste') {
      // 疾行铃：铃身 + 速度线
      ctx.fillStyle = '#cfeeea';
      ctx.strokeStyle = '#2b5b5e';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-9, 6);
      ctx.quadraticCurveTo(-7, -4, 0, -12);
      ctx.quadraticCurveTo(7, -4, 9, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#8fd8d0';
      ctx.beginPath();
      ctx.arc(0, 9, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#8fd8d0';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 5, 6, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(214,255,251,0.95)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-19, -6);
      ctx.lineTo(-11, -6);
      ctx.moveTo(-21, 1);
      ctx.lineTo(-12, 1);
      ctx.stroke();
    } else if (type === 'frost') {
      // 霜纹符：六角雪花
      ctx.strokeStyle = '#cfe0ff';
      ctx.lineWidth = 2.2;
      for (var f = 0; f < 6; f++) {
        ctx.save();
        ctx.rotate(f * Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -15);
        ctx.moveTo(0, -9);
        ctx.lineTo(-4, -13);
        ctx.moveTo(0, -9);
        ctx.lineTo(4, -13);
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#8fb2ef';
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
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
    } else if (anim.type === 'haste') {
      ctx.strokeStyle = 'rgba(214,255,251,' + (0.7 * (1 - k)) + ')';
      ctx.lineWidth = 2.2;
      for (var hw = 0; hw < 3; hw++) {
        ctx.beginPath();
        ctx.arc(cx, cy, 14 + k * 26 + hw * 7, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (anim.type === 'frost') {
      ctx.strokeStyle = 'rgba(200,224,255,' + (0.78 * (1 - k)) + ')';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, 18 + k * 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(k * 1.6);
      ctx.lineWidth = 1.6;
      for (var fz = 0; fz < 6; fz++) {
        ctx.save();
        ctx.rotate(fz * Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -(10 + k * 12));
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  /**
   * 四面出怪的树线：上下左右各有一条虚线出生环 + 雾气，
   * 让「从哪一侧的森林走进来」一眼能看清。
   */
  function drawApproachMist(ctx, t) {
    var b = UI.worldToScreen(0, 0);
    var half = (C.spawnHalf(UI.layout) + C.SPAWN_JITTER) * UI.worldScale;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // 四边的雾团：上/右/下/左各两团，缓慢漂移
    for (var s = 0; s < 4; s++) {
      for (var i = 0; i < 2; i++) {
        var ph = t * (0.14 + i * 0.06) + s * 1.9 + i * 2.3;
        var along = (i === 0 ? -0.45 : 0.4) * half + Math.sin(ph) * half * 0.18;
        var depth = half * 0.94 + Math.cos(ph * 0.8) * 10;
        var x = b.x;
        var y = b.y;
        if (s === 0) { x += along; y -= depth; }
        else if (s === 1) { x += depth; y += along; }
        else if (s === 2) { x += along; y += depth; }
        else { x -= depth; y += along; }
        var g = ctx.createRadialGradient(x, y, 4, x, y, 64);
        g.addColorStop(0, 'rgba(126,186,126,0.055)');
        g.addColorStop(1, 'rgba(90,150,90,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(x, y, 64, 34, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = 'rgba(158,214,146,0.14)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 12]);
    ctx.lineDashOffset = -t * 16;
    roundRectPath(ctx, b.x - half, b.y - half, half * 2, half * 2, 34);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  function drawBattleScene(ctx, app) {
    var battle = app.battle;
    if (!battle) return;
    drawBarrier(ctx, app.time);
    drawApproachMist(ctx, app.time);
    drawBoard(ctx, app);

    // 守夜人身上的加速 buff 同时用一条状态条提示（不遮挡符印）
    if (battle.heroBuffTimer > 0) {
      var chipW = 108;
      fillRoundRect(ctx, 244, 730, chipW, 20, 10, 'rgba(18,52,56,0.9)');
      strokeRoundRect(ctx, 244, 730, chipW, 20, 10, 'rgba(150,240,235,0.8)', 1.2);
      txt(ctx, '疾行加速 ' + battle.heroBuffTimer.toFixed(1) + 's', 244 + chipW / 2, 740.5, 10,
        '#c8fff8', 'center', '700');
    }

    // 敌人按纵坐标排序，靠下的在前面；位置用 alpha 插值，避免逻辑步抖动
    var alpha = battle.alpha === undefined ? 1 : battle.alpha;
    var list = battle.enemies.slice().sort(function (a, b) { return a.y - b.y; });
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      var ex = (e.px === undefined ? e.x : e.px + (e.x - e.px) * alpha);
      var ey = (e.py === undefined ? e.y : e.py + (e.y - e.py) * alpha);
      var pos = UI.worldToScreen(ex, ey);
      drawEnemy(ctx, app, e, pos.x, pos.y);
    }

    // 提灯人（护送目标）：画在怪之上，保证玩家不会看漏「护住他」
    var escorts = battle.escorts || [];
    for (var ei = 0; ei < escorts.length; ei++) {
      var es = escorts[ei];
      var ex0 = (es.px === undefined ? es.x : es.px + (es.x - es.px) * alpha);
      var ey0 = (es.py === undefined ? es.y : es.py + (es.y - es.py) * alpha);
      var epos = UI.worldToScreen(ex0, ey0);
      drawEscort(ctx, epos.x, epos.y, es, app.time);
    }

    var hero = battle.hero;
    if (hero) {
      var hx0 = (hero.prevX === undefined ? hero.x : hero.prevX + (hero.x - hero.prevX) * alpha);
      var hy0 = (hero.prevY === undefined ? hero.y : hero.prevY + (hero.y - hero.prevY) * alpha);
      var heroPos = UI.worldToScreen(hx0, hy0);
      var reactionT = hero.reactionTimer > 0
        ? C.clamp(hero.reactionTimer / C.HERO.reactionTime, 0, 1) : 0;
      var buffed = battle.heroBuffTimer > 0;

      // 站在格子外角一侧，避免把符印图标和充能条完全挡住
      var hlen = Math.sqrt(hx0 * hx0 + hy0 * hy0) || 1;
      var buffOffset = { x: hx0 / hlen * 16, y: hy0 / hlen * 16 };

      // 加速 buff：脚下青色光环 + 拖影速度线
      if (buffed) {
        var bk = C.clamp(battle.heroBuffTimer / 1.5, 0, 1);
        var hx = heroPos.x + buffOffset.x;
        var hy = heroPos.y + buffOffset.y - 4;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var bg = ctx.createRadialGradient(hx, hy - 6, 3, hx, hy - 6, 36);
        bg.addColorStop(0, 'rgba(140,255,244,' + (0.24 + 0.12 * Math.sin(app.time * 8)) + ')');
        bg.addColorStop(1, 'rgba(120,220,220,0)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(hx, hy - 6, 36, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(190,255,250,' + (0.35 + 0.25 * bk) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(hx, hy + 13, 17, 7, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        for (var sl = 0; sl < 3; sl++) {
          ctx.strokeStyle = 'rgba(190,255,250,' + (0.4 - sl * 0.1) + ')';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(hx - 20 - sl * 6, hy + sl * 4 - 6);
          ctx.lineTo(hx - 8 - sl * 4, hy + sl * 4 - 6);
          ctx.stroke();
        }
      }

      drawHero(ctx, heroPos.x + buffOffset.x, heroPos.y + buffOffset.y - 5, 0.46, app.time, {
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
          : (app.heroPulse.kind === 'sigil' ? '#cfe8ff'
            : (app.heroPulse.kind === 'haste' ? '#c8fff8' : '#ffb06a'));
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(app.heroPulse.x, app.heroPulse.y - 6, 18 + (1 - pk) * 16, 0, Math.PI * 2);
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
        var def = C.SIGILS[item.type];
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
    txt(ctx, '第 ' + (battle.levelIndex + 1) + ' 关 · ' + battle.level.name,
      18, 30, 15, '#f4e6c6', 'left', '700', 'rgba(12,10,6,0.7)');
    txt(ctx, '守下 ' + battle.waveCleared + '/' + battle.totalWaves, 462, 30, 12, '#e6c479', 'right', '600');
    txt(ctx, '击杀 ' + battle.kills, 168, 30, 9.5, 'rgba(226,212,180,0.55)', 'left', '600');

    // 关卡效果（抗性 / 优惠）：进场就能读到，方便按关卡配阵容
    var effectBits = [];
    C.resistOf(battle.level).forEach(function (item) {
      effectBits.push('抗' + item.name + ' ' + Math.round(item.value * 100) + '%');
    });
    C.perksOf(battle.level).forEach(function (perk) {
      effectBits.push(perk.short);
    });
    if (effectBits.length) {
      txt(ctx, effectBits.join(' · '), 18, 41, 8.5, 'rgba(220,196,148,0.88)', 'left', '600',
        'rgba(12,10,6,0.65)');
    }

    // 波次节点
    var track = UI.hud.waveTrack;
    var totalWaves = battle.totalWaves;
    var trackSpacing = Math.min(76, 340 / Math.max(1, totalWaves - 1));
    var trackStart = 240 - (totalWaves - 1) * trackSpacing / 2;
    for (var i = 0; i < totalWaves; i++) {
      var cx = trackStart + i * trackSpacing;
      if (i > 0) {
        var prevX = trackStart + (i - 1) * trackSpacing;
        ctx.strokeStyle = i <= battle.waveCleared ? 'rgba(140,196,96,0.75)' : 'rgba(72,66,48,0.8)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(prevX + 12, track.y);
        ctx.lineTo(cx - 12, track.y);
        ctx.stroke();
      }
      var done = i < battle.waveCleared;
      var current = !done && i === Math.min(battle.wave, totalWaves) - 1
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
      // 长夜冰甲：三层冰甲，靠「累计冻结时长」冻裂；右边三颗冰晶 + 当前层进度条
      if (boss.armorTotal) {
        for (var ai = 0; ai < boss.armorTotal; ai++) {
          var ax = bossX + bossW - 8 - ai * 15;
          var alive = ai < boss.armorLayers;
          ctx.strokeStyle = alive ? 'rgba(150,220,255,0.95)' : 'rgba(90,110,120,0.45)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(ax, bossY - 10, 5, 0, Math.PI * 2);
          ctx.stroke();
          if (alive) {
            ctx.fillStyle = 'rgba(120,200,245,0.35)';
            ctx.fill();
          }
        }
        if (boss.armorLayers > 0 && boss.armorMeltNeed > 0) {
          var meltRatio = C.clamp((boss.armorMelt || 0) / boss.armorMeltNeed, 0, 1);
          var mbY = bossY + 14;
          fillRoundRect(ctx, bossX, mbY, bossW, 4, 2, 'rgba(24,18,12,0.8)');
          fillRoundRect(ctx, bossX, mbY, Math.max(0.001, bossW * meltRatio), 4, 2,
            boss.frozen > 0 ? '#9fe8ff' : '#6f93b8');
          txt(ctx, boss.frozen > 0
            ? '霜封 ' + Math.round(meltRatio * 100) + '%'
            : '冰甲隔绝寒意 · 需要持续霜冻',
          bossX, mbY + 12, 8.5,
          boss.frozen > 0 ? 'rgba(190,235,255,0.9)' : 'rgba(150,180,210,0.8)',
          'left', '600', 'rgba(14,10,7,0.7)');
        }
      }
    }

    // 号角
    drawHornButton(ctx, app);

    // 篝火血球
    drawBaseOrb(ctx, app);

    // 波次预览 + 准备阶段商店 + mock 商业化入口 + 引导/提示
    drawWavePreview(ctx, app);
    drawShop(ctx, app);
    drawSupply(ctx, app);
    drawAdButtons(ctx, app);
    drawTutorial(ctx, app);
    drawHint(ctx, app);
  }

  /**
   * 战场补给（金币的另一个消耗口）：修补篝火 / 疾风加速，各有关卡内次数上限与冷却。
   * 左侧「商店」按钮在战斗中随时展开守夜商店（取消购买限制后可以边打边买）。
   */
  function drawSupply(ctx, app) {
    var battle = app.battle;
    if (!battle || battle.state === 'prep' || battle.isTerminal()) return;
    // 商店开关（展开时面板自带「收起商店」，这里不再画第二个）
    var toggle = UI.shop.toggle;
    if (toggle && !app.shopOpenUi) {
      fillRoundRect(ctx, toggle.x, toggle.y, toggle.w, toggle.h, 15, 'rgba(34,40,28,0.94)');
      strokeRoundRect(ctx, toggle.x, toggle.y, toggle.w, toggle.h, 15,
        'rgba(150,190,120,0.6)', 1.2);
      txt(ctx, '商店', toggle.x + toggle.w / 2, toggle.y + 15, 11.5,
        '#dff0cd', 'center', '700');
      txt(ctx, '战斗中可买', toggle.x + toggle.w / 2, toggle.y + 28, 8,
        'rgba(206,222,190,0.75)', 'center', '500');
    }
    if (app.shopOpenUi) return;
    for (var i = 0; i < C.SUPPLY_ORDER.length; i++) {
      var id = C.SUPPLY_ORDER[i];
      var def = C.SUPPLIES[id];
      var rect = UI.supply[id];
      if (!rect) continue;
      var state = battle.supplyState(id);
      var spent = state.uses >= def.limit;
      var cooling = !spent && state.cd > 0;
      var enabled = state.ok;
      fillRoundRect(ctx, rect.x, rect.y, rect.w, rect.h, 15,
        spent ? 'rgba(32,30,24,0.55)'
          : (enabled ? 'rgba(34,46,27,0.94)' : 'rgba(36,32,24,0.86)'));
      strokeRoundRect(ctx, rect.x, rect.y, rect.w, rect.h, 15,
        enabled ? alphaColor(def.color, 0.85) : 'rgba(104,96,74,0.5)', enabled ? 1.6 : 1);
      txt(ctx, def.name, rect.x + 11, rect.y + 16, 11.5,
        enabled ? '#eaf6d8' : 'rgba(196,188,166,0.6)', 'left', '700');
      var sub;
      if (spent) sub = '本关已用完';
      else if (cooling) sub = '冷却 ' + state.cd.toFixed(1) + 's';
      else if (state.reason === 'coins') sub = '余烬不足 · 需 ' + def.cost;
      else if (state.reason === 'sealed') sub = '冰甲封住 · 先碎甲';
      else sub = '余烬 ' + def.cost + ' · 剩 ' + state.left + ' 次';
      txt(ctx, sub, rect.x + 11, rect.y + 30, 9,
        enabled ? 'rgba(212,232,192,0.85)' : 'rgba(172,164,142,0.7)', 'left', '600');
      // 冷却进度：底部细条从右往左收
      if (cooling) {
        var ratio = 1 - state.cd / def.cooldown;
        fillRoundRect(ctx, rect.x + 8, rect.y + rect.h - 5, rect.w - 16, 3, 1.5,
          'rgba(20,18,12,0.7)');
        fillRoundRect(ctx, rect.x + 8, rect.y + rect.h - 5,
          (rect.w - 16) * C.clamp(ratio, 0, 1), 3, 1.5, alphaColor(def.color, 0.8));
      }
    }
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

    // 被空投箱压低的上限：外圈用暗红标出，玩家能看出「血条顶到头也没满」
    var capRatio = C.clamp(battle.hpCap() / battle.maxHp, 0, 1);
    if (capRatio < 0.999) {
      ctx.strokeStyle = 'rgba(150,70,52,0.85)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(o.x, o.y, o.r - 5,
        -Math.PI / 2 + Math.PI * 2 * capRatio, -Math.PI / 2 + Math.PI * 2 * 0.999);
      ctx.stroke();
      txt(ctx, '压', o.x + o.r - 8, o.y - o.r + 6, 9, '#ffb066', 'center', '700');
    }

    // 霜盾：外圈青色护盾，长度按剩余护盾占耐久上限的比例
    if (battle.ward > 0) {
      var wardRatio = C.clamp(battle.ward / battle.maxHp, 0, 1);
      ctx.strokeStyle = 'rgba(120,220,255,0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(o.x, o.y, o.r + 3,
        -Math.PI / 2 + Math.PI * 2 * ratio,
        -Math.PI / 2 + Math.PI * 2 * Math.min(1, ratio + wardRatio));
      ctx.stroke();
    }

    drawFire(ctx, o.x, o.y + 11, 0.44, app.time, 0.62);

    // 提灯护罩（L5 护送溢出）：金色外环，和青色霜盾区分开
    if (battle.lampShield > 0) {
      var lampRatio = C.clamp(battle.lampShield / Math.max(1, battle.hpCap()), 0, 1);
      ctx.strokeStyle = 'rgba(255,214,138,0.95)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(o.x, o.y, o.r + 7,
        -Math.PI / 2 + Math.PI * 2 * 0.5,
        -Math.PI / 2 + Math.PI * 2 * (0.5 + lampRatio * 0.9));
      ctx.stroke();
      txt(ctx, '罩' + Math.ceil(battle.lampShield), o.x - o.r - 4, o.y + 20, 8.5,
        '#ffe3a8', 'center', '700', 'rgba(30,18,8,0.6)');
    }

    txt(ctx, String(Math.ceil(battle.baseHp)), o.x, o.y + 17, 10.5, color, 'center', '700');
    txt(ctx, '篝火', o.x, o.y + o.r + 11, 9.5, 'rgba(226,212,180,0.85)', 'center', '600');
  }

  function drawWaveStatus(ctx, app) {
    var w = UI.hud.waveStatus;
    var battle = app.battle;
    var status;
    var progress;
    if (battle.state === 'prep') {
      // 顶部只放短状态，倒计时细节在商店面板里，避免压住暂停/倍速按钮
      status = battle.prepPaused ? '引导中·暂停' : '准备 ' + battle.prepRemaining().toFixed(1) + 's';
      progress = 1 - battle.prepRemaining() / C.PREP_FIRST;
    } else if (battle.state === 'intermission') {
      status = battle.settleTimer.toFixed(1) + 's 后开波';
      progress = 1 - battle.settleTimer / C.INTERMISSION;
    } else {
      status = '剩余 ' + battle.waveRemaining();
      progress = battle.waveProgress();
    }
    var text = '第 ' + battle.wave + '/' + battle.totalWaves + ' 波 · ' + status;
    var textColor = battle.state === 'fighting' ? 'rgba(232,220,190,0.88)' : '#e8c77f';
    // L5 黎明限时：一直显示离天亮还剩多久，最后 15 秒变红（失败条件不是耐久归零）
    var dawnLeft = battle.dawnLeft ? battle.dawnLeft() : null;
    if (dawnLeft !== null && dawnLeft !== undefined && !battle.isTerminal()) {
      text += ' · 黎明 ' + dawnLeft.toFixed(0) + 's';
      if (dawnLeft <= 15) textColor = '#ff9a7a';
    }
    txt(ctx, text, w.x, w.y, 10.5, textColor,
      'center', '600', 'rgba(10,8,5,0.7)');

    fillRoundRect(ctx, w.x - w.barW / 2, w.barY, w.barW, 3.5, 2, 'rgba(60,50,32,0.75)');
    fillRoundRect(ctx, w.x - w.barW / 2, w.barY,
      Math.max(0.001, w.barW * C.clamp(progress, 0, 1)), 3.5, 2,
      battle.state === 'fighting' ? '#8fc96b' : '#d4a74e');

    // 护送状态：已送达 / 提灯人是否在场 / 灯火是否亮着（L5）
    var escortRule = battle.level.rule && battle.level.rule.escort;
    if (escortRule && !battle.isTerminal()) {
      var lit = battle.lanternLit ? battle.lanternLit() : false;
      var alive = (battle.escorts || []).length;
      var chip = '护送 ' + battle.escortArrived + ' 送达'
        + (alive ? ' · 提灯人在场' : '')
        + (lit ? ' · 灯火照亮' : '')
        + (battle.lampShield > 0 ? ' · 护罩 ' + Math.ceil(battle.lampShield) : '');
      txt(ctx, chip, w.x, w.y + 13, 9.5,
        lit ? '#ffe0a0' : 'rgba(214,196,158,0.78)', 'center', '600', 'rgba(10,8,5,0.62)');
    }
    // 长夜尾声：黎明时篝火必须还剩多少耐久（L6 非 DPS 过关条件）
    var finishHp = battle.level.rule && battle.level.rule.finishHp;
    if (finishHp && !battle.isTerminal()) {
      var hpRatio = battle.hpCap() > 0 ? battle.baseHp / battle.hpCap() : 0;
      var ok = hpRatio >= finishHp;
      txt(ctx, '黎明需 ≥ ' + Math.round(finishHp * 100) + '% 耐久 · 当前 '
        + Math.round(hpRatio * 100) + '%', w.x, w.y + 13, 9.5,
      ok ? 'rgba(214,196,158,0.78)' : '#ffb07a', 'center', '600', 'rgba(10,8,5,0.62)');
    }
  }

  /** 波次预览：准备阶段写进商店面板，战斗/波间显示在棋盘下方 */
  function drawWavePreview(ctx, app) {
    var battle = app.battle;
    if (!battle || battle.state === 'prep') return;
    var preview = battle.nextWavePreview();
    var parts = preview.parts.map(function (part) {
      return part.name + '×' + part.count;
    });
    var label = battle.state === 'intermission'
      ? '下一波 ' + preview.wave + '/' + battle.totalWaves + ' 波（' + battle.settleTimer.toFixed(1) + 's）'
      : '本波剩余 ' + battle.waveRemaining();
    var text = label + ' · ' + parts.join(' · ');
    ctx.save();
    ctx.font = font(10, '600');
    var w = Math.min(452, ctx.measureText(text).width + 30);
    fillRoundRect(ctx, 240 - w / 2, UI.preview.y - 12, w, 24, 12, 'rgba(16,20,12,0.72)');
    ctx.restore();
    txt(ctx, text, 240, UI.preview.y, 10, 'rgba(226,214,182,0.92)', 'center', '600');
    // 首领波高亮
    var hasBoss = preview.parts.some(function (part) { return part.tier === 'boss'; });
    if (hasBoss) {
      txt(ctx, '首领波', 240 + w / 2 - 6, UI.preview.y - 14, 8.5, '#ff9a7a', 'center', '700');
    }
  }

  /** 守夜商店：准备阶段常驻；战斗中展开后边打边买（不再随第 1 波关闭） */
  function drawShop(ctx, app) {
    var battle = app.battle;
    if (!battle || !app.shopVisible()) return;
    var live = battle.state !== 'prep';
    var shop = UI.shop;
    var panel = shop.panel;
    fillRoundRect(ctx, panel.x, panel.y, panel.w, panel.h, 20, 'rgba(20,17,11,0.9)');
    strokeRoundRect(ctx, panel.x, panel.y, panel.w, panel.h, 20,
      live ? 'rgba(214,180,96,0.75)' : 'rgba(200,160,86,0.6)', 1.6);

    var cap = battle.boardCap();
    var items = battle.board.items();
    var types = battle.typesOnBoard();
    txt(ctx, live ? '商店 · 战斗中' : '守夜商店', panel.x + 14, panel.y + 16, 12.5,
      '#f0d8a4', 'left', '700');
    txt(ctx, '符印 ' + items.length + '/' + cap + ' · 种类 ' + types.length + '/'
      + battle.level.typeLimit + ' · 余烬 ' + battle.coins,
      panel.x + (live ? 104 : 78), panel.y + 16, 9.5, 'rgba(224,206,172,0.85)', 'left', '600');

    // 倒计时（出售按钮出现时让位，倒计时在顶部状态条也能看到）；战斗中换成购买说明
    var selected = app.selection !== null && app.selection !== undefined
      ? battle.board.at(app.selection) : null;
    if (selected && !live) {
      var sellRect = shop.sell;
      fillRoundRect(ctx, sellRect.x, sellRect.y, sellRect.w, sellRect.h, 13,
        'rgba(96,64,28,0.95)');
      strokeRoundRect(ctx, sellRect.x, sellRect.y, sellRect.w, sellRect.h, 13,
        'rgba(232,185,85,0.85)', 1.2);
      txt(ctx, '出售 +' + C.sellValue(selected.type, selected.level),
        sellRect.x + sellRect.w / 2, sellRect.y + 16, 10.5, '#ffe2a0', 'center', '700');
    } else if (live) {
      // 战斗中：没有倒计时，改成「现在为什么能买」的说明
      fillRoundRect(ctx, shop.timer.x, shop.timer.y, shop.timer.w, shop.timer.h, 13,
        'rgba(44,52,30,0.92)');
      strokeRoundRect(ctx, shop.timer.x, shop.timer.y, shop.timer.w, shop.timer.h, 13,
        'rgba(150,200,120,0.6)', 1.1);
      txt(ctx, '有空格 / 同种同阶即可继续买', shop.timer.x + shop.timer.w / 2,
        shop.timer.y + 17, 9.5, '#cfeaa8', 'center', '700');
    } else {
      var paused = !!battle.prepPaused;
      var timerText = paused
        ? '引导中 · 倒计时暂停'
        : '自动开战 ' + battle.prepRemaining().toFixed(1) + 's';
      fillRoundRect(ctx, shop.timer.x, shop.timer.y, shop.timer.w, shop.timer.h, 13,
        paused ? 'rgba(44,52,30,0.92)' : 'rgba(58,40,16,0.92)');
      strokeRoundRect(ctx, shop.timer.x, shop.timer.y, shop.timer.w, shop.timer.h, 13,
        paused ? 'rgba(150,200,120,0.6)' : 'rgba(232,185,85,0.7)', 1.1);
      txt(ctx, timerText, shop.timer.x + shop.timer.w / 2, shop.timer.y + 17, 10.5,
        paused ? '#cfeaa8' : '#ffe0a0', 'center', '700');
    }

    // 下一波预览（准备阶段直接写在商店里，避免和棋盘抢位置）
    var preview = battle.nextWavePreview();
    var previewText = '下一波 ' + preview.wave + '/' + battle.totalWaves + ' 波 · '
      + preview.parts.map(function (part) { return part.name + '×' + part.count; }).join(' · ');
    txt(ctx, previewText, panel.x + 14, panel.y + 34, 9.5,
      'rgba(214,198,166,0.86)', 'left', '600');
    if (preview.parts.some(function (part) { return part.tier === 'boss'; })) {
      txt(ctx, '首领波', panel.x + panel.w - 16, panel.y + 34, 9, '#ff9a7a', 'right', '700');
    }

    var card = shop.card;
    for (var i = 0; i < battle.shopTypes.length; i++) {
      var type = battle.shopTypes[i];
      var def = C.SIGILS[type];
      var col = i % card.cols;
      var row = Math.floor(i / card.cols);
      var rect = {
        x: card.x + col * (card.w + card.gapX),
        y: card.y + row * (card.h + card.gapY),
        w: card.w, h: card.h
      };
      var price = C.priceOf(type);
      var block = battle.buyBlockReason(type);
      var affordable = battle.coins >= price;
      var usable = !block;
      var picked = app.shopType === type;
      var rarity = C.rarityOf(type);

      // 底色按稀有度（白绿蓝橙红彩），边框用稀有度亮色：商店里能直接读出品质
      fillRoundRect(ctx, rect.x, rect.y, rect.w, rect.h, 12,
        picked ? alphaColor(def.color, 0.34)
          : (rarity ? alphaColor(rarity.bg, 0.92) : 'rgba(34,28,19,0.9)'));
      strokeRoundRect(ctx, rect.x, rect.y, rect.w, rect.h, 12,
        picked ? alphaColor(def.accent, 0.95)
          : (usable ? alphaColor(rarity ? rarity.ring : '#967841', 0.55) : 'rgba(94,84,64,0.4)'),
        picked ? 2 : 1);
      // 左侧稀有度色条
      if (rarity) {
        fillRoundRect(ctx, rect.x + 3, rect.y + 8, 3, rect.h - 20, 1.5, alphaColor(rarity.color, 0.9));
      }

      ctx.save();
      if (!usable) ctx.globalAlpha = 0.5;
      fillRoundRect(ctx, rect.x + 7, rect.y + 7, 32, 32, 9, alphaColor(def.dark, 0.95));
      drawItemIcon(ctx, type, rect.x + 23, rect.y + 23, 24, false);
      txt(ctx, def.name, rect.x + 43, rect.y + 15, 11, def.accent, 'left', '700');
      txt(ctx, def.tag, rect.x + 43, rect.y + 28, 8.5, 'rgba(202,186,150,0.75)', 'left', '500');
      drawCoinIcon(ctx, rect.x + 12, rect.y + 49, 7);
      txt(ctx, String(price), rect.x + 22, rect.y + 52, 11,
        affordable ? '#ffe6a8' : '#e08a70', 'left', '700');
      txt(ctx, '充能 ' + def.need + ' 次', rect.x + rect.w - 8, rect.y + 52, 8.5,
        'rgba(196,182,150,0.7)', 'right', '500');
      if (rarity) {
        txt(ctx, rarity.name + '·' + rarity.label, rect.x + rect.w - 8, rect.y + 40, 8.5,
          alphaColor(rarity.ring, 0.95), 'right', '700');
      }
      ctx.restore();

      if (block) {
        txt(ctx, block === 'limitType' ? '种类已满'
          : (block === 'limitCount' ? '数量已满' : '棋盘已满'),
        rect.x + rect.w - 8, rect.y + 15, 8.5, 'rgba(226,120,90,0.85)', 'right', '700');
      }
    }

    // 出售撤销 / 操作提示带（卡片区与「立即开战」之间）
    var undo = shop.undo;
    // 商店种类 ≥4 时卡片会排两行，提示带就没地方了：直接不画，免得压在卡片上
    var cardRows = Math.ceil(battle.shopTypes.length / shop.card.cols);
    var cardBottom = shop.card.y + cardRows * (shop.card.h + shop.card.gapY) - shop.card.gapY;
    var hintRoom = cardBottom <= undo.y;
    if (battle.lastSell && battle.lastSell.timer > 0) {
      var last = battle.lastSell;
      var lastDef = C.SIGILS[last.type];
      fillRoundRect(ctx, undo.x, undo.y, undo.w, undo.h, 14, 'rgba(76,54,24,0.95)');
      strokeRoundRect(ctx, undo.x, undo.y, undo.w, undo.h, 14,
        'rgba(232,185,85,0.85)', 1.3);
      txt(ctx, '撤销出售 ' + lastDef.name, undo.x + undo.w / 2, undo.y + 13, 10.5,
        '#ffe2a0', 'center', '700');
      txt(ctx, '−' + last.refund + ' 币 · ' + Math.ceil(last.timer) + 's',
        undo.x + undo.w / 2, undo.y + 26, 8.5, 'rgba(238,220,186,0.8)', 'center', '600');
    } else if (hintRoom) {
      txt(ctx, live ? '战斗中：点卡片 → 点空格放下 / 点同种 1 阶直接合成'
        : '点选符印可出售 · 拖动同种同阶可合成',
        240, undo.y + 13, 9.5,
        'rgba(198,182,150,0.6)', 'center', '500');
      // 波末利息说明：让「花掉 vs 留着」的取舍在准备阶段就能看到
      var interest = C.interestOf(battle.coins);
      txt(ctx, '波末利息 +' + interest + '（每 20 币 +1，上限 ' + C.INTEREST.cap + '）',
        240, undo.y + 26, 9,
        interest > 0 ? 'rgba(232,196,120,0.85)' : 'rgba(186,172,142,0.55)', 'center', '600');
    }

    // 立即开始 / 收起商店：准备阶段引导没走完时禁点
    var canStart = app.canStartWave();
    var btn = shop.start;
    if (live) {
      drawButton(ctx, btn, '收起商店（战斗继续）', 'primary');
    } else if (canStart) {
      drawButton(ctx, btn, '立即开战（' + battle.prepRemaining().toFixed(0) + 's 后自动）', 'primary');
    } else {
      fillRoundRect(ctx, btn.x, btn.y, btn.w, btn.h, 20, 'rgba(58,48,30,0.9)');
      strokeRoundRect(ctx, btn.x, btn.y, btn.w, btn.h, 20, 'rgba(140,120,80,0.6)', 1.4);
      txt(ctx, '先跟着引导：买 → 放第一枚', btn.x + btn.w / 2, btn.y + btn.h / 2 + 1,
        12.5, 'rgba(220,200,160,0.8)', 'center', '600');
    }
  }

  /** mock 广告 / 月卡入口（左下，号角与篝火球之间） */
  function drawAdButtons(ctx, app) {
    var battle = app.battle;
    var coinRect = UI.ads.coins;
    var used = battle.adUses.coins || 0;
    var left = Math.max(0, C.AD_PLACEMENTS.coins.limit - used);
    var canCoin = left > 0 && !battle.isTerminal();
    fillRoundRect(ctx, coinRect.x, coinRect.y, coinRect.w, coinRect.h, 17,
      canCoin ? 'rgba(40,48,28,0.92)' : 'rgba(40,38,30,0.7)');
    strokeRoundRect(ctx, coinRect.x, coinRect.y, coinRect.w, coinRect.h, 17,
      canCoin ? 'rgba(150,200,110,0.7)' : 'rgba(100,96,76,0.5)', 1.2);
    txt(ctx, 'MOCK 广告 +' + C.AD_PLACEMENTS.coins.coins, coinRect.x + coinRect.w / 2,
      coinRect.y + 14, 10.5, canCoin ? '#d9f0b0' : 'rgba(160,156,136,0.6)', 'center', '700');
    txt(ctx, '剩余 ' + left + ' 次', coinRect.x + coinRect.w / 2, coinRect.y + 26, 8,
      'rgba(180,172,146,0.75)', 'center', '500');

    var monthRect = UI.ads.month;
    var status = app.monthCardStatus();
    var label = !status.owned ? 'MOCK 月卡 ¥0'
      : (status.claimable ? '月卡领 ' + status.dailyCoins + ' 币'
        : (status.noAds ? '月卡 · 免广告开' : '月卡 · 免广告关'));
    fillRoundRect(ctx, monthRect.x, monthRect.y, monthRect.w, monthRect.h, 17,
      'rgba(44,38,24,0.92)');
    strokeRoundRect(ctx, monthRect.x, monthRect.y, monthRect.w, monthRect.h, 17,
      status.claimable ? 'rgba(232,185,85,0.9)' : 'rgba(150,124,76,0.6)', 1.2);
    txt(ctx, label, monthRect.x + monthRect.w / 2, monthRect.y + 21, 10.5,
      status.claimable ? '#ffe0a0' : 'rgba(226,206,166,0.85)', 'center', '700');
  }

  /** 第一关分步引导横幅（不遮挡棋盘，放在最底部） */
  function drawTutorial(ctx, app) {
    if (!app.tutorialActive || !app.tutorialActive()) return;
    var step = app.tutorialCurrent ? app.tutorialCurrent() : null;
    if (!step) return;
    fillRoundRect(ctx, 14, 798, 452, 40, 14, 'rgba(20,26,16,0.92)');
    strokeRoundRect(ctx, 14, 798, 452, 40, 14, 'rgba(150,210,120,0.6)', 1.2);
    txt(ctx, step.title, 30, 822, 12, '#d9f0a8', 'left', '700');
    txt(ctx, step.text, 74, 822, 10, 'rgba(226,238,210,0.9)', 'left', '600');
    var skip = UI.tutorial.skip;
    fillRoundRect(ctx, skip.x, skip.y, skip.w, skip.h, 11, 'rgba(60,52,34,0.95)');
    strokeRoundRect(ctx, skip.x, skip.y, skip.w, skip.h, 11, 'rgba(180,160,110,0.6)', 1);
    txt(ctx, '跳过引导', skip.x + skip.w / 2, skip.y + 16, 9.5,
      'rgba(226,206,166,0.85)', 'center', '600');
  }

  /** mock 广告遮罩：3 秒本地倒计时，明确标注 Mock */
  function drawAdOverlay(ctx, app) {
    if (!app.ad) return;
    var vp = viewportRect(app);
    ctx.fillStyle = 'rgba(4,6,4,0.82)';
    ctx.fillRect(vp.x, vp.y, vp.w, vp.h);
    var panel = UI.ad.panel;
    drawPanel(ctx, panel);
    txt(ctx, 'MOCK 广告', 240, panel.y + 44, 24, '#f2d79a', 'center', '700');
    txt(ctx, '模拟激励视频 · 不接广告网络 · 不发真实请求', 240, panel.y + 72, 10,
      'rgba(214,194,154,0.8)', 'center', '600');
    var seconds = Math.max(0, Math.ceil(app.ad.remaining));
    txt(ctx, String(seconds), 240, panel.y + 140, 44, '#ffe6a8', 'center', '700');
    txt(ctx, '秒后自动发放奖励', 240, panel.y + 168, 11,
      'rgba(226,212,180,0.85)', 'center', '600');
    var bar = UI.ad.bar;
    var progress = 1 - C.clamp(app.ad.remaining / app.ad.total, 0, 1);
    fillRoundRect(ctx, bar.x, bar.y, bar.w, bar.h, 5, 'rgba(60,52,34,0.85)');
    fillRoundRect(ctx, bar.x, bar.y, bar.w * progress, bar.h, 5, '#d9b25f');
    var def = C.AD_PLACEMENTS[app.ad.kind];
    txt(ctx, def ? def.label : '', 240, panel.y + 196, 11,
      'rgba(200,230,170,0.9)', 'center', '600');
  }

  function drawHint(ctx, app) {
    if (app.tutorialActive && app.tutorialActive()) return;
    var tips = [
      '守夜人踩上符印格 +1 充能，充满才会开火',
      '拖动两个同种同阶符印合成（充能按比例合并）',
      '守住本关波次 · 危急时吹响号角减速敌人'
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
    txt(ctx, '踩格充能 · 合成符印 · 守住长夜', 240, 226, 13.5, 'rgba(226,212,176,0.82)', 'center', '600');

    // 最高分
    fillRoundRect(ctx, 130, 266, 220, 38, 19, 'rgba(24,20,13,0.72)');
    strokeRoundRect(ctx, 130, 266, 220, 38, 19, 'rgba(200,160,86,0.4)', 1.2);
    var totalBest = app.totalBest ? app.totalBest() : 0;
    var bestText = totalBest > 0 ? '最佳守夜 ' + totalBest : '还没有守夜记录';
    txt(ctx, bestText, 240, 285, 13, totalBest > 0 ? '#f0d08a' : 'rgba(206,190,158,0.7)', 'center', '600');

    // 按钮
    drawButton(ctx, UI.start.play, '开始守夜', 'primary');
    drawButton(ctx, UI.start.guide, '玩法说明', 'ghost');
    drawButton(ctx, UI.start.talents, '守夜人天赋', 'ghost');
    // 有可用印记时在入口右上角挂一个小角标，提醒玩家去加点
    var marks = app.marksAvailable ? app.marksAvailable() : 0;
    if (marks > 0) {
      var badgeX = UI.start.talents.x + UI.start.talents.w - 6;
      var badgeY = UI.start.talents.y - 6;
      fillRoundRect(ctx, badgeX, badgeY, 28, 20, 10, '#e8b955');
      txt(ctx, String(marks), badgeX + 14, badgeY + 11, 11, '#2c1e09', 'center', '700');
    }

    txt(ctx, '原创竖屏小游戏 · 触屏操作', 240, 806, 10, 'rgba(206,190,158,0.5)', 'center', '600');
    // 版本标识：v2.15 起放大到 11px / 半透明金，360px 屏上也能看清（用来确认没跑到旧缓存）
    txt(ctx, 'v' + C.VERSION + ' · ' + C.LEVELS.length + ' 关 / ' + C.LAYOUTS.length + ' 棋盘',
      240, 829, 11, 'rgba(214,196,160,0.62)', 'center', '600');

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

  /* ------------------------------ 守夜人天赋（局外养成） ------------------------------ */

  function drawTalentScene(ctx, app) {
    var vp = viewportRect(app);
    ctx.fillStyle = 'rgba(6,10,4,0.66)';
    ctx.fillRect(vp.x, vp.y, vp.w, vp.h);
    var panel = UI.talents.panel;
    drawPanel(ctx, panel);
    var view = app.talentView();

    txt(ctx, '守夜人天赋', UI.talents.title.x, UI.talents.title.y, 22, '#f4e3bd', 'center', '700');
    txt(ctx, '首次通关 +2 印记 · 随时可以免费重置', 240, UI.talents.title.y + 24, 10.5,
      'rgba(206,190,158,0.72)', 'center', '500');

    fillRoundRect(ctx, 84, 170, 312, 30, 15, 'rgba(24,20,13,0.72)');
    strokeRoundRect(ctx, 84, 170, 312, 30, 15, 'rgba(200,160,86,0.4)', 1.2);
    txt(ctx, '可用印记 ' + view.available + ' · 已投入 ' + view.spent
      + ' · 通关 ' + view.cleared + '/' + view.total, 240, 190, 12, '#f0d08a', 'center', '600');

    for (var i = 0; i < view.rows.length; i++) drawTalentCard(ctx, app, view.rows[i], i);

    drawButton(ctx, UI.talents.reset, '重置返还', 'ghost');
    drawButton(ctx, UI.talents.back, '返回', 'ghost');
    txt(ctx, '印记只来自首次通关，重复通关不会叠加', 240, 704, 9.5,
      'rgba(206,190,158,0.55)', 'center', '500');
  }

  function drawTalentCard(ctx, app, row, index) {
    var r = app.talentRow(index);
    var edge = row.maxed ? 'rgba(152,204,124,0.55)'
      : (row.canUpgrade ? 'rgba(232,185,85,0.8)' : 'rgba(120,104,74,0.45)');
    fillRoundRect(ctx, r.x, r.y, r.w, r.h, 14, 'rgba(36,29,19,0.92)');
    strokeRoundRect(ctx, r.x, r.y, r.w, r.h, 14, edge, 1.4);

    // 左侧徽记
    fillRoundRect(ctx, r.x + 14, r.y + 18, 58, 58, 14, 'rgba(58,44,26,0.92)');
    strokeRoundRect(ctx, r.x + 14, r.y + 18, 58, 58, 14, 'rgba(200,160,86,0.35)', 1);
    txt(ctx, row.glyph, r.x + 43, r.y + 47, 24, row.canUpgrade ? '#ffe1a0' : '#cbb182',
      'center', '700');

    // 名称 + 等级圆点
    txt(ctx, row.name, r.x + 86, r.y + 30, 14.5, row.maxed ? '#d7ecc4' : '#f1e3c4', 'left', '700');
    for (var p = 0; p < row.max; p++) {
      ctx.beginPath();
      ctx.arc(r.x + 158 + p * 15, r.y + 25, 4, 0, Math.PI * 2);
      ctx.fillStyle = p < row.level ? '#e8b955' : 'rgba(120,104,74,0.5)';
      ctx.fill();
    }

    txt(ctx, row.desc, r.x + 86, r.y + 52, 11, 'rgba(226,212,180,0.92)', 'left', '600');
    var tipLine = wrapText(ctx, row.tip, r.w - 200, 9, '500', 1)[0] || '';
    txt(ctx, tipLine, r.x + 86, r.y + 72, 9, 'rgba(200,184,150,0.62)', 'left', '500');

    // 右侧升级按钮（整卡也能点，这里只是把代价写清楚）
    var bx = r.x + r.w - 100;
    var by = r.y + 30;
    var label = row.maxed ? '已满级' : (row.canUpgrade ? '升级 · ' + row.cost : '印记不足');
    fillRoundRect(ctx, bx, by, 88, 38, 19,
      row.canUpgrade ? 'rgba(122,88,30,0.95)' : 'rgba(44,36,24,0.9)');
    strokeRoundRect(ctx, bx, by, 88, 38, 19,
      row.canUpgrade ? 'rgba(255,214,120,0.85)' : 'rgba(120,104,74,0.45)', 1.2);
    txt(ctx, label, bx + 44, by + 20, 11.5,
      row.canUpgrade ? '#ffe9b0' : 'rgba(180,164,132,0.7)', 'center', '700');
  }

  /* ------------------------------ 引导页 ------------------------------ */

  function drawGuide(ctx, app) {
    var vp = viewportRect(app);
    ctx.fillStyle = 'rgba(6,10,4,0.66)';
    ctx.fillRect(vp.x, vp.y, vp.w, vp.h);
    var panel = UI.guide.panel;
    drawPanel(ctx, panel);

    txt(ctx, '守夜指南', 240, 142, 25, '#f2d79a', 'center', '700', 'rgba(30,20,8,0.8)');
    txt(ctx, '踩格充能 · 合成升阶 · 守住长夜', 240, 172, 11.5, 'rgba(214,194,154,0.7)', 'center', '600');

    var steps = [
      {
        num: '1',
        title: '守夜人在棋盘内圈巡逻',
        desc: '每踏上一格就触发一次事件：踩到符印格 +1 充能'
      },
      {
        num: '2',
        title: '充满才开火，然后清空',
        desc: '每种符印需求不同，充满自动攻击/生效，再重新充能'
      },
      {
        num: '3',
        title: '同种同阶合成升阶',
        desc: '合成时充能按比例合并（平均后取整，上限为需求−1）'
      }
    ];

    for (var i = 0; i < steps.length; i++) {
      var y = 210 + i * 58;
      ctx.fillStyle = 'rgba(20,16,10,0.6)';
      ctx.beginPath();
      ctx.arc(78, y + 5, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(232,185,85,0.55)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      txt(ctx, steps[i].num, 78, y + 6, 15, '#f0cf8b', 'center', '700');
      txt(ctx, steps[i].title, 104, y, 13.5, '#f1e3c4', 'left', '700');
      txt(ctx, steps[i].desc, 104, y + 19, 10, 'rgba(200,184,150,0.78)', 'left', '500');
    }

    drawSectionTitle(ctx, '守夜符池（随关卡解锁）', 388);

    var cols = [56, 240];
    for (i = 0; i < C.SIGIL_ORDER.length; i++) {
      var type = C.SIGIL_ORDER[i];
      var def = C.SIGILS[type];
      var cx = cols[i % 2];
      var cy = 408 + Math.floor(i / 2) * 62;
      fillRoundRect(ctx, cx, cy, 184, 54, 12, 'rgba(28,23,15,0.82)');
      strokeRoundRect(ctx, cx, cy, 184, 54, 12, 'rgba(130,104,60,0.4)', 1);
      fillRoundRect(ctx, cx + 7, cy + 7, 40, 40, 10, alphaColor(def.dark, 0.9));
      drawItemIcon(ctx, type, cx + 27, cy + 27, 30, false);
      txt(ctx, def.name, cx + 54, cy + 18, 12, def.accent, 'left', '700');
      txt(ctx, def.tag + ' · 充能 ' + def.need, cx + 54, cy + 36, 9.5,
        'rgba(202,186,150,0.7)', 'left', '500');
    }

    txt(ctx, '关卡前可携带符印，受种类与数量上限限制', 240, 610, 10.5,
      'rgba(226,196,138,0.75)', 'center', '600');

    drawButton(ctx, UI.guide.start, '知道了，去选关', 'primary');
    drawButton(ctx, UI.guide.back, '返回', 'ghost');
  }

  /* ------------------------------ 关卡选择 / 携带符印 ------------------------------ */

  function drawLevelSelect(ctx, app) {
    var vp = viewportRect(app);
    ctx.fillStyle = 'rgba(5,9,4,0.62)';
    ctx.fillRect(vp.x, vp.y, vp.w, vp.h);
    drawPanel(ctx, UI.levels.panel);

    txt(ctx, '选择关卡', 240, 150, 24, '#f2d79a', 'center', '700', 'rgba(30,20,8,0.8)');
    txt(ctx, '已解锁 ' + (app.unlocked + 1) + '/' + C.LEVELS.length + ' · 通关解锁下一关',
      240, 174, 10.5, 'rgba(214,194,154,0.7)', 'center', '600');

    // 下一关提示：第一关还没通关的已解锁关卡标成「推荐」，给玩家明确的下一步
    var nextIndex = -1;
    for (var n = 0; n < C.LEVELS.length; n++) {
      if (app.isUnlocked(n) && app.levelBestOf(C.LEVELS[n]) <= 0) { nextIndex = n; break; }
    }
    if (nextIndex < 0) nextIndex = Math.min(app.unlocked, C.LEVELS.length - 1);

    for (var i = 0; i < C.LEVELS.length; i++) {
      var level = C.LEVELS[i];
      var row = app.levelRow(i);
      var unlocked = app.isUnlocked(i);
      var best = app.levelBestOf(level);
      var cleared = best > 0;
      var isNext = unlocked && i === nextIndex;

      // 10 关：两列紧凑卡片（单列会顶到月卡入口）
      if (C.LEVELS.length > 6) {
        fillRoundRect(ctx, row.x, row.y, row.w, row.h, 13,
          unlocked ? 'rgba(36,29,19,0.92)' : 'rgba(24,20,15,0.72)');
        strokeRoundRect(ctx, row.x, row.y, row.w, row.h, 13,
          isNext ? 'rgba(255,214,130,0.95)'
            : (unlocked ? (cleared ? 'rgba(152,204,124,0.5)' : 'rgba(200,160,86,0.5)')
              : 'rgba(80,70,54,0.42)'), isNext ? 2 : 1.3);
        txt(ctx, String(i + 1), row.x + 17, row.y + 23, 15,
          unlocked ? '#f0cf8b' : 'rgba(150,140,120,0.45)', 'center', '700');
        txt(ctx, level.name, row.x + 32, row.y + 19, 13,
          unlocked ? '#f1e3c4' : 'rgba(160,150,130,0.55)', 'left', '700');
        var compactLayout = C.layoutOf(level);
        txt(ctx, compactLayout.name + ' · ' + level.waves.length + ' 波',
          row.x + 32, row.y + 33, 8.5,
          unlocked ? 'rgba(200,184,150,0.7)' : 'rgba(150,140,120,0.4)', 'left', '500');
        var compactShape = UI.shapePreview(compactLayout, row.x + row.w - 22, row.y + 40, 3.8);
        for (var csc = 0; csc < compactShape.cells.length; csc++) {
          var ccell = compactShape.cells[csc];
          var ctone = ccell.blocked ? 'rgba(86,92,70,0.9)'
            : (ccell.campfire ? '#e8b955' : (unlocked ? 'rgba(200,168,104,0.75)' : 'rgba(90,84,68,0.5)'));
          fillRoundRect(ctx, ccell.x, ccell.y, ccell.w, ccell.h, 1.5, ctone);
        }
        txt(ctx, '种≤' + level.typeLimit + ' · 格≤' + level.countLimit,
          row.x + 32, row.y + 48, 8, 'rgba(196,180,148,0.6)', 'left', '500');
        txt(ctx, (level.rule && level.rule.name) || level.flow,
          row.x + 32, row.y + 63, 8.5, 'rgba(226,196,132,0.8)', 'left', '600');
        txt(ctx, cleared ? '最佳 ' + best : (unlocked ? (isNext ? '▶ 推荐' : '未通关') : '未解锁'),
          row.x + row.w - 8, row.y + 19, 9,
          cleared ? '#e6c479' : (isNext ? '#ffe1a0'
            : (unlocked ? 'rgba(226,210,176,0.92)' : 'rgba(150,140,120,0.45)')),
          'right', '600');
        continue;
      }

      fillRoundRect(ctx, row.x, row.y, row.w, row.h, 14,
        unlocked ? 'rgba(36,29,19,0.92)' : 'rgba(24,20,15,0.72)');
      strokeRoundRect(ctx, row.x, row.y, row.w, row.h, 14,
        isNext ? 'rgba(255,214,130,0.95)'
          : (unlocked ? (cleared ? 'rgba(152,204,124,0.5)' : 'rgba(200,160,86,0.5)')
            : 'rgba(80,70,54,0.42)'), isNext ? 2 : 1.4);

      txt(ctx, String(i + 1), row.x + 26, row.y + row.h / 2, 20,
        unlocked ? '#f0cf8b' : 'rgba(150,140,120,0.45)', 'center', '700');
      txt(ctx, level.name, row.x + 48, row.y + 22, 15,
        unlocked ? '#f1e3c4' : 'rgba(160,150,130,0.55)', 'left', '700');
      var layoutDef = C.layoutOf(level);
      txt(ctx, layoutDef.name + ' · ' + level.waves.length + ' 波 · '
        + ((level.rule && level.rule.name) || level.flow),
        row.x + 48, row.y + 42, 9.5,
        unlocked ? 'rgba(200,184,150,0.7)' : 'rgba(150,140,120,0.4)', 'left', '500');

      // 棋盘形状预览（数据驱动布局）
      var shape = UI.shapePreview(layoutDef, row.x + row.w - 30, row.y + 40, 5.5);
      for (var sc = 0; sc < shape.cells.length; sc++) {
        var cell = shape.cells[sc];
        var tone = cell.blocked ? 'rgba(86,92,70,0.9)'
          : (cell.campfire ? '#e8b955' : (unlocked ? 'rgba(200,168,104,0.75)' : 'rgba(90,84,68,0.5)'));
        fillRoundRect(ctx, cell.x, cell.y, cell.w, cell.h, 2, tone);
      }

      for (var k = 0; k < level.pool.length; k++) {
        var type = level.pool[k];
        var def = C.SIGILS[type];
        var ix = row.x + 48 + k * 22;
        fillRoundRect(ctx, ix, row.y + 54, 18, 18, 6,
          unlocked ? alphaColor(def.dark, 0.9) : 'rgba(40,36,28,0.7)');
        drawItemIcon(ctx, type, ix + 9, row.y + 63, 14, !unlocked);
      }

      txt(ctx, '种类≤' + level.typeLimit + ' · 数量≤' + level.countLimit,
        row.x + row.w - 14, row.y + 64, 9, 'rgba(196,180,148,0.6)', 'right', '500');
      txt(ctx, cleared ? '最佳 ' + best : (unlocked ? (isNext ? '▶ 推荐' : '未通关') : '未解锁'),
        row.x + row.w - 14, row.y + 22, 11,
        cleared ? '#e6c479' : (isNext ? '#ffe1a0'
          : (unlocked ? 'rgba(226,210,176,0.92)' : 'rgba(150,140,120,0.45)')),
        'right', '600');

      if (!unlocked) {
        ctx.save();
        ctx.strokeStyle = 'rgba(170,158,132,0.6)';
        ctx.lineWidth = 1.8;
        ctx.strokeRect(row.x + row.w - 34, row.y + 44, 12, 10);
        ctx.beginPath();
        ctx.arc(row.x + row.w - 28, row.y + 44, 4.2, Math.PI, 0);
        ctx.stroke();
        ctx.restore();
      }
    }

    // mock 月卡入口：未开通 → 开通；今日未领 → 领取；已领 → 切去广告
    var month = UI.levels.month;
    var status = app.monthCardStatus();
    fillRoundRect(ctx, month.x, month.y, month.w, month.h, 13, 'rgba(44,38,24,0.85)');
    strokeRoundRect(ctx, month.x, month.y, month.w, month.h, 13,
      status.claimable ? 'rgba(232,185,85,0.85)' : 'rgba(140,120,80,0.5)', 1);
    var monthText = !status.owned
      ? 'MOCK 月卡：开通（¥0，不接支付）'
      : (status.claimable
        ? 'MOCK 月卡：领取今日 ' + status.dailyCoins + ' 余烬币'
        : 'MOCK 月卡：今日已领 · 免广告 ' + (status.noAds ? '开' : '关'));
    txt(ctx, monthText, month.x + month.w / 2, month.y + 17, 9.5,
      status.claimable ? '#ffe0a0' : 'rgba(214,196,158,0.8)', 'center', '600');

    drawButton(ctx, UI.levels.back, '返回', 'ghost');
  }

  function drawLoadout(ctx, app) {
    var vp = viewportRect(app);
    ctx.fillStyle = 'rgba(5,9,4,0.62)';
    ctx.fillRect(vp.x, vp.y, vp.w, vp.h);
    var level = C.LEVELS[app.levelIndex];
    drawPanel(ctx, UI.loadout.panel);

    txt(ctx, '第 ' + (app.levelIndex + 1) + ' 关 · ' + level.name, 240, 140, 22,
      '#f2d79a', 'center', '700', 'rgba(30,20,8,0.8)');
    var tipLines = wrapText(ctx, level.tip, 424, 10.5, '600', 2);
    var tipTop = tipLines.length > 1 ? 160 : 168;
    for (var tl = 0; tl < tipLines.length; tl++) {
      txt(ctx, tipLines[tl], 240, tipTop + tl * 13, 10.5, 'rgba(214,194,154,0.72)', 'center', '600');
    }

    // 本关抗性与优惠：配阵容前先看清「怪抗什么 / 这一关奖励什么」
    var levelEffects = [];
    C.resistOf(level).forEach(function (item) {
      levelEffects.push('抗' + item.name + ' ' + Math.round(item.value * 100) + '%');
    });
    C.perksOf(level).forEach(function (perk) {
      levelEffects.push(perk.name + '（' + perk.short + '）');
    });
    if (levelEffects.length) {
      var effectY = tipTop + (tipLines.length - 1) * 13 + 18;
      txt(ctx, '关卡效果：' + levelEffects.join(' · '), 240, effectY, 9.5,
        'rgba(232,196,130,0.92)', 'center', '600');
    }

    var typeCount = {};
    for (var i = 0; i < app.loadout.length; i++) typeCount[app.loadout[i]] = true;
    var kinds = Object.keys(typeCount).length;
    var over = app.loadout.length >= level.countLimit;
    txt(ctx, '种类 ' + kinds + '/' + level.typeLimit + '　·　数量 ' +
      app.loadout.length + '/' + level.countLimit, 240, 202, 12,
      over ? '#f0c07a' : 'rgba(226,212,180,0.9)', 'center', '700');

    for (var k = 0; k < level.pool.length; k++) {
      var type = level.pool[k];
      var def = C.SIGILS[type];
      var rect = app.loadoutCard(k);
      var picked = app.loadout.indexOf(type) >= 0;
      var count = 0;
      for (var c = 0; c < app.loadout.length; c++) if (app.loadout[c] === type) count++;

      fillRoundRect(ctx, rect.x, rect.y, rect.w, rect.h, 14,
        picked ? alphaColor(def.color, 0.24) : 'rgba(28,23,15,0.86)');
      strokeRoundRect(ctx, rect.x, rect.y, rect.w, rect.h, 14,
        picked ? alphaColor(def.accent, 0.85) : 'rgba(130,104,60,0.42)', picked ? 2 : 1);

      fillRoundRect(ctx, rect.x + 8, rect.y + 8, 38, 38, 10, alphaColor(def.dark, 0.92));
      drawItemIcon(ctx, type, rect.x + 27, rect.y + 27, 30, false);
      var loadRarity = C.rarityOf(type);
      txt(ctx, def.name, rect.x + 54, rect.y + 18, 12.5, def.accent, 'left', '700');
      txt(ctx, def.tag, rect.x + 54, rect.y + 34, 9, 'rgba(202,186,150,0.72)', 'left', '500');
      txt(ctx, '充能 ' + def.need + ' 次' + (loadRarity ? ' · ' + loadRarity.name + loadRarity.label : ''),
        rect.x + 54, rect.y + 48, 8.5,
        loadRarity ? alphaColor(loadRarity.ring, 0.9) : 'rgba(196,182,150,0.62)', 'left', '600');
      txt(ctx, def.effect.slice(0, 10), rect.x + 10, rect.y + 68, 8.5,
        'rgba(196,182,150,0.55)', 'left', '500');

      if (count > 0) {
        fillRoundRect(ctx, rect.x + rect.w - 34, rect.y + 4, 30, 24, 12, 'rgba(232,185,85,0.92)');
        txt(ctx, '−' + count, rect.x + rect.w - 19, rect.y + 16, 12, '#2c1e09', 'center', '700');
      }
    }

    // 本关夜袭预览：让玩家在开打前知道会遇到什么
    var rows = Math.ceil(level.pool.length / 2);
    var listY = UI.loadout.card.y + rows * (UI.loadout.card.h + UI.loadout.card.gapY) + 10;
    txt(ctx, '本关夜袭 · 共 ' + level.waves.length + ' 波', 240, listY, 11, '#e6c479',
      'center', '700');
    for (var w = 0; w < level.waves.length; w++) {
      var comp = level.waves[w];
      var parts = [];
      for (var key in comp) {
        if (!Object.prototype.hasOwnProperty.call(comp, key)) continue;
        var def2 = C.ENEMIES[key];
        parts.push((def2 ? def2.name : key) + '×' + comp[key]);
      }
      txt(ctx, '第 ' + (w + 1) + ' 波　' + parts.join(' · '), 240, listY + 15 + w * 13,
        9.5, 'rgba(206,190,158,0.72)', 'center', '500');
    }

    // 底部操作提示：v2.15 之前这里两行都画在 y=630，字叠在一起（截图自检发现）
    txt(ctx, '点卡片 +1 · 右上角 − 减一 · 进关后在商店买符印放空格', 240, 614, 9.5,
      'rgba(206,190,158,0.7)', 'center', '500');
    var layoutDef = C.layoutOf(level);
    txt(ctx, '棋盘：' + layoutDef.name + ' · ' + layoutDef.note, 240, 630, 9,
      'rgba(200,184,150,0.62)', 'center', '500');

    // 当前携带触发的羁绊（v2.15）：一行写完，让「带什么」的组合差异开打前就看得见
    var activeSyn = C.synergyOf(app.loadout);
    if (activeSyn.length) {
      txt(ctx, '羁绊 ' + activeSyn.map(function (sy) { return sy.name; }).join(' · ')
        + '：' + activeSyn.map(function (sy) { return sy.short; }).join('　'),
        240, 647, 9, '#ffd98f', 'center', '600');
    } else {
      txt(ctx, '凑齐「矛+弓 / 火+霜 / 草+铃」会触发羁绊', 240, 647, 9,
        'rgba(200,184,150,0.5)', 'center', '500');
    }

    drawButton(ctx, UI.loadout.start, '开始守夜', 'primary');
    drawButton(ctx, UI.loadout.back, '返回', 'ghost');
  }

  function drawSigilIntro(ctx, app) {
    var card = app.introCard;
    if (!card) return;
    var def = C.SIGILS[card.type];
    if (!def) return;

    var introVp = viewportRect(app);
    ctx.fillStyle = 'rgba(4,8,4,0.8)';
    ctx.fillRect(introVp.x, introVp.y, introVp.w, introVp.h);
    drawPanel(ctx, UI.intro.panel);

    txt(ctx, '新符印 · 首次出现', 240, 214, 12, '#e6c479', 'center', '700');
    var introRarity = C.rarityOf(card.type);
    fillRoundRect(ctx, 192, 240, 96, 96, 22, alphaColor(def.dark, 0.95));
    strokeRoundRect(ctx, 192, 240, 96, 96, 22,
      introRarity ? alphaColor(introRarity.ring, 0.9) : alphaColor(def.accent, 0.6),
      introRarity && introRarity.index >= 3 ? 3 : 1.6);
    drawItemIcon(ctx, card.type, 240, 288, 74, false);
    // 抽到提示：稀有度写在最显眼的位置（白/绿/蓝/橙/红/彩）
    if (introRarity) {
      fillRoundRect(ctx, 240 - 46, 240 - 13, 92, 24, 12, alphaColor(introRarity.color, 0.92));
      txt(ctx, introRarity.name + '·' + introRarity.label, 240, 240 - 1, 12,
        'rgba(24,18,10,0.92)', 'center', '700');
    }

    txt(ctx, def.name, 240, 366, 23, def.accent, 'center', '700', 'rgba(24,18,10,0.85)');
    txt(ctx, def.tag + ' · 充能需求 ' + def.need + ' 次', 240, 392, 11.5,
      '#f0dda8', 'center', '600');

    // 充能分段条
    var pipW = Math.min(34, 220 / def.need);
    var totalW = pipW * def.need + (def.need - 1) * 4;
    var startX = 240 - totalW / 2;
    for (var s = 0; s < def.need; s++) {
      fillRoundRect(ctx, startX + s * (pipW + 4), 412, pipW, 9, 4.5, alphaColor(def.accent, 0.85));
    }

    txt(ctx, '充能方式', 240, 446, 10, 'rgba(226,196,138,0.8)', 'center', '700');
    txt(ctx, def.chargeTip, 240, 464, 10.8, 'rgba(226,212,180,0.9)', 'center', '600');
    txt(ctx, '符印效果', 240, 492, 10, 'rgba(226,196,138,0.8)', 'center', '700');
    txt(ctx, def.effect, 240, 510, 10.8, 'rgba(226,212,180,0.9)', 'center', '600');
    txt(ctx, '充满后自动生效并清空充能，引导只出现这一次', 240, 542, 9,
      'rgba(198,184,152,0.6)', 'center', '500');

    drawButton(ctx, UI.intro.ok, '知道了', 'primary');
  }

  /* ------------------------------ 结算 / 暂停 ------------------------------ */

  function drawResult(ctx, app) {
    var summary = app.lastSummary
      || { score: 0, kills: 0, wavesCleared: 0, baseHp: 0, maxHp: 100, totalWaves: 0 };
    var resultVp = viewportRect(app);
    ctx.fillStyle = 'rgba(5,9,4,0.7)';
    ctx.fillRect(resultVp.x, resultVp.y, resultVp.w, resultVp.h);

    var panel = UI.result.panel;
    drawPanel(ctx, panel);

    var victory = summary.victory;
    var diag = summary.diagnosis || null;
    var titleColor = victory ? '#a8e07a' : '#e08a70';
    txt(ctx, '第 ' + (app.levelIndex + 1) + ' 关 · ' + (summary.levelName || ''), 240, 178,
      12, '#e6c479', 'center', '600');
    if (victory) {
      ctx.save();
      ctx.shadowColor = 'rgba(150,220,110,0.45)';
      ctx.shadowBlur = 22;
      txt(ctx, '守夜成功', 240, 218, 32, titleColor, 'center', '700', 'rgba(20,30,10,0.85)');
      ctx.restore();
      txt(ctx, diag ? diag.title : '这一夜被你和篝火一起熬过去了', 240, 250, 11.5,
        'rgba(214,226,186,0.78)', 'center', '600');
    } else {
      var dawn = summary.defeatReason === 'dawn';
      ctx.save();
      ctx.shadowColor = dawn ? 'rgba(230,170,90,0.4)' : 'rgba(220,90,60,0.4)';
      ctx.shadowBlur = 22;
      txt(ctx, dawn ? '黎明已至' : (summary.defeatReason === 'ember' ? '天亮火灭' : '篝火熄灭'),
        240, 218, 32, dawn ? '#f0c884' : titleColor, 'center', '700', 'rgba(34,14,8,0.85)');
      ctx.restore();
      // v2.15：失败不再只说「守得更久」，直接给一句诊断（钱没花 / 没合成 / 没控）
      txt(ctx, diag ? diag.title : '夜袭还没结束，下一次守得更久一点', 240, 250, 11.5,
        'rgba(232,206,182,0.86)', 'center', '600');
    }

    if (app.isNewBest) {
      fillRoundRect(ctx, 178, 268, 124, 24, 12, 'rgba(210,160,60,0.22)');
      strokeRoundRect(ctx, 178, 268, 124, 24, 12, 'rgba(232,185,85,0.6)', 1);
      txt(ctx, '新纪录！', 240, 281, 12, '#ffdc8f', 'center', '700');
    }
    if (victory && app.newlyUnlocked) {
      fillRoundRect(ctx, 158, 296, 164, 24, 12, 'rgba(120,200,110,0.18)');
      strokeRoundRect(ctx, 158, 296, 164, 24, 12, 'rgba(150,220,130,0.55)', 1);
      txt(ctx, '解锁第 ' + (app.levelIndex + 2) + ' 关', 240, 309, 11.5, '#c8f0a8', 'center', '700');
    }

    txt(ctx, '本局得分', 240, 330, 11, 'rgba(200,184,150,0.7)', 'center', '600');
    ctx.save();
    ctx.shadowColor = 'rgba(255,190,90,0.35)';
    ctx.shadowBlur = 16;
    txt(ctx, String(summary.score), 240, 364, 36, '#ffe6a8', 'center', '700');
    ctx.restore();

    // 分隔线
    ctx.strokeStyle = 'rgba(190,156,90,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(90, 394);
    ctx.lineTo(390, 394);
    ctx.stroke();

    var stats = [
      { label: '抵达波次', value: summary.waveReached + ' / ' + (summary.totalWaves || 0) },
      { label: '击杀', value: String(summary.kills) },
      { label: '剩余篝火', value: Math.ceil(summary.baseHp) + ' / ' + summary.maxHp }
    ];
    for (var i = 0; i < stats.length; i++) {
      var cx = 118 + i * 122;
      txt(ctx, stats[i].value, cx, 424, 18, '#f2e2bc', 'center', '700');
      txt(ctx, stats[i].label, cx, 448, 10, 'rgba(196,180,148,0.66)', 'center', '500');
    }

    var level = C.LEVELS[app.levelIndex];
    var best = app.levelBestOf(level);
    txt(ctx, '本关最佳 ' + best + '　·　充能 ' + (summary.charges || 0) + ' 次',
      240, 482, 11, '#dfbd7a', 'center', '600');
    if (diag) {
      // 诊断两行：本局发生了什么 + 下一局改什么
      txt(ctx, diag.line, 240, 503, 10, 'rgba(228,212,184,0.86)', 'center', '600');
      txt(ctx, '建议：' + diag.tip, 240, 520, 9, 'rgba(200,184,152,0.74)', 'center', '500');
    } else if (best > 0 && summary.score < best) {
      txt(ctx, '还差 ' + (best - summary.score) + ' 分追平纪录', 240, 508, 9.5,
        'rgba(200,184,150,0.55)', 'center', '500');
    }

    // mock 广告复活：失败时提供一次「篝火复燃」，敌人退回森林
    // 天亮失败不提供复活：时间已经过了，复活会立刻再次判负
    if (summary.defeat && summary.defeatReason !== 'dawn' && summary.defeatReason !== 'ember') {
      var reviveLeft = C.AD_PLACEMENTS.revive.limit
        - ((app.battle && app.battle.adUses.revive) || 0);
      if (reviveLeft > 0) {
        drawButton(ctx, UI.result.revive, 'MOCK 广告 · 复活篝火（+' 
          + C.AD_PLACEMENTS.revive.hp + ' 耐久）', 'primary');
      } else {
        txt(ctx, '本关的 mock 复活次数已用完', 240, UI.result.revive.y + 24, 10,
          'rgba(180,168,146,0.7)', 'center', '500');
      }
    }

    drawButton(ctx, UI.result.again, '重玩本关', 'ghost');
    if (app.canNextLevel()) {
      drawButton(ctx, UI.result.next, '下一关', 'primary');
    } else {
      drawButton(ctx, UI.result.next, victory ? '已全部通关' : '继续挑战', 'primary');
    }
    drawButton(ctx, UI.result.change, '换一套符印', 'ghost');
    drawButton(ctx, UI.result.home, '返回关卡', 'ghost');
  }

  function drawPause(ctx, app) {
    var vp = viewportRect(app);
    ctx.fillStyle = 'rgba(5,9,4,0.62)';
    ctx.fillRect(vp.x, vp.y, vp.w, vp.h);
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
    } else if (app.screen === 'levels') {
      drawLevelSelect(ctx, app);
    } else if (app.screen === 'talents') {
      drawTalentScene(ctx, app);
    } else if (app.screen === 'loadout') {
      drawLoadout(ctx, app);
    } else {
      drawBattleScene(ctx, app);
      ctx.restore();
      app.effects.draw(ctx);
      if (app.screen === 'playing') {
        drawHud(ctx, app);
      }
      if (app.screen === 'playing' && app.introCard) {
        drawSigilIntro(ctx, app);
      }
      if (app.paused && app.screen === 'playing') {
        drawPause(ctx, app);
      }
      if (app.screen === 'result') {
        drawResult(ctx, app);
      }
      if (app.ad) drawAdOverlay(ctx, app);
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
    // 关卡机制说明会比较长：折成最多 3 行，避免像 v2.10 那样被画布裁掉
    var lines = wrapText(ctx, toast.text, 424, 12.5, '600', 4);
    var lineH = 16;
    var h = lines.length > 1 ? 18 + lines.length * lineH : 34;
    var top = 249 - h / 2;
    ctx.font = font(12.5, '600');
    var measured = 0;
    for (var i = 0; i < lines.length; i++) {
      measured = Math.max(measured, ctx.measureText(lines[i]).width);
    }
    var w = Math.min(462, measured + 34);
    fillRoundRect(ctx, W / 2 - w / 2, top, w, h, 17, 'rgba(18,14,9,0.92)');
    strokeRoundRect(ctx, W / 2 - w / 2, top, w, h, 17,
      toast.tone === 'warn' ? 'rgba(226,120,90,0.6)' : 'rgba(200,160,86,0.5)', 1);
    for (var l = 0; l < lines.length; l++) {
      txt(ctx, lines[l], W / 2, top + h / 2 + (l - (lines.length - 1) / 2) * lineH, 12.5,
        toast.tone === 'warn' ? '#f0b49e' : '#f0dda8', 'center', '600');
    }
    ctx.restore();
  }

  return {
    render: render,
    drawItemIcon: drawItemIcon,
    drawButton: drawButton,
    font: font
  };
}));

/* 程序化美术基元：宣纸、水墨、印章、木框 —— 全部运行时绘制，无外部素材 */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../core/config.js'));
  else { root.BMD = root.BMD || {}; root.BMD.Art = factory(root.BMD.Config); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C) {
  'use strict';

  var P = {
    paper: '#f0e2c2',
    paperMid: '#e5d3ab',
    paperDark: '#d3bb8c',
    paperShade: '#c2a878',
    ink: '#2b2118',
    inkSoft: 'rgba(43,33,24,0.55)',
    inkFaint: 'rgba(43,33,24,0.14)',
    seal: '#a8342a',
    sealDark: '#7a211a',
    gold: '#c99a3f',
    goldLight: '#e8c877',
    jade: '#3f6f5a',
    wood: '#5a3a22',
    woodDark: '#37220f',
    enemy: '#5f2a20',
    enemyTone: '#7d3427',
    white: '#fbf4e2'
  };

  var FONT = '"Noto Serif CJK SC","Source Han Serif SC","Songti SC","STSong","KaiTi","Kaiti SC",serif';

  function font(size, weight) { return (weight || '700') + ' ' + Math.round(size) + 'px ' + FONT; }

  function hash(n) {
    var x = Math.sin(n * 127.1 + 3.7) * 43758.5453;
    return x - Math.floor(x);
  }
  function hash2(n, m) { return hash(n * 13.13 + m * 71.7); }

  function roundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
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

  function text(ctx, str, x, y, size, color, opts) {
    opts = opts || {};
    ctx.save();
    ctx.font = font(size, opts.weight);
    ctx.textAlign = opts.align || 'center';
    ctx.textBaseline = opts.baseline || 'middle';
    if (opts.stroke) {
      ctx.lineWidth = opts.strokeWidth || Math.max(2, size * 0.12);
      ctx.strokeStyle = opts.stroke;
      ctx.lineJoin = 'round';
      ctx.strokeText(str, x, y);
    }
    if (opts.shadow) {
      ctx.fillStyle = opts.shadow;
      ctx.fillText(str, x + (opts.shadowX || 2), y + (opts.shadowY || 2));
    }
    ctx.fillStyle = color || P.ink;
    ctx.fillText(str, x, y);
    ctx.restore();
  }

  function measure(ctx, str, size, weight) {
    ctx.save();
    ctx.font = font(size, weight);
    var w = ctx.measureText(str).width;
    ctx.restore();
    return w;
  }

  // 宣纸底：渐变 + 纤维 + 颗粒 + 边缘压暗
  function parchment(ctx) {
    var g = ctx.createLinearGradient(0, 0, 0, C.VIEW.h);
    g.addColorStop(0, '#f3e4bd');
    g.addColorStop(0.32, '#ead7ac');
    g.addColorStop(0.68, '#dfc79a');
    g.addColorStop(1, '#c6a877');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, C.VIEW.w, C.VIEW.h);

    // 横向纤维
    var i;
    for (i = 0; i < 46; i++) {
      var yy = hash(i * 4.4) * C.VIEW.h;
      ctx.strokeStyle = 'rgba(120,92,54,' + (0.02 + hash(i * 2.3) * 0.045).toFixed(3) + ')';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, yy);
      ctx.lineTo(C.VIEW.w, yy + (hash(i) - 0.5) * 6);
      ctx.stroke();
    }
    // 纸纹颗粒
    for (i = 0; i < 220; i++) {
      var x = hash(i * 2.1) * C.VIEW.w;
      var y = hash(i * 5.3) * C.VIEW.h;
      var a = 0.03 + hash(i * 7.7) * 0.06;
      ctx.fillStyle = 'rgba(90,66,38,' + a.toFixed(3) + ')';
      ctx.fillRect(x, y, 1.4 + hash(i) * 2.2, 1 + hash(i * 3) * 1.4);
    }
    // 右上淡红日轮
    var sun = ctx.createRadialGradient(566, 96, 8, 566, 96, 120);
    sun.addColorStop(0, 'rgba(168,52,42,0.18)');
    sun.addColorStop(1, 'rgba(168,52,42,0)');
    ctx.fillStyle = sun;
    ctx.beginPath(); ctx.arc(566, 96, 120, 0, Math.PI * 2); ctx.fill();

    var vg = ctx.createRadialGradient(C.VIEW.w / 2, C.VIEW.h * 0.42, C.VIEW.h * 0.26, C.VIEW.w / 2, C.VIEW.h * 0.45, C.VIEW.h * 0.8);
    vg.addColorStop(0, 'rgba(60,40,20,0)');
    vg.addColorStop(1, 'rgba(60,40,20,0.42)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, C.VIEW.w, C.VIEW.h);
  }

  // 远山：三层水墨剪影
  function mountains(ctx, time) {
    var layers = [
      { y: 236, amp: 40, color: 'rgba(78,62,42,0.09)', seed: 1.7 },
      { y: 268, amp: 32, color: 'rgba(70,54,36,0.12)', seed: 3.1 },
      { y: 300, amp: 24, color: 'rgba(60,46,30,0.16)', seed: 5.4 }
    ];
    layers.forEach(function (L) {
      ctx.beginPath();
      ctx.moveTo(-40, L.y + 80);
      for (var x = -40; x <= C.VIEW.w + 40; x += 36) {
        var n = Math.sin(x * 0.011 + L.seed) + 0.5 * Math.sin(x * 0.027 + L.seed * 2) + 0.25 * Math.sin(x * 0.06 + L.seed);
        ctx.lineTo(x, L.y - n * L.amp);
      }
      ctx.lineTo(C.VIEW.w + 40, L.y + 90);
      ctx.lineTo(-40, L.y + 90);
      ctx.closePath();
      ctx.fillStyle = L.color;
      ctx.fill();
    });
  }

  // 飘动云雾：只在上下留白处，低透明度，避免抢棋盘
  function clouds(ctx, time) {
    var list = [
      { x: 40, y: 112, s: 1.15, v: 6, a: 0.055 },
      { x: 480, y: 126, s: 0.9, v: 4, a: 0.045 }
    ];
    list.forEach(function (c, ci) {
      var x = ((c.x + time * c.v) % (C.VIEW.w + 360)) - 180;
      ctx.save();
      ctx.globalAlpha = c.a;
      ctx.fillStyle = '#3a2c1e';
      for (var i = 0; i < 5; i++) {
        var r = (20 + i * 7) * c.s;
        ctx.beginPath();
        ctx.ellipse(x + i * 26 * c.s, c.y + Math.sin(time * 0.5 + ci + i) * 3, r * 1.7, r * 0.9, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });
  }

  function nail(ctx, x, y, r) {
    var g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 0.5, x, y, r);
    g.addColorStop(0, '#e6c98f');
    g.addColorStop(1, '#8a6428');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }

  // 木框 + 内衬宣纸，返回内区
  function boardFrame(ctx, rect) {
    ctx.save();
    ctx.shadowColor = 'rgba(40,25,10,0.35)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 10);
    var wood = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h);
    wood.addColorStop(0, '#6b4626');
    wood.addColorStop(0.5, '#4e3018');
    wood.addColorStop(1, '#33200e');
    ctx.fillStyle = wood;
    ctx.fill();
    ctx.restore();

    // 木纹
    ctx.save();
    ctx.beginPath();
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 10);
    ctx.clip();
    for (var i = 0; i < 26; i++) {
      var yy = rect.y + hash(i * 3.3) * rect.h;
      ctx.strokeStyle = 'rgba(20,12,4,' + (0.06 + hash(i) * 0.1).toFixed(2) + ')';
      ctx.lineWidth = 1 + hash(i * 5) * 2;
      ctx.beginPath();
      ctx.moveTo(rect.x, yy);
      ctx.bezierCurveTo(rect.x + rect.w * 0.3, yy + 6, rect.x + rect.w * 0.7, yy - 6, rect.x + rect.w, yy + 2);
      ctx.stroke();
    }
    ctx.restore();

    // 内纸面
    var inner = { x: rect.x + 16, y: rect.y + 16, w: rect.w - 32, h: rect.h - 32 };
    var paper = ctx.createLinearGradient(inner.x, inner.y, inner.x, inner.y + inner.h);
    paper.addColorStop(0, '#f2e5c6');
    paper.addColorStop(0.55, '#e9d7b0');
    paper.addColorStop(1, '#dcc497');
    roundRect(ctx, inner.x, inner.y, inner.w, inner.h, 4);
    ctx.fillStyle = paper;
    ctx.fill();
    ctx.strokeStyle = 'rgba(43,33,24,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 四角钉子
    nail(ctx, rect.x + 7, rect.y + 7, 4);
    nail(ctx, rect.x + rect.w - 7, rect.y + 7, 4);
    nail(ctx, rect.x + 7, rect.y + rect.h - 7, 4);
    nail(ctx, rect.x + rect.w - 7, rect.y + rect.h - 7, 4);
    return inner;
  }

  // 木质墙/栅栏条（左侧阿斗防线）
  function palisade(ctx, x, y, w, h) {
    var g = ctx.createLinearGradient(x, y, x + w, y);
    g.addColorStop(0, '#4b2f18');
    g.addColorStop(0.45, '#7a5228');
    g.addColorStop(1, '#4a2d16');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    for (var i = 0; i < 9; i++) {
      var yy = y + (h / 9) * i;
      ctx.strokeStyle = 'rgba(30,18,8,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, yy);
      ctx.lineTo(x + w, yy + 3);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(220,180,120,0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, yy + 5);
      ctx.lineTo(x + w, yy + 8);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(20,12,4,0.7)';
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
  }

  // 印章：方框 + 竖排字
  function seal(ctx, x, y, size, label, color, rotation) {
    ctx.save();
    ctx.translate(x, y);
    if (rotation) ctx.rotate(rotation);
    ctx.globalAlpha = 0.95;
    roundRect(ctx, -size / 2, -size / 2, size, size, size * 0.12);
    ctx.fillStyle = color || P.seal;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,240,210,0.55)';
    ctx.lineWidth = Math.max(1.5, size * 0.04);
    roundRect(ctx, -size / 2 + size * 0.07, -size / 2 + size * 0.07, size * 0.86, size * 0.86, size * 0.08);
    ctx.stroke();
    var fs = label.length > 1 ? size * 0.42 : size * 0.58;
    text(ctx, label, 0, 0, fs, 'rgba(255,244,226,0.95)', { weight: '700' });
    ctx.restore();
  }

  // 手绘感的圆角纸牌
  function tile(ctx, x, y, w, h, fill, stroke, radius) {
    roundRect(ctx, x, y, w, h, radius === undefined ? 6 : radius);
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function inkWash(ctx, x, y, r, alpha) {
    var g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, 'rgba(40,30,20,' + (alpha || 0.2) + ')');
    g.addColorStop(1, 'rgba(40,30,20,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 未解锁格：淡雾 + 虚线 + 云纹，弱对比，不抢视野
  function fogCell(ctx, x, y, w, h) {
    ctx.save();
    roundRect(ctx, x + 2, y + 2, w - 4, h - 4, 5);
    ctx.fillStyle = 'rgba(96,78,52,0.13)';
    ctx.fill();
    ctx.clip();
    // 细密斜纹
    ctx.strokeStyle = 'rgba(70,54,34,0.10)';
    ctx.lineWidth = 1;
    for (var i = -h; i < w; i += 9) {
      ctx.beginPath();
      ctx.moveTo(x + i, y + h);
      ctx.lineTo(x + i + h, y);
      ctx.stroke();
    }
    // 云纹
    ctx.strokeStyle = 'rgba(70,54,34,0.16)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x + w * 0.5, y + h * 0.56, w * 0.19, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + w * 0.34, y + h * 0.58, w * 0.1, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = 'rgba(70,54,34,0.24)';
    ctx.lineWidth = 1.4;
    roundRect(ctx, x + 2.5, y + 2.5, w - 5, h - 5, 5);
    ctx.stroke();
    ctx.restore();
  }

  return {
    P: P, FONT: FONT, font: font, hash: hash, hash2: hash2, roundRect: roundRect,
    text: text, measure: measure, parchment: parchment, mountains: mountains,
    clouds: clouds, boardFrame: boardFrame, palisade: palisade, seal: seal,
    tile: tile, inkWash: inkWash, fogCell: fogCell, nail: nail
  };
});

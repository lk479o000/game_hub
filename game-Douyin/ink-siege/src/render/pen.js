/**
 * 水墨画笔工具：宣纸底、墨团、笔锋、城墙、印章、毛笔边框。
 * 全部程序化绘制，无任何外部图片素材。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.InkSiege = root.InkSiege || {};
    root.InkSiege.Pen = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var PAL = {
    ink: '#1c1916', inkSoft: '#3a3530', accent: '#a5352c',
    paper: '#e9e1d1', paperDark: '#d8cfbc', mist: '#d9cfb6',
    neutral: '#7d7466', rgb: '58,52,44', name: '素墨'
  };
  var INK = PAL.ink;
  var INK_SOFT = PAL.inkSoft;
  var RED = PAL.accent;
  var PAPER = PAL.paper;
  var PAPER_DARK = PAL.paperDark;
  var GOLD = '#c8a45c';

  /** 切皮肤：只换纸/墨/主色，尺寸与笔触比例不变（见 docs/美术尺寸规范.md）。 */
  function setPalette(p) {
    if (!p) return PAL;
    PAL = {
      ink: p.ink || PAL.ink, inkSoft: p.inkSoft || PAL.inkSoft, accent: p.accent || PAL.accent,
      paper: p.paper || PAL.paper, paperDark: p.paperDeep || PAL.paperDark, mist: p.mist || PAL.mist,
      neutral: p.neutral || PAL.neutral, rgb: p.rgb || PAL.rgb, name: p.name || PAL.name,
      cityFill: p.cityFill, cityInner: p.cityInner, label: p.label, grade: p.grade
    };
    INK = PAL.ink;
    INK_SOFT = PAL.inkSoft;
    RED = PAL.accent;
    PAPER = PAL.paper;
    PAPER_DARK = PAL.paperDark;
    return PAL;
  }

  function palette() { return PAL; }

  var CJK = '"Noto Serif CJK SC", "STKaiti", "KaiTi", "Songti SC", "PingFang SC", serif';
  var CJK_SANS = '"Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", sans-serif';

  function font(size, weight, sans) {
    return (weight || 'normal') + ' ' + Math.round(size) + 'px ' + (sans ? CJK_SANS : CJK);
  }

  function text(ctx, str, x, y, size, color, align, baseline, weight, sans) {
    ctx.font = font(size, weight, sans);
    ctx.fillStyle = color || INK;
    ctx.textAlign = align || 'center';
    ctx.textBaseline = baseline || 'middle';
    ctx.fillText(str, x, y);
  }

  function hash(seed) {
    var h = 2166136261 >>> 0;
    var s = String(seed);
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }

  function rnd(seed, i) {
    var t = (hash(seed) + i * 0x6d2b79f5) >>> 0;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** 不规则墨团路径（同一个 seed 永远同一形状）。 */
  function blobPath(ctx, x, y, r, seed, wobble, points) {
    var n = points || 12;
    var w = wobble === undefined ? 0.16 : wobble;
    ctx.beginPath();
    for (var i = 0; i <= n; i++) {
      var a = (i / n) * Math.PI * 2;
      var rr = r * (1 + (rnd(seed, i) - 0.5) * 2 * w);
      var px = x + Math.cos(a) * rr;
      var py = y + Math.sin(a) * rr * 0.94;
      if (i === 0) ctx.moveTo(px, py);
      else {
        var pa = ((i - 0.5) / n) * Math.PI * 2;
        var mr = r * (1 + (rnd(seed, i + 40) - 0.5) * w);
        ctx.quadraticCurveTo(x + Math.cos(pa) * mr * 1.16, y + Math.sin(pa) * mr * 1.12, px, py);
      }
    }
    ctx.closePath();
  }

  function inkBlob(ctx, x, y, r, color, seed, alpha, wobble) {
    ctx.save();
    ctx.globalAlpha *= (alpha === undefined ? 1 : alpha);
    blobPath(ctx, x, y, r, seed || 'blob', wobble);
    ctx.fillStyle = color || INK;
    ctx.fill();
    ctx.restore();
  }

  function dashRing(ctx, x, y, r, color, dash, width, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha === undefined ? 0.7 : alpha;
    ctx.strokeStyle = color || INK;
    ctx.lineWidth = width || 1.4;
    ctx.setLineDash(dash || [4, 5]);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  /** 带收锋的墨线：两端细中间粗。 */
  function tapered(ctx, x1, y1, x2, y2, w, color, alpha) {
    var dx = x2 - x1, dy = y2 - y1;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    var nx = -dy / len, ny = dx / len;
    ctx.save();
    ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    ctx.fillStyle = color || INK;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(x1 + dx * 0.5 + nx * w * 0.6, y1 + dy * 0.5 + ny * w * 0.6, x2, y2);
    ctx.quadraticCurveTo(x1 + dx * 0.5 - nx * w * 0.6, y1 + dy * 0.5 - ny * w * 0.6, x1, y1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /** 手绘矩形框（毛笔边框），四边各自抖动。 */
  function roughRect(ctx, x, y, w, h, color, lw, seed, fill) {
    var s = seed || 'rr';
    if (fill) {
      ctx.save();
      blobPath(ctx, x + w / 2, y + h / 2, Math.max(w, h) * 0.56, s + 'f', 0.05, 22);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.restore();
    }
    ctx.save();
    ctx.strokeStyle = color || INK;
    ctx.lineWidth = lw || 2;
    ctx.lineCap = 'round';
    var j = 1.6;
    ctx.beginPath();
    ctx.moveTo(x + rnd(s, 1) * j, y + rnd(s, 2) * j);
    ctx.lineTo(x + w + rnd(s, 3) * j - j, y + rnd(s, 4) * j);
    ctx.lineTo(x + w + rnd(s, 5) * j - j, y + h + rnd(s, 6) * j - j);
    ctx.lineTo(x + rnd(s, 7) * j, y + h + rnd(s, 8) * j - j);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  /** 宣纸底：米色 + 纤维噪点 + 四角淡墨。缓存到离屏 canvas。 */
  var paperCache = {};

  function paperTile(platform, w, h, tone) {
    var key = Math.round(w) + 'x' + Math.round(h) + ':' + (tone || 'light') + ':' + PAL.name;
    if (paperCache[key]) return paperCache[key];
    var canvas = platform.createCanvas(w, h);
    var c = canvas.getContext('2d');
    var grad = c.createLinearGradient(0, 0, w * 0.4, h);
    if (tone === 'dark') {
      grad.addColorStop(0, '#2a2622');
      grad.addColorStop(0.5, '#211e1b');
      grad.addColorStop(1, '#171513');
    } else if (tone === 'night') {
      grad.addColorStop(0, '#4a4741');
      grad.addColorStop(1, '#2a2724');
    } else {
      grad.addColorStop(0, PAPER);
      grad.addColorStop(0.55, PAPER);
      grad.addColorStop(1, PAPER_DARK);
    }
    c.fillStyle = grad;
    c.fillRect(0, 0, w, h);
    var count = Math.floor((w * h) / 900);
    for (var i = 0; i < count; i++) {
      var px = rnd('p' + w + h, i * 3) * w;
      var py = rnd('q' + w + h, i * 5) * h;
      var a = rnd('a' + w + h, i * 7);
      c.globalAlpha = tone === 'dark' ? 0.05 + a * 0.06 : 0.05 + a * 0.08;
      c.fillStyle = tone === 'dark' ? '#ffffff' : (a > 0.5 ? '#8a7a5f' : '#b4a68d');
      var rs = 0.5 + a * 1.6;
      c.fillRect(px, py, rs, rs);
    }
    // 纤维
    for (var f = 0; f < 26; f++) {
      c.globalAlpha = tone === 'dark' ? 0.05 : 0.07;
      c.strokeStyle = tone === 'dark' ? '#d8cdb8' : '#9a8a6d';
      c.lineWidth = 0.7;
      c.beginPath();
      var fx = rnd('f', f) * w;
      var fy = rnd('g', f) * h;
      c.moveTo(fx, fy);
      c.quadraticCurveTo(fx + 30 + rnd('h', f) * 40, fy + (rnd('i', f) - 0.5) * 20, fx + 90, fy + (rnd('j', f) - 0.5) * 40);
      c.stroke();
    }
    c.globalAlpha = 1;
    paperCache[key] = canvas;
    return canvas;
  }

  /** 水墨远山：多层柔和山脊（正弦叠加，避免尖三角）。 */
  function mountains(ctx, w, h, seed, opts) {
    opts = opts || {};
    var layers = opts.layers || 3;
    var baseY = opts.baseY === undefined ? h * 0.42 : opts.baseY;
    var color = opts.color || 'rgba(60,56,52,';
    for (var l = 0; l < layers; l++) {
      var alpha = 0.1 + l * 0.08;
      var yBase = baseY + l * (h * 0.075);
      var amp = h * (0.055 - l * 0.008);
      var segs = 26;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-w * 0.05, yBase + amp * 2.2);
      var px = 0, py = yBase;
      for (var s = 0; s <= segs; s++) {
        var x0 = (s / segs) * w * 1.1 - w * 0.05;
        var elev = Math.sin(x0 / w * Math.PI * 2 * (1.2 + l * 0.55) + rnd(seed + l, 1) * 6.28) * 0.55 +
          Math.sin(x0 / w * Math.PI * 2 * (2.7 + l * 0.9) + rnd(seed + l, 2) * 6.28) * 0.3 +
          Math.sin(x0 / w * Math.PI * 2 * (5.3 + l * 1.3) + rnd(seed + l, 3) * 6.28) * 0.15;
        var y0 = yBase - amp * (0.5 + elev * 0.6);
        if (s === 0) ctx.lineTo(x0, y0);
        else ctx.quadraticCurveTo((px + x0) / 2, (py + y0) / 2 - amp * 0.12, x0, y0);
        px = x0;
        py = y0;
      }
      ctx.lineTo(w * 1.1, yBase + amp * 2.2);
      ctx.lineTo(-w * 0.05, yBase + amp * 2.2);
      ctx.closePath();
      var g = ctx.createLinearGradient(0, yBase - amp, 0, yBase + amp * 1.6);
      g.addColorStop(0, color + alpha + ')');
      g.addColorStop(1, color + (alpha * 0.2) + ')');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.globalAlpha = 0.16;
      ctx.strokeStyle = color + '0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();
      // 山脚淡墨
      ctx.globalAlpha = 0.09;
      ctx.fillStyle = color + '1)';
      ctx.fillRect(0, yBase + amp * 0.9, w, amp * 0.7);
      ctx.restore();
    }
  }

  /** 城楼：城墙 + 垛口 + 拱门 + 旗。 */
  function cityWall(ctx, x, y, w, h, opts) {
    opts = opts || {};
    var dark = opts.dark;
    var wallTop = y;
    var wallH = h;
    ctx.save();
    // 墙体
    var g = ctx.createLinearGradient(0, wallTop, 0, wallTop + wallH);
    if (dark) {
      g.addColorStop(0, '#5a554d');
      g.addColorStop(1, '#3a3630');
    } else {
      g.addColorStop(0, '#cfc6b4');
      g.addColorStop(1, '#a89e8b');
    }
    ctx.fillStyle = g;
    ctx.fillRect(x, wallTop, w, wallH);
    // 砖缝
    ctx.strokeStyle = dark ? 'rgba(20,18,16,0.35)' : 'rgba(70,62,50,0.35)';
    ctx.lineWidth = 1;
    for (var i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(x, wallTop + wallH * i / 4);
      ctx.lineTo(x + w, wallTop + wallH * i / 4);
      ctx.stroke();
    }
    var brickW = Math.max(26, w / 18);
    for (var b = 0; b < 18; b++) {
      ctx.beginPath();
      var bx = x + b * brickW + (b % 2 ? brickW / 2 : 0);
      ctx.moveTo(bx, wallTop + wallH * 0.25);
      ctx.lineTo(bx, wallTop + wallH * 0.5);
      ctx.moveTo(bx + brickW / 2, wallTop);
      ctx.lineTo(bx + brickW / 2, wallTop + wallH * 0.25);
      ctx.stroke();
    }
    // 垛口
    var merlonW = Math.max(18, w / 14);
    for (var m = 0; m < 14; m++) {
      var mx = x + m * merlonW;
      ctx.fillStyle = dark ? '#6b655b' : '#bdb3a0';
      ctx.fillRect(mx + 2, wallTop - 9, merlonW - 6, 10);
      ctx.strokeStyle = dark ? 'rgba(15,14,12,0.6)' : 'rgba(60,52,42,0.5)';
      ctx.strokeRect(mx + 2, wallTop - 9, merlonW - 6, 10);
    }
    // 城楼
    var tw = Math.min(w * 0.42, 210);
    var th = wallH * 0.85;
    var tx = x + w / 2 - tw / 2;
    ctx.fillStyle = dark ? '#4b463e' : '#b8ae9a';
    ctx.fillRect(tx, wallTop - th, tw, th);
    ctx.strokeStyle = dark ? 'rgba(12,11,10,0.7)' : 'rgba(58,50,40,0.55)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(tx, wallTop - th, tw, th);
    // 双层屋檐
    for (var r = 0; r < 2; r++) {
      var ry = wallTop - th - 6 + r * 16;
      var rw = tw + 40 - r * 10;
      ctx.beginPath();
      ctx.moveTo(x + w / 2 - rw / 2, ry + 8);
      ctx.quadraticCurveTo(x + w / 2, ry - 10, x + w / 2 + rw / 2, ry + 8);
      ctx.lineTo(x + w / 2 + rw / 2 - 8, ry + 12);
      ctx.lineTo(x + w / 2 - rw / 2 + 8, ry + 12);
      ctx.closePath();
      ctx.fillStyle = dark ? '#2e2a25' : '#6f6555';
      ctx.fill();
    }
    // 窗
    ctx.fillStyle = dark ? 'rgba(10,9,8,0.7)' : 'rgba(60,50,38,0.5)';
    ctx.fillRect(tx + tw * 0.2, wallTop - th * 0.75, tw * 0.16, th * 0.36);
    ctx.fillRect(tx + tw * 0.64, wallTop - th * 0.75, tw * 0.16, th * 0.36);
    // 拱门
    var gw = Math.min(78, w * 0.12);
    var gh = wallH * 0.62;
    var gx = x + w / 2;
    ctx.beginPath();
    ctx.moveTo(gx - gw / 2, wallTop + wallH);
    ctx.lineTo(gx - gw / 2, wallTop + wallH - gh * 0.55);
    ctx.arc(gx, wallTop + wallH - gh * 0.55, gw / 2, Math.PI, 0);
    ctx.lineTo(gx + gw / 2, wallTop + wallH);
    ctx.closePath();
    ctx.fillStyle = dark ? '#141210' : '#2b2620';
    ctx.fill();
    // 旗
    for (var f = 0; f < 3; f++) {
      var fx = x + w * (0.18 + f * 0.32);
      ctx.strokeStyle = dark ? '#8d8475' : '#5b5245';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(fx, wallTop - th - 10);
      ctx.lineTo(fx, wallTop - th - 44);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(fx, wallTop - th - 44);
      ctx.lineTo(fx + 20, wallTop - th - 38);
      ctx.lineTo(fx, wallTop - th - 30);
      ctx.closePath();
      ctx.fillStyle = f === 1 ? RED : (dark ? '#c9bfa9' : '#4b4338');
      ctx.fill();
    }
    ctx.restore();
  }

  /** 印章：红底白字（或白底红字）。 */
  function seal(ctx, x, y, size, char, opts) {
    opts = opts || {};
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(opts.rotate === undefined ? -0.06 : opts.rotate);
    ctx.fillStyle = opts.invert ? '#f3ead8' : '#a5352c';
    roughRect(ctx, -size / 2, -size / 2, size, size, opts.invert ? RED : '#7e241d', 1.4, 'seal' + char, opts.invert ? '#a5352c' : null);
    text(ctx, char, 0, size * 0.03, size * 0.62, opts.invert ? RED : '#f6ecd9', 'center', 'middle', 'bold');
    ctx.restore();
  }

  /** 墨色横幅：横向笔锋（两端收锋），标题用。 */
  function inkBanner(ctx, x, y, w, h, seed, alpha) {
    var cy = y + h / 2;
    var n = 64;
    ctx.save();
    ctx.globalAlpha *= (alpha === undefined ? 0.94 : alpha);
    ctx.beginPath();
    for (var i = 0; i <= n; i++) {
      var t = i / n;
      var per = t * 4;
      var px, py, nx, ny;
      if (per < 1) { px = x + per * w; py = y; nx = 0; ny = -1; }
      else if (per < 2) { px = x + w; py = y + (per - 1) * h; nx = 1; ny = 0; }
      else if (per < 3) { px = x + w - (per - 2) * w; py = y + h; nx = 0; ny = 1; }
      else { px = x; py = y + h - (per - 3) * h; nx = -1; ny = 0; }
      var jitter = (rnd(seed, i % 37) - 0.5) * 2;
      var amp = Math.min(w, h) * 0.14;
      var taper = 0.55 + 0.45 * Math.sin(t * Math.PI);
      px += nx * jitter * amp * 0.5;
      py = cy + (py + ny * jitter * amp * 0.6 - cy) * taper;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    var g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#2b2621');
    g.addColorStop(0.45, '#141210');
    g.addColorStop(1, '#241f1b');
    ctx.fillStyle = g;
    ctx.fill();
    // 飞白
    ctx.globalAlpha *= 0.16;
    ctx.strokeStyle = '#efe5d2';
    ctx.lineWidth = 1;
    for (var k = 0; k < 6; k++) {
      ctx.beginPath();
      var sx = x + rnd(seed + 's', k) * w;
      var sy = y + h * (0.25 + rnd(seed + 't', k) * 0.5);
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 14 + rnd(seed + 'u', k) * 30, sy + (rnd(seed + 'v', k) - 0.5) * 4);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** 圆角纸面板（弹窗），带墨边。 */
  function panel(ctx, x, y, w, h, opts) {
    opts = opts || {};
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.18)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = opts.fill || '#f2ead9';
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = opts.border || 'rgba(40,34,28,0.8)';
    ctx.lineWidth = opts.lw || 2;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    if (opts.inner !== false) {
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 7, y + 7, w - 14, h - 14);
    }
    ctx.restore();
  }

  function vignette(ctx, w, h, strength) {
    var g = ctx.createRadialGradient(w / 2, h * 0.45, Math.min(w, h) * 0.3, w / 2, h * 0.5, Math.max(w, h) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(40,32,24,' + (strength === undefined ? 0.16 : strength) + ')');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  /** 纸面云雾/淡墨晕染，增加层次。 */
  function wash(ctx, x, y, r, color, alpha, seed) {
    var g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color.replace('ALPHA', alpha));
    g.addColorStop(0.6, color.replace('ALPHA', alpha * 0.4));
    g.addColorStop(1, color.replace('ALPHA', 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  return {
    INK: INK, INK_SOFT: INK_SOFT, RED: RED, PAPER: PAPER, PAPER_DARK: PAPER_DARK, GOLD: GOLD,
    setPalette: setPalette, palette: palette,
    CJK: CJK, CJK_SANS: CJK_SANS,
    font: font, text: text, rnd: rnd, hash: hash,
    blobPath: blobPath, inkBlob: inkBlob, dashRing: dashRing, tapered: tapered,
    roughRect: roughRect, paperTile: paperTile, mountains: mountains, cityWall: cityWall,
    seal: seal, inkBanner: inkBanner, panel: panel, vignette: vignette, wash: wash
  };
}));

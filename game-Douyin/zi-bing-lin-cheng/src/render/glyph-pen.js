/**
 * 字兵画笔渲染：把骨架解算后的笔画画成毛笔笔锋。
 *
 * 笔画是「宽度沿长度变化」的带状填充，不是 ctx.stroke 的等宽线，
 * 所以收笔有尖、起笔有顿，远看是字，近看是墨。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.ZiBing = root.ZiBing || {};
    root.ZiBing.GlyphPen = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var SAMPLES = 9;

  function isClosed(pts) {
    if (pts.length < 3) return false;
    var a = pts[0];
    var b = pts[pts.length - 1];
    return Math.abs(a[0] - b[0]) < 1.5 && Math.abs(a[1] - b[1]) < 1.5;
  }

  /** 用二次贝塞尔把控制点串成采样折线，保证毛笔转折是圆润的；方框类笔画走直线。 */
  function smooth(pts, samples) {
    if (pts.length < 2) return pts.slice();
    if (pts.length === 2) {
      var out2 = [];
      for (var i = 0; i <= samples; i++) {
        var t = i / samples;
        out2.push([pts[0][0] + (pts[1][0] - pts[0][0]) * t, pts[0][1] + (pts[1][1] - pts[0][1]) * t]);
      }
      return out2;
    }
    if (isClosed(pts)) {
      var poly = [];
      for (var q = 0; q < pts.length - 1; q++) {
        poly.push([pts[q][0], pts[q][1]]);
      }
      return poly;
    }
    var out = [pts[0]];
    for (var k = 1; k < pts.length - 1; k++) {
      var a = pts[k - 1];
      var b = pts[k];
      var c = pts[k + 1];
      var start = k === 1 ? a : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      var end = k === pts.length - 2 ? c : [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2];
      for (var s = 0; s <= samples; s++) {
        var u = s / samples;
        var iu = 1 - u;
        var x = iu * iu * start[0] + 2 * iu * u * b[0] + u * u * end[0];
        var y = iu * iu * start[1] + 2 * iu * u * b[1] + u * u * end[1];
        out.push([x, y]);
      }
    }
    return out;
  }

  /**
   * 画一条笔锋。
   * @param {CanvasRenderingContext2D} ctx
   * @param {Array} pts 已蒙皮的折线（字格坐标）
   * @param {number} width 笔宽（字格单位）
   * @param {Array} taper [起, 收] 宽度倍率
   * @param {object} map {x, y, scale} 字格 → 屏幕
   */
  function ribbon(ctx, pts, width, taper, map) {
    var line = smooth(pts, SAMPLES);
    if (line.length < 2) return;
    var n = line.length;
    var left = [];
    var right = [];
    for (var i = 0; i < n; i++) {
      var prev = line[Math.max(0, i - 1)];
      var next = line[Math.min(n - 1, i + 1)];
      var dx = next[0] - prev[0];
      var dy = next[1] - prev[1];
      var len = Math.sqrt(dx * dx + dy * dy) || 1;
      var nx = -dy / len;
      var ny = dx / len;
      var t = i / (n - 1);
      var grow = taper[0] + (taper[1] - taper[0]) * Math.min(1, t * 1.6);
      // 收笔略尖：末段收窄
      var tail = t > 0.72 ? 1 - (t - 0.72) / 0.28 * 0.55 : 1;
      var w = width * grow * tail * 0.5;
      left.push([map.x + (line[i][0] + nx * w) * map.scale, map.y + (line[i][1] - 100 + ny * w) * map.scale]);
      right.push([map.x + (line[i][0] - nx * w) * map.scale, map.y + (line[i][1] - 100 - ny * w) * map.scale]);
    }
    ctx.beginPath();
    ctx.moveTo(left[0][0], left[0][1]);
    for (var a = 1; a < left.length; a++) ctx.lineTo(left[a][0], left[a][1]);
    for (var b = right.length - 1; b >= 0; b--) ctx.lineTo(right[b][0], right[b][1]);
    ctx.closePath();
    ctx.fill();
  }

  /**
   * 画一个兵。
   * @param {CanvasRenderingContext2D} ctx
   * @param {Array} strokes Rig.apply() 的结果
   * @param {object} opts { x, footY, size, ink, halo, shadow, glow }
   */
  function draw(ctx, strokes, opts) {
    var size = opts.size || 48;
    var map = { x: opts.x || 0, y: opts.footY === undefined ? 0 : opts.footY, scale: size / 100 };
    var i;
    if (opts.shadow) {
      ctx.save();
      ctx.globalAlpha = opts.shadowAlpha === undefined ? 0.18 : opts.shadowAlpha;
      ctx.fillStyle = opts.shadow;
      ctx.beginPath();
      ctx.ellipse(map.x, map.y + 1.5, size * 0.3, size * 0.075, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    var ink = opts.ink || '#1b1512';
    var bold = opts.bold || 1;
    // 先铺一层整体「飞白底」，再统一落墨：否则后画的笔画底光会把先画的笔画糊掉
    if (opts.halo) {
      ctx.save();
      ctx.fillStyle = opts.halo;
      for (i = 0; i < strokes.length; i++) {
        var hs = strokes[i];
        var ha = hs.alpha === undefined ? 1 : hs.alpha;
        if (ha <= 0.01) continue;
        ctx.globalAlpha = ha * 0.5;
        ribbon(ctx, hs.p, hs.w * 1.7 * bold, hs.taper || [0.7, 1], map);
      }
      ctx.restore();
    }
    for (i = 0; i < strokes.length; i++) {
      var s = strokes[i];
      var alpha = s.alpha === undefined ? 1 : s.alpha;
      if (alpha <= 0.01) continue;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = opts.glow || ink;
      ribbon(ctx, s.p, s.w * bold, s.taper || [0.62, 1], map);
      ctx.restore();
    }
  }

  /** 只画墨色轮廓（用于选择圈 / 虚影）。 */
  function silhouette(ctx, strokes, opts) {
    var map = { x: opts.x || 0, y: opts.footY === undefined ? 0 : opts.footY, scale: (opts.size || 48) / 100 };
    ctx.save();
    ctx.globalAlpha = opts.alpha === undefined ? 0.25 : opts.alpha;
    ctx.fillStyle = opts.ink || '#1b1512';
    for (var i = 0; i < strokes.length; i++) {
      ribbon(ctx, strokes[i].p, strokes[i].w, strokes[i].taper || [0.62, 1], map);
    }
    ctx.restore();
  }

  return { draw: draw, silhouette: silhouette, smooth: smooth, ribbon: ribbon };
}));

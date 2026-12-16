/**
 * 绘制公共工具：占位光环、裁剪、圆角、书法字、白闪。
 *
 * 约定：每个单位的 painter 必须在 box 内作画，并先画一个正好铺满 box 的
 * 「占位光环」。这既是视觉上的呼吸光，也是尺寸一致性的可测量基准：
 * 三套皮肤在同一个 box 上测得的外接框必须完全相同。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.InkLanes = root.InkLanes || {};
    root.InkLanes.Draw = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var FONT = '"Noto Serif CJK SC","Songti SC","STSong","KaiTi","PingFang SC",serif';

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function withBox(ctx, box, fn) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(box.x - box.w / 2, box.y - box.h / 2, box.w, box.h);
    ctx.clip();
    fn();
    ctx.restore();
  }

  /** 正好铺满 box 的内切椭圆（尺寸一致性基准） */
  function halo(ctx, box, color, alpha, inner) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(box.x, box.y, box.w / 2, box.h / 2, 0, 0, Math.PI * 2);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fill();
    if (inner) {
      ctx.beginPath();
      ctx.ellipse(box.x, box.y, box.w * 0.34, box.h * 0.42, 0, 0, Math.PI * 2);
      ctx.globalAlpha = alpha * 2.2;
      ctx.fill();
    }
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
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

  /**
   * 纵向拉伸的书法字：CJK 字形宽度≈字号，直接按 box 高度取字号会横向溢出，
   * 所以按宽度定字号、再纵向拉伸，保证不越界且填满 box。
   */
  function brushGlyph(ctx, text, box, opts) {
    opts = opts || {};
    var fs = (opts.fontScale || 0.99) * box.w;
    var stretch = (opts.stretch === undefined ? (box.h * 0.94) / fs : opts.stretch);
    ctx.save();
    ctx.translate(box.x + (opts.dx || 0), box.y + (opts.dy || 0));
    ctx.rotate(opts.rotate || 0);
    ctx.scale(1, stretch);
    ctx.font = (opts.weight || '700') + ' ' + fs + 'px ' + (opts.font || FONT);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = opts.alpha === undefined ? 1 : opts.alpha;
    if (opts.stroke) {
      ctx.lineWidth = opts.strokeWidth || 2;
      ctx.strokeStyle = opts.stroke;
      ctx.strokeText(text, 0, 0);
    }
    ctx.fillStyle = opts.color || '#1f1d1a';
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  /** 受击白闪：同一套 box 内的白色剪影 */
  function flashGlyph(ctx, text, box, amount, opts) {
    if (!amount) return;
    brushGlyph(ctx, text, box, {
      color: '#ffffff',
      alpha: clamp(amount, 0, 1) * 0.9,
      stretch: opts && opts.stretch,
      stroke: null
    });
  }

  function whiteFlashShape(ctx, box, amount, shape) {
    if (!amount) return;
    ctx.save();
    ctx.globalAlpha = clamp(amount, 0, 1) * 0.85;
    ctx.fillStyle = '#ffffff';
    shape(ctx);
    ctx.restore();
  }

  /** 通用血条（道具 / Boss），尺寸与皮肤无关 */
  function hpBar(ctx, x, y, w, h, pct, color, bg) {
    ctx.save();
    ctx.fillStyle = bg || 'rgba(24,22,20,0.55)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color || '#a5352c';
    ctx.fillRect(x, y, Math.max(0, Math.min(1, pct)) * w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    ctx.restore();
  }

  /** 伪随机（渲染用，保证截图稳定） */
  function hash01(n) {
    var x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  return {
    FONT: FONT,
    clamp: clamp,
    withBox: withBox,
    halo: halo,
    roundRect: roundRect,
    brushGlyph: brushGlyph,
    flashGlyph: flashGlyph,
    whiteFlashShape: whiteFlashShape,
    hpBar: hpBar,
    hash01: hash01
  };
}));

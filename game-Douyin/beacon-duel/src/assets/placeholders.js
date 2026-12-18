/* 程序化占位：按资源路径派生稳定色块；尺寸对齐 manifest 参考像素 */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.BD = root.BD || {}; root.BD.Placeholders = factory(); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function hash(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function colorFor(path) {
    var h = hash(path || 'x');
    var r = 80 + (h & 0x7f);
    var g = 60 + ((h >> 8) & 0x7f);
    var b = 40 + ((h >> 16) & 0x7f);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function labelFor(path) {
    if (!path) return '?';
    var parts = path.split('/');
    var name = parts[parts.length - 1].replace(/\.[^.]+$/, '');
    return name.slice(0, 6);
  }

  /**
   * @param nativeW/nativeH 参考像素（角标显示，便于核对一比一）
   */
  function draw(ctx, path, x, y, w, h, nativeW, nativeH) {
    ctx.save();
    ctx.fillStyle = colorFor(path);
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(245,234,210,0.4)';
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    ctx.fillStyle = '#f5ead2';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = Math.max(9, Math.floor(Math.min(w, h) / 7)) + 'px sans-serif';
    ctx.fillText(labelFor(path), x + w / 2, y + h / 2 - (nativeW ? 6 : 0));
    if (nativeW && nativeH) {
      ctx.font = Math.max(8, Math.floor(Math.min(w, h) / 9)) + 'px monospace';
      ctx.fillText(nativeW + '×' + nativeH, x + w / 2, y + h / 2 + 10);
    }
    ctx.restore();
  }

  function makeImage(path, w, h) {
    w = w || 64; h = h || 64;
    if (typeof document === 'undefined') return null;
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var ctx = c.getContext('2d');
    draw(ctx, path, 0, 0, w, h, w, h);
    return c;
  }

  return { hash: hash, colorFor: colorFor, labelFor: labelFor, makeImage: makeImage, draw: draw };
});

;(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.BD = root.BD || {}; root.BD.Art = factory(); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var P = {
    paper: '#e8d9b8',
    ink: '#2a2218',
    cinnabar: '#a8342a',
    moss: '#3f6f4a',
    sky: '#2f6f8f',
    gold: '#c4a35a',
    fog: 'rgba(40,30,20,0.45)'
  };

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r || 8, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function paperBg(ctx, w, h) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#f3e6c8');
    g.addColorStop(1, '#d9c49a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  function sealBtn(ctx, x, y, w, h, label, active) {
    ctx.save();
    roundRect(ctx, x, y, w, h, 10);
    ctx.fillStyle = active ? P.cinnabar : '#5a4030';
    ctx.fill();
    ctx.strokeStyle = P.gold;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fbefd6';
    ctx.font = 'bold 28px "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + h / 2 + 1);
    ctx.restore();
  }

  function glyphTile(ctx, x, y, size, glyph, accent, level) {
    ctx.save();
    roundRect(ctx, x, y, size, size, 8);
    ctx.fillStyle = '#f4e7c8';
    ctx.fill();
    ctx.strokeStyle = accent || P.ink;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = P.ink;
    ctx.font = 'bold ' + Math.floor(size * 0.48) + 'px "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(glyph || '?', x + size / 2, y + size / 2 - 2);
    if (level && level > 1) {
      ctx.fillStyle = P.cinnabar;
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(String(level), x + size - 10, y + 12);
    }
    ctx.restore();
  }

  return { P: P, roundRect: roundRect, paperBg: paperBg, sealBtn: sealBtn, glyphTile: glyphTile };
});

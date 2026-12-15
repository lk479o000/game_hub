/** 画布绘制基础：配色、圆角矩形、文本、按钮等通用件 */
'use strict';

var C = {
  bg: '#0b1020',
  panel: 'rgba(18, 26, 46, 0.72)',
  panelSolid: '#131a2e',
  panel2: '#222d4d',
  line: 'rgba(255, 255, 255, 0.12)',
  lineSoft: 'rgba(255, 255, 255, 0.08)',
  text: '#f4f7ff',
  textDim: '#9aa7c7',
  textSoft: 'rgba(232, 237, 247, 0.72)',
  gold: '#f5c451',
  goldSoft: '#ffe8a8',
  blue: '#4aa8ff',
  blueSoft: '#9fd0ff',
  green: '#3ddc97',
  red: '#ff5d6c',
  orange: '#ffa64d',
  mask: 'rgba(4, 7, 15, 0.72)',
};

var FONT_FAMILY = '"PingFang SC", "Helvetica Neue", Helvetica, "Microsoft YaHei", sans-serif';

function roundRect(ctx, x, y, w, h, r) {
  var radius = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

function fillRR(ctx, x, y, w, h, r, fill) {
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function strokeRR(ctx, x, y, w, h, r, stroke, lineWidth) {
  roundRect(ctx, x, y, w, h, r);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth || 1;
  ctx.stroke();
}

function panelRect(ctx, x, y, w, h, r) {
  fillRR(ctx, x, y, w, h, r, C.panel);
  strokeRR(ctx, x, y, w, h, r, C.lineSoft, 1);
}

function setFont(ctx, size, weight) {
  ctx.font = (weight || 500) + ' ' + Math.round(size * 100) / 100 + 'px ' + FONT_FAMILY;
}

function measure(ctx, str, size, weight) {
  setFont(ctx, size, weight);
  return ctx.measureText(String(str)).width;
}

function truncate(ctx, str, maxWidth, size, weight) {
  var value = String(str == null ? '' : str);
  setFont(ctx, size, weight);
  if (ctx.measureText(value).width <= maxWidth) return value;
  var result = value;
  while (result.length > 0 && ctx.measureText(result + '…').width > maxWidth) {
    result = result.slice(0, -1);
  }
  return result.length > 0 ? result + '…' : '';
}

/** 按宽度折行（中文逐字折行即可满足本作说明文本） */
function wrapText(ctx, str, maxWidth, size, weight) {
  var value = String(str == null ? '' : str);
  setFont(ctx, size, weight);
  var lines = [];
  var line = '';
  for (var i = 0; i < value.length; i += 1) {
    var next = line + value[i];
    if (ctx.measureText(next).width > maxWidth && line.length > 0) {
      lines.push(line);
      line = value[i];
    } else {
      line = next;
    }
  }
  if (line.length > 0) lines.push(line);
  return lines;
}

function text(ctx, str, x, y, opt) {
  var o = opt || {};
  var size = o.size || 12;
  var weight = o.weight || 500;
  setFont(ctx, size, weight);
  ctx.fillStyle = o.color || C.text;
  ctx.textAlign = o.align || 'left';
  ctx.textBaseline = o.baseline || 'middle';
  ctx.fillText(o.maxWidth ? truncate(ctx, str, o.maxWidth, size, weight) : String(str == null ? '' : str), x, y);
}

/** 单行省略 + 居中/右对齐（截断后再按对齐方式落点） */
function textFit(ctx, str, x, y, maxWidth, opt) {
  var o = opt || {};
  var size = o.size || 12;
  var weight = o.weight || 500;
  var value = truncate(ctx, str, maxWidth, size, weight);
  text(ctx, value, x, y, o);
}

function background(ctx, w, h) {
  var base = ctx.createLinearGradient(0, 0, w * 0.2, h);
  base.addColorStop(0, '#101728');
  base.addColorStop(0.7, '#080d18');
  base.addColorStop(1, '#05080f');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  var glowA = ctx.createRadialGradient(w * 0.18, h * 0.06, 0, w * 0.18, h * 0.06, w * 0.75);
  glowA.addColorStop(0, 'rgba(74, 168, 255, 0.20)');
  glowA.addColorStop(1, 'rgba(74, 168, 255, 0)');
  ctx.fillStyle = glowA;
  ctx.fillRect(0, 0, w, h);

  var glowB = ctx.createRadialGradient(w * 0.86, h * 0.2, 0, w * 0.86, h * 0.2, w * 0.6);
  glowB.addColorStop(0, 'rgba(245, 196, 81, 0.12)');
  glowB.addColorStop(1, 'rgba(245, 196, 81, 0)');
  ctx.fillStyle = glowB;
  ctx.fillRect(0, 0, w, h);
}

function linearFill(ctx, x, y, w, h, from, to, horizontal) {
  var grad = horizontal ? ctx.createLinearGradient(x, y, x + w, y) : ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, from);
  grad.addColorStop(1, to);
  return grad;
}

/** 胶囊标签，返回宽度 */
function pill(ctx, label, x, y, opt) {
  var o = opt || {};
  var size = o.size || 10;
  var padX = o.padX || 8;
  var h = o.height || size + 10;
  var w = measure(ctx, label, size, o.weight || 700) + padX * 2;
  fillRR(ctx, x, y, w, h, h / 2, o.bg || 'rgba(255, 255, 255, 0.06)');
  if (o.border) strokeRR(ctx, x, y, w, h, h / 2, o.border, 1);
  text(ctx, label, x + w / 2, y + h / 2 + 0.5, {
    size: size,
    weight: o.weight || 700,
    color: o.color || C.text,
    align: 'center',
  });
  return w;
}

module.exports = {
  C: C,
  FONT_FAMILY: FONT_FAMILY,
  roundRect: roundRect,
  fillRR: fillRR,
  strokeRR: strokeRR,
  panelRect: panelRect,
  setFont: setFont,
  measure: measure,
  truncate: truncate,
  wrapText: wrapText,
  text: text,
  textFit: textFit,
  background: background,
  linearFill: linearFill,
  pill: pill,
};

/** 卡面绘制：圆角卡、四角形状槽位、圆点、总点数徽章、玩家颜色符号 */
'use strict';

var theme = require('./theme');
var gameConfig = require('../config/gameConfig');

var CARD_H = gameConfig.CARD_H;

function shapeGlyph(kind, style) {
  if (kind === 'triangle') return style === 'solid' ? '▲' : '△';
  if (kind === 'square') return style === 'solid' ? '■' : '□';
  return style === 'solid' ? '▬' : '▭';
}

function drawDots(ctx, count, cx, cy, size, color) {
  if (count <= 0) return;
  var dot = Math.max(2, size * 0.038);
  var gap = size * 0.008;
  var perRow = count >= 3 ? 2 : count;
  var rows = Math.ceil(count / perRow);
  var stepX = dot + gap * 2;
  var stepY = dot + gap * 2;
  for (var i = 0; i < count; i += 1) {
    var row = Math.floor(i / perRow);
    var col = i % perRow;
    var inRow = Math.min(perRow, count - row * perRow);
    var rowWidth = inRow * stepX - gap * 2;
    var x = cx - rowWidth / 2 + col * stepX + dot / 2;
    var y = cy - (rows * stepY - gap * 2) / 2 + row * stepY + dot / 2;
    ctx.beginPath();
    ctx.arc(x, y, dot / 2, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
}

/**
 * 绘制一张卡面（卡牌中心对齐到 cx / cy）。
 * opts: { face, rotation, ghost, highlight, recent, opacity, showBadge }
 */
function drawCard(ctx, card, color, cx, cy, w, h, opt) {
  var o = opt || {};
  var rotation = o.rotation || 0;
  var face = o.face === 1 ? 1 : 0;

  ctx.save();
  ctx.translate(cx, cy);
  if (rotation) ctx.rotate((rotation * Math.PI) / 180);
  if (face === 1) ctx.scale(-1, 1);
  if (typeof o.opacity === 'number') ctx.globalAlpha = o.opacity;
  else if (o.ghost) ctx.globalAlpha = 0.72;
  else if (o.dim) ctx.globalAlpha = 0.82;

  var x = -w / 2;
  var y = -h / 2;
  var radius = w * 0.075;

  var fill = ctx.createLinearGradient(x, y, x + w * 0.35, y + h);
  fill.addColorStop(0, color.dark);
  fill.addColorStop(0.72, '#101525');
  fill.addColorStop(1, '#0b1020');
  theme.fillRR(ctx, x, y, w, h, radius, fill);

  if (o.recent) {
    ctx.shadowColor = 'rgba(255, 255, 255, 0.55)';
    ctx.shadowBlur = w * 0.1;
  } else if (o.highlight) {
    ctx.shadowColor = color.hex;
    ctx.shadowBlur = w * 0.12;
  }
  theme.strokeRR(ctx, x, y, w, h, radius, o.highlight ? '#f5c451' : color.hex, Math.max(1.5, w * 0.014));
  ctx.shadowColor = 'rgba(0, 0, 0, 0)';
  ctx.shadowBlur = 0;

  // 顶部高光带
  var band = ctx.createLinearGradient(0, y, 0, y + h * 0.16);
  band.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
  band.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.save();
  theme.roundRect(ctx, x, y, w, h, radius);
  ctx.clip();
  ctx.fillStyle = band;
  ctx.fillRect(x, y, w, h * 0.16);
  ctx.restore();

  // 与旧版一致：槽位始终按正面坐标绘制，翻面由上面的 scale(-1, 1) 完成镜像
  var sockets = card.sockets;
  for (var i = 0; i < sockets.length; i += 1) {
    var socket = sockets[i];
    var sx = x + (0.5 + socket.x) * w;
    var sy = y + (0.5 + socket.y / CARD_H) * h;
    theme.text(ctx, shapeGlyph(socket.kind, socket.style), sx, sy - w * 0.03, {
      size: w * 0.155,
      weight: 700,
      color: color.hex,
      align: 'center',
      baseline: 'middle',
    });
    drawDots(ctx, socket.dots, sx, sy + w * 0.1, w, '#f7fbff');
  }

  if (o.showBadge !== false) {
    var badge = w * 0.24;
    theme.fillRR(ctx, -badge / 2, -badge / 2, badge, badge, w * 0.06, 'rgba(3, 7, 18, 0.62)');
    theme.strokeRR(ctx, -badge / 2, -badge / 2, badge, badge, w * 0.06, color.hex + '88', Math.max(1, w * 0.01));
    theme.text(ctx, card.owner < 0 ? 'X' : card.totalDots, 0, 0.5, {
      size: w * 0.115,
      weight: 700,
      color: color.light,
      align: 'center',
    });
  }

  if (card.owner >= 0) {
    theme.text(ctx, color.symbol, x + w - w * 0.08, y + h - h * 0.055, {
      size: w * 0.055,
      weight: 700,
      color: color.hex,
      align: 'center',
    });
  }

  ctx.restore();
}

module.exports = { drawCard: drawCard, shapeGlyph: shapeGlyph, drawDots: drawDots };

/** 棋盘绘制：世界坐标 → 屏幕坐标、卡牌层叠、候选落点、预览与视角控件 */
'use strict';

var theme = require('./theme');
var cardRenderer = require('./card');
var geometry = require('../engine/geometry');
var cardsEngine = require('../engine/cards');
var gameConfig = require('../config/gameConfig');

var C = theme.C;

function viewOf(state) {
  if (!state.view) state.view = { zoom: 1, panX: 0, panY: 0 };
  return state.view;
}

function resetView(state) {
  state.view = { zoom: 1, panX: 0, panY: 0 };
}

function boardTransform(state, rect, s) {
  var view = viewOf(state);
  var b = geometry.getBoardBounds(state.match.board);
  var bounds = { minX: b.minX - 0.6, minY: b.minY - 0.6, maxX: b.maxX + 0.6, maxY: b.maxY + 0.6 };
  var worldW = Math.max(1, bounds.maxX - bounds.minX);
  var worldH = Math.max(1, bounds.maxY - bounds.minY);
  var fit = Math.min((rect.w - 24 * s) / worldW, (rect.h - 24 * s) / worldH);
  var scale = Math.max(gameConfig.BOARD_CARD_MIN_SCALE * s, fit * view.zoom);
  var cx = (bounds.minX + bounds.maxX) / 2;
  var cy = (bounds.minY + bounds.maxY) / 2;
  return {
    scale: scale,
    toScreen: function (x, y) {
      return {
        x: rect.x + rect.w / 2 + view.panX + (x - cx) * scale,
        y: rect.y + rect.h / 2 + view.panY + (y - cy) * scale,
      };
    },
  };
}

function draw(ctx, app, rect, s) {
  var state = app.state;
  var match = state.match;
  var view = viewOf(state);

  // 背板
  var bg = ctx.createLinearGradient(rect.x, rect.y, rect.x + rect.w * 0.4, rect.y + rect.h);
  bg.addColorStop(0, '#121c33');
  bg.addColorStop(0.58, '#0a1020');
  bg.addColorStop(1, '#060a14');
  theme.fillRR(ctx, rect.x, rect.y, rect.w, rect.h, 18 * s, bg);

  ctx.save();
  theme.roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 18 * s);
  ctx.clip();

  // 网格
  var step = 26 * s;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (var gx = rect.x; gx <= rect.x + rect.w; gx += step) {
    ctx.moveTo(gx, rect.y);
    ctx.lineTo(gx, rect.y + rect.h);
  }
  for (var gy = rect.y; gy <= rect.y + rect.h; gy += step) {
    ctx.moveTo(rect.x, gy);
    ctx.lineTo(rect.x + rect.w, gy);
  }
  ctx.stroke();

  var tf = boardTransform(state, rect, s);
  var scale = tf.scale;
  var cardW = scale;
  var cardH = scale * 1.4;

  var colors = {};
  match.players.forEach(function (p) {
    colors[p.index] = gameConfig.PLAYER_COLORS[p.color];
  });

  var lastUid = match.board.length > 1 ? match.board[match.board.length - 1].uid : '';
  var ordered = match.board.slice().sort(function (a, b) {
    return a.z - b.z;
  });
  var placeAge = app.now() - (state.lastPlaceAt || 0);
  var placeT = placeAge >= 0 && placeAge < 240 ? placeAge / 240 : 1;
  var placeEase = 1 - Math.pow(1 - placeT, 3);

  for (var i = 0; i < ordered.length; i += 1) {
    var placed = ordered[i];
    var p = tf.toScreen(placed.x, placed.y);
    var isNewest = placed.uid === lastUid && placeT < 1;
    var drawW = isNewest ? cardW * (1.06 - 0.06 * placeEase) : cardW;
    var drawH = isNewest ? cardH * (1.06 - 0.06 * placeEase) : cardH;
    cardRenderer.drawCard(ctx, placed.card, colors[placed.owner] || gameConfig.PLAYER_COLORS.blue, p.x, p.y, drawW, drawH, {
      face: placed.face,
      rotation: placed.rotation,
      recent: placed.uid === lastUid,
      opacity: isNewest ? 0.35 + 0.65 * placeEase : undefined,
    });
  }

  // 压制冲击波：从落点向外扩散一圈，强化「压住对手」的即时反馈
  if (state.coverFx && typeof state.coverFx.x === 'number') {
    var shockAge = app.now() - (state.coverFxAt || 0);
    if (shockAge >= 0 && shockAge < 700) {
      var shockT = shockAge / 700;
      var shockCenter = tf.toScreen(state.coverFx.x, state.coverFx.y);
      ctx.beginPath();
      ctx.arc(shockCenter.x, shockCenter.y, cardW * (0.5 + shockT * 1.7), 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 214, 130, ' + (0.75 * (1 - shockT)).toFixed(3) + ')';
      ctx.lineWidth = Math.max(2, cardW * 0.05);
      ctx.stroke();
    }
  }

  // 预览幽灵牌
  var previewOption = state.previewOptions[state.previewIndex];
  if (previewOption) {
    var preview = previewOption.placement;
    var previewCard = state.match.players[0] ? cardsEngine.getPileCard(state.match.players[0], preview.pile) : null;
    if (previewCard) {
      var pp = tf.toScreen(preview.x, preview.y);
      cardRenderer.drawCard(ctx, previewCard, gameConfig.PLAYER_COLORS[match.players[0].color], pp.x, pp.y, cardW, cardH, {
        face: preview.face,
        rotation: preview.rotation,
        ghost: true,
        highlight: true,
        opacity: 0.72,
      });
      ctx.save();
      ctx.globalAlpha = 0.9;
      theme.strokeRR(ctx, pp.x - cardW / 2, pp.y - cardH / 2, cardW, cardH, cardW * 0.075, previewOption.legal ? C.green : C.red, Math.max(2, cardW * 0.03));
      ctx.restore();
    }
  }

  ctx.restore();

  // 候选落点
  var candidates = state.candidates || [];
  for (var c = 0; c < candidates.length; c += 1) {
    var cand = candidates[c];
    var cp = tf.toScreen(cand.x, cand.y);
    var size = Math.max(26 * s, scale * 0.3);
    var selected =
      state.selectedTarget && state.selectedTarget.uid === cand.targetUid && state.selectedTarget.socket === cand.targetSocket;
    var hinted = state.hintTarget && state.hintTarget.uid === cand.targetUid && state.hintTarget.socket === cand.targetSocket;

    ctx.beginPath();
    ctx.arc(cp.x, cp.y, size / 2, 0, Math.PI * 2);
    ctx.fillStyle = selected
      ? 'rgba(61, 220, 151, 0.24)'
      : hinted
        ? 'rgba(255, 243, 196, 0.32)'
        : 'rgba(245, 196, 81, 0.16)';
    ctx.fill();
    ctx.strokeStyle = selected ? C.green : hinted ? '#fff3c4' : 'rgba(245, 196, 81, 0.95)';
    ctx.lineWidth = 2;
    ctx.stroke();

    theme.text(ctx, cardRenderer.shapeGlyph(cand.kind, 'solid'), cp.x, cp.y + 0.5, {
      size: 13 * s,
      weight: 900,
      color: selected ? '#06251a' : C.gold,
      align: 'center',
      baseline: 'middle',
    });

    app.addHotspot('candidate-' + cand.targetUid + '-' + cand.targetSocket, cp.x - size / 2 - 4, cp.y - size / 2 - 4, size + 8, size + 8, function (uid, socket) {
      return function () {
        app.actions.selectTarget(uid, socket);
      };
    }(cand.targetUid, cand.targetSocket));
  }

  // 预览角标
  if (previewOption) {
    var label = previewOption.legal
      ? '可放置 · 旋转 ' + previewOption.placement.rotation + '°' + (previewOption.placement.face === 1 ? ' · 翻面' : '')
      : '该朝向不合法';
    var labelW = theme.measure(ctx, label, 10 * s, 700) + 24 * s;
    theme.fillRR(ctx, rect.x + 10 * s, rect.y + 10 * s, labelW, 22 * s, 11 * s, previewOption.legal ? 'rgba(23, 74, 54, 0.9)' : 'rgba(84, 24, 32, 0.9)');
    theme.strokeRR(ctx, rect.x + 10 * s, rect.y + 10 * s, labelW, 22 * s, 11 * s, previewOption.legal ? 'rgba(61, 220, 151, 0.7)' : 'rgba(255, 93, 108, 0.7)', 1);
    theme.text(ctx, label, rect.x + 10 * s + labelW / 2, rect.y + 21 * s, {
      size: 10 * s,
      weight: 700,
      color: C.text,
      align: 'center',
    });
  }

  // 视角控件
  var zs = 30 * s;
  var zy = rect.y + 10 * s;
  var fitW = 44 * s;
  var fitX = rect.x + rect.w - 10 * s - fitW;
  var plusX = fitX - 6 * s - zs;
  var minusX = plusX - 6 * s - zs;

  function zoomBtn(x, w, label) {
    theme.fillRR(ctx, x, zy, w, zs, 9 * s, 'rgba(10, 16, 32, 0.78)');
    theme.strokeRR(ctx, x, zy, w, zs, 9 * s, 'rgba(255, 255, 255, 0.16)', 1);
    theme.text(ctx, label, x + w / 2, zy + zs / 2 + 0.5, { size: 13 * s, weight: 700, color: '#e8edf7', align: 'center' });
  }

  zoomBtn(minusX, zs, '−');
  zoomBtn(plusX, zs, '＋');
  zoomBtn(fitX, fitW, '适配');

  app.addHotspot('zoom-out', minusX, zy, zs, zs, function () {
    view.zoom = Math.max(0.7, Math.round((view.zoom - 0.25) * 100) / 100);
  });
  app.addHotspot('zoom-in', plusX, zy, zs, zs, function () {
    view.zoom = Math.min(3, Math.round((view.zoom + 0.25) * 100) / 100);
  });
  app.addHotspot('zoom-fit', fitX, zy, fitW, zs, function () {
    resetView(state);
  });

  // 图例
  var legend = '拖动查看 · 金色形状=可覆盖落点';
  var legendW = theme.measure(ctx, legend, 9 * s, 500) + 14 * s;
  theme.fillRR(ctx, rect.x + 10 * s, rect.y + rect.h - 8 * s - 18 * s, legendW, 18 * s, 8 * s, 'rgba(8, 12, 24, 0.6)');
  theme.text(ctx, legend, rect.x + 10 * s + legendW / 2, rect.y + rect.h - 8 * s - 9 * s, {
    size: 9 * s,
    weight: 500,
    color: 'rgba(232, 237, 247, 0.62)',
    align: 'center',
  });
}

module.exports = { draw: draw, resetView: resetView, viewOf: viewOf };

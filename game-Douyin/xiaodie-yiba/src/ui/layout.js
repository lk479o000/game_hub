/** 布局：所有尺寸以 375pt 设计稿为基准，按屏幕宽度等比缩放 */
'use strict';

var DESIGN_WIDTH = 375;

function scaleOf(width) {
  return Math.max(0.86, Math.min(1.35, width / DESIGN_WIDTH));
}

function layoutGame(view) {
  var W = view.width;
  var H = view.height;
  var s = scaleOf(W);
  var state = view.state;
  var pad = 10 * s;
  var top = view.safeTop + 8 * s;

  var topBar = { x: pad, y: top, w: W - pad * 2, h: 34 * s };
  var y = topBar.y + topBar.h + 6 * s;

  var status = { x: pad, y: y, w: W - pad * 2, h: 24 * s };
  y += status.h + 4 * s;

  var guide = null;
  if (state.guideVisible && state.match && !state.match.ended) {
    guide = { x: pad, y: y, w: W - pad * 2, h: 46 * s };
    y += guide.h + 6 * s;
  }

  var playerBar = { x: pad, y: y, w: W - pad * 2, h: 44 * s };
  y += playerBar.h + 6 * s;

  var cursor = H - view.safeBottom - 8 * s;
  var showFree = !!state.noLegalMoves;
  var showConfirm = !!state.previewOptions.length && !showFree;
  var actionH = 38 * s;
  var btnH = 42 * s;

  // 小屏适配：先给棋盘留出最小高度，再反推手牌卡尺寸，避免棋盘与操作行重叠
  var hasButtons = showFree || showConfirm;
  var fixedBelowBoard = actionH + 18 * s + 48 * s + (hasButtons ? btnH + 6 * s : 0);
  var cardH = Math.min(104 * s * 1.4, Math.max(84 * s, cursor - y - fixedBelowBoard - 140 * s));
  var trayCardW = cardH / 1.4;
  var trayH = 48 * s + cardH;

  var buttons = null;
  if (hasButtons) {
    buttons = { x: pad, y: cursor - btnH, w: W - pad * 2, h: btnH };
    cursor = buttons.y - 6 * s;
  }

  var tray = { x: pad, y: cursor - trayH, w: W - pad * 2, h: trayH, cardW: trayCardW, cardH: cardH };
  cursor = tray.y - 6 * s;

  var actionRow = { x: pad, y: cursor - actionH, w: W - pad * 2, h: actionH };
  cursor = actionRow.y - 6 * s;

  var board = { x: pad, y: y, w: W - pad * 2, h: Math.max(110 * s, cursor - y) };

  return {
    s: s,
    pad: pad,
    topBar: topBar,
    status: status,
    guide: guide,
    playerBar: playerBar,
    board: board,
    actionRow: actionRow,
    tray: tray,
    buttons: buttons,
    showFree: showFree,
    showConfirm: showConfirm,
  };
}

module.exports = { scaleOf: scaleOf, layoutGame: layoutGame };

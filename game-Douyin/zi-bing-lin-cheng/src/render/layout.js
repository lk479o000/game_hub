/**
 * 版面：所有坐标都在 390×844 的设计稿里算，app 负责整体缩放。
 * 绘制（hud/field）与点击命中（app）共用这里的几何，避免两处对不上。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.ZiBing = root.ZiBing || {};
    root.ZiBing.Layout = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var W = 390;
  var H = 844;

  var L = {
    W: W,
    H: H,
    topBar: { x: 12, y: 14, w: W - 24, h: 34 },
    hpBar: { playerX: 12, enemyX: W - 12 - 150, y: 58, w: 150, h: 12 },
    field: { top: 104, bottom: 600, left: 26, right: W - 26 },
    laneY: [292, 376, 460],
    groundY: 486,
    bottom: { top: 604, h: H - 604 },
    pauseBtn: { x: W - 52, y: 14, w: 40, h: 34 },
    skillBtn: { x: 14, y: 616, w: 74, h: 40 },
    cardTop: 668,
    cardH: 148,
    cardGap: 6
  };

  L.worldToX = function (wx) {
    return L.field.left + (wx / 1000) * (L.field.right - L.field.left);
  };

  L.lane = function (index) {
    return L.laneY[Math.max(0, Math.min(2, index))];
  };

  /** 兵牌区域（按当前解锁兵种数量居中排布）。 */
  L.cards = function (count) {
    var n = Math.max(1, count);
    var total = W - 24;
    var gap = L.cardGap;
    var cw = Math.min(78, (total - gap * (n - 1)) / n);
    var rowW = cw * n + gap * (n - 1);
    var x0 = (W - rowW) / 2;
    var out = [];
    for (var i = 0; i < n; i++) {
      out.push({ x: x0 + i * (cw + gap), y: L.cardTop, w: cw, h: L.cardH });
    }
    return out;
  };

  L.hit = function (rect, x, y) {
    return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
  };

  L.laneAt = function (y) {
    if (y < L.laneY[0] - 46 || y > L.laneY[2] + 56) return -1;
    var best = 0;
    var bestD = 1e9;
    for (var i = 0; i < 3; i++) {
      var d = Math.abs(y - L.laneY[i]);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  };

  L.inField = function (x, y) {
    return x >= L.field.left - 6 && x <= L.field.right + 6 && y > L.field.top && y < L.field.bottom + 50;
  };

  /** 升级小按钮在兵牌右上角。 */
  L.upgradeButton = function (card) {
    return { x: card.x + card.w - 26, y: card.y + 4, w: 24, h: 22 };
  };

  return L;
}));

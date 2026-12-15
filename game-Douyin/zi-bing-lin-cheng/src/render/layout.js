/**
 * 版面：所有坐标都在 390 宽的设计稿里算，高度随屏幕自适应，app 负责整体缩放。
 *
 * 竖屏手机从 360×640 到 430×932 比例差异不小：
 *   宽度固定 390 设计单位，屏幕越高设计高度越大（地方面积变大），
 *   越矮则压缩战场与兵牌高度，保证四种尺寸都不裁切、不出现黑边。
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
  var BASE_H = 844;
  var MIN_H = 660;
  var MAX_H = 940;

  var L = {
    W: W,
    BASE_H: BASE_H,
    MIN_H: MIN_H,
    MAX_H: MAX_H,
    H: BASE_H,
    topBar: { x: 12, y: 14, w: W - 24, h: 34 },
    hpBar: { playerX: 12, enemyX: W - 12 - 150, y: 58, w: 150, h: 12 },
    field: { top: 104, bottom: 600, left: 26, right: W - 26 },
    laneY: [292, 376, 460],
    groundY: 486,
    bottom: { top: 604, h: 240 },
    pauseBtn: { x: W - 52, y: 14, w: 40, h: 34 },
    skillBtn: { x: 14, y: 616, w: 74, h: 40 },
    resupplyBtn: { x: 96, y: 616, w: 86, h: 40 },
    cardTop: 668,
    cardH: 148,
    cardGap: 6,
    banner: { x: 0, y: 788, w: W, h: 56 },
    density: 1
  };

  /**
   * 按「设计高度」重排所有纵向坐标。
   * 390×844 时结果与原版面完全一致（老截图/测试坐标不受影响）。
   */
  L.configure = function (height) {
    var h = Number(height);
    if (!isFinite(h) || h <= 0) h = BASE_H;
    h = Math.max(MIN_H, Math.min(MAX_H, h));
    L.H = h;
    var fieldBottom = Math.max(360, h - 244);
    L.field = { top: 104, bottom: fieldBottom, left: 26, right: W - 26 };
    var fh = Math.max(200, fieldBottom - L.field.top);
    var factors = [0.379, 0.548, 0.718];
    L.laneY = [];
    for (var i = 0; i < factors.length; i++) {
      L.laneY.push(Math.round(L.field.top + fh * factors[i]));
    }
    L.groundY = L.laneY[2] + 26;
    L.bottom = { top: h - 240, h: 240 };
    L.skillBtn = { x: 14, y: h - 228, w: 74, h: 40 };
    L.resupplyBtn = { x: 96, y: h - 228, w: 86, h: 40 };
    L.cardH = h < 760 ? 132 : 148;
    L.cardTop = h - L.cardH - 28;
    L.banner = { x: 0, y: h - 56, w: W, h: 56 };
    // 越矮字号/字形越收一点，避免三路字兵互相压住
    L.density = Math.max(0.8, Math.min(1, fh / 496));
    return L;
  };

  L.worldToX = function (wx) {
    return L.field.left + (wx / 1000) * (L.field.right - L.field.left);
  };

  L.lane = function (index) {
    return L.laneY[Math.max(0, Math.min(2, index))];
  };

  /** 兵牌区域（按当前解锁兵种数量居中排布；6 张时进入紧凑模式）。 */
  L.cards = function (count) {
    var n = Math.max(1, count);
    var total = W - 24;
    var gap = L.cardGap;
    var cw = Math.min(78, (total - gap * (n - 1)) / n);
    var rowW = cw * n + gap * (n - 1);
    var x0 = (W - rowW) / 2;
    var out = [];
    for (var i = 0; i < n; i++) {
      out.push({ x: x0 + i * (cw + gap), y: L.cardTop, w: cw, h: L.cardH, compact: n > 5 });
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
    return x >= L.field.left - 6 && x <= L.field.right + 6 &&
      y > L.field.top && y < L.laneY[2] + 56;
  };

  /** 升级小按钮在兵牌右上角。 */
  L.upgradeButton = function (card) {
    return { x: card.x + card.w - 26, y: card.y + 4, w: 24, h: 22 };
  };

  /** 词条三选一的卡片（竖向三张，居中）。 */
  L.boonCards = function (count) {
    var n = Math.max(1, count);
    var w = W - 64;
    var h = 96;
    var gap = 12;
    var total = n * h + (n - 1) * gap;
    var y0 = Math.max(150, Math.round((L.H - total) / 2));
    var out = [];
    for (var i = 0; i < n; i++) {
      out.push({ x: 32, y: y0 + i * (h + gap), w: w, h: h });
    }
    return out;
  };

  L.configure(BASE_H);

  return L;
}));

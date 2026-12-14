/**
 * 逻辑坐标下的 UI 布局（480×854）。渲染与点击命中共用同一份矩形，避免错位。
 *
 * 棋盘尺寸由布局数据驱动（cols/rows），以篝火格为屏幕中心自动缩放：
 * 3×3 用 62px 格子，4×3 / 3×4 自动缩小到安全区域内。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('../core/config'));
  } else {
    root.EmberWatch = root.EmberWatch || {};
    root.EmberWatch.Layout = factory(root.EmberWatch.Config);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (C) {
  'use strict';

  var AREA = { cx: 240, cy: 384, maxW: 256, maxH: 236 };
  var GAP = 8;
  var MAX_CELL = 62;

  var state = {
    layout: null, board: null, center: { x: AREA.cx, y: AREA.cy }, worldScale: 70
  };

  function computeBoard(layout) {
    var lay = C.layoutOf(layout);
    var cell = Math.floor(Math.min(
      MAX_CELL,
      (AREA.maxW - GAP * (lay.cols - 1)) / lay.cols,
      (AREA.maxH - GAP * (lay.rows - 1)) / lay.rows
    ));
    var step = cell + GAP;
    var width = cell * lay.cols + GAP * (lay.cols - 1);
    var height = cell * lay.rows + GAP * (lay.rows - 1);
    var x = AREA.cx - (lay.origin.col * step + cell / 2);
    var y = AREA.cy - (lay.origin.row * step + cell / 2);
    return {
      layout: lay,
      x: x, y: y,
      cell: cell, gap: GAP, step: step,
      cols: lay.cols, rows: lay.rows,
      w: width, h: height,
      size: Math.max(width, height)
    };
  }

  function setLayout(layout) {
    var next = C.layoutOf(layout);
    if (state.layout && state.layout.id === next.id) return;
    state.layout = next;
    state.board = computeBoard(next);
    state.worldScale = state.board.step;
    state.center = { x: AREA.cx, y: AREA.cy };
  }

  function cellRect(index) {
    var board = state.board;
    var lay = state.layout;
    var col = index % lay.cols;
    var row = Math.floor(index / lay.cols);
    return {
      x: board.x + col * board.step,
      y: board.y + row * board.step,
      w: board.cell,
      h: board.cell
    };
  }

  function cellCenter(index) {
    var rect = cellRect(index);
    return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
  }

  function worldToScreen(wx, wy) {
    return {
      x: state.center.x + wx * state.worldScale,
      y: state.center.y + wy * state.worldScale
    };
  }

  function pointInRect(px, py, rect) {
    return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
  }

  function pointInCircle(px, py, circle) {
    var dx = px - circle.x;
    var dy = py - circle.y;
    return dx * dx + dy * dy <= circle.r * circle.r;
  }

  /** 关卡选择里的小型棋盘形状预览：返回每格的中心点与是否障碍 */
  function shapePreview(layout, cx, cy, cellSize) {
    var lay = C.layoutOf(layout);
    var size = cellSize || 7;
    var gap = 1.5;
    var step = size + gap;
    var width = lay.cols * step - gap;
    var height = lay.rows * step - gap;
    var x0 = cx - width / 2;
    var y0 = cy - height / 2;
    var cells = [];
    for (var i = 0; i < lay.size; i++) {
      var col = i % lay.cols;
      var row = Math.floor(i / lay.cols);
      cells.push({
        index: i,
        x: x0 + col * step,
        y: y0 + row * step,
        w: size, h: size,
        blocked: !!lay.blockedMap[i],
        campfire: i === lay.campfire
      });
    }
    return { cells: cells, w: width, h: height, x: x0, y: y0 };
  }

  // 初始化为第一关的布局，避免未 setLayout 时访问空对象
  setLayout(C.LEVELS[0]);

  var UI = {
    board: state.board,
    center: state.center,
    worldScale: state.worldScale,
    layout: state.layout,
    setLayout: function (layout) {
      setLayout(layout);
      UI.board = state.board;
      UI.center = state.center;
      UI.worldScale = state.worldScale;
      UI.layout = state.layout;
    },
    cellRect: cellRect,
    cellCenter: cellCenter,
    worldToScreen: worldToScreen,
    pointInRect: pointInRect,
    pointInCircle: pointInCircle,
    shapePreview: shapePreview,

    hud: {
      title: { x: 18, y: 30 },
      best: { x: 462, y: 29 },
      waveTrack: { x: 50, y: 60, spacing: 76 },
      coin: { x: 16, y: 82, w: 118, h: 38 },
      pause: { x: 330, y: 83, w: 40, h: 38 },
      speed: { x: 376, y: 83, w: 80, h: 38 },
      waveStatus: { x: 240, y: 101, barY: 112, barW: 118 }
    },
    horn: { x: 54, y: 778, r: 34 },
    baseOrb: { x: 426, y: 774, r: 38 },
    hint: { x: 240, y: 824 },

    /** 准备阶段商店（战斗中也显示，但按钮禁用） */
    shop: {
      panel: { x: 14, y: 514, w: 452, h: 236 },
      header: { x: 26, y: 522, w: 250, h: 20 },
      sell: { x: 330, y: 518, w: 126, h: 26 },
      card: { x: 24, y: 550, w: 139, h: 68, gapX: 8, gapY: 8, cols: 3 },
      start: { x: 96, y: 700, w: 288, h: 42 },
      locked: { x: 96, y: 700, w: 288, h: 42 }
    },
    preview: { y: 502 },
    ads: {
      coins: { x: 100, y: 762, w: 126, h: 34 },
      month: { x: 236, y: 762, w: 132, h: 34 }
    },

    start: {
      play: { x: 100, y: 566, w: 280, h: 64 },
      guide: { x: 140, y: 648, w: 200, h: 48 },
      sound: { x: 438, y: 36, r: 19 }
    },

    guide: {
      panel: { x: 34, y: 96, w: 412, h: 690 },
      start: { x: 74, y: 674, w: 332, h: 56 },
      back: { x: 190, y: 742, w: 100, h: 30 }
    },

    levels: {
      panel: { x: 34, y: 112, w: 412, h: 660 },
      title: { x: 240, y: 150 },
      row: { x: 56, y: 186, w: 368, h: 82, spacing: 92 },
      month: { x: 56, y: 742, w: 368, h: 26 },
      back: { x: 180, y: 792, w: 120, h: 30 }
    },

    loadout: {
      panel: { x: 28, y: 96, w: 424, h: 700 },
      card: { x: 52, y: 232, w: 184, h: 88, gapX: 12, gapY: 12 },
      start: { x: 74, y: 662, w: 332, h: 56 },
      back: { x: 186, y: 742, w: 108, h: 32 }
    },

    intro: {
      panel: { x: 48, y: 178, w: 384, h: 478 },
      ok: { x: 92, y: 566, w: 296, h: 54 }
    },

    tutorial: {
      skip: { x: 372, y: 806, w: 92, h: 24 }
    },

    /** mock 广告全屏遮罩 */
    ad: {
      panel: { x: 54, y: 300, w: 372, h: 236 },
      bar: { x: 86, y: 436, w: 308, h: 10 }
    },

    pause: {
      panel: { x: 70, y: 250, w: 340, h: 336 },
      resume: { x: 104, y: 374, w: 272, h: 54 },
      restart: { x: 104, y: 440, w: 272, h: 54 },
      home: { x: 104, y: 506, w: 272, h: 54 }
    },

    result: {
      panel: { x: 44, y: 128, w: 392, h: 574 },
      revive: { x: 68, y: 552, w: 344, h: 46 },
      again: { x: 68, y: 610, w: 164, h: 52 },
      next: { x: 248, y: 610, w: 164, h: 52 },
      home: { x: 160, y: 678, w: 160, h: 28 }
    },

    hero: { x: 352, y: 608 }
  };

  return UI;
}));

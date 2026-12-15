/**
 * 逻辑坐标下的 UI 布局（480×854）。渲染与点击命中共用同一份矩形，避免错位。
 *
 * 棋盘尺寸由布局数据驱动（cols/rows），以篝火格为屏幕中心自动缩放：
 * 缩放同时受「四面出怪环」约束 —— 出生方环必须完整落在安全区内（不压 HUD、不压底部按钮），
 * 因此大棋盘（4×3）的格子会更小，但进场路径长度在所有布局上一致。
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

  // 安全区：上沿避开 HUD（约 148px），下沿避开波间提示（712px）
  var AREA = { cx: 240, cy: 415, halfW: 224, halfH: 286 };
  var GAP = 4;
  var MAX_STEP = 58;

  var state = {
    layout: null, board: null, center: { x: AREA.cx, y: AREA.cy }, worldScale: 54
  };

  function computeBoard(layout) {
    var lay = C.layoutOf(layout);
    // 出生方环半边长（含参差抖动），必须整圈落在安全区内
    var extent = C.spawnHalf(lay) + C.SPAWN_JITTER;
    var step = Math.floor(Math.min(
      MAX_STEP, AREA.halfW / extent, AREA.halfH / extent
    ));
    step = Math.max(24, step);
    var cell = step - GAP;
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

  /** 四面出怪的出生方环在屏幕上的外接矩形（测试用来断言不压 UI） */
  function spawnSquare() {
    var half = (C.spawnHalf(state.layout) + C.SPAWN_JITTER) * state.worldScale;
    return {
      x: state.center.x - half,
      y: state.center.y - half,
      w: half * 2,
      h: half * 2,
      half: half
    };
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
    spawnSquare: spawnSquare,

    /** 战斗安全区：出生环、怪物与弹道都不应该压到 HUD / 底部按钮 */
    safe: { top: 148, bottom: 700, left: 0, right: 480 },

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

    /** 第一波前的准备商店（之后不关闭：战斗中可展开） */
    shop: {
      panel: { x: 14, y: 508, w: 452, h: 238 },
      header: { x: 28, y: 522, w: 250, h: 20 },
      timer: { x: 262, y: 512, w: 194, h: 26 },
      sell: { x: 330, y: 516, w: 126, h: 24 },
      card: { x: 24, y: 552, w: 139, h: 64, gapX: 8, gapY: 8, cols: 3 },
      // 出售撤销：卡片区下沿与「立即开战」之间的空带，只在 5 秒窗口内出现
      undo: { x: 24, y: 634, w: 150, h: 34 },
      start: { x: 96, y: 692, w: 288, h: 44 },
      // 战斗中的商店开关（补给按钮左侧），准备阶段不显示
      toggle: { x: 16, y: 656, w: 88, h: 38 }
    },
    /**
     * 战场补给（第 1 波后金币的唯一消耗口）：战斗中/波间显示在棋盘下方，
     * 38px 高、120px 宽的点击热区，避开了出怪环（下沿约 636px）与波次预览（712px）。
     */
    supply: {
      repair: { x: 112, y: 656, w: 120, h: 38 },
      sprint: { x: 248, y: 656, w: 120, h: 38 }
    },
    /** 波间提示（战斗中/波间休息时显示，位置在棋盘下方、按钮上方） */
    preview: { y: 712 },
    ads: {
      coins: { x: 100, y: 762, w: 126, h: 34 },
      month: { x: 236, y: 762, w: 132, h: 34 }
    },

    start: {
      play: { x: 100, y: 566, w: 280, h: 64 },
      guide: { x: 140, y: 648, w: 200, h: 48 },
      // 局外养成的入口：开始页底部，位于「玩法说明」下方
      talents: { x: 140, y: 706, w: 200, h: 44 },
      sound: { x: 438, y: 36, r: 19 }
    },

    /** 守夜人天赋：4 张纵向卡片，整卡可点升级 */
    talents: {
      panel: { x: 28, y: 92, w: 424, h: 704 },
      title: { x: 240, y: 138 },
      card: { x: 48, y: 208, w: 384, h: 96, gap: 8 },
      reset: { x: 60, y: 636, w: 164, h: 44 },
      back: { x: 256, y: 636, w: 164, h: 44 }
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
      // 卡片压到 78px：6 种符印的关卡（L10）会把波次列表推到按钮上（v2.15 修）
      card: { x: 52, y: 232, w: 184, h: 78, gapX: 12, gapY: 12 },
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
      // 失败诊断的下一步：直接回携带页换阵容（不再只是「重玩同一套」）
      change: { x: 68, y: 666, w: 164, h: 32 },
      home: { x: 248, y: 666, w: 164, h: 32 }
    },

    hero: { x: 352, y: 608 }
  };

  return UI;
}));

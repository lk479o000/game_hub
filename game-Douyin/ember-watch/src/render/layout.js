/**
 * 逻辑坐标下的 UI 布局（480×854）。渲染与点击命中共用同一份矩形，避免错位。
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

  var BOARD = { x: 98, y: 266, cell: 88, gap: 10 };
  BOARD.size = BOARD.cell * C.GRID + BOARD.gap * (C.GRID - 1);
  var CENTER = {
    x: BOARD.x + BOARD.size / 2,
    y: BOARD.y + BOARD.size / 2
  };
  var WORLD_SCALE = BOARD.cell + BOARD.gap; // 每个世界单位对应的像素

  function cellRect(index) {
    var col = index % C.GRID;
    var row = Math.floor(index / C.GRID);
    return {
      x: BOARD.x + col * (BOARD.cell + BOARD.gap),
      y: BOARD.y + row * (BOARD.cell + BOARD.gap),
      w: BOARD.cell,
      h: BOARD.cell
    };
  }

  function cellCenter(index) {
    var rect = cellRect(index);
    return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
  }

  function worldToScreen(wx, wy) {
    return {
      x: CENTER.x + wx * WORLD_SCALE,
      y: CENTER.y + wy * WORLD_SCALE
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

  var UI = {
    board: BOARD,
    center: CENTER,
    worldScale: WORLD_SCALE,
    cellRect: cellRect,
    cellCenter: cellCenter,
    worldToScreen: worldToScreen,
    pointInRect: pointInRect,
    pointInCircle: pointInCircle,

    hud: {
      title: { x: 18, y: 30 },
      best: { x: 462, y: 29 },
      waveTrack: { x: 42, y: 60, spacing: 79.2 },
      coin: { x: 16, y: 82, w: 118, h: 38 },
      pause: { x: 330, y: 83, w: 40, h: 38 },
      speed: { x: 376, y: 83, w: 80, h: 38 },
      waveStatus: { x: 240, y: 101, barY: 112, barW: 118 }
    },
    horn: { x: 54, y: 776, r: 34 },
    baseOrb: { x: 426, y: 772, r: 38 },
    hint: { x: 240, y: 812 },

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

    pause: {
      panel: { x: 70, y: 250, w: 340, h: 336 },
      resume: { x: 104, y: 374, w: 272, h: 54 },
      restart: { x: 104, y: 440, w: 272, h: 54 },
      home: { x: 104, y: 506, w: 272, h: 54 }
    },

    result: {
      panel: { x: 44, y: 154, w: 392, h: 520 },
      again: { x: 68, y: 574, w: 164, h: 58 },
      home: { x: 248, y: 574, w: 164, h: 58 }
    },

    hero: { x: 352, y: 608 }
  };

  return UI;
}));

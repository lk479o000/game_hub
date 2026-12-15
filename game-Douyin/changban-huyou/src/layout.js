/**
 * 统一布局与点击命中：渲染与输入共用同一套坐标，避免“画在这、点在那”。
 */
(function (root, factory) {
  'use strict';
  var mod = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  root.CBH = root.CBH || {};
  root.CBH.Layout = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  var hasNode = typeof module === 'object' && module.exports && typeof require === 'function';
  var Config = hasNode ? require('./config.js') : root.CBH.Config;

  var L = {
    pause: { x: 646, y: 56, r: 26 },
    dash: { x: 318, y: 1082, r: 50 },
    shield: { x: 204, y: 1082, r: 50 },
    taunt: { x: 90, y: 1082, r: 50 },
    joystickDead: 0.12,
    joystickRadius: 72,
    tray: { y: 914, x0: 40, slot: 106, gap: 8, count: 4 },
    recruit: { x: 498, y: 914, w: 186, h: 106 },
    shop: { x: 452, y: 1032, w: 232, h: 100 },
    shopPanel: {
      panel: { x: 84, y: 280, w: 552, h: 620 },
      close: { x: 560, y: 296, r: 26 },
      items: { y0: 400, h: 124, gap: 16 }
    },

    menu: {
      start: { x: 176, y: 902, w: 368, h: 82 },
      howto: { x: 220, y: 1000, w: 280, h: 52 },
      audio: { x: 568, y: 60, r: 28 },
      settings: { x: 652, y: 60, r: 28 },
      diff: { y: 826, w: 180, h: 46, gap: 20, x0: 70 }
    },
    tutorial: {
      go: { x: 186, y: 1036, w: 348, h: 78 },
      back: { x: 250, y: 1128, w: 220, h: 48 }
    },
    pauseMenu: {
      resume: { x: 176, y: 604, w: 368, h: 74 },
      restart: { x: 176, y: 696, w: 368, h: 64 },
      home: { x: 176, y: 776, w: 368, h: 64 },
      audio: { x: 524, y: 522, r: 24 },
      settings: { x: 196, y: 522, r: 24 }
    },
    upgrade: {
      cardX: 58, cardW: 604, cardH: 170, gap: 22, y0: 372
    },
    result: {
      revive: { x: 140, y: 812, w: 440, h: 66 },
      adCoins: { x: 140, y: 812, w: 440, h: 66 },
      restart: { x: 140, y: 902, w: 440, h: 68 },
      home: { x: 140, y: 986, w: 440, h: 58 }
    },
    mockAd: {
      skip: { x: 210, y: 968, w: 300, h: 56 }
    },
    settings: {
      panel: { x: 110, y: 380, w: 500, h: 520 },
      audio: { x: 424, y: 512, w: 136, h: 46 },
      shake: { x: 424, y: 592, w: 136, h: 46 },
      damage: { x: 424, y: 672, w: 136, h: 46 },
      close: { x: 250, y: 796, w: 220, h: 52 }
    }
  };

  function inRect(x, y, r) {
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }
  function inCircle(x, y, c) {
    var dx = x - c.x, dy = y - c.y;
    return dx * dx + dy * dy <= c.r * c.r;
  }

  function upgradeCardRect(index) {
    return {
      x: L.upgrade.cardX,
      y: L.upgrade.y0 + index * (L.upgrade.cardH + L.upgrade.gap),
      w: L.upgrade.cardW,
      h: L.upgrade.cardH
    };
  }

  function hitUpgrade(x, y) {
    for (var i = 0; i < 3; i++) {
      if (inRect(x, y, upgradeCardRect(i))) return i;
    }
    return -1;
  }

  /** 难度三选一的点击区 */
  function difficultyRect(index) {
    var m = L.menu.diff;
    return { x: m.x0 + index * (m.w + m.gap), y: m.y, w: m.w, h: m.h };
  }

  function hitDifficulty(x, y) {
    for (var i = 0; i < 3; i++) {
      if (inRect(x, y, difficultyRect(i))) return i;
    }
    return -1;
  }

  function traySlotRect(index) {
    var t = L.tray;
    return { x: t.x0 + index * (t.slot + t.gap), y: t.y, w: t.slot, h: t.slot };
  }

  function hitTray(x, y) {
    for (var i = 0; i < L.tray.count; i++) {
      if (inRect(x, y, traySlotRect(i))) return i;
    }
    return -1;
  }

  function shopItemRect(index) {
    var s = L.shopPanel;
    return { x: s.panel.x + 20, y: s.items.y0 + index * (s.items.h + s.items.gap), w: s.panel.w - 40, h: s.items.h };
  }

  /** 5×5 棋盘格矩形：出阵高亮与点击命中共用 */
  function boardCellRect(col, row) {
    var a = Config.ARENA;
    var b = Config.BOARD;
    var cw = (a.right - a.left) / b.cols;
    var ch = (a.bottom - a.top) / b.rows;
    return { x: a.left + col * cw, y: a.top + row * ch, w: cw, h: ch };
  }

  function boardCellCenter(col, row) {
    var r = boardCellRect(col, row);
    return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  }

  /** 逻辑坐标 → 棋盘格；棋盘外返回 null */
  function cellAt(x, y) {
    var a = Config.ARENA;
    var b = Config.BOARD;
    if (x < a.left || x > a.right || y < a.top || y > a.bottom) return null;
    var cw = (a.right - a.left) / b.cols;
    var ch = (a.bottom - a.top) / b.rows;
    var col = Math.floor((x - a.left) / cw);
    var row = Math.floor((y - a.top) / ch);
    if (col < 0 || col >= b.cols || row < 0 || row >= b.rows) return null;
    return { col: col, row: row };
  }

  function hitShopItem(x, y) {
    for (var i = 0; i < 3; i++) {
      var r = shopItemRect(i);
      if (inRect(x, y, r)) {
        // 只看左半边的「兑换」热区，避免整卡误触
        return x > r.x + r.w - 168 ? i : -1;
      }
    }
    return -1;
  }

  return {
    L: L,
    inRect: inRect,
    inCircle: inCircle,
    upgradeCardRect: upgradeCardRect,
    hitUpgrade: hitUpgrade,
    difficultyRect: difficultyRect,
    hitDifficulty: hitDifficulty,
    traySlotRect: traySlotRect,
    hitTray: hitTray,
    shopItemRect: shopItemRect,
    hitShopItem: hitShopItem,
    boardCellRect: boardCellRect,
    boardCellCenter: boardCellCenter,
    cellAt: cellAt,
    boardRows: Config.BOARD.rows,
    boardCols: Config.BOARD.cols
  };
});

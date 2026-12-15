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
    joystickDead: 0.26,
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
    },    tutorial: {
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

  /* --------------------------- 自适应视口（四尺寸手机） ---------------------------
   * 设计稿是 720×1280。现代长屏（20:9）按宽度铺满后，上下会白扔 18%~20% 的屏幕高度。
   * 这里不再留黑边，而是把多出来的高度按「天空 → 棋盘长高 → 营地留白」三段吃进去，
   * 再把底部兵营/工具行整体下移。棋盘只做纵向平移与小幅长高，5×5、换位、命中全部不受影响。
   */
  var BASE = null;

  function snapshotBase() {
    if (BASE) return;
    BASE = {
      board: { top: Config.BOARD.top, bottom: Config.BOARD.bottom },
      arena: { top: Config.ARENA.top, bottom: Config.ARENA.bottom },
      campY: Config.ADOU.camp.y,
      trayY: L.tray.y,
      recruitY: L.recruit.y,
      shopY: L.shop.y,
      tools: [L.taunt.y, L.shield.y, L.dash.y],
      shopPanel: { panelY: L.shopPanel.panel.y, closeY: L.shopPanel.close.y, itemsY: L.shopPanel.items.y0 },
      menu: [L.menu.start.y, L.menu.howto.y, L.menu.diff.y],
      tutorial: [L.tutorial.go.y, L.tutorial.back.y],
      pauseMenu: [L.pauseMenu.resume.y, L.pauseMenu.restart.y, L.pauseMenu.home.y, L.pauseMenu.audio.y, L.pauseMenu.settings.y],
      upgradeY: L.upgrade.y0,
      result: [L.result.revive.y, L.result.restart.y, L.result.home.y],
      mockAdY: L.mockAd.skip.y,
      settings: { panelY: L.settings.panel.y, audioY: L.settings.audio.y, shakeY: L.settings.shake.y, damageY: L.settings.damage.y, closeY: L.settings.close.y }
    };
  }

  function restoreBase() {
    snapshotBase();
    Config.BOARD.top = BASE.board.top;
    Config.BOARD.bottom = BASE.board.bottom;
    Config.ARENA.top = BASE.arena.top;
    Config.ARENA.bottom = BASE.arena.bottom;
    Config.ADOU.camp.y = BASE.campY;
    L.tray.y = BASE.trayY;
    L.recruit.y = BASE.recruitY;
    L.shop.y = BASE.shopY;
    L.taunt.y = BASE.tools[0]; L.shield.y = BASE.tools[1]; L.dash.y = BASE.tools[2];
    L.shopPanel.panel.y = BASE.shopPanel.panelY;
    L.shopPanel.close.y = BASE.shopPanel.closeY;
    L.shopPanel.items.y0 = BASE.shopPanel.itemsY;
    L.menu.start.y = BASE.menu[0]; L.menu.howto.y = BASE.menu[1]; L.menu.diff.y = BASE.menu[2];
    L.tutorial.go.y = BASE.tutorial[0]; L.tutorial.back.y = BASE.tutorial[1];
    L.pauseMenu.resume.y = BASE.pauseMenu[0];
    L.pauseMenu.restart.y = BASE.pauseMenu[1];
    L.pauseMenu.home.y = BASE.pauseMenu[2];
    L.pauseMenu.audio.y = BASE.pauseMenu[3];
    L.pauseMenu.settings.y = BASE.pauseMenu[4];
    L.upgrade.y0 = BASE.upgradeY;
    L.result.revive.y = BASE.result[0]; L.result.restart.y = BASE.result[1]; L.result.home.y = BASE.result[2];
    L.mockAd.skip.y = BASE.mockAdY;
    L.settings.panel.y = BASE.settings.panelY;
    L.settings.audio.y = BASE.settings.audioY;
    L.settings.shake.y = BASE.settings.shakeY;
    L.settings.damage.y = BASE.settings.damageY;
    L.settings.close.y = BASE.settings.closeY;
  }

  /**
   * 按真实视口算缩放与纵向延展。
   * @returns {{scale:number, offsetX:number, offsetY:number, extra:number, sky:number, grow:number, logicalH:number}}
   */
  function fit(viewW, viewH) {
    snapshotBase();
    var dW = Config.LOGICAL.width;
    var dH = Config.LOGICAL.height;
    var scale = viewW / dW;
    var visibleH = viewH / scale;
    if (!isFinite(scale) || scale <= 0 || !isFinite(visibleH) || visibleH < dH) {
      // 更矮或更宽的屏（平板/横屏）：退回等比 contain，保持完整画面
      restoreBase();
      scale = Math.min(viewW / dW, viewH / dH);
      if (!isFinite(scale) || scale <= 0) scale = 1;
      return { scale: scale, offsetX: (viewW - dW * scale) / 2, offsetY: (viewH - dH * scale) / 2, extra: 0, sky: 0, grow: 0, logicalH: dH };
    }
    restoreBase();
    var extra = Math.round(visibleH - dH);
    var sky = Math.round(extra * 0.33);    // 军情栏与棋盘之间：露出更多远山
    var grow = Math.round(extra * 0.27);   // 棋盘纵向长高：格子更好点
    Config.BOARD.top = BASE.board.top + sky;
    Config.ARENA.top = BASE.arena.top + sky;
    Config.BOARD.bottom = BASE.board.bottom + sky + grow;
    Config.ARENA.bottom = BASE.arena.bottom + sky + grow;
    Config.ADOU.camp.y = BASE.campY + sky + grow;
    L.tray.y = BASE.trayY + extra;
    L.recruit.y = BASE.recruitY + extra;
    L.shop.y = BASE.shopY + extra;
    L.taunt.y = BASE.tools[0] + extra; L.shield.y = BASE.tools[1] + extra; L.dash.y = BASE.tools[2] + extra;
    L.shopPanel.panel.y = BASE.shopPanel.panelY + extra;
    L.shopPanel.close.y = BASE.shopPanel.closeY + extra;
    L.shopPanel.items.y0 = BASE.shopPanel.itemsY + extra;
    var half = Math.round(extra / 2);
    L.menu.start.y = BASE.menu[0] + half; L.menu.howto.y = BASE.menu[1] + half; L.menu.diff.y = BASE.menu[2] + half;
    L.tutorial.go.y = BASE.tutorial[0] + half; L.tutorial.back.y = BASE.tutorial[1] + half;
    L.pauseMenu.resume.y = BASE.pauseMenu[0] + half;
    L.pauseMenu.restart.y = BASE.pauseMenu[1] + half;
    L.pauseMenu.home.y = BASE.pauseMenu[2] + half;
    L.pauseMenu.audio.y = BASE.pauseMenu[3] + half;
    L.pauseMenu.settings.y = BASE.pauseMenu[4] + half;
    L.upgrade.y0 = BASE.upgradeY + half;
    L.result.revive.y = BASE.result[0] + half; L.result.restart.y = BASE.result[1] + half; L.result.home.y = BASE.result[2] + half;
    L.mockAd.skip.y = BASE.mockAdY + half;
    L.settings.panel.y = BASE.settings.panelY + half;
    L.settings.audio.y = BASE.settings.audioY + half;
    L.settings.shake.y = BASE.settings.shakeY + half;
    L.settings.damage.y = BASE.settings.damageY + half;
    L.settings.close.y = BASE.settings.closeY + half;
    L.viewport = { extra: extra, sky: sky, grow: grow, logicalH: dH + extra };
    return { scale: scale, offsetX: 0, offsetY: 0, extra: extra, sky: sky, grow: grow, logicalH: dH + extra };
  }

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
    fit: fit,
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

/**
 * 统一布局与点击命中：渲染与输入共用同一套坐标，避免“画在这、点在那”。
 */
(function (root, factory) {
  'use strict';
  var mod = factory();
  if (typeof module === 'object' && module.exports) module.exports = mod;
  root.CBH = root.CBH || {};
  root.CBH.Layout = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var L = {
    pause: { x: 652, y: 46, r: 26 },
    dash: { x: 610, y: 1090, r: 56 },
    shield: { x: 486, y: 1152, r: 46 },
    taunt: { x: 362, y: 1152, r: 46 },
    joystickDead: 0.12,
    joystickRadius: 72,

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

  return {
    L: L,
    inRect: inRect,
    inCircle: inCircle,
    upgradeCardRect: upgradeCardRect,
    hitUpgrade: hitUpgrade,
    difficultyRect: difficultyRect,
    hitDifficulty: hitDifficulty
  };
});

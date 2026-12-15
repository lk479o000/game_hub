/**
 * 透视相机与屏幕布局。整个画面用“世界坐标 → 屏幕坐标”的针孔投影，
 * 越靠后（z 越大）物体越小、越靠近地平线，天然形成纵深。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('../core/config.js'));
  } else {
    root.SlapStorm = root.SlapStorm || {};
    root.SlapStorm.Geom = factory(root.SlapStorm.Config);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (CONFIG) {
  'use strict';

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function makeLayout(platform) {
    var W = platform.width;
    var H = platform.height;
    var safeTop = platform.safeTop || 0;
    var safeBottom = platform.safeBottom || 0;

    var panelH = clamp(H * 0.4, 292, 356);
    var minArena = Math.max(180, H * 0.28);
    if (H - safeTop - safeBottom - panelH < minArena) {
      panelH = Math.max(244, H - safeTop - safeBottom - minArena);
    }
    var panelTop = H - safeBottom - panelH;
    var arenaTop = safeTop + 58;
    var arenaBottom = panelTop - 4;

    var rowGap = 6;
    var headerH = 28;
    var pad = 9;
    var rowH = Math.max(38, (panelH - headerH - pad * 2 - rowGap * 4) / 5);

    var camera = makeCamera(W, arenaTop, arenaBottom);

    return {
      width: W,
      height: H,
      safeTop: safeTop,
      safeBottom: safeBottom,
      hud: {
        gold: { x: 12, y: safeTop + 8, w: Math.min(196, W * 0.53), h: 42 },
        actions: { size: 34, gap: 6, y: safeTop + 11, right: 12 },
        combo: { x: 12, y: safeTop + 56, w: W - 24, h: 12 }
      },
      arena: { x: 0, y: arenaTop, w: W, h: arenaBottom - arenaTop },
      panel: {
        x: 0,
        y: panelTop,
        w: W,
        h: panelH,
        pad: pad,
        headerH: headerH,
        gap: rowGap,
        rowH: rowH,
        rowX: 9,
        rowW: W - 18,
        firstRowY: panelTop + headerH + pad
      },
      camera: camera
    };
  }

  function makeCamera(W, arenaTop, arenaBottom) {
    var WORLD = CONFIG.world;
    var frontY = arenaBottom - 6;
    var halfWidthPx = Math.min(W * 0.47, 214);
    var f = halfWidthPx * WORLD.cameraDistance / WORLD.halfWidth;
    var horizon = frontY - WORLD.cameraHeight * f / WORLD.cameraDistance;
    var minHorizon = arenaTop + 6;
    if (horizon < minHorizon) {
      horizon = minHorizon;
      f = (frontY - horizon) * WORLD.cameraDistance / WORLD.cameraHeight;
    }

    var cam = {
      cx: W / 2,
      horizon: horizon,
      f: f,
      camH: WORLD.cameraHeight,
      camD: WORLD.cameraDistance
    };

    cam.project = function (x, y, z) {
      z = clamp(z, -0.4, WORLD.depth + 1.4);
      var d = cam.camD + z;
      var s = cam.f / d;
      return {
        x: cam.cx + x * s,
        y: cam.horizon + (cam.camH - y) * s,
        s: s
      };
    };

    cam.groundY = function (z) {
      return cam.horizon + cam.camH * cam.f / (cam.camD + z);
    };

    return cam;
  }

  function rowRect(layout, index) {
    var p = layout.panel;
    return {
      x: p.rowX,
      y: p.firstRowY + index * (p.rowH + p.gap),
      w: p.rowW,
      h: p.rowH
    };
  }

  return {
    makeLayout: makeLayout,
    makeCamera: makeCamera,
    rowRect: rowRect,
    clamp: clamp
  };
}));

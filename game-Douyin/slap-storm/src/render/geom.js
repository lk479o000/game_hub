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

    var compact = H < 700;
    var panelH = clamp(H * 0.4, 292, 356);
    var minArena = Math.max(160, H * 0.26);
    var arenaTop = safeTop + 105;
    if (H - safeBottom - panelH - arenaTop < minArena) {
      panelH = Math.max(244, H - safeBottom - arenaTop - minArena);
    }
    var panelTop = H - safeBottom - panelH;
    var arenaBottom = panelTop - 4;

    var rowGap = compact ? 5 : 6;
    var headerH = compact ? 26 : 28;
    var pad = compact ? 8 : 9;
    // 升级行至少 44px 高，保证小屏点击热区达标
    var rowH = Math.max(44, (panelH - headerH - pad * 2 - rowGap * 4) / 5);

    var camera = makeCamera(W, arenaTop, arenaBottom);

    var bannerH = 48;
    var home = {
      banner: { x: 12, y: H - safeBottom - bannerH - 8, w: W - 24, h: bannerH }
    };

    var actionSize = 44;
    var actionGap = W < 360 ? 2 : 6;
    var actionRight = 10;
    var actionCount = 4;
    var actionBlock = actionCount * actionSize + (actionCount - 1) * actionGap;
    var goldW = Math.max(118, Math.min(238, W - 10 - actionRight - actionBlock - 8));

    return {
      width: W,
      height: H,
      safeTop: safeTop,
      safeBottom: safeBottom,
      hud: {
        gold: { x: 10, y: safeTop + 8, w: goldW, h: 42 },
        actions: { size: actionSize, gap: actionGap, y: safeTop + 8, right: actionRight, count: actionCount },
        level: { x: 10, y: safeTop + 58, w: W - 20, h: 27 },
        combo: { x: 10, y: safeTop + 89, w: W - 20, h: 10 }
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
      camera: camera,
      home: home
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

    // 屏幕坐标反投影到地面 y=0，用于点按 / 长按选落点
    cam.unprojectGround = function (sx, sy) {
      var denom = Math.max(24, sy - cam.horizon);
      var z = cam.camH * cam.f / denom - cam.camD;
      z = clamp(z, 0.35, CONFIG.world.depth - 0.1);
      var x = (sx - cam.cx) * (cam.camD + z) / cam.f;
      x = clamp(x, -CONFIG.world.halfWidth + 0.2, CONFIG.world.halfWidth - 0.2);
      return { x: x, z: z };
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

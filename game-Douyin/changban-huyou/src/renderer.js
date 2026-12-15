/**
 * 程序化水墨渲染：所有角色、背景、UI 全部由 Canvas 路径绘制。
 * 不使用任何外部图片素材；同一套代码运行在浏览器与抖音小游戏。
 */
(function (root, factory) {
  'use strict';
  var mod = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  root.CBH = root.CBH || {};
  root.CBH.Renderer = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  var hasNode = typeof module === 'object' && module.exports && typeof require === 'function';
  var Config = hasNode ? require('./config.js') : root.CBH.Config;
  var Layout = hasNode ? require('./layout.js') : root.CBH.Layout;
  var Theme = hasNode ? require('./theme.js') : root.CBH.Theme;

  var TAU = Math.PI * 2;
  var FONT = '"Noto Serif CJK SC", "Noto Serif SC", "Songti SC", "STSong", serif';
  var SANS = '"Noto Sans CJK SC", "PingFang SC", sans-serif';

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function roundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function fillRound(ctx, x, y, w, h, r, fill) {
    roundRect(ctx, x, y, w, h, r);
    ctx.fillStyle = fill;
    ctx.fill();
  }

  // 粗略的“毛笔边缘”矩形：四边轻微抖动
  function brushRect(ctx, x, y, w, h, fill, seed) {
    var s = seed || 1;
    ctx.beginPath();
    ctx.moveTo(x + Math.sin(s) * 2, y + Math.cos(s * 1.7) * 2);
    for (var i = 1; i <= 8; i++) {
      var px = x + (w * i) / 8;
      ctx.lineTo(px, y + Math.sin(s + i * 1.3) * 2.2);
    }
    for (var j = 1; j <= 5; j++) {
      var py = y + (h * j) / 5;
      ctx.lineTo(x + w + Math.cos(s + j * 1.1) * 2.4, py);
    }
    for (var k = 7; k >= 0; k--) {
      ctx.lineTo(x + (w * k) / 8, y + h + Math.sin(s + k * 0.9) * 2);
    }
    for (var m = 4; m >= 0; m--) {
      ctx.lineTo(x + Math.cos(s + m * 1.4) * 2, y + (h * m) / 5);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function Renderer(canvas) {
    this.canvas = canvas;
    this.rawCtx = canvas.getContext('2d');
    // 颜色重映射：三套美术方案的调色在这里统一生效（渲染层其余代码不用改）
    this.ctx = (Theme && Theme.wrapCtx) ? Theme.wrapCtx(this.rawCtx) : this.rawCtx;
    this.viewW = 720;
    this.viewH = 1280;
    this.dpr = 1;
    this.scale = 1;
    this.offsetX = 0;
    this.offsetY = 0;
    this.time = 0;
    this.mountainTop = this.makeRidge(160, 0.9, 1.2);
    this.mountainMid = this.makeRidge(215, 1.5, 2.4);
    this.speckles = this.makeSpeckles(150, 11);
    this.fibers = this.makeFibers(46, 7);
    this.grass = this.makeGrass(38, 19);
    this.clouds = [
      { x: 90, y: 300, w: 190, s: 0.9, v: 6 },
      { x: 470, y: 220, w: 150, s: 1.1, v: 4 },
      { x: 250, y: 520, w: 130, s: 0.7, v: 8 }
    ];
  }

  Renderer.prototype.makeRidge = function (baseY, amp, freq) {
    var pts = [];
    for (var i = 0; i <= 24; i++) {
      var x = (720 * i) / 24;
      var y = baseY +
        Math.sin(i * 0.7 * freq) * 18 * amp +
        Math.sin(i * 0.23 * freq + 1.7) * 30 * amp +
        Math.cos(i * 0.41) * 10;
      pts.push({ x: x, y: y });
    }
    return pts;
  };

  Renderer.prototype.makeSpeckles = function (count, seed) {
    var out = [];
    for (var i = 0; i < count; i++) {
      var n = Math.sin(i * 12.9898 + seed) * 43758.5453;
      var n2 = Math.sin(i * 78.233 + seed * 3) * 12345.6789;
      var fx = n - Math.floor(n);
      var fy = n2 - Math.floor(n2);
      out.push({
        x: 30 + fx * 660,
        y: 120 + fy * 1050,
        r: 0.6 + ((i * 7) % 10) / 8,
        a: 0.04 + ((i * 13) % 7) / 100
      });
    }
    return out;
  };

  Renderer.prototype.makeFibers = function (count, seed) {
    var out = [];
    for (var i = 0; i < count; i++) {
      var n = Math.sin(i * 91.7 + seed) * 23421.631;
      var f = n - Math.floor(n);
      var y = 40 + f * 1200;
      out.push({ x: 20 + ((i * 37) % 680), y: y, len: 40 + ((i * 23) % 160), a: 0.03 + ((i * 11) % 5) / 120 });
    }
    return out;
  };

  Renderer.prototype.makeGrass = function (count, seed) {
    var out = [];
    for (var i = 0; i < count; i++) {
      var n = Math.sin(i * 33.3 + seed) * 9876.543;
      var f = n - Math.floor(n);
      out.push({
        x: 70 + f * 580,
        y: 250 + ((i * 91) % 880),
        h: 8 + ((i * 17) % 12),
        lean: ((i % 5) - 2) * 0.2
      });
    }
    return out;
  };

  Renderer.prototype.resize = function (viewW, viewH, dpr) {
    this.viewW = viewW;
    this.viewH = viewH;
    this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.floor(viewW * dpr));
    this.canvas.height = Math.max(1, Math.floor(viewH * dpr));
    // 先按真实视口重排纵向布局（长屏吃满，矮屏回退 contain），再算变换
    var vp = Layout.fit(viewW, viewH);
    this.viewport = vp;
    this.scale = vp.scale;
    this.offsetX = vp.offsetX;
    this.offsetY = vp.offsetY;
    this.logicalH = vp.logicalH;
    this.extra = vp.extra;
  };

  Renderer.prototype.screenToLogical = function (clientX, clientY) {
    return {
      x: (clientX - this.offsetX) / this.scale,
      y: (clientY - this.offsetY) / this.scale
    };
  };

  Renderer.prototype.render = function (app) {
    var ctx = this.ctx;
    var dt = app.frameDt || 0.016;
    this.time += dt;
    // 汉字特效运行时由 main 注入；菜单/引导没有 vfx
    this.vfx = app.vfx || null;
    this.art = (Theme && Theme.art) ? Theme.art() : null;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#171310';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    var s = this.scale * this.dpr;
    ctx.setTransform(s, 0, 0, s, this.offsetX * this.dpr, this.offsetY * this.dpr);

    if (app.screen === 'menu') {
      this.drawMenu(app);
      if (app.settingsOpen) this.drawSettings(app);
      this.drawBuildBadge();
      return;
    }
    if (app.screen === 'tutorial') {
      this.drawTutorial(app);
      if (app.settingsOpen) this.drawSettings(app);
      this.drawBuildBadge();
      return;
    }

    var core = app.core;
    var shake = app.fx.shakeX || 0;
    var shakeY = app.fx.shakeY || 0;
    ctx.save();
    ctx.translate(shake, shakeY);

    this.drawBackdrop(core);
    this.drawArenaFloor(core);
    if (app.placeMode) this.drawPlacement(app);
    if (app.moveMode) this.drawMoveMode(app);
    this.drawWarnings(core);
    this.drawBanners(core);
    this.drawDrops(core);
    // 先友军后敌人：敌人（尤其首领）是威胁信息，不能被友军字块盖住
    this.drawCompanions(core);
    this.drawEnemies(core);
    // 阿斗后画，保证护幼目标永远不会被赵云/敌人完全挡住
    this.drawPlayer(core);
    this.drawAdou(core);
    this.drawProjectiles(core);
    if (this.vfx) this.vfx.drawWorld(ctx);
    // 单位级打击层：每类单位自己的轨迹与命中反馈
    if (this.app && this.app.hitfx) {
      var pl = this.app.core.player;
      if (pl) {
        if (this._prevAtkCd != null && pl.attackCd > this._prevAtkCd + 0.05) {
          // 挥枪起点：沿朝向甩出一束枪芒（重击在 core 里带 heavy 标记时更长）
          this.app.hitfx.spawnPlayerStrike(
            pl.x + Math.cos(pl.face) * 26,
            pl.y + Math.sin(pl.face) * 26,
            pl.face,
            !!(pl.heavyAtk || this.app.core.hitStop > 0.035)
          );
        }
        this._prevAtkCd = pl.attackCd;
      }
      this.app.hitfx.draw(ctx);
    }
    app.fx.drawWorld(ctx);
    this.drawWaveBanner(core);
    this.drawBossPhaseBanner(core);
    ctx.restore();

    app.fx.drawOverlay(ctx, Config.LOGICAL.width, this.logicalH || Config.LOGICAL.height);
    this.drawHud(app);
    if (!app.placeMode && !app.moveMode) this.drawCoach(app);

    if (core.state === 'paused') this.drawPause(app);
    else if (core.state === 'upgrade') this.drawUpgrade(app);
    else if (core.state === 'win') this.drawResult(app, true);
    else if (core.state === 'lose') this.drawResult(app, false);

    if (app.shopOpen) this.drawShop(app);
    if (app.mockAd && app.mockAd.active) this.drawMockAd(app);
    this.drawToast(app);
    if (app.settingsOpen) this.drawSettings(app);
    this.drawBuildBadge();
  };

  /** 构建号角标：四尺寸下都固定在可视区右下角，用户报障时先看这一枚 */
  Renderer.prototype.drawBuildBadge = function () {
    var ctx = this.ctx;
    var label = root.CBH_BUILD ||
      (root.document && root.document.querySelector
        ? ((root.document.querySelector('meta[name="cbh-build"]') || {}).content || '')
        : '') ||
      '20261216b';
    var h = this.logicalH || Config.LOGICAL.height;
    var text = 'build ' + label;
    ctx.save();
    ctx.font = '11px ' + SANS;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    var tw = ctx.measureText(text).width;
    var bx = 720 - 16 - tw - 14;
    var by = h - 30;
    ctx.fillStyle = 'rgba(12,9,7,0.42)';
    fillRound(ctx, bx, by, tw + 14, 20, 10, 'rgba(12,9,7,0.42)');
    ctx.fillStyle = 'rgba(238,226,204,0.82)';
    ctx.fillText(text, 720 - 16 - 7, by + 10.5);
    ctx.restore();
  };

  /* ------------------------------ 背景 ------------------------------ */

  Renderer.prototype.drawBackdrop = function (core) {
    var ctx = this.ctx;
    var w = Config.LOGICAL.width;
    var h = this.logicalH || Config.LOGICAL.height;

    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#efe2c6');
    bg.addColorStop(0.45, '#ead9b8');
    bg.addColorStop(1, '#dcc59c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 纸纤维
    ctx.save();
    ctx.strokeStyle = 'rgba(92,66,42,0.10)';
    ctx.lineWidth = 1;
    for (var i = 0; i < this.fibers.length; i++) {
      var f = this.fibers[i];
      ctx.globalAlpha = f.a * 4;
      ctx.beginPath();
      ctx.moveTo(f.x, f.y);
      ctx.lineTo(f.x + f.len, f.y + Math.sin(i) * 3);
      ctx.stroke();
    }
    ctx.restore();

    // 远山
    this.drawRidge(this.mountainTop, 'rgba(98,104,92,0.18)', 0);
    this.drawRidge(this.mountainMid, 'rgba(76,80,70,0.22)', 60);

    // 红日
    ctx.save();
    var sunGrad = ctx.createRadialGradient(566, 232, 6, 566, 232, 78);
    sunGrad.addColorStop(0, 'rgba(166,52,38,0.34)');
    sunGrad.addColorStop(0.75, 'rgba(166,52,38,0.16)');
    sunGrad.addColorStop(1, 'rgba(166,52,38,0)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(566, 232, 78, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(154,50,36,0.42)';
    ctx.beginPath();
    ctx.arc(566, 232, 40, 0, TAU);
    ctx.fill();
    ctx.restore();

    // 云带
    ctx.save();
    for (var c = 0; c < this.clouds.length; c++) {
      var cl = this.clouds[c];
      var cx = ((cl.x + this.time * cl.v) % 900) - 90;
      this.drawCloud(cx, cl.y, cl.w, cl.s);
    }
    ctx.restore();

    // 纸面斑点
    for (var p = 0; p < this.speckles.length; p++) {
      var sp = this.speckles[p];
      ctx.fillStyle = 'rgba(86,62,40,' + sp.a + ')';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r, 0, TAU);
      ctx.fill();
    }

    // 四周压暗
    var vig = ctx.createRadialGradient(w / 2, h / 2, h * 0.32, w / 2, h / 2, h * 0.78);
    vig.addColorStop(0, 'rgba(40,28,18,0)');
    vig.addColorStop(1, 'rgba(40,28,18,0.30)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
    this.drawMaterial(w, h);
  };

  /** 美术方案的材质层：三套风格在这里分道扬镳，游戏逻辑零改动 */
  Renderer.prototype.drawMaterial = function (w, h) {
    var ctx = this.ctx;
    var art = this.art;
    if (!art) return;
    if (art.material === 'cutout') {
      // 剪纸：深色块压边 + 纸片硬边，让圆角纸片浮起来
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      var g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(18,35,43,0.22)');
      g.addColorStop(0.45, 'rgba(18,35,43,0)');
      g.addColorStop(1, 'rgba(18,35,43,0.26)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    } else if (art.material === 'scan') {
      // 霓虹：扫描线 + 顶部火光，低端机可通过 Theme.art().material 关掉
      ctx.save();
      ctx.fillStyle = 'rgba(63,208,255,0.045)';
      for (var y = 120; y < h; y += 4) ctx.fillRect(0, y, w, 1);
      var fg = ctx.createRadialGradient(w / 2, 120, 40, w / 2, 320, 420);
      fg.addColorStop(0, 'rgba(255,90,60,0.20)');
      fg.addColorStop(1, 'rgba(255,90,60,0)');
      ctx.fillStyle = fg;
      ctx.fillRect(0, 0, w, 620);
      ctx.restore();
    } else {
      // 墨卷：极轻的纸纤维与飞白
      ctx.save();
      ctx.strokeStyle = 'rgba(120,92,62,0.05)';
      ctx.lineWidth = 1;
      for (var i = 0; i < this.fibers.length; i += 2) {
        var f = this.fibers[i];
        ctx.beginPath();
        ctx.moveTo(f.x, f.y);
        ctx.lineTo(f.x + f.len, f.y + 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  };

  Renderer.prototype.drawRidge = function (pts, color, offsetY) {
    var ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 420);
    for (var i = 0; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y + offsetY);
    }
    ctx.lineTo(720, 460);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  };

  Renderer.prototype.drawCloud = function (x, y, w, scale) {
    var ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = 0.13;
    ctx.fillStyle = '#6f6a58';
    var puffs = [
      { dx: 0, dy: 0, r: 30 },
      { dx: 34, dy: -10, r: 24 },
      { dx: 64, dy: 4, r: 28 },
      { dx: 98, dy: -2, r: 20 }
    ];
    for (var i = 0; i < puffs.length; i++) {
      ctx.beginPath();
      ctx.arc(x + puffs[i].dx * scale, y + puffs[i].dy * scale, puffs[i].r * scale * (w / 130), 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  };

  Renderer.prototype.drawArenaFloor = function (core) {
    var ctx = this.ctx;
    var b = Config.BOARD;
    var a = Config.ARENA;
    var bw = b.right - b.left;
    var bh = b.bottom - b.top;

    // 木质外框
    ctx.save();
    var wg = ctx.createLinearGradient(b.left, b.top, b.right, b.bottom);
    wg.addColorStop(0, '#7a5236');
    wg.addColorStop(0.45, '#5d3c26');
    wg.addColorStop(1, '#43291a');
    fillRound(ctx, b.left, b.top, bw, bh, 16, wg);
    ctx.strokeStyle = 'rgba(36,22,14,0.85)';
    ctx.lineWidth = 4;
    roundRect(ctx, b.left, b.top, bw, bh, 16);
    ctx.stroke();
    // 木纹
    ctx.save();
    roundRect(ctx, b.left, b.top, bw, bh, 16);
    ctx.clip();
    ctx.strokeStyle = 'rgba(210,164,110,0.13)';
    ctx.lineWidth = 1;
    for (var fi = 0; fi < this.fibers.length; fi += 2) {
      var f = this.fibers[fi];
      if (f.y < b.top || f.y > b.bottom) continue;
      ctx.beginPath();
      ctx.moveTo(f.x, f.y);
      ctx.lineTo(f.x + f.len * 2.4, f.y + 1);
      ctx.stroke();
    }
    ctx.restore();
    // 铜角
    var corners = [[b.left, b.top], [b.right, b.top], [b.left, b.bottom], [b.right, b.bottom]];
    for (var c = 0; c < corners.length; c++) {
      ctx.fillStyle = 'rgba(198,151,63,0.55)';
      ctx.beginPath();
      ctx.arc(corners[c][0], corners[c][1], 7, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // 纸面棋盘
    ctx.save();
    var g = ctx.createLinearGradient(0, a.top, 0, a.bottom);
    g.addColorStop(0, '#f6ebd2');
    g.addColorStop(0.5, '#f0e1c2');
    g.addColorStop(1, '#e6cfa8');
    fillRound(ctx, a.left, a.top, a.right - a.left, a.bottom - a.top, 6, g);

    // 行列格线
    var cw = (a.right - a.left) / b.cols;
    var ch = (a.bottom - a.top) / b.rows;
    ctx.save();
    roundRect(ctx, a.left, a.top, a.right - a.left, a.bottom - a.top, 6);
    ctx.clip();
    for (var r = 0; r < b.rows; r++) {
      if (r % 2 === 1) {
        ctx.fillStyle = 'rgba(150,116,74,0.055)';
        ctx.fillRect(a.left, a.top + r * ch, a.right - a.left, ch);
      }
    }
    // 营地行
    ctx.fillStyle = 'rgba(163,52,42,0.075)';
    ctx.fillRect(a.left, a.top + (b.rows - 1) * ch, a.right - a.left, ch);
    ctx.restore();

    ctx.strokeStyle = 'rgba(92,68,44,0.28)';
    ctx.lineWidth = 1.6;
    for (var i = 1; i < b.cols; i++) {
      ctx.beginPath();
      ctx.moveTo(a.left + i * cw, a.top);
      ctx.lineTo(a.left + i * cw, a.bottom);
      ctx.stroke();
    }
    for (var j = 1; j < b.rows; j++) {
      ctx.beginPath();
      ctx.moveTo(a.left, a.top + j * ch);
      ctx.lineTo(a.right, a.top + j * ch);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(74,54,38,0.55)';
    ctx.lineWidth = 3;
    roundRect(ctx, a.left, a.top, a.right - a.left, a.bottom - a.top, 6);
    ctx.stroke();

    // 列号：甲乙丙丁戊
    var cols = ['甲', '乙', '丙', '丁', '戊'];
    ctx.fillStyle = 'rgba(120,92,62,0.5)';
    ctx.font = 'bold 11px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (var k = 0; k < b.cols; k++) {
      ctx.fillText(cols[k], a.left + cw * (k + 0.5), a.top + 12);
    }
    ctx.restore();

    // 营地：木牌「营」
    var camp = Config.ADOU.camp;
    ctx.save();
    ctx.fillStyle = 'rgba(58,36,22,0.9)';
    fillRound(ctx, camp.x - 74, camp.y + 22, 148, 40, 6, 'rgba(58,36,22,0.9)');
    ctx.strokeStyle = 'rgba(198,151,63,0.55)';
    ctx.lineWidth = 2;
    roundRect(ctx, camp.x - 74, camp.y + 22, 148, 40, 6);
    ctx.stroke();
    ctx.fillStyle = '#f0d9a8';
    ctx.font = 'bold 24px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('营 · 阿斗', camp.x, camp.y + 42);
    ctx.restore();
  };

  /* ------------------------------ 出阵放置 ------------------------------ */

  var PLACE_REASON = {
    empty: '兵符已空',
    level: 'Lv.1 也能出阵，合到 Lv.2 更强',
    max: '友军已满 4 名',
    bounds: '棋盘外不能放',
    camp: '营地格要留给阿斗',
    occupied: '这一格已有友军'
  };

  /**
   * 放置模式：合法格按职责染金/蓝/红，非法格压红斜纹并写明原因；
   * 阿斗周围画出守营挡刀范围，让「前后排差异」一眼可见。
   */
  Renderer.prototype.drawPlacement = function (app) {
    var ctx = this.ctx;
    var core = app.core;
    var mode = app.placeMode;
    var b = Config.BOARD;
    var meta = Config.COMPANION.roleMeta;
    var roleColor = { van: '#a3342a', mid: '#8a6a20', guard: '#3d6484' };
    var campPos = Config.ADOU.camp;

    // 守营挡刀范围（拿到护幼牌后才真正生效）
    var canGuard = !!core.stats.guardEnabled;
    ctx.save();
    ctx.fillStyle = canGuard ? 'rgba(61,100,132,0.06)' : 'rgba(90,74,52,0.04)';
    ctx.beginPath();
    ctx.arc(campPos.x, campPos.y, Config.COMPANION.guard.radius, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = canGuard ? 'rgba(61,100,132,0.45)' : 'rgba(120,98,74,0.28)';
    ctx.lineWidth = 2;
    ctx.setLineDash([9, 9]);
    ctx.beginPath();
    ctx.arc(campPos.x, campPos.y, Config.COMPANION.guard.radius, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = canGuard ? 'rgba(61,100,132,0.75)' : 'rgba(120,98,74,0.7)';
    ctx.font = 'bold 11px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(canGuard ? '守营挡刀范围' : '护幼牌解锁挡刀', campPos.x, campPos.y - Config.COMPANION.guard.radius - 10);
    ctx.restore();

    for (var row = 0; row < b.rows; row++) {
      for (var col = 0; col < b.cols; col++) {
        var r = Layout.boardCellRect(col, row);
        var check = core.placeCheck(mode.slot, col, row);
        var hovered = !!(mode.hover && mode.hover.col === col && mode.hover.row === row);
        ctx.save();
        if (check.ok) {
          var tint = roleColor[check.role] || '#8a6a20';
          ctx.globalAlpha = hovered ? 0.30 : 0.13;
          ctx.fillStyle = tint;
          fillRound(ctx, r.x + 3, r.y + 3, r.w - 6, r.h - 6, 7, tint);
          ctx.globalAlpha = 1;
          ctx.strokeStyle = tint;
          ctx.lineWidth = hovered ? 3.5 : 2;
          if (!hovered) ctx.setLineDash([7, 6]);
          roundRect(ctx, r.x + 3, r.y + 3, r.w - 6, r.h - 6, 7);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = tint;
          ctx.font = 'bold 14px ' + FONT;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(meta[check.role].name, r.x + r.w / 2, r.y + r.h - 16);
          if (hovered) {
            // 落位预览：淡字 + 职责提示
            ctx.globalAlpha = 0.55;
            ctx.fillStyle = Config.COLORS.ink;
            ctx.font = 'bold 46px ' + FONT;
            ctx.fillText(Config.TILE_KINDS[mode.kind].glyph, r.x + r.w / 2, r.y + r.h / 2 - 6);
            ctx.globalAlpha = 1;
            ctx.fillStyle = tint;
            ctx.font = '11px ' + FONT;
            var hint = meta[check.role].hint;
            if (check.role === 'guard' && !canGuard) hint = '守营 · 需护幼牌解锁挡刀';
            ctx.fillText(hint, r.x + r.w / 2, r.y + r.h / 2 + 34);
          }
        } else {
          ctx.globalAlpha = hovered ? 0.26 : 0.12;
          ctx.fillStyle = '#8d2b21';
          fillRound(ctx, r.x + 3, r.y + 3, r.w - 6, r.h - 6, 7, '#8d2b21');
          ctx.globalAlpha = hovered ? 0.95 : 0.5;
          ctx.strokeStyle = 'rgba(163,36,27,0.9)';
          ctx.lineWidth = 2;
          roundRect(ctx, r.x + 3, r.y + 3, r.w - 6, r.h - 6, 7);
          ctx.stroke();
          if (hovered) {
            ctx.fillStyle = 'rgba(120,32,24,0.95)';
            ctx.font = 'bold 16px ' + FONT;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('×', r.x + r.w / 2, r.y + r.h / 2 - 8);
            ctx.font = 'bold 13px ' + FONT;
            ctx.fillText(PLACE_REASON[check.reason] || '不能放', r.x + r.w / 2, r.y + r.h / 2 + 16);
          }
        }
        ctx.restore();
      }
    }

    // 顶部操作提示
    ctx.save();
    var hint = '选一格放下 Lv.' + mode.level + ' ' + Config.TILE_KINDS[mode.kind].name +
      ' · 陷阵前压 / 守营挡刀 · 点兵符或空白处取消';
    ctx.font = 'bold 13px ' + FONT;
    var tw = ctx.measureText(hint).width + 34;
    var hx = 360 - tw / 2;
    fillRound(ctx, hx, 158, tw, 30, 15, 'rgba(36,25,18,0.86)');
    ctx.strokeStyle = 'rgba(230,190,120,0.7)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, hx, 158, tw, 30, 15);
    ctx.stroke();
    ctx.fillStyle = '#f6e7c4';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(hint, 360, 173);
    ctx.restore();
  };

  /* ------------------------------ 友军换位 ------------------------------ */

  Renderer.prototype.drawMoveMode = function (app) {
    var ctx = this.ctx;
    var core = app.core;
    var mode = app.moveMode;
    var b = Config.BOARD;
    var meta = Config.COMPANION.roleMeta;
    var roleColor = { van: '#a3342a', mid: '#8a6a20', guard: '#3d6484' };
    var c = core.findCompanion(mode.cid);
    var mv = Config.COMPANION.move;

    // 选中的友军：金色虚线圈
    if (c) {
      ctx.save();
      ctx.strokeStyle = 'rgba(232,200,120,0.95)';
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(c.x, c.y, 33, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(120,86,32,0.9)';
      ctx.font = 'bold 11px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('换位中', c.x, c.y - 46);
      ctx.restore();
    }

    for (var row = 0; row < b.rows; row++) {
      for (var col = 0; col < b.cols; col++) {
        var r = Layout.boardCellRect(col, row);
        var check = core.moveCheck(mode.cid, col, row);
        var hovered = !!(mode.hover && mode.hover.col === col && mode.hover.row === row);
        if (!check.ok && (check.reason === 'occupied' || check.reason === 'camp')) {
          ctx.save();
          ctx.globalAlpha = 0.1;
          fillRound(ctx, r.x + 3, r.y + 3, r.w - 6, r.h - 6, 7, '#8d2b21');
          ctx.restore();
          continue;
        }
        if (!check.ok && check.reason === 'same') {
          ctx.save();
          ctx.strokeStyle = 'rgba(198,151,63,0.85)';
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 5]);
          roundRect(ctx, r.x + 3, r.y + 3, r.w - 6, r.h - 6, 7);
          ctx.stroke();
          ctx.fillStyle = 'rgba(138,106,32,0.85)';
          ctx.font = 'bold 12px ' + FONT;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('当前格', r.x + r.w / 2, r.y + r.h - 16);
          ctx.restore();
          continue;
        }
        if (!check.ok) continue;
        var tint = roleColor[check.role] || '#8a6a20';
        ctx.save();
        ctx.globalAlpha = hovered ? 0.26 : 0.1;
        fillRound(ctx, r.x + 3, r.y + 3, r.w - 6, r.h - 6, 7, tint);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = tint;
        ctx.lineWidth = hovered ? 3 : 1.8;
        if (!hovered) ctx.setLineDash([7, 6]);
        roundRect(ctx, r.x + 3, r.y + 3, r.w - 6, r.h - 6, 7);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = tint;
        ctx.font = 'bold 12px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(meta[check.role].name, r.x + r.w / 2, r.y + r.h - 14);
        if (hovered) {
          var kind = c ? c.kind : 'qiang';
          ctx.globalAlpha = 0.5;
          ctx.fillStyle = Config.COLORS.ink;
          ctx.font = 'bold 44px ' + FONT;
          ctx.fillText(Config.TILE_KINDS[kind].glyph, r.x + r.w / 2, r.y + r.h / 2 - 4);
          ctx.globalAlpha = 1;
        }
        ctx.restore();
      }
    }

    // 顶部提示：明示代价与冷却
    ctx.save();
    var hint = '换位：点空格移动 · ' + mv.cost + ' 兵符钱 · 冷却 ' + mv.cooldown + 's · 再点友军取消';
    ctx.font = 'bold 13px ' + FONT;
    var tw = ctx.measureText(hint).width + 34;
    fillRound(ctx, 360 - tw / 2, 158, tw, 30, 15, 'rgba(36,25,18,0.86)');
    ctx.strokeStyle = 'rgba(230,190,120,0.7)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, 360 - tw / 2, 158, tw, 30, 15);
    ctx.stroke();
    ctx.fillStyle = '#f6e7c4';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(hint, 360, 173);
    ctx.restore();
  };

  /* ------------------------------ 实体 ------------------------------ */

  Renderer.prototype.drawWarnings = function (core) {
    var ctx = this.ctx;
    for (var i = 0; i < core.enemies.length; i++) {
      var e = core.enemies[i];
      if (e.spawning > 0) {
        var t = 1 - e.spawning / (e.type === 'boss' ? 1.4 : Config.SPAWN_WARN);
        ctx.save();
        ctx.globalAlpha = 0.45 + Math.sin(this.time * 12) * 0.15;
        ctx.strokeStyle = e.type === 'boss' ? 'rgba(150,30,22,0.9)' : 'rgba(120,50,38,0.75)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(e.x, e.y, (e.radius + 18) * (1.2 - t * 0.4), 0, TAU);
        ctx.stroke();
        ctx.setLineDash([6, 8]);
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius + 34, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(120,40,30,0.75)';
        ctx.font = 'bold 18px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(e.def.glyph, e.x, e.y + 1);
        ctx.restore();
      }
      if (e.windup > 0 && (e.type === 'shield' || e.type === 'boss')) {
        var radius = e.type === 'shield' ? e.def.slam.radius : (e.telegraphRadius || e.def.sweep.radius);
        var total = e.type === 'shield' ? e.def.slam.windup : (e.windupTotal || 0.9);
        var p = 1 - e.windup / total;
        ctx.save();
        ctx.globalAlpha = 0.16 + p * 0.18;
        ctx.fillStyle = '#a3241b';
        ctx.beginPath();
        ctx.arc(e.x, e.y, radius * clamp(p, 0.2, 1), 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 0.55;
        ctx.strokeStyle = 'rgba(163,36,27,0.9)';
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 7]);
        ctx.beginPath();
        ctx.arc(e.x, e.y, radius, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
        // 读秒：红圈缩紧前还有多少秒可以走出去
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = 'rgba(120,32,24,0.95)';
        ctx.font = 'bold 16px ' + SANS;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        var tag = e.type === 'shield' ? '盾击' : (e.telegraphName || '');
        if (tag) {
          ctx.fillStyle = 'rgba(246,228,198,0.95)';
          ctx.font = 'bold 17px ' + FONT;
          ctx.fillText(tag, e.x, e.y - radius - 34);
          ctx.fillStyle = 'rgba(120,32,24,0.95)';
          ctx.font = 'bold 16px ' + SANS;
        }
        ctx.fillText(Math.max(0, e.windup).toFixed(1) + 's', e.x, e.y - radius - 14);
        ctx.restore();
      }
      if (e.type === 'archer' && e.aim > 0) {
        var target = e.preferAdou ? core.adou : core.player;
        ctx.save();
        ctx.globalAlpha = 0.35;
        ctx.strokeStyle = '#8a4a2a';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 9]);
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(target.x, target.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
      // 轻骑冲锋道：方向锁定 + 红条填充 + 读秒，提示向侧面闪
      if (e.type === 'charge' && e.chargeState === 'windup') {
        var cfg = e.def.charge;
        var prog = 1 - clamp(e.chargeWindup / cfg.windup, 0, 1);
        this.drawLane(e.x, e.y, e.chargeDirX, e.chargeDirY,
          cfg.speed * cfg.duration, cfg.laneWidth, prog,
          { remain: e.chargeWindup, label: '轻骑冲锋' });
      }
      // 首领冲锋前同样给出直线预警 + 读秒
      if (e.type === 'boss' && e.windup > 0 && e.patternType === 'charge') {
        var bprog = 1 - clamp(e.windup / (e.windupTotal || 0.62), 0, 1);
        this.drawLane(e.x, e.y, e.chargeDirX, e.chargeDirY,
          e.def.charge.speed * e.def.charge.duration, e.def.charge.radius * 2, bprog,
          { remain: e.windup, label: '都督冲锋' });
      }
      // 猎幼兵标记：让玩家知道谁在追阿斗
      if (e.type !== 'archer' && e.type !== 'boss' && core.targetIsAdou(e) &&
          Math.hypot(e.x - core.adou.x, e.y - core.adou.y) < 320) {
        ctx.save();
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = 'rgba(163,52,42,0.85)';
        ctx.beginPath();
        ctx.moveTo(e.x, e.y - e.radius - 10);
        ctx.lineTo(e.x - 5, e.y - e.radius - 19);
        ctx.lineTo(e.x + 5, e.y - e.radius - 19);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(163,52,42,0.9)';
        ctx.font = 'bold 10px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('幼', e.x, e.y - e.radius - 26);
        ctx.restore();
      }
    }
  };

  /** 冲锋直线预警：底条 + 进度填充 + 箭头 + 读秒 + 侧闪提示 */
  Renderer.prototype.drawLane = function (x, y, dx, dy, length, width, progress, opt) {
    var ctx = this.ctx;
    var ang = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.globalAlpha = 0.20 + progress * 0.28;
    ctx.fillStyle = '#a3241b';
    ctx.fillRect(0, -width / 2, length, width);
    ctx.globalAlpha = 0.4 + progress * 0.4;
    ctx.fillStyle = 'rgba(200,52,38,0.55)';
    ctx.fillRect(0, -width / 2, length * progress, width);
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = 'rgba(163,36,27,0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 8]);
    ctx.strokeRect(0, -width / 2, length, width);
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(163,36,27,0.9)';
    ctx.beginPath();
    ctx.moveTo(length + 12, 0);
    ctx.lineTo(length - 4, -width / 2 - 8);
    ctx.lineTo(length - 4, width / 2 + 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 读秒与侧闪提示保持正立，放到冲锋道侧面，避免被冲锋的棋子挡住
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var label = (opt && opt.label) || '冲锋';
    var nx = -dy;
    var ny = dx;
    var lx = x + nx * (width / 2 + 42) + dx * 26;
    var ly = y + ny * (width / 2 + 42) + dy * 26;
    fillRound(ctx, lx - 38, ly - 21, 76, 42, 8, 'rgba(36,25,18,0.82)');
    ctx.strokeStyle = 'rgba(226,168,120,0.55)';
    ctx.lineWidth = 1.2;
    roundRect(ctx, lx - 38, ly - 21, 76, 42, 8);
    ctx.stroke();
    ctx.fillStyle = 'rgba(240,214,168,0.92)';
    ctx.font = 'bold 11px ' + FONT;
    ctx.fillText(label, lx, ly - 9);
    if (opt && opt.remain != null) {
      var sec = Math.max(0, opt.remain);
      var pulse = 1 + Math.sin(this.time * 16) * 0.06;
      ctx.save();
      ctx.translate(lx, ly + 8);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = sec < 0.3 ? 'rgba(238,86,58,0.98)' : 'rgba(248,232,204,0.96)';
      ctx.font = 'bold 20px ' + SANS;
      ctx.fillText(sec.toFixed(1) + 's', 0, 0);
      ctx.restore();
    }
    // 两侧的「侧闪」箭头：告诉玩家往哪边躲
    for (var side = -1; side <= 1; side += 2) {
      var mx = x + dx * length * 0.35 + nx * side * (width / 2 + 26);
      var my = y + dy * length * 0.35 + ny * side * (width / 2 + 26);
      ctx.fillStyle = 'rgba(74,54,38,0.6)';
      ctx.font = 'bold 11px ' + FONT;
      ctx.fillText('侧闪', mx, my);
      ctx.beginPath();
      ctx.moveTo(mx + nx * side * 18, my + ny * side * 18);
      ctx.lineTo(mx + nx * side * 8 - dx * 5, my + ny * side * 8 - dy * 5);
      ctx.lineTo(mx + nx * side * 8 + dx * 5, my + ny * side * 8 + dy * 5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  };

  /** 督战旗：旗杆 + 飘动旗面 + 金色「全军加速」光环；破旗后立刻消失 */
  Renderer.prototype.drawBanners = function (core) {
    if (!core.banners || !core.banners.length) return;
    var ctx = this.ctx;
    var t = this.time;
    for (var i = 0; i < core.banners.length; i++) {
      var b = core.banners[i];
      if (b.dead) continue;
      var pulse = 0.5 + Math.sin(t * 3.2) * 0.5;
      // 督战圈：圈内敌军伤害更高，所以圈必须画出来
      var aura = Config.BANNER.aura;
      ctx.save();
      ctx.globalAlpha = 0.07 + pulse * 0.06;
      ctx.fillStyle = '#c8a13a';
      ctx.beginPath();
      ctx.arc(b.x, b.y, aura, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 0.35 + pulse * 0.25;
      ctx.strokeStyle = 'rgba(200,161,58,0.75)';
      ctx.lineWidth = 2;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.arc(b.x, b.y, aura, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // 齐射读招：抬旗 1.0s 内画红色扇面，角度已锁定（看到就侧移）
      if (b.aim > 0) {
        var aimT = 1 - clamp(b.aim / Config.BANNER.volleyAim, 0, 1);
        ctx.save();
        ctx.translate(b.x, b.y - 14);
        ctx.rotate(b.aimAngle);
        var half = Config.BANNER.volleySpread / 2 + 0.06;
        ctx.globalAlpha = 0.1 + aimT * 0.22;
        ctx.fillStyle = '#b6402f';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 620, -half, half);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 0.5 + aimT * 0.4;
        ctx.strokeStyle = 'rgba(182,64,47,0.85)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 620, -half, half);
        ctx.stroke();
        ctx.restore();
      }

      // 旗杆
      ctx.save();
      ctx.strokeStyle = '#4a3327';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(b.x, b.y + 34);
      ctx.lineTo(b.x, b.y - 34);
      ctx.stroke();
      // 旗面（飘动：用三段折线模拟）
      var wave = Math.sin(t * 4 + (b.sway || 0)) * 5;
      ctx.fillStyle = b.hitFlash > 0 ? '#f2d6a0' : '#8d2a20';
      ctx.beginPath();
      ctx.moveTo(b.x + 3, b.y - 32);
      ctx.lineTo(b.x + 40 + wave, b.y - 22);
      ctx.lineTo(b.x + 34 - wave * 0.6, b.y - 4);
      ctx.lineTo(b.x + 3, b.y - 6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(240,214,160,0.85)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      // 旗上「督」字
      ctx.fillStyle = '#f4d98a';
      ctx.font = 'bold 20px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('督', b.x + 20, b.y - 18);
      ctx.restore();

      // 旗的血条 + 名号
      var w = 64;
      var bx = b.x - w / 2;
      var by = b.y + 40;
      ctx.save();
      fillRound(ctx, bx, by, w, 8, 4, 'rgba(58,38,32,0.85)');
      fillRound(ctx, bx, by, Math.max(0, w * (b.hp / b.maxHp)), 8, 4, '#c8a13a');
      ctx.fillStyle = 'rgba(66,46,14,0.9)';
      fillRound(ctx, b.x - 25, by + 10, 50, 17, 5, 'rgba(66,46,14,0.9)');
      ctx.fillStyle = '#f4d98a';
      ctx.font = 'bold 11px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('督战旗', b.x, by + 19);
      ctx.restore();
    }
  };

  Renderer.prototype.drawDrops = function (core) {
    var ctx = this.ctx;
    for (var i = 0; i < core.drops.length; i++) {
      var d = core.drops[i];
      var bob = Math.sin(d.bob || this.time * 3) * 4;
      ctx.save();
      ctx.translate(d.x, d.y + bob);
      ctx.scale(1.15, 1.15);
      ctx.fillStyle = 'rgba(40,30,20,0.14)';
      ctx.beginPath();
      ctx.arc(0, 16, 12, 0, TAU);
      ctx.fill();
      if (d.type === 'heal') {
        ctx.fillStyle = '#f6ecd2';
        ctx.strokeStyle = '#a5763c';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 13, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#b98a48';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-7, -2);
        ctx.quadraticCurveTo(0, -8, 7, -2);
        ctx.moveTo(-7, 5);
        ctx.quadraticCurveTo(0, 11, 7, 5);
        ctx.stroke();
      } else if (d.type === 'coin') {
        ctx.fillStyle = '#d8ad52';
        ctx.strokeStyle = '#89621f';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f4e6b8';
        ctx.fillRect(-4, -4, 8, 8);
        ctx.strokeStyle = '#89621f';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-4, -4, 8, 8);
      } else {
        ctx.fillStyle = '#d8ad52';
        ctx.beginPath();
        ctx.moveTo(0, 10);
        ctx.bezierCurveTo(-18, -4, -10, -16, 0, -6);
        ctx.bezierCurveTo(10, -16, 18, -4, 0, 10);
        ctx.fill();
        ctx.strokeStyle = '#8c5f1c';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    }
  };

  Renderer.prototype.drawEnemies = function (core) {
    var ctx = this.ctx;
    var sorted = core.enemies.slice().sort(function (a, b) { return a.y - b.y; });
    for (var i = 0; i < sorted.length; i++) {
      var e = sorted[i];
      if (e.spawning > 0) continue;
      var def = e.def;
      var size = e.type === 'boss' ? 92 : e.type === 'shield' ? 56 : 44;

      // 影子
      ctx.save();
      ctx.fillStyle = 'rgba(40,30,20,0.16)';
      ctx.beginPath();
      ctx.ellipse(e.x, e.y + size * 0.46, size * 0.48, size * 0.18, 0, 0, TAU);
      ctx.fill();
      ctx.restore();

      // 首领威压光环
      if (e.type === 'boss') {
        ctx.save();
        ctx.globalAlpha = 0.35;
        ctx.strokeStyle = '#8c2a21';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(e.x, e.y, size * 0.72 + Math.sin(this.time * 3) * 4, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }

      if (e.type === 'horn') {
        // 号角光环：范围内敌军被催快，先点掉号角最省事
        var ar = (Config.ENEMIES.horn.aura || {}).radius || 160;
        var pulse = 0.5 + 0.5 * Math.sin(this.time * 3);
        ctx.save();
        ctx.strokeStyle = 'rgba(198,151,63,' + (0.18 + pulse * 0.16) + ')';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 8]);
        ctx.beginPath();
        ctx.arc(e.x, e.y, ar, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
      this.drawUnitTile(e.x, e.y, size, def.glyph, {
        fill: e.type === 'boss' ? '#e6c9a4' : e.stun > 0 ? '#f6e6c0' : '#f1ddc4',
        border: e.stun > 0 ? '#c8a13a'
          : (e.elite && Config.ELITES && Config.ELITES[e.elite] ? Config.ELITES[e.elite].color : def.color),
        glyphColor: e.type === 'boss' ? '#4a130f' : '#6d3521',
        thick: e.type === 'boss' ? 5 : 3,
        hp: e.hp,
        maxHp: e.maxHp,
        flash: e.flash,
        level: e.type === 'boss' ? e.phase : null,
        levelColor: '#5a1f1b',
        lean: e.stun > 0 ? Math.sin(this.time * 7) * 0.09 : 0,
        key: 'e' + e.id,
        unit: this.unitOfEnemy(e.type)
      });

      // 眩晕：头顶转「眩」+ 金色碎星，和「被打停」这件事一一对应
      if (e.stun > 0) {
        var ratio = (e.stunMax || 1) > 0 ? clamp(e.stun / e.stunMax, 0, 1) : 1;
        var markY = e.y - size * 0.62 - 30;
        ctx.save();
        ctx.translate(e.x, markY - 12);
        ctx.rotate(-this.time * 3.2);
        ctx.globalAlpha = 0.5 + ratio * 0.5;
        ctx.fillStyle = '#8a6a1c';
        ctx.beginPath();
        for (var k = 0; k < 3; k++) {
          var ang2 = (k / 3) * TAU;
          ctx.arc(Math.cos(ang2) * 13, Math.sin(ang2) * 13, 3, 0, TAU);
        }
        ctx.fill();
        ctx.restore();
        ctx.save();
        ctx.fillStyle = 'rgba(66,46,14,0.92)';
        fillRound(ctx, e.x - 15, markY, 30, 20, 6, 'rgba(66,46,14,0.92)');
        ctx.fillStyle = '#f4d98a';
        ctx.font = 'bold 13px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('眩', e.x, markY + 10);
        ctx.restore();
      }

      // 猎幼兵标记
      if (e.preferAdou && e.type !== 'boss') {
        ctx.save();
        ctx.fillStyle = '#a3342a';
        ctx.beginPath();
        ctx.arc(e.x - size * 0.42, e.y - size * 0.5, 9, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#f8ecd4';
        ctx.font = 'bold 11px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('幼', e.x - size * 0.42, e.y - size * 0.5 + 1);
        ctx.restore();
      }

      if (e.type !== 'boss') this.drawEnemyHpBar(e);
    }
  };

  Renderer.prototype.drawEnemyHpBar = function (e) {
    if (e.hp >= e.maxHp) return;
    var ctx = this.ctx;
    var w = e.radius * 2;
    var x = e.x - w / 2;
    var y = e.y - e.radius - 13;
    ctx.save();
    ctx.fillStyle = 'rgba(48,32,24,0.35)';
    ctx.fillRect(x, y, w, 4);
    ctx.fillStyle = e.type === 'shield' ? '#8c6b2c' : '#a3342a';
    ctx.fillRect(x, y, w * clamp(e.hp / e.maxHp, 0, 1), 4);
    ctx.restore();
  };

  /* ------------------------------ 赵云 / 阿斗 ------------------------------ */

  Renderer.prototype.drawAdou = function (core) {
    var ctx = this.ctx;
    var a = core.adou;
    var danger = core.adouDanger && a.hearts <= 2;
    var pulse = 0.5 + Math.sin(this.time * 8) * 0.5;

    // 危险红环
    if (danger) {
      ctx.save();
      ctx.globalAlpha = 0.35 + pulse * 0.4;
      ctx.strokeStyle = '#c8322a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(a.x, a.y, 40 + pulse * 8, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    if (a.invuln > 0) ctx.globalAlpha = 0.55 + Math.sin(this.time * 22) * 0.25;
    this.drawUnitTile(a.x, a.y, 44, '斗', {
      fill: '#f8ecd0',
      border: danger ? '#c8322a' : '#a3342a',
      glyphColor: '#7d2119',
      thick: danger ? 4 : 3,
      seal: '幼',
      key: 'adou',
      unit: 'dou'
    });
    ctx.restore();

    // 头顶命数
    var total = a.max;
    var startX = a.x - (total * 13) / 2 + 6;
    for (var i = 0; i < total; i++) {
      ctx.save();
      ctx.fillStyle = i < a.hearts ? (danger ? 'rgba(208,52,40,' + (0.75 + pulse * 0.25) + ')' : '#c99a3c') : 'rgba(120,96,70,0.25)';
      this.drawHeart(startX + i * 13, a.y - 32, 5, ctx.fillStyle);
      ctx.restore();
    }

    // 回防号令：阿斗刚掉命的两秒里，营地周围亮一圈金环——「现在赶回去还来得及」
    if (core.reinforceT > 0) {
      var rf = Config.ADOU.reinforce || { time: 1.6 };
      var k = clamp(core.reinforceT / rf.time, 0, 1);
      ctx.save();
      ctx.globalAlpha = 0.35 + k * 0.45;
      ctx.strokeStyle = '#e8c878';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(a.x, a.y, Config.ADOU.safeRadius + (1 - k) * 46, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = 'rgba(232,200,120,0.95)';
      ctx.font = 'bold 12px ' + FONT;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('回防', a.x + 70, a.y - 26);
      ctx.restore();
    }

    if (danger) {
      ctx.save();
      ctx.fillStyle = 'rgba(163,42,34,0.95)';
      ctx.font = 'bold 13px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('阿斗危！', a.x, a.y + 60);
      ctx.restore();
    }
  };

  Renderer.prototype.drawPlayer = function (core) {
    var ctx = this.ctx;
    var p = core.player;
    var size = 54;
    var M = Config.MOTION;
    var m = p.motion || 'idle';
    var t = this.time;

    // 每个动作状态只改「姿势 + 位置」，不做补间：切过去就是新姿势
    var bob = 0;      // 上下起伏
    var tilt = 0;     // 身体倾斜
    var sx = 1, sy = 1;
    var lunge = 0;    // 沿朝向的前压
    var spearLen = 52;
    if (m === 'walk') {
      var wp = p.walkPhase || 0;
      bob = Math.sin(wp) * 1.8;
      tilt = Math.sin(wp) * 0.035;
    } else if (m === 'run') {
      bob = Math.sin((p.walkPhase || 0) * 1.55) * 3.4;
      tilt = 0.075;
      sx = 1.04;
    } else if (m === 'sprint') {
      tilt = 0.12;
      sx = 1.15; sy = 0.93;
      spearLen = 60;
    } else if (m === 'turn') {
      // 转身两步：前半收步（压低），后半出步（弹回并轻微过冲）
      var tp = clamp((p.motionT || 0) / M.turnTime, 0, 1);
      tilt = tp < 0.5 ? -0.13 : 0.09 * (1 - (tp - 0.5) * 2);
      sx = tp < 0.5 ? 1.07 : 0.97;
      sy = tp < 0.5 ? 0.92 : 1.04;
    } else if (m === 'attack') {
      var heavyStrike = (p.heavyStrikeT || 0) > 0;
      lunge = heavyStrike ? 13 : 7;
      spearLen = heavyStrike ? 92 : 74;
      sx = heavyStrike ? 1.1 : 1.05;
      sy = heavyStrike ? 0.96 : 0.99;
    } else if (m === 'heavy') {
      // 抬枪蓄力：枪身收回、身体后坐，读招弧由 drawHeavyTelegraph 画
      var hp2 = clamp((p.motionT || 0) / M.heavyPose, 0, 1);
      lunge = -5;
      spearLen = 40;
      sx = 0.96; sy = 1.04;
      void hp2;
    } else {
      bob = Math.sin(t * 2) * 0.6;
    }

    var px = p.x + Math.cos(p.face) * lunge;
    var py = p.y + Math.sin(p.face) * lunge + bob;

    // 影子
    ctx.save();
    ctx.fillStyle = 'rgba(40,30,20,0.18)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + size * 0.48, size * 0.46, size * 0.17, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    // 重击读招：金色弧从外侧向内侧收，收满即落
    if (m === 'heavy') this.drawHeavyTelegraph(p);

    // 长枪
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(p.face);
    ctx.strokeStyle = 'rgba(72,46,28,0.9)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(spearLen, 0);
    ctx.stroke();
    ctx.fillStyle = '#e4dccb';
    ctx.beginPath();
    ctx.moveTo(spearLen + 14, 0);
    ctx.lineTo(spearLen - 2, -7);
    ctx.lineTo(spearLen - 2, 7);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(163,52,42,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(spearLen - 4, -6);
    ctx.lineTo(spearLen - 8, -12);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    if (p.invuln > 0) ctx.globalAlpha = 0.8 + Math.sin(this.time * 24) * 0.2;
    this.drawUnitTile(px, py, size, '云', {
      fill: m === 'heavy' ? '#f6e2b6' : '#f7e6be',
      border: m === 'heavy' ? '#b8752a' : '#8a6a20',
      glyphColor: '#5a3a12',
      thick: m === 'heavy' ? 5 : 4,
      seal: '赵',
      lean: tilt,
      scaleX: sx,
      scaleY: sy,
      key: 'player',
      unit: 'yun'
    });
    ctx.restore();

    // 护盾泡
    if (p.shieldHp > 0) {
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.strokeStyle = '#7fb2c8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, size * 0.72, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = '#9cc8da';
      ctx.beginPath();
      ctx.arc(p.x, p.y, size * 0.72, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  };

  /** 重击读招：金色扇面 + 从外圈向枪尖收束的弧，收满即落（自己的招也要读得出来） */
  Renderer.prototype.drawHeavyTelegraph = function (p) {
    var ctx = this.ctx;
    var cfg = Config.PLAYER.attack.heavy;
    var t = clamp((p.motionT || 0) / cfg.windup, 0, 1);
    var range = Config.PLAYER.attack.range * cfg.rangeMul;
    var arc = Config.PLAYER.attack.arc + cfg.arcBonus;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.face);
    ctx.globalAlpha = 0.12 + t * 0.22;
    ctx.fillStyle = '#e0b558';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, range, -arc / 2, arc / 2);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 0.5 + t * 0.45;
    ctx.strokeStyle = '#f0d18a';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, range * (1.12 - t * 0.12), -arc / 2, arc / 2);
    ctx.stroke();
    ctx.restore();
  };

  Renderer.prototype.drawProjectiles = function (core) {
    var ctx = this.ctx;
    for (var i = 0; i < core.projectiles.length; i++) {
      var pr = core.projectiles[i];
      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.rotate(pr.angle);
      ctx.scale(1.15, 1.15);
      ctx.strokeStyle = 'rgba(90,60,36,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.lineTo(6, 0);
      ctx.stroke();
      ctx.fillStyle = '#5a3c24';
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(3, -4);
      ctx.lineTo(3, 4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(180,60,40,0.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-16, 0);
      ctx.lineTo(-22, -4);
      ctx.moveTo(-16, 0);
      ctx.lineTo(-22, 4);
      ctx.stroke();
      ctx.restore();
    }
  };

  /* ------------------------------ HUD ------------------------------ */

  /* ------------------------------ 顶部军情栏 ------------------------------ */

  Renderer.prototype.drawHud = function (app) {
    var ctx = this.ctx;
    var core = app.core;
    var p = core.player;

    // 木质横梁
    var g = ctx.createLinearGradient(0, 0, 0, 146);
    g.addColorStop(0, '#4b3022');
    g.addColorStop(0.5, '#38231a');
    g.addColorStop(1, '#291710');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 720, 146);
    ctx.save();
    ctx.strokeStyle = 'rgba(184,136,84,0.16)';
    ctx.lineWidth = 1;
    for (var i = 0; i < this.fibers.length; i += 4) {
      var f = this.fibers[i];
      if (f.y > 142) continue;
      ctx.beginPath();
      ctx.moveTo(f.x, f.y);
      ctx.lineTo(f.x + f.len * 2.2, f.y);
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = 'rgba(198,151,63,0.5)';
    ctx.fillRect(0, 144, 720, 2);

    // 暂停
    var pause = Layout.L.pause;
    ctx.save();
    ctx.fillStyle = 'rgba(18,12,9,0.55)';
    ctx.beginPath();
    ctx.arc(pause.x, pause.y, pause.r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(240,224,192,0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(248,240,222,0.92)';
    ctx.fillRect(pause.x - 6, pause.y - 8, 4, 16);
    ctx.fillRect(pause.x + 2, pause.y - 8, 4, 16);
    ctx.restore();

    // 兵符钱（铜钱）
    var orbX = 62, orbY = 54;
    ctx.save();
    var coinGrad = ctx.createRadialGradient(orbX - 6, orbY - 8, 3, orbX, orbY, 26);
    coinGrad.addColorStop(0, '#fdf6e2');
    coinGrad.addColorStop(1, '#cbb27a');
    ctx.fillStyle = coinGrad;
    ctx.beginPath();
    ctx.arc(orbX, orbY, 24, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#8a6a2c';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#6d4d1f';
    ctx.font = 'bold 18px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('兵', orbX, orbY + 1);
    ctx.fillStyle = '#f6e7c0';
    ctx.font = 'bold 24px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillText(String(core.coins), orbX + 32, orbY + 1);
    ctx.restore();

    // 地点印章
    ctx.save();
    ctx.translate(226, 20);
    ctx.rotate(-0.03);
    ctx.fillStyle = 'rgba(141,43,33,0.92)';
    fillRound(ctx, 0, 0, 42, 92, 5, 'rgba(141,43,33,0.92)');
    ctx.strokeStyle = 'rgba(248,236,208,0.55)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, 4, 4, 34, 84, 4);
    ctx.stroke();
    ctx.fillStyle = '#f7ecd2';
    ctx.font = 'bold 20px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('长', 21, 22);
    ctx.fillText('坂', 21, 46);
    ctx.fillText('坡', 21, 70);
    ctx.restore();

    // 第 N 波
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(246,232,200,0.96)';
    ctx.font = 'bold 38px ' + FONT;
    ctx.fillText('第 ' + core.wave + ' 波', 400, 48);
    ctx.fillStyle = 'rgba(226,198,148,0.9)';
    ctx.font = 'bold 16px ' + FONT;
    ctx.fillText(core.waveName || '', 400, 84);
    var route = core.buildRoute();
    var picks = route.counts.attack + route.counts.defense + route.counts.escort;
    var evolved = core.evolutions && (core.evolutions.attack || core.evolutions.defense || core.evolutions.escort);
    var evoName = '';
    if (evolved) {
      var evoCat = core.evolutions.attack ? 'attack' : core.evolutions.defense ? 'defense' : 'escort';
      evoName = ' · 质变 ' + ((Config.EVOLUTIONS[evoCat] || {}).name || '');
    }
    ctx.fillStyle = evolved ? 'rgba(232,196,116,0.98)' : 'rgba(206,178,132,0.92)';
    ctx.font = (evolved ? 'bold ' : '') + '12px ' + FONT;
    ctx.fillText(picks ? ('路线 ' + route.name + ' · ' + route.counts.attack + '/' + route.counts.defense + '/' + route.counts.escort + evoName) : '路线 未定 · 破阵 / 铁壁 / 护幼', 400, 110);
    ctx.restore();

    // 赵云血条
    ctx.save();
    var barX = 64, barY = 86, barW = 168, barH = 12;
    fillRound(ctx, barX, barY, barW, barH, 5, 'rgba(14,9,6,0.55)');
    var hpRatio = clamp(p.hp / core.stats.maxHp, 0, 1);
    fillRound(ctx, barX, barY, Math.max(2, barW * hpRatio), barH, 5, hpRatio < 0.35 ? '#d2603c' : '#b6402f');
    if (p.shieldHp > 0) {
      var sh = clamp(p.shieldHp / (Config.PLAYER.shield.amount + core.stats.shieldAmount), 0, 1);
      fillRound(ctx, barX, barY + barH + 2, barW * sh, 3, 2, 'rgba(140,190,214,0.95)');
    }
    ctx.fillStyle = 'rgba(248,238,212,0.88)';
    ctx.font = 'bold 11px ' + SANS;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('赵云 ' + Math.ceil(p.hp) + '/' + core.stats.maxHp, barX + 4, barY + barH / 2 + 0.5);
    ctx.restore();

    // 阿斗命数
    ctx.save();
    var danger = core.adouDanger && core.adou.hearts <= 2;
    var pulse = danger ? 0.6 + Math.sin(this.time * 9) * 0.4 : 1;
    ctx.fillStyle = danger ? 'rgba(214,90,62,' + (0.7 + pulse * 0.3) + ')' : 'rgba(232,210,168,0.85)';
    ctx.font = 'bold 13px ' + FONT;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('阿斗', 64, 122);
    for (var h = 0; h < core.adou.max; h++) {
      var filled = h < core.adou.hearts;
      var hcolor = filled ? (danger ? 'rgba(208,58,42,' + (0.6 + pulse * 0.4) + ')' : '#c99a3c') : 'rgba(240,224,190,0.2)';
      this.drawHeart(112 + h * 20, 122, 7.5, hcolor);
    }
    if (danger) {
      ctx.fillStyle = 'rgba(240,112,82,0.98)';
      ctx.font = 'bold 12px ' + FONT;
      ctx.fillText('危', 112 + core.adou.max * 20 + 4, 122);
    }
    ctx.restore();

    // 军功
    ctx.save();
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(232,208,164,0.9)';
    ctx.font = 'bold 14px ' + FONT;
    ctx.fillText('军功 ' + core.score, 610, 54);
    ctx.fillStyle = 'rgba(206,178,132,0.86)';
    ctx.font = '11px ' + FONT;
    ctx.fillText('友军 ' + core.companions.length + '/4', 610, 78);
    ctx.restore();

    // 首领血条
    var boss = null;
    for (var b = 0; b < core.enemies.length; b++) {
      if (core.enemies[b].type === 'boss' && core.enemies[b].spawning <= 0) { boss = core.enemies[b]; break; }
    }
    if (boss) {
      ctx.save();
      var bw = 400, bx = 360 - bw / 2, by = 136;
      var phaseInfo = (Config.ENEMIES.boss.phases || [])[boss.phase - 1] || { name: '' };
      ctx.fillStyle = 'rgba(240,214,168,0.92)';
      ctx.font = '10px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('都督 · 第 ' + boss.phase + ' 阶段 ' + (phaseInfo.name || ''), 360, 126);
      fillRound(ctx, bx, by, bw, 7, 3.5, 'rgba(20,12,8,0.5)');
      fillRound(ctx, bx, by, bw * clamp(boss.hp / boss.maxHp, 0, 1), 7, 3.5, '#a3342a');
      // 阶段刻度：60% / 30% 两处，血条一过线就知道读招表要变
      ctx.strokeStyle = 'rgba(246,236,214,0.75)';
      ctx.lineWidth = 1.5;
      [0.6, 0.3].forEach(function (q) {
        ctx.beginPath();
        ctx.moveTo(bx + bw * q, by - 2);
        ctx.lineTo(bx + bw * q, by + 9);
        ctx.stroke();
      });
      // 当前阶段高亮那一段
      var lo = boss.phase === 3 ? 0 : boss.phase === 2 ? 0.3 : 0.6;
      var hi = boss.phase === 3 ? 0.3 : boss.phase === 2 ? 0.6 : 1;
      ctx.strokeStyle = 'rgba(240,196,110,0.9)';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx + bw * lo, by - 3, bw * (hi - lo), 13);
      ctx.restore();
    }

    if (core.state !== 'win' && core.state !== 'lose') {
      this.drawSkills(app);
      this.drawJoystick(app);
    }
  };

  /* ------------------------------ 底部兵营托盘 ------------------------------ */

  Renderer.prototype.drawSkills = function (app) {
    var ctx = this.ctx;
    var core = app.core;
    var p = core.player;

    // 木托盘底：从棋盘下沿一直铺到视口底部（长屏会把这段拉长，成为营前甲板）
    var panelTop = Config.BOARD.bottom;
    var panelBottom = this.logicalH || Config.LOGICAL.height;
    var g = ctx.createLinearGradient(0, panelTop, 0, panelBottom);
    g.addColorStop(0, '#31201a');
    g.addColorStop(0.35, '#3c2820');
    g.addColorStop(1, '#24150f');
    ctx.fillStyle = g;
    ctx.fillRect(0, panelTop, 720, panelBottom - panelTop);
    ctx.fillStyle = 'rgba(198,151,63,0.45)';
    ctx.fillRect(0, panelTop, 720, 2);

    // 兵符槽
    for (var i = 0; i < Layout.L.tray.count; i++) {
      var r = Layout.traySlotRect(i);
      var t = core.tray[i];
      var selected = app.traySel === i;
      var tier = t ? Config.RARITY.tiers[clamp(t.rarity || 0, 0, Config.RARITY.tiers.length - 1)] : null;
      ctx.save();
      fillRound(ctx, r.x, r.y, r.w, r.h, 8, t ? tier.color : 'rgba(70,50,38,0.75)');
      var border = selected ? '#e8c878' : t ? tier.border : 'rgba(150,112,70,0.8)';
      ctx.strokeStyle = border;
      ctx.lineWidth = selected ? 4 : t ? 3 : 2.5;
      roundRect(ctx, r.x, r.y, r.w, r.h, 8);
      ctx.stroke();
      if (selected) {
        ctx.globalAlpha = 0.35 + Math.sin(this.time * 6) * 0.15;
        ctx.strokeStyle = '#f0d18a';
        ctx.lineWidth = 7;
        roundRect(ctx, r.x - 3, r.y - 3, r.w + 6, r.h + 6, 10);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      if (t) {
        var def = Config.TILE_KINDS[t.kind];
        ctx.fillStyle = 'rgba(255,252,242,0.55)';
        roundRect(ctx, r.x + 8, r.y + 8, r.w - 16, r.h - 16, 5);
        ctx.fill();
        ctx.strokeStyle = 'rgba(58,40,28,0.5)';
        ctx.lineWidth = 1;
        ctx.stroke();
        var gfx = this.vfx ? this.vfx.sample('t' + i, t.kind) : null;
        ctx.save();
        ctx.translate(r.x + r.w / 2, r.y + r.h / 2 + 2);
        if (gfx) {
          ctx.translate(gfx.dx, gfx.dy);
          ctx.scale(gfx.scale * gfx.scaleX, gfx.scale * gfx.scaleY);
          ctx.scale(gfx.glyphScaleX, gfx.glyphScaleY);
        }
        ctx.fillStyle = (gfx && gfx.color) || def.color;
        ctx.font = 'bold 46px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (gfx && gfx.stroke > 0) {
          ctx.strokeStyle = (gfx && gfx.color) || def.color;
          ctx.lineWidth = gfx.stroke;
          ctx.lineJoin = 'round';
          ctx.strokeText(def.glyph, 0, 0);
        }
        ctx.fillText(def.glyph, 0, 0);
        ctx.restore();
        // 稀有度：左侧色条 + 顶部品阶名，颜色与文字互为冗余
        ctx.fillStyle = tier.border;
        fillRound(ctx, r.x + 4, r.y + 10, 5, r.h - 36, 2.5, tier.border);
        ctx.fillStyle = tier.text;
        ctx.font = 'bold 11px ' + FONT;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(tier.name, r.x + 13, r.y + 16);
        // 等级角标
        ctx.fillStyle = t.level >= 3 ? '#a3342a' : t.level >= 2 ? '#8a6a20' : 'rgba(60,42,30,0.55)';
        ctx.font = 'bold 13px ' + SANS;
        ctx.textAlign = 'right';
        ctx.fillText('Lv' + t.level, r.x + r.w - 7, r.y + 16);
        if (t.level >= Config.MERGE.deployMinLevel) {
          ctx.fillStyle = 'rgba(141,43,33,0.9)';
          fillRound(ctx, r.x + 5, r.y + r.h - 22, 38, 17, 4, 'rgba(141,43,33,0.9)');
          ctx.fillStyle = '#f8ecd4';
          ctx.font = 'bold 11px ' + FONT;
          ctx.textAlign = 'center';
          ctx.fillText('出阵', r.x + 24, r.y + r.h - 13);
        }
      } else {
        ctx.fillStyle = 'rgba(210,180,140,0.25)';
        ctx.font = 'bold 34px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('空', r.x + r.w / 2, r.y + r.h / 2);
      }
      ctx.restore();
    }

    // 征兵
    var rec = Layout.L.recruit;
    var canRecruit = core.coins >= Config.MERGE.recruitCost;
    ctx.save();
    var rg = ctx.createLinearGradient(rec.x, rec.y, rec.x, rec.y + rec.h);
    rg.addColorStop(0, canRecruit ? '#7d4a2c' : '#4a3327');
    rg.addColorStop(1, canRecruit ? '#5a2f1b' : '#36231a');
    fillRound(ctx, rec.x, rec.y, rec.w, rec.h, 9, rg);
    ctx.strokeStyle = canRecruit ? 'rgba(230,190,120,0.85)' : 'rgba(150,120,90,0.45)';
    ctx.lineWidth = 2.5;
    roundRect(ctx, rec.x, rec.y, rec.w, rec.h, 9);
    ctx.stroke();
    ctx.fillStyle = canRecruit ? '#f7e7c4' : 'rgba(220,200,170,0.55)';
    ctx.font = 'bold 32px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('征兵', rec.x + rec.w / 2, rec.y + 42);
    // 价格
    ctx.beginPath();
    ctx.fillStyle = '#e8d6a8';
    ctx.arc(rec.x + rec.w / 2 - 26, rec.y + 76, 11, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#6d4d1f';
    ctx.font = 'bold 13px ' + SANS;
    ctx.fillText('兵', rec.x + rec.w / 2 - 26, rec.y + 77);
    ctx.fillStyle = canRecruit ? '#f0d18a' : 'rgba(214,182,140,0.6)';
    ctx.font = 'bold 17px ' + SANS;
    ctx.textAlign = 'left';
    ctx.fillText(String(Config.MERGE.recruitCost), rec.x + rec.w / 2 - 8, rec.y + 77);
    ctx.restore();

    // 工具：威喝 / 护心镜 / 突刺
    var skills = [
      { key: 'taunt', c: Layout.L.taunt, glyph: '喝', label: '威喝', cd: p.tauntCd, max: Config.PLAYER.taunt.cooldown, color: '#b5544a' },
      { key: 'shield', c: Layout.L.shield, glyph: '守', label: '护心镜', cd: p.shieldCd, max: Config.PLAYER.shield.cooldown * core.stats.shieldCdMul, color: '#7fa8bf' },
      { key: 'dash', c: Layout.L.dash, glyph: '突', label: '突刺', cd: p.dashCd, max: Config.PLAYER.dash.cooldown * core.stats.dashCdMul, color: '#c6973f' }
    ];
    for (var s = 0; s < skills.length; s++) {
      var sk = skills[s];
      var pressed = app.pressedSkill && app.pressedSkill[sk.key] > 0;
      var size = sk.c.r * 2 * (pressed ? 0.93 : 1);
      var x0 = sk.c.x - size / 2;
      var y0 = sk.c.y - size / 2;
      var ready = sk.cd <= 0;
      ctx.save();
      fillRound(ctx, x0, y0, size, size, 8, 'rgba(238,224,196,0.95)');
      ctx.strokeStyle = ready ? sk.color : 'rgba(120,96,72,0.55)';
      ctx.lineWidth = ready ? 3.5 : 2;
      roundRect(ctx, x0, y0, size, size, 8);
      ctx.stroke();
      if (ready) {
        ctx.globalAlpha = 0.22 + Math.sin(this.time * 3) * 0.12;
        ctx.strokeStyle = sk.color;
        ctx.lineWidth = 6;
        roundRect(ctx, x0 - 4, y0 - 4, size + 8, size + 8, 10);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      if (!ready) {
        var ratio = clamp(sk.cd / sk.max, 0, 1);
        ctx.save();
        roundRect(ctx, x0, y0, size, size, 8);
        ctx.clip();
        ctx.fillStyle = 'rgba(38,26,18,0.5)';
        ctx.fillRect(x0, y0 + size * (1 - ratio), size, size * ratio);
        ctx.restore();
        ctx.fillStyle = 'rgba(58,40,26,0.9)';
        ctx.font = 'bold 26px ' + SANS;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(Math.ceil(sk.cd).toString(), sk.c.x, sk.c.y - 2);
      } else {
        ctx.fillStyle = sk.key === 'dash' ? '#9a6a1e' : sk.key === 'taunt' ? '#a3342a' : '#3d6484';
        ctx.font = 'bold 40px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(sk.glyph, sk.c.x, sk.c.y - 4);
      }
      ctx.fillStyle = 'rgba(58,40,28,0.85)';
      ctx.font = 'bold 11px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText(sk.label, sk.c.x, y0 + size - 10);
      ctx.restore();
    }

    // 神秘商人
    var shop = Layout.L.shop;
    ctx.save();
    fillRound(ctx, shop.x, shop.y, shop.w, shop.h, 9, 'rgba(94,58,36,0.92)');
    ctx.strokeStyle = 'rgba(230,190,120,0.7)';
    ctx.lineWidth = 2.5;
    roundRect(ctx, shop.x, shop.y, shop.w, shop.h, 9);
    ctx.stroke();
    ctx.fillStyle = '#f3dfb2';
    ctx.font = 'bold 24px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('神秘商人', shop.x + shop.w / 2, shop.y + 36);
    ctx.fillStyle = 'rgba(230,200,150,0.75)';
    ctx.font = '11px ' + FONT;
    ctx.fillText('金币 / 模拟广告兑换', shop.x + shop.w / 2, shop.y + 66);
    ctx.restore();

    // 底部操作提示
    ctx.save();
    ctx.fillStyle = 'rgba(232,206,164,0.86)';
    ctx.font = '12px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('拖动走位 · Lv.1 就能上场（合到 Lv.2 更强）· 点友军换位', 360, Layout.L.tray.y + 248);
    ctx.restore();

    // 威喝生效时的咆哮环
    if (core.tauntTimer > 0) {
      ctx.save();
      ctx.globalAlpha = 0.75;
      ctx.strokeStyle = 'rgba(163,52,42,0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 46 + Math.sin(this.time * 8) * 4, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  };

  /* ------------------------------ 汉字棋子 ------------------------------ */

  /** 敌人类型 → 契约里的汉字单位（来自 spec/vfx-contract.json 的 enemyUnits） */
  Renderer.prototype.unitOfEnemy = function (type) {
    var map = (this.vfx && this.vfx.contract && this.vfx.contract.enemyUnits) || {};
    return map[type] || null;
  };

  Renderer.prototype.drawUnitTile = function (x, y, size, glyph, opt) {
    var ctx = this.ctx;
    opt = opt || {};
    var half = size / 2;
    // 汉字特效：opt.key 指向 spec/vfx-contract.json 里的某个状态实例
    var fx = (this.vfx && opt.key) ? this.vfx.sample(opt.key, opt.unit || null) : null;
    ctx.save();
    ctx.translate(x, y);
    if (fx) {
      if (fx.alpha < 1) ctx.globalAlpha *= Math.max(0, fx.alpha);
      ctx.translate(fx.dx, fx.dy);
      ctx.scale(fx.scale * fx.scaleX, fx.scale * fx.scaleY);
      if (fx.rot) ctx.rotate(fx.rot);
    }
    if (opt.lean) ctx.rotate(opt.lean);
    if (opt.scaleX || opt.scaleY) ctx.scale(opt.scaleX || 1, opt.scaleY || 1);
    // 牌面样式来自当前美术方案（圆角/描边/发光/投影语言）
    var T = (this.art && this.art.tile) || null;
    var radius = T ? T.radius : 7;
    var isCut = this.art && this.art.material === 'cutout';
    var isNeon = this.art && this.art.material === 'scan';
    // 投影：剪纸用硬投影（无模糊、偏移大），其余用软投影
    if (isCut) {
      fillRound(ctx, -half + 5, -half + 6, size, size, radius, 'rgba(18,35,43,0.55)');
    } else if (!isNeon) {
      fillRound(ctx, -half + 3, -half + 5, size, size, radius, 'rgba(40,26,16,0.16)');
    }
    // 牌面
    var fill = opt.fill || '#f4e8cf';
    if (isNeon) {
      ctx.save();
      ctx.shadowColor = T ? T.border : 'rgba(63,208,255,0.6)';
      ctx.shadowBlur = T ? T.glow : 12;
      fillRound(ctx, -half, -half, size, size, radius, fill);
      ctx.restore();
    } else {
      fillRound(ctx, -half, -half, size, size, radius, fill);
    }
    // 内框
    var pad = Math.max(3, size * 0.09);
    ctx.strokeStyle = opt.inner || (T ? T.inner : 'rgba(90,64,42,0.35)');
    ctx.lineWidth = isCut ? 2 : 1.4;
    roundRect(ctx, -half + pad, -half + pad, size - pad * 2, size - pad * 2, Math.max(2, radius - 3));
    ctx.stroke();
    // 外框
    ctx.strokeStyle = opt.border || (T ? T.border : '#4a3327');
    ctx.lineWidth = opt.thick || (T ? T.thick : 3);
    if (isNeon) { ctx.save(); ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = T ? T.glow : 14; }
    roundRect(ctx, -half, -half, size, size, radius);
    ctx.stroke();
    if (isNeon) ctx.restore();
    if (opt.flash > 0) {
      ctx.fillStyle = 'rgba(255,255,255,' + clamp(opt.flash * 5, 0, 0.65) + ')';
      fillRound(ctx, -half, -half, size, size, 7, 'rgba(255,255,255,' + clamp(opt.flash * 5, 0, 0.65) + ')');
    }
    // 汉字：逐字横向压缩（手册 vertex-shader 的 Canvas 等价实现）
    var gsx = fx ? fx.glyphScaleX : 1;
    var gsy = fx ? fx.glyphScaleY : 1;
    var glyphColor = (fx && fx.color) || opt.glyphColor || '#2a1d14';
    ctx.save();
    ctx.translate(0, size * 0.04);
    ctx.scale(gsx, gsy);
    ctx.fillStyle = glyphColor;
    ctx.font = 'bold ' + Math.round(size * 0.6) + 'px ' + (T && T.glyphFont ? T.glyphFont : FONT);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (fx && fx.stroke > 0) {
      ctx.strokeStyle = glyphColor;
      ctx.lineWidth = fx.stroke;
      ctx.lineJoin = 'round';
      ctx.strokeText(glyph, 0, 0);
    }
    ctx.fillText(glyph, 0, 0);
    ctx.restore();
    // 稀有度角标：白/绿/蓝/橙/红/彩，颜色 + 单字，44px 字块也读得出来
    if (opt.rarity) {
      ctx.beginPath();
      ctx.arc(-half + 8, -half + 8, 8, 0, TAU);
      ctx.fillStyle = opt.rarity.border;
      ctx.fill();
      ctx.strokeStyle = 'rgba(24,16,10,0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#fbf3df';
      ctx.font = 'bold 9px ' + SANS;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(opt.rarity.short, -half + 8, -half + 9);
    }
    // 等级角标
    if (opt.level) {
      ctx.fillStyle = opt.levelColor || '#8d2b21';
      fillRound(ctx, half - 24, -half - 6, 26, 18, 4, opt.levelColor || '#8d2b21');
      ctx.fillStyle = '#f8ecd4';
      ctx.font = 'bold 12px ' + SANS;
      ctx.fillText(String(opt.level), half - 11, -half + 3);
    }
    // 小印章
    if (opt.seal) {
      ctx.fillStyle = 'rgba(141,43,33,0.92)';
      fillRound(ctx, -half + 2, half - 20, 18, 18, 3, 'rgba(141,43,33,0.92)');
      ctx.fillStyle = '#f8ecd4';
      ctx.font = 'bold 12px ' + FONT;
      ctx.fillText(opt.seal, -half + 11, half - 10);
    }
    // 血条
    if (opt.hp != null && opt.maxHp) {
      var w = size - 8;
      var ratio = clamp(opt.hp / opt.maxHp, 0, 1);
      ctx.fillStyle = 'rgba(20,12,8,0.6)';
      fillRound(ctx, -w / 2, half + 4, w, 5, 2.5, 'rgba(20,12,8,0.6)');
      ctx.fillStyle = ratio < 0.3 ? '#d2603c' : '#b6402f';
      fillRound(ctx, -w / 2, half + 4, Math.max(1, w * ratio), 5, 2.5, ratio < 0.3 ? '#d2603c' : '#b6402f');
    }
    ctx.restore();
  };

  Renderer.prototype.drawCompanions = function (core) {
    // 列阵：先画连线，再画单位，线在字下面
    var cs = core.companions || [];
    for (var li = 0; li < cs.length; li++) {
      for (var lj = li + 1; lj < cs.length; lj++) {
        var A = cs[li], B = cs[lj];
        if (A.kind === B.kind) continue;
        if (Math.abs(A.col - B.col) + Math.abs(A.row - B.row) !== 1) continue;
        var ctx0 = this.ctx;
        ctx0.save();
        ctx0.strokeStyle = 'rgba(198,151,63,0.55)';
        ctx0.lineWidth = 3;
        ctx0.setLineDash([5, 5]);
        ctx0.beginPath();
        ctx0.moveTo(A.x, A.y);
        ctx0.lineTo(B.x, B.y);
        ctx0.stroke();
        ctx0.restore();
      }
    }
    var ctx = this.ctx;
    var M = Config.MOTION;
    for (var i = 0; i < core.companions.length; i++) {
      var c = core.companions[i];
      var def = Config.TILE_KINDS[c.kind];
      var tier = Config.RARITY.tiers[clamp(c.rarity || 0, 0, Config.RARITY.tiers.length - 1)];
      var m = c.motion || 'idle';
      // 动作状态 → 姿势（推进 2 步 / 开火前压 / 转身压低 / 受击抖）
      var bob = 0;
      var tilt = 0;
      var sx = 1, sy = 1;
      var lunge = 0;
      if (m === 'advance') {
        bob = Math.sin((c.stepPhase || 0) * 20) * 2;
        tilt = 0.04;
      } else if (m === 'run') {
        bob = Math.sin((c.stepPhase || 0) * 24) * 3;
        tilt = 0.07;
        sx = 1.04;
      } else if (m === 'attack') {
        lunge = 4;
        sx = 1.09; sy = 0.96;
      } else if (m === 'turn') {
        var tp = clamp((c.motionT || 0) / M.turnTime, 0, 1);
        sx = tp < 0.5 ? 1.06 : 0.97;
        sy = tp < 0.5 ? 0.93 : 1.03;
        tilt = tp < 0.5 ? -0.1 : 0.07;
      } else if (m === 'hurt') {
        tilt = 0.09;
        sy = 0.94;
      } else if (m === 'stagger') {
        sy = 0.92; sx = 1.06;
        tilt = Math.sin(this.time * 9) * 0.1;
      }
      // 受击时短促抖动，配合血条告诉玩家「谁在挨打」
      var shakeX = 0;
      var shakeY = 0;
      if (c.hitFlash > 0) {
        shakeX = Math.sin(this.time * 60) * 2.2;
        shakeY = Math.cos(this.time * 52) * 2.2;
      }
      var cx = c.x + Math.cos(c.face) * lunge + shakeX;
      var cy = c.y + Math.sin(c.face) * lunge + bob + shakeY;
      ctx.save();
      if (c.down) ctx.globalAlpha = Math.max(0.15, c.down / 0.6) * 0.7;
      this.drawUnitTile(cx, cy, 44, def.glyph, {
        fill: c.hitFlash > 0 ? '#e8bfa8' : tier.color,
        border: c.level >= 3 ? '#a3342a' : c.level >= 2 ? '#8a6a20' : '#4a3327',
        glyphColor: def.color,
        level: c.level,
        levelColor: c.level >= 3 ? '#a3342a' : '#8a6a20',
        flash: c.flash,
        lean: tilt,
        scaleX: sx,
        scaleY: sy,
        rarity: tier,
        key: c.id != null ? 'c' + c.id : null,
        unit: c.kind
      });
      // 独立血条：谁快死了要一眼看出来
      if (!c.down) this.drawCompanionHp(c);
      ctx.restore();
      // 面朝小箭头
      ctx.save();
      ctx.translate(c.x + Math.cos(c.face) * 30, c.y + Math.sin(c.face) * 30);
      ctx.rotate(c.face);
      ctx.fillStyle = 'rgba(58,40,28,0.45)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-7, -4);
      ctx.lineTo(-7, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      // 职责角标：陷 / 游 / 守 —— 前后排差异在战场上也要看得出来
      var roleMeta = Config.COMPANION.roleMeta[c.role];
      if (roleMeta) {
        var roleColor = c.role === 'van' ? '#a3342a' : c.role === 'guard' ? '#3d6484' : '#8a6a20';
        fillRound(ctx, c.x - 15, c.y + 25, 30, 15, 4, 'rgba(246,234,208,0.92)');
        ctx.strokeStyle = roleColor;
        ctx.lineWidth = 1.4;
        roundRect(ctx, c.x - 15, c.y + 25, 30, 15, 4);
        ctx.stroke();
        ctx.fillStyle = roleColor;
        ctx.font = 'bold 10px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(roleMeta.name, c.x, c.y + 33);
      }
      if (c.stagger > 0) {
        // 代受之后的状态：虚线护圈 + 头顶「挡」，不再用半透明圆盖住字
        ctx.save();
        ctx.strokeStyle = 'rgba(163,36,27,0.8)';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(c.x, c.y, 28, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
        fillRound(ctx, c.x - 15, c.y - 50, 30, 20, 5, 'rgba(141,43,33,0.95)');
        ctx.fillStyle = '#f8e8cc';
        ctx.font = 'bold 12px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('挡', c.x, c.y - 40);
        ctx.restore();
      }
      ctx.restore();
    }
  };

  /** 友军血条：贴在字块上方，低于 30% 变红并轻微闪烁 */
  Renderer.prototype.drawCompanionHp = function (c) {
    var ctx = this.ctx;
    var w = 46;
    var h = 6;
    var x = c.x - w / 2;
    var y = c.y - 36;
    var pct = Math.max(0, Math.min(1, c.hp / c.maxHp));
    ctx.save();
    fillRound(ctx, x - 1, y - 1, w + 2, h + 2, 3, 'rgba(42,30,22,0.85)');
    var color = pct > 0.6 ? '#5f8068' : pct > 0.3 ? '#c6973f' : '#b6402f';
    if (pct > 0 && pct <= 0.3) {
      ctx.globalAlpha = 0.6 + Math.abs(Math.sin(this.time * 8)) * 0.4;
    }
    fillRound(ctx, x, y, Math.max(2, w * pct), h, 2, color);
    ctx.restore();
  };

  /* ------------------------------ 神秘商人 ------------------------------ */

  Renderer.prototype.drawShop = function (app) {
    var ctx = this.ctx;
    var core = app.core;
    ctx.save();
    ctx.fillStyle = 'rgba(18,12,8,0.62)';
    ctx.fillRect(0, 0, 720, this.logicalH || Config.LOGICAL.height);

    var S = Layout.L.shopPanel;
    var P = S.panel;
    fillRound(ctx, P.x, P.y, P.w, P.h, 14, '#e9d7b2');
    ctx.strokeStyle = '#5a3a26';
    ctx.lineWidth = 6;
    roundRect(ctx, P.x, P.y, P.w, P.h, 14);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(198,151,63,0.6)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, P.x + 9, P.y + 9, P.w - 18, P.h - 18, 10);
    ctx.stroke();

    ctx.fillStyle = '#3a2419';
    ctx.font = 'bold 34px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('神秘商人', 360, P.y + 58);
    ctx.fillStyle = 'rgba(90,58,38,0.7)';
    ctx.font = '13px ' + FONT;
    ctx.fillText('兵符钱 ' + core.coins + ' · 每件每局一次 · 模拟广告不接真实广告', 360, P.y + 92);

    for (var i = 0; i < Config.SHOP.length; i++) {
      var item = Config.SHOP[i];
      var r = Layout.shopItemRect(i);
      var used = !!core.shopUsed[item.id];
      var afford = item.ad || core.coins >= item.price;
      fillRound(ctx, r.x, r.y, r.w, r.h, 10, used ? 'rgba(196,176,146,0.55)' : '#f6ecd8');
      ctx.strokeStyle = used ? 'rgba(120,98,74,0.4)' : 'rgba(120,86,56,0.65)';
      ctx.lineWidth = 2;
      roundRect(ctx, r.x, r.y, r.w, r.h, 10);
      ctx.stroke();

      // 图标牌
      ctx.fillStyle = 'rgba(141,43,33,0.9)';
      fillRound(ctx, r.x + 14, r.y + 14, 68, 68, 8, 'rgba(141,43,33,0.9)');
      ctx.fillStyle = '#f8ecd4';
      ctx.font = 'bold 38px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.glyph, r.x + 48, r.y + 50);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#3a2419';
      ctx.font = 'bold 22px ' + FONT;
      ctx.fillText(item.name, r.x + 96, r.y + 34);
      ctx.fillStyle = 'rgba(80,58,40,0.75)';
      ctx.font = '13px ' + FONT;
      this.wrapText(item.desc, r.x + 96, r.y + 62, r.w - 270, 18, 2);

      // 按钮
      var bw = 146, bh = 56;
      var bx = r.x + r.w - bw - 14;
      var by = r.y + (r.h - bh) / 2;
      var label = used ? '已购' : item.ad ? '▶ 模拟广告' : '兵符钱 ' + item.price;
      fillRound(ctx, bx, by, bw, bh, 8, used ? 'rgba(150,130,104,0.4)' : afford ? '#7d4a2c' : 'rgba(110,92,72,0.45)');
      ctx.strokeStyle = used ? 'rgba(120,98,74,0.35)' : afford ? 'rgba(230,190,120,0.8)' : 'rgba(120,98,74,0.4)';
      ctx.lineWidth = 2;
      roundRect(ctx, bx, by, bw, bh, 8);
      ctx.stroke();
      ctx.fillStyle = used ? 'rgba(70,52,36,0.55)' : '#f6e7c4';
      ctx.font = 'bold ' + (item.ad ? 15 : 17) + 'px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText(label, bx + bw / 2, by + bh / 2);
    }

    // 关闭
    var C = S.close;
    ctx.fillStyle = 'rgba(88,58,40,0.9)';
    ctx.beginPath();
    ctx.arc(C.x, C.y, C.r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(240,224,190,0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(C.x - 8, C.y - 8);
    ctx.lineTo(C.x + 8, C.y + 8);
    ctx.moveTo(C.x + 8, C.y - 8);
    ctx.lineTo(C.x - 8, C.y + 8);
    ctx.stroke();
    ctx.restore();
  };


  Renderer.prototype.drawJoystick = function (app) {
    if (!app.input) return;
    var j = app.input.getJoystickDraw();
    if (!j) return;
    var ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.strokeStyle = 'rgba(70,52,36,0.5)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(j.ox, j.oy, 58, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = 'rgba(70,52,36,0.10)';
    ctx.beginPath();
    ctx.arc(j.ox, j.oy, 58, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(70,52,36,0.32)';
    ctx.beginPath();
    ctx.arc(j.ox + j.dx, j.oy + j.dy, 24, 0, TAU);
    ctx.fill();
    ctx.restore();
  };

  Renderer.prototype.drawHeart = function (x, y, s, color) {
    var ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, s * 0.85);
    ctx.bezierCurveTo(-s * 1.5, -s * 0.2, -s * 0.75, -s * 1.15, 0, -s * 0.4);
    ctx.bezierCurveTo(s * 0.75, -s * 1.15, s * 1.5, -s * 0.2, 0, s * 0.85);
    ctx.fill();
    ctx.restore();
  };

  Renderer.prototype.drawWaveBanner = function (core) {
    if (core.waveBanner <= 0) return;
    var ctx = this.ctx;
    var t = core.waveBanner;
    var alpha = t > 2 ? (2.4 - t) / 0.4 : Math.min(1, t / 0.6);
    alpha = clamp(alpha, 0, 1);
    var comp = Config.waveComposition(core.wave, core.difficulty);
    ctx.save();
    ctx.globalAlpha = alpha * 0.97;
    ctx.translate(360, 228);
    var w = 560;
    // 挂在棋盘上沿的纸卷，而不是遮住半个屏幕的弹窗
    fillRound(ctx, -w / 2, -46, w, 96, 8, 'rgba(246,236,214,0.95)');
    ctx.strokeStyle = 'rgba(74,54,38,0.65)';
    ctx.lineWidth = 3;
    roundRect(ctx, -w / 2, -46, w, 96, 8);
    ctx.stroke();
    ctx.fillStyle = 'rgba(58,40,28,0.18)';
    ctx.fillRect(-w / 2 + 10, 20, w - 20, 1);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#3a2618';
    ctx.font = 'bold 26px ' + FONT;
    ctx.fillText(core.waveName, 0, -20);
    ctx.fillStyle = 'rgba(90,62,40,0.82)';
    ctx.font = '13px ' + FONT;
    ctx.fillText(core.waveTip || '', 0, 8);
    var parts = [];
    for (var i = 0; i < comp.length; i++) parts.push(comp[i].glyph + '×' + comp[i].count);
    if (parts.length) {
      ctx.fillStyle = 'rgba(141,43,33,0.85)';
      ctx.font = 'bold 14px ' + FONT;
      ctx.fillText('敌军 ' + parts.join('  '), 0, 34);
    }
    ctx.restore();
  };

  /** 首领阶段转场：大字横幅 + 阶段名 + 下一招提示（对标 Brotato 首领变异播报） */
  Renderer.prototype.drawBossPhaseBanner = function (core) {
    if (!core.bossBanner || core.bossBanner <= 0) return;
    var ctx = this.ctx;
    var t = core.bossBanner;
    var alpha = clamp(t > 1.5 ? (1.8 - t) / 0.3 : Math.min(1, t / 0.5), 0, 1);
    var boss = null;
    for (var i = 0; i < core.enemies.length; i++) {
      if (core.enemies[i].type === 'boss') { boss = core.enemies[i]; break; }
    }
    var info = (Config.ENEMIES.boss.phases || [])[(boss ? boss.phase : 2) - 1] || { name: '', hint: '' };
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // 上下两道墨线，压在棋盘中部，不挡住读招红圈
    ctx.fillStyle = 'rgba(24,14,10,0.55)';
    ctx.fillRect(0, 372, 720, 96);
    ctx.fillStyle = 'rgba(198,151,63,0.55)';
    ctx.fillRect(0, 372, 720, 2);
    ctx.fillRect(0, 466, 720, 2);
    ctx.fillStyle = '#f0d8a8';
    ctx.font = 'bold 40px ' + FONT;
    ctx.fillText(core.bossBannerText || '阶段转换', 360, 406);
    ctx.fillStyle = 'rgba(226,196,146,0.9)';
    ctx.font = '15px ' + FONT;
    ctx.fillText('读招：' + (info.hint || ''), 360, 444);
    ctx.restore();
  };

  /* ------------------------------ 菜单 / 引导 ------------------------------ */
  Renderer.prototype.drawMenu = function (app) {
    var ctx = this.ctx;
    this.drawBackdrop(app.core);
    // 水墨圆
    ctx.save();
    ctx.strokeStyle = 'rgba(50,38,28,0.22)';
    ctx.lineWidth = 40;
    ctx.beginPath();
    ctx.arc(360, 520, 220, -0.5, 3.7);
    ctx.stroke();
    ctx.restore();

    // 主角与阿斗插画
    this.drawHeroIllustration(360, 610);

    // 标题
    ctx.save();
    ctx.textAlign = 'center';
    var TY = (this.art && this.art.type) || null;
    ctx.textBaseline = 'middle';
    if (TY && TY.spacing) {
      // 字标：逐字排版，字距与描边由方案决定
      var tfont = 'bold ' + TY.size + 'px ' + TY.title;
      ctx.font = tfont;
      var chars = '长坂护幼'.split('');
      var widths = chars.map(function (ch) { return ctx.measureText(ch).width; });
      var totalW = widths.reduce(function (a, b) { return a + b; }, 0) + TY.spacing * (chars.length - 1);
      var cx0 = 360 - totalW / 2;
      for (var ci = 0; ci < chars.length; ci++) {
        var cx1 = cx0 + widths[ci] / 2;
        if (TY.stroke) {
          ctx.strokeStyle = 'rgba(18,35,43,0.9)';
          ctx.lineWidth = TY.stroke;
          ctx.lineJoin = 'round';
          ctx.strokeText(chars[ci], cx1, 260);
        }
        ctx.fillStyle = 'rgba(40,28,20,0.92)';
        ctx.fillText(chars[ci], cx1, 260);
        cx0 += widths[ci] + TY.spacing;
      }
    } else {
      ctx.fillStyle = 'rgba(40,28,20,0.92)';
      ctx.font = 'bold 82px ' + (TY ? TY.title : FONT);
      ctx.fillText('长坂护幼', 360, 260);
    }
    ctx.fillStyle = 'rgba(140,48,36,0.9)';
    ctx.font = 'bold 18px ' + FONT;
    ctx.fillText('赵 云 · 阿 斗 · 突 围', 360, 330);
    ctx.fillStyle = 'rgba(90,66,44,0.75)';
    ctx.font = '15px ' + FONT;
    ctx.fillText('原创竖屏棋盘护幼切片', 360, 368);
    ctx.restore();

    // 印章
    ctx.save();
    ctx.translate(600, 306);
    ctx.rotate(-0.06);
    ctx.fillStyle = 'rgba(163,52,42,0.82)';
    ctx.fillRect(-26, -26, 52, 52);
    ctx.strokeStyle = 'rgba(248,238,214,0.8)';
    ctx.lineWidth = 2;
    ctx.strokeRect(-26, -26, 52, 52);
    ctx.fillStyle = 'rgba(248,238,214,0.95)';
    ctx.font = 'bold 16px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('原', 0, -10);
    ctx.fillText('创', 0, 10);
    ctx.restore();

    this.drawMenuInfo(app);
  };

  Renderer.prototype.drawHeroIllustration = function (cx, cy) {
    var ctx = this.ctx;
    var size = 336;
    var x0 = cx - size / 2;
    var y0 = cy - size / 2;
    var b = 12;
    var inner = size - b * 2;
    var cell = inner / 3;

    // 木框
    ctx.save();
    var wg = ctx.createLinearGradient(x0, y0, x0 + size, y0 + size);
    wg.addColorStop(0, '#7a5236');
    wg.addColorStop(0.5, '#5d3c26');
    wg.addColorStop(1, '#43291a');
    fillRound(ctx, x0, y0, size, size, 14, wg);
    ctx.strokeStyle = 'rgba(32,20,12,0.9)';
    ctx.lineWidth = 5;
    roundRect(ctx, x0, y0, size, size, 14);
    ctx.stroke();
    // 纸面
    var pg = ctx.createLinearGradient(0, y0 + b, 0, y0 + size - b);
    pg.addColorStop(0, '#f7ecd4');
    pg.addColorStop(1, '#e7d0a9');
    fillRound(ctx, x0 + b, y0 + b, inner, inner, 6, pg);
    // 网格
    ctx.strokeStyle = 'rgba(92,68,44,0.24)';
    ctx.lineWidth = 1.5;
    for (var i = 1; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(x0 + b + i * cell, y0 + b);
      ctx.lineTo(x0 + b + i * cell, y0 + b + inner);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x0 + b, y0 + b + i * cell);
      ctx.lineTo(x0 + b + inner, y0 + b + i * cell);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(74,54,38,0.5)';
    ctx.lineWidth = 3;
    roundRect(ctx, x0 + b, y0 + b, inner, inner, 6);
    ctx.stroke();
    ctx.restore();

    var at = function (col, row) {
      return { x: x0 + b + cell * (col + 0.5), y: y0 + b + cell * (row + 0.5) };
    };
    var p1 = at(0, 0), p2 = at(2, 0), p3 = at(0, 2), pc = at(1, 1), pa = at(1, 2);

    this.drawUnitTile(p1.x, p1.y, 64, '枪', { fill: '#f1ddc4', border: '#8d3a2f', glyphColor: '#7d2a1e' });
    this.drawUnitTile(p2.x, p2.y, 64, '弓', { fill: '#f1ddc4', border: '#9b6a35', glyphColor: '#7a5220' });
    this.drawUnitTile(p3.x, p3.y, 64, '骑', { fill: '#f1ddc4', border: '#3d6484', glyphColor: '#2f4f68' });
    this.drawUnitTile(pa.x, pa.y, 64, '斗', { fill: '#f8ecd0', border: '#a3342a', glyphColor: '#7d2119', seal: '幼' });
    this.drawUnitTile(pc.x, pc.y, 78, '云', {
      fill: '#f7e6be', border: '#8a6a20', glyphColor: '#5a3a12', thick: 4, seal: '赵'
    });
  };

  Renderer.prototype.drawMenuInfo = function (app) {
    var ctx = this.ctx;
    var L = Layout.L.menu;

    // 难度三选一
    var diffs = Config.DIFFICULTIES;
    for (var i = 0; i < diffs.length; i++) {
      var r = Layout.difficultyRect(i);
      var on = app.difficultyId === diffs[i].id;
      ctx.save();
      fillRound(ctx, r.x, r.y, r.w, r.h, 12, on ? 'rgba(48,32,22,0.92)' : 'rgba(248,238,216,0.72)');
      ctx.strokeStyle = on ? 'rgba(201,151,63,0.95)' : 'rgba(96,70,44,0.4)';
      ctx.lineWidth = on ? 2.5 : 1.5;
      roundRect(ctx, r.x + 1, r.y + 1, r.w - 2, r.h - 2, 11);
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = on ? '#f6ecd2' : '#4a3424';
      ctx.font = 'bold 20px ' + FONT;
      ctx.fillText(diffs[i].name, r.x + r.w / 2, r.y + r.h / 2 - 6);
      ctx.fillStyle = on ? 'rgba(228,198,136,0.9)' : 'rgba(110,84,56,0.7)';
      ctx.font = '11px ' + FONT;
      ctx.fillText(diffs[i].sub, r.x + r.w / 2, r.y + r.h / 2 + 12);
      ctx.restore();
    }

    // 主要按钮
    this.drawButton(L.start, '开始突围', {
      primary: true, sub: '6 波 · 1 首领 · 三选一'
    }, function () {});

    // 玩法说明
    this.drawButton(L.howto, '玩法说明', { small: true });

    // 纪录：最高军功 / 最快通关 / 最佳评级（按当前难度）
    var rec = (app.records && app.records[app.difficultyId]) || { best: 0, bestTime: 0, bestRating: '' };
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(80,58,40,0.8)';
    ctx.font = '13px ' + FONT;
    var timeTxt = rec.bestTime ? (Math.floor(rec.bestTime / 60) + ':' + (rec.bestTime % 60 < 10 ? '0' : '') + (rec.bestTime % 60).toFixed(1)) : '--';
    ctx.fillText('最高军功 ' + rec.best + '　·　最快通关 ' + timeTxt + '　·　最佳 ' + (rec.bestRating || '--'), 360, 1070);
    ctx.fillStyle = 'rgba(110,86,60,0.55)';
    ctx.font = '11px ' + FONT;
    ctx.fillText('原创程序化美术 · 非商业玩法切片 · 无真实广告/支付', 360, 1210);
    ctx.restore();

    this.drawAudioButton(L.audio, app.audioEnabled);
    this.drawSettingsButton(L.settings);
  };

  Renderer.prototype.drawSettingsButton = function (c) {
    var ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(52,38,28,0.5)';
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(246,236,214,0.7)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(248,240,222,0.95)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(c.x, c.y, 8, 0, TAU);
    ctx.stroke();
    for (var i = 0; i < 6; i++) {
      var a = i * Math.PI / 3;
      ctx.beginPath();
      ctx.moveTo(c.x + Math.cos(a) * 8, c.y + Math.sin(a) * 8);
      ctx.lineTo(c.x + Math.cos(a) * 12, c.y + Math.sin(a) * 12);
      ctx.stroke();
    }
    ctx.restore();
  };

  Renderer.prototype.drawSettings = function (app) {
    var ctx = this.ctx;
    var S = Layout.L.settings;
    var p = S.panel;
    ctx.save();
    ctx.fillStyle = 'rgba(24,18,13,0.72)';
    ctx.fillRect(0, 0, 720, this.logicalH || Config.LOGICAL.height);
    this.drawPanel(p.x, p.y, p.w, p.h, '设 置');

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(96,70,44,0.8)';
    ctx.font = '13px ' + FONT;
    ctx.textBaseline = 'middle';
    ctx.fillText('按需开关，降低长时间游玩的干扰', 360, 462);

    var rows = [
      { key: 'audio', rect: S.audio, label: '音效', desc: '程序化音效与预警提示音' },
      { key: 'shake', rect: S.shake, label: '屏幕震动', desc: '受击/首领技能的镜头震动' },
      { key: 'damage', rect: S.damage, label: '伤害数字', desc: '关闭后仅保留血条与刀光' }
    ];
    ctx.textAlign = 'left';
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      var cy = row.rect.y + row.rect.h / 2;
      ctx.fillStyle = '#3a281c';
      ctx.font = 'bold 21px ' + FONT;
      ctx.fillText(row.label, p.x + 42, cy - 8);
      ctx.fillStyle = 'rgba(96,72,48,0.75)';
      ctx.font = '12px ' + FONT;
      ctx.fillText(row.desc, p.x + 42, cy + 14);

      var on = app.settings[row.key] !== false;
      var r = row.rect;
      fillRound(ctx, r.x, r.y, r.w, r.h, r.h / 2, on ? 'rgba(163,52,42,0.92)' : 'rgba(150,130,108,0.32)');
      ctx.strokeStyle = on ? 'rgba(120,34,26,0.9)' : 'rgba(110,90,70,0.5)';
      ctx.lineWidth = 1.5;
      roundRect(ctx, r.x, r.y, r.w, r.h, r.h / 2);
      ctx.stroke();
      var knobX = on ? r.x + r.w - r.h / 2 : r.x + r.h / 2;
      ctx.fillStyle = '#f8eed8';
      ctx.beginPath();
      ctx.arc(knobX, cy, r.h / 2 - 4, 0, TAU);
      ctx.fill();
      ctx.fillStyle = on ? 'rgba(248,238,216,0.95)' : 'rgba(80,60,44,0.8)';
      ctx.font = 'bold 12px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText(on ? '开' : '关', on ? r.x + 26 : r.x + r.w - 26, cy);
      ctx.textAlign = 'left';
    }

    this.drawButton(S.close, '完成', { primary: true });
    ctx.fillStyle = 'rgba(120,92,64,0.6)';
    ctx.font = '11px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('设置保存在本地（浏览器 localStorage / 抖音 storage）', 360, 872);
    ctx.restore();
  };

  Renderer.prototype.drawButton = function (rect, label, opt, cb) {
    opt = opt || {};
    var ctx = this.ctx;
    var x = rect.x, y = rect.y, w = rect.w, h = rect.h;
    var P = (this.art && this.art.panel) || null;
    var grd = ctx.createLinearGradient(0, y, 0, y + h);
    if (opt.primary) {
      grd.addColorStop(0, P ? P.primaryTop : '#3d2b20');
      grd.addColorStop(1, P ? P.primaryBottom : '#241a13');
    } else {
      grd.addColorStop(0, P ? P.top : 'rgba(250,242,224,0.92)');
      grd.addColorStop(1, P ? P.bottom : 'rgba(232,214,182,0.92)');
    }
    ctx.save();
    ctx.shadowColor = 'rgba(40,28,18,0.25)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 4;
    fillRound(ctx, x, y, w, h, opt.small ? 22 : 14, grd);
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = opt.primary ? 'rgba(201,151,63,0.9)' : (P ? P.border : 'rgba(90,66,44,0.55)');
    ctx.lineWidth = (this.art && this.art.material === 'cutout') ? 4 : 2;
    roundRect(ctx, x + 1, y + 1, w - 2, h - 2, opt.small ? 21 : 13);
    ctx.stroke();
    ctx.fillStyle = opt.primary ? '#f7edd6' : (P && P.top === '#fffaf0' ? '#12232b' : '#4a3424');
    ctx.font = 'bold ' + (opt.small ? 20 : 26) + 'px ' + ((this.art && this.art.type) ? this.art.type.sub : FONT);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + h / 2 + (opt.sub ? -7 : 0));
    if (opt.sub) {
      ctx.fillStyle = 'rgba(232,200,120,0.85)';
      ctx.font = '12px ' + FONT;
      ctx.fillText(opt.sub, x + w / 2, y + h / 2 + 18);
    }
    ctx.restore();
    if (typeof cb === 'function') cb();
  };

  Renderer.prototype.drawAudioButton = function (c, enabled) {
    var ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(52,38,28,0.5)';
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(246,236,214,0.7)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(248,240,222,0.95)';
    ctx.fillStyle = 'rgba(248,240,222,0.95)';
    ctx.lineWidth = 2;
    // 小喇叭
    ctx.beginPath();
    ctx.moveTo(c.x - 9, c.y - 4);
    ctx.lineTo(c.x - 4, c.y - 4);
    ctx.lineTo(c.x + 1, c.y - 9);
    ctx.lineTo(c.x + 1, c.y + 9);
    ctx.lineTo(c.x - 4, c.y + 4);
    ctx.lineTo(c.x - 9, c.y + 4);
    ctx.closePath();
    ctx.fill();
    if (enabled) {
      ctx.beginPath();
      ctx.arc(c.x + 3, c.y, 7, -0.8, 0.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(c.x + 3, c.y, 12, -0.7, 0.7);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#d07a5f';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(c.x + 5, c.y - 7);
      ctx.lineTo(c.x + 15, c.y + 7);
      ctx.moveTo(c.x + 15, c.y - 7);
      ctx.lineTo(c.x + 5, c.y + 7);
      ctx.stroke();
    }
    ctx.restore();
  };

  Renderer.prototype.drawTutorial = function (app) {
    var ctx = this.ctx;
    this.drawBackdrop(app.core);
    ctx.save();
    ctx.fillStyle = 'rgba(30,22,16,0.55)';
    ctx.fillRect(0, 0, 720, this.logicalH || Config.LOGICAL.height);

    fillRound(ctx, 42, 190, 636, 986, 24, 'rgba(244,234,212,0.98)');
    ctx.strokeStyle = 'rgba(90,62,40,0.6)';
    ctx.lineWidth = 2.5;
    roundRect(ctx, 42, 190, 636, 986, 24);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#3a281c';
    ctx.font = 'bold 42px ' + FONT;
    ctx.textBaseline = 'middle';
    ctx.fillText('长坂突围 · 军令', 360, 270);

    ctx.strokeStyle = 'rgba(163,52,42,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(230, 312);
    ctx.lineTo(490, 312);
    ctx.stroke();

    var items = [
      { n: '一', t: '拖动屏幕移动赵云', d: '长枪会自动横扫身边敌人，无需连点；技能可边拖边按。' },
      { n: '二', t: '阿斗会跟着你，也会被追杀', d: '头顶「幼」标记的敌人专门追阿斗；阿斗残血会亮红环。' },
      { n: '三', t: '三个技能各有用处', d: '突刺穿阵、护心镜挡箭、威喝把敌人从阿斗身边拉走。' },
      { n: '四', t: '三选一有得有失', d: '进攻更快但更脆、生存更稳、护幼更安心；每波压力有起伏。' }
    ];
    ctx.textAlign = 'left';
    for (var i = 0; i < items.length; i++) {
      var y = 366 + i * 150;
      ctx.fillStyle = 'rgba(163,52,42,0.9)';
      ctx.beginPath();
      ctx.arc(104, y + 12, 22, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#f4e6c8';
      ctx.font = 'bold 18px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText(items[i].n, 104, y + 13);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#3a281c';
      ctx.font = 'bold 22px ' + FONT;
      ctx.fillText(items[i].t, 146, y + 4);
      ctx.fillStyle = 'rgba(82,62,44,0.86)';
      ctx.font = '15px ' + FONT;
      this.wrapText(items[i].d, 146, y + 38, 470, 24, 2);
    }

    this.drawButton(Layout.L.tutorial.go, '开始突围', { primary: true });
    this.drawButton(Layout.L.tutorial.back, '返回', { small: true });
    ctx.restore();
  };

  Renderer.prototype.wrapText = function (text, x, y, maxW, lineH, maxLines) {
    var ctx = this.ctx;
    var line = '';
    var lines = 0;
    for (var i = 0; i < text.length; i++) {
      var test = line + text[i];
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, x, y);
        line = text[i];
        lines++;
        y += lineH;
        if (lines >= maxLines - 1) break;
      } else {
        line = test;
      }
    }
    if (line && lines < maxLines) ctx.fillText(line, x, y);
  };

  /* ------------------------------ 暂停 / 升级 / 结算 ------------------------------ */

  Renderer.prototype.drawPanel = function (x, y, w, h, title) {
    var ctx = this.ctx;
    ctx.save();
    fillRound(ctx, x, y, w, h, 22, 'rgba(244,234,212,0.985)');
    ctx.strokeStyle = 'rgba(80,56,38,0.55)';
    ctx.lineWidth = 2.5;
    roundRect(ctx, x, y, w, h, 22);
    ctx.stroke();
    if (title) {
      ctx.fillStyle = '#3a281c';
      ctx.font = 'bold 34px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, x + w / 2, y + 62);
    }
    ctx.restore();
  };

  Renderer.prototype.drawPause = function (app) {
    var ctx = this.ctx;
    var L = Layout.L.pauseMenu;
    ctx.save();
    ctx.fillStyle = 'rgba(28,20,14,0.60)';
    ctx.fillRect(0, 0, 720, this.logicalH || Config.LOGICAL.height);

    this.drawPanel(150, 470, 420, 420, '暂 停');
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(90,66,44,0.8)';
    ctx.font = '14px ' + FONT;
    ctx.fillText('长坂坡上，且歇一息', 360, 568);
    var route = app.core.buildRoute();
    ctx.fillStyle = 'rgba(110,80,52,0.7)';
    ctx.font = '11px ' + FONT;
    ctx.fillText('路线 ' + route.name + ' · 进 ' + route.counts.attack + ' / 守 ' + route.counts.defense + ' / 护 ' + route.counts.escort, 360, 590);

    this.drawButton(L.resume, '继续战斗', { primary: true });
    this.drawButton(L.restart, '重新开始', { small: true });
    this.drawButton(L.home, '返回首页', { small: true });
    this.drawAudioButton(L.audio, app.audioEnabled);
    this.drawSettingsButton(L.settings);
    ctx.restore();
  };

  Renderer.prototype.drawUpgrade = function (app) {
    var ctx = this.ctx;
    var core = app.core;
    ctx.save();
    ctx.fillStyle = 'rgba(26,18,13,0.68)';
    ctx.fillRect(0, 0, 720, this.logicalH || Config.LOGICAL.height);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f4e6c8';
    ctx.font = 'bold 40px ' + FONT;
    ctx.textBaseline = 'middle';
    ctx.fillText('择 一 精 进', 360, 300);
    ctx.fillStyle = 'rgba(226,200,150,0.85)';
    ctx.font = '15px ' + FONT;
    ctx.fillText('第 ' + core.wave + ' 波已破 · 有得有失，按路线取舍', 360, 342);
    var routeNow = core.buildRoute();
    ctx.fillStyle = 'rgba(232,200,140,0.7)';
    ctx.font = '12px ' + FONT;
    ctx.fillText('当前路线 ' + routeNow.name + '（进 ' + routeNow.counts.attack + ' / 守 ' + routeNow.counts.defense + ' / 护 ' + routeNow.counts.escort + '）· 同线满 3 张触发质变', 360, 364);

    var catNames = { attack: '进攻', defense: '生存', escort: '护幼' };
    var catColors = { attack: '#a3342a', defense: '#3d6484', escort: '#8a6a20' };
    for (var i = 0; i < core.upgradeChoices.length; i++) {
      var id = core.upgradeChoices[i];
      var up = null;
      for (var j = 0; j < Config.UPGRADES.length; j++) {
        if (Config.UPGRADES[j].id === id) { up = Config.UPGRADES[j]; break; }
      }
      if (!up) continue;
      var r = Layout.upgradeCardRect(i);
      var hover = app.hoverUpgrade === i;
      ctx.save();
      if (hover) {
        ctx.translate(0, -3);
      }
      fillRound(ctx, r.x, r.y, r.w, r.h, 16, hover ? 'rgba(252,244,226,1)' : 'rgba(246,236,216,0.98)');
      ctx.strokeStyle = catColors[up.cat] || '#5a3a24';
      ctx.lineWidth = hover ? 3.5 : 2;
      roundRect(ctx, r.x + 1, r.y + 1, r.w - 2, r.h - 2, 15);
      ctx.stroke();
      // 左侧色条
      fillRound(ctx, r.x + 14, r.y + 16, 8, r.h - 32, 4, catColors[up.cat] || '#5a3a24');
      // 印章
      ctx.fillStyle = catColors[up.cat] || '#5a3a24';
      ctx.beginPath();
      ctx.arc(r.x + 86, r.y + 62, 34, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#f8eed8';
      ctx.font = 'bold 30px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(up.glyph, r.x + 86, r.y + 64);
      // 文案
      ctx.textAlign = 'left';
      ctx.fillStyle = '#38261a';
      ctx.font = 'bold 27px ' + FONT;
      ctx.fillText(up.name, r.x + 140, r.y + 44);
      ctx.fillStyle = catColors[up.cat] || '#5a3a24';
      ctx.font = 'bold 13px ' + FONT;
      ctx.fillText(catNames[up.cat] || '', r.x + 148, r.y + 74);
      // 收益
      ctx.fillStyle = 'rgba(52,90,62,0.95)';
      ctx.font = 'bold 15px ' + FONT;
      ctx.fillText('＋ ' + up.up, r.x + 140, r.y + 105);
      // 代价
      ctx.fillStyle = 'rgba(150,52,40,0.92)';
      ctx.font = '14px ' + FONT;
      ctx.fillText('－ ' + up.down, r.x + 140, r.y + 134);
      // 路线质变进度：让「再拿一张就质变」在选牌前就能看见
      var prog = core.evolutionProgress ? core.evolutionProgress(up.cat) : null;
      if (prog) {
        var evoTxt;
        var evoColor = 'rgba(130,96,62,0.75)';
        if (prog.done) {
          evoTxt = '已质变 · ' + prog.name;
          evoColor = 'rgba(150,112,42,0.85)';
        } else if (prog.count + 1 >= prog.need) {
          evoTxt = '选此牌 → 立即质变 · ' + prog.name;
          evoColor = 'rgba(141,43,33,0.95)';
        } else {
          evoTxt = '质变 ' + prog.count + '/' + prog.need + ' → ' + prog.name;
        }
        ctx.fillStyle = evoColor;
        ctx.font = 'bold 13px ' + FONT;
        ctx.fillText(evoTxt, r.x + 140, r.y + r.h - 14);
      }
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(130,96,62,0.6)';
      ctx.font = '12px ' + FONT;
      ctx.fillText('点击选择', r.x + r.w - 22, r.y + r.h - 14);
      ctx.restore();
    }
    ctx.restore();
  };

  Renderer.prototype.drawResult = function (app, win) {
    var ctx = this.ctx;
    var core = app.core;
    var rating = core.ratingInfo();
    var letter = rating.letter;
    var ratingColor = letter === 'S' ? '#b3301f' : letter === 'A' ? '#a3342a' : letter === 'B' ? '#8a6a20' : letter === 'C' ? '#6a6a5a' : '#5a4a3a';
    ctx.save();
    ctx.fillStyle = win ? 'rgba(28,22,14,0.62)' : 'rgba(34,14,12,0.70)';
    ctx.fillRect(0, 0, 720, this.logicalH || Config.LOGICAL.height);

    this.drawPanel(90, 300, 540, 780, win ? '突 围 成 功' : '护 幼 失 守');

    ctx.textAlign = 'center';
    ctx.fillStyle = win ? 'rgba(120,88,36,0.95)' : 'rgba(140,44,34,0.95)';
    ctx.font = 'bold 17px ' + FONT;
    ctx.textBaseline = 'middle';
    ctx.fillText(win ? '长坂坡上，银枪破阵，阿斗无恙' : '这一次没守住 · 下面写了差在哪、下次怎么打', 360, 400);
    ctx.fillStyle = 'rgba(110,84,58,0.8)';
    ctx.font = '12px ' + FONT;
    ctx.fillText('难度 ' + (Config.getDifficulty(core.difficultyId).name) + ' · 路线 ' + core.buildRoute().name +
      ' · 进 ' + core.buildTags.attack + ' / 守 ' + core.buildTags.defense + ' / 护 ' + core.buildTags.escort, 360, 426);

    // 评级印章
    ctx.save();
    ctx.fillStyle = ratingColor;
    ctx.globalAlpha = 0.92;
    ctx.beginPath();
    ctx.arc(205, 486, 40, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(248,238,214,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(205, 486, 40, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = '#f8eed8';
    ctx.font = 'bold 46px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText(letter, 205, 488);
    ctx.fillStyle = 'rgba(110,84,58,0.75)';
    ctx.font = '11px ' + FONT;
    ctx.fillText(win ? '通关评级' : '未通关评级', 205, 542);
    ctx.restore();

    // 统计
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(70,50,34,0.92)';
    ctx.font = 'bold 22px ' + FONT;
    ctx.fillText('军功 ' + core.score, 268, 462);
    var t = Math.floor(core.time);
    var mm = Math.floor(t / 60);
    var ss = t % 60;
    ctx.font = '14px ' + FONT;
    ctx.fillStyle = 'rgba(92,70,50,0.85)';
    ctx.fillText('时间 ' + mm + ':' + (ss < 10 ? '0' : '') + ss + '　·　斩敌 ' + core.killCount + '　·　第 ' + core.wave + ' 波', 268, 496);
    ctx.fillText('阿斗 ' + core.adou.hearts + '/' + core.adou.max + ' 命　·　赵云 ' + Math.ceil(core.player.hp) + '/' + core.stats.maxHp, 268, 524);

    // 本地纪录（当前难度）
    var rec = (app.records && app.records[core.difficultyId]) || { best: 0, bestTime: 0, bestRating: '' };
    var fastest = rec.bestTime ? (Math.floor(rec.bestTime / 60) + '分' + (rec.bestTime % 60).toFixed(1) + '秒') : '--';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(96,72,48,0.85)';
    ctx.font = '13px ' + FONT;
    ctx.fillText('本难度纪录：最高军功 ' + rec.best + '　·　最快通关 ' + fastest + '　·　最佳 ' + (rec.bestRating || '--'), 360, 566);

    if (app.newRecord) {
      ctx.fillStyle = 'rgba(163,52,42,0.95)';
      ctx.font = 'bold 16px ' + FONT;
      ctx.fillText('新纪录！', 360, 594);
    }
    // 失败结算：归因 + 差多少 + 「下次这么打」。以前这里对 hp 失败是完全空白的。
    if (!win) this.drawLoseAdvice(core);

    // 护幼成功：把「保住了阿斗」做成结算反馈，而不是只看评级
    if (win) {
      var okEscort = core.adou.hearts >= Math.ceil(core.adou.max * 0.6);
      var bannerColor = okEscort ? 'rgba(141,43,33,0.94)' : 'rgba(92,76,56,0.55)';
      fillRound(ctx, 150, 612, 420, 52, 8, bannerColor);
      ctx.strokeStyle = okEscort ? 'rgba(232,200,120,0.85)' : 'rgba(230,224,210,0.35)';
      ctx.lineWidth = 2;
      roundRect(ctx, 150, 612, 420, 52, 8);
      ctx.stroke();
      ctx.fillStyle = okEscort ? '#f8e8cc' : 'rgba(238,230,214,0.75)';
      ctx.font = 'bold 19px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText((okEscort ? '护幼成功' : '惨胜') + ' · 阿斗 ' + core.adou.hearts + '/' + core.adou.max + ' 命', 360, 630);
      ctx.font = '11px ' + FONT;
      ctx.fillStyle = okEscort ? 'rgba(250,236,210,0.9)' : 'rgba(238,230,214,0.6)';
      ctx.fillText('守营挡刀 ' + (core.interceptCount || 0) + ' 次 · 友军 ' + core.companions.length + ' 名', 360, 652);
    }

    var R = Layout.L.result;
    if (win) {
      this.drawButton(R.restart, '再来一局', { primary: true, sub: 'R 键快速重开' });
      this.drawButton(R.home, '返回首页', { small: true });
      if (!app.adCoinsUsed) {
        this.drawButton({ x: 140, y: 760, w: 440, h: 46 }, '看广告 · 军功翻倍（Mock）', { small: true });
      }
    } else {
      if (!core.reviveUsed) {
        this.drawButton(R.revive, '看广告 · 原地复活（Mock）', { primary: true });
      } else if (!app.adCoinsUsed) {
        this.drawButton(R.adCoins, '看广告 · 军功翻倍（Mock）', { small: true });
      }
      this.drawButton(R.restart, '重新突围', { small: true, sub: 'R 键快速重开' });
      this.drawButton(R.home, '返回首页', { small: true });
    }

    ctx.fillStyle = 'rgba(120,92,64,0.55)';
    ctx.font = '11px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('Mock 商业化：模拟倒计时，不请求真实广告，不产生支付', 360, 1062);
    ctx.restore();
  };

  /** 首局教练：三步（合成 → 出阵 → 回防），事件驱动，走完就不再出现 */
  Renderer.prototype.drawCoach = function (app) {
    if (!app.coach || !app.coach.active) return;
    var text = app.coachText ? app.coachText() : '';
    if (!text) return;
    var ctx = this.ctx;
    var step = (app.coach.step || 0) + 1;
    var total = app.coachTotal || 3;
    var body = '教练 ' + step + '/' + total + ' · ' + text;
    ctx.save();
    ctx.font = 'bold 13px ' + FONT;
    var tw = ctx.measureText(body).width;
    var w = Math.min(660, tw + 44);
    var x = 360 - w / 2;
    var y = 158, h = 32;
    fillRound(ctx, x, y, w, h, 16, 'rgba(30,21,15,0.9)');
    ctx.strokeStyle = 'rgba(232,196,120,0.8)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, x, y, w, h, 16);
    ctx.stroke();
    // 左侧三颗进度点：还剩几步一眼可见
    for (var i = 0; i < total; i++) {
      ctx.beginPath();
      ctx.fillStyle = i < step ? 'rgba(232,196,120,0.95)' : 'rgba(232,196,120,0.28)';
      ctx.arc(x + 15 + i * 9, y + h / 2, 2.6, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = '#f6e7c4';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(body, x + w / 2 + 12, y + h / 2);
    ctx.restore();
  };

  /** 失败结算下半区：谁先倒下 / 差多少 / 下次怎么打（数据来自 core.loseAdvice） */
  Renderer.prototype.drawLoseAdvice = function (core) {
    var advice = core.loseAdvice ? core.loseAdvice() : null;
    if (!advice || !advice.reason) return;
    var ctx = this.ctx;
    var x = 126, y = 606, w = 468, h = 182;
    ctx.save();
    fillRound(ctx, x, y, w, h, 10, 'rgba(250,242,226,0.92)');
    ctx.strokeStyle = 'rgba(120,86,58,0.35)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, x, y, w, h, 10);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(150,44,32,0.95)';
    ctx.font = 'bold 16px ' + FONT;
    ctx.fillText(advice.title, x + 20, y + 26);

    ctx.fillStyle = 'rgba(104,80,56,0.9)';
    ctx.font = '12px ' + FONT;
    ctx.fillText(advice.gap, x + 20, y + 48);

    ctx.strokeStyle = 'rgba(140,108,74,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 20, y + 62);
    ctx.lineTo(x + w - 20, y + 62);
    ctx.stroke();

    ctx.fillStyle = 'rgba(122,88,38,0.95)';
    ctx.font = 'bold 12px ' + FONT;
    ctx.fillText('下次这么打', x + 20, y + 78);

    ctx.fillStyle = 'rgba(66,48,34,0.95)';
    ctx.font = '13px ' + FONT;
    for (var i = 0; i < advice.tips.length && i < 3; i++) {
      ctx.fillText('· ' + advice.tips[i], x + 20, y + 102 + i * 24);
    }
    ctx.restore();
  };

  Renderer.prototype.drawMockAd = function (app) {
    var ctx = this.ctx;
    var ad = app.mockAd;
    ctx.save();
    ctx.fillStyle = 'rgba(12,10,8,0.90)';
    ctx.fillRect(0, 0, 720, this.logicalH || Config.LOGICAL.height);
    this.drawPanel(100, 320, 520, 730, '模拟广告');

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(163,52,42,0.9)';
    ctx.font = 'bold 16px ' + FONT;
    ctx.textBaseline = 'middle';
    ctx.fillText('MOCK · 不接入真实广告 SDK', 360, 428);

    // 播放框
    ctx.fillStyle = 'rgba(52,38,28,0.92)';
    fillRound(ctx, 160, 462, 400, 226, 14, 'rgba(44,32,24,0.92)');
    ctx.strokeStyle = 'rgba(201,151,63,0.6)';
    ctx.lineWidth = 2;
    roundRect(ctx, 160, 462, 400, 226, 14);
    ctx.stroke();

    var remain = Math.max(0, Math.ceil(ad.remain || 0));
    ctx.fillStyle = '#f2e4c4';
    ctx.font = 'bold 46px ' + FONT;
    ctx.fillText(remain > 0 ? String(remain) : '✓', 360, 552);
    ctx.fillStyle = 'rgba(226,200,150,0.8)';
    ctx.font = '15px ' + FONT;
    ctx.fillText(ad.kind === 'revive' ? '复活奖励准备中' : '军功翻倍奖励准备中', 360, 600);

    // 进度条
    ctx.fillStyle = 'rgba(240,230,208,0.25)';
    fillRound(ctx, 200, 632, 320, 8, 4, 'rgba(240,230,208,0.25)');
    fillRound(ctx, 200, 632, 320 * clamp(1 - remain / (ad.total || 3), 0, 1), 8, 4, '#c6973f');

    ctx.fillStyle = 'rgba(120,92,64,0.8)';
    ctx.font = '13px ' + FONT;
    ctx.fillText('真实产品需接入抖音激励视频并校验回调', 360, 724);
    ctx.fillText('此处仅演示商业化占位与奖励发放', 360, 748);

    if (remain <= 0) {
      this.drawButton(Layout.L.mockAd.skip, '领取奖励', { primary: true });
    }
    ctx.restore();
  };

  Renderer.prototype.drawToast = function (app) {
    if (!app.toast || app.toast.t <= 0) return;
    if (app.settingsOpen) return;
    if (app.mockAd && app.mockAd.active) return;
    if (app.core && (app.core.state === 'win' || app.core.state === 'lose' || app.core.state === 'paused')) return;
    var ctx = this.ctx;
    var alpha = clamp(app.toast.t / 0.3, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    var text = app.toast.text;
    ctx.font = '15px ' + FONT;
    var w = Math.min(560, ctx.measureText(text).width + 56);
    fillRound(ctx, 360 - w / 2, 1180, w, 42, 21, 'rgba(42,30,22,0.86)');
    ctx.fillStyle = '#f4e6c8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 360, 1201);
    ctx.restore();
  };

  return { Renderer: Renderer };
});

/**
 * App：屏幕状态机（题名 → 战斗 → 结算）、输入、皮肤切换、广告复活、调试面板、主循环。
 * 战斗数值全部在 core/battle.js；这里只做编排，切皮肤不改动任何战斗字段。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./core/battle.js'),
      require('./core/ads.js'),
      require('./core/shapes.js'),
      require('./core/config.js'),
      require('./render/skins/index.js'),
      require('./render/effects.js'),
      require('./render/scene.js'),
      require('./render/hud.js'),
      require('./render/debug.js')
    );
  } else {
    root.InkLanes = root.InkLanes || {};
    root.InkLanes.App = factory(
      root.InkLanes.Battle,
      root.InkLanes.Ads,
      root.InkLanes.Shapes,
      root.InkLanes.Config,
      root.InkLanes.SkinList,
      root.InkLanes.Effects,
      root.InkLanes.Scene,
      root.InkLanes.Hud,
      root.InkLanes.DebugPanel
    );
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Battle, Ads, Shapes, Config, SkinList, Effects, Scene, Hud, DebugPanel) {
  'use strict';

  var STORAGE_KEY = 'ink-lanes.skin';

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function App(platform, options) {
    options = options || {};
    this.platform = platform;
    this.skins = options.skins || SkinList.list;
    this.time = 0;
    this.acc = 0;
    this.last = platform.now();
    this.cssW = platform.width || 480;
    this.cssH = platform.height || 854;
    this.view = { scale: 1, ox: 0, oy: 0 };
    this.screen = 'title';
    this.drag = null;
    this.keys = { left: false, right: false };
    this.toast = '';
    this.toastT = 0;
    this.adBusy = false;
    this.skinSwitches = 0;
    this.debug = { open: false, showHit: false, slow: false };
    this.acc2 = 0;

    var saved = platform.storage.get(STORAGE_KEY);
    this.skin = this.skins[0];
    for (var i = 0; i < this.skins.length; i++) {
      if (this.skins[i].id === saved) this.skin = this.skins[i];
    }

    this.ads = new Ads(platform, {
      adUnitId: options.adUnitId === undefined ? Config.ADS.adUnitId : options.adUnitId,
      mockDelay: options.mockDelay === undefined ? Config.ADS.mockDelay : options.mockDelay
    });

    this.effects = new Effects();
    this.effects.setSkin(this.skin);
    this.runSeed = options.seed === undefined ? 20261216 : options.seed;
    this.battle = new Battle({ seed: this.runSeed });
    this.battle.setHeroTarget(this.battle.hero.x);
    this.resize(this.cssW, this.cssH);

    this.bgCache = null;
    this.loop = this.loop.bind(this);
    this.onPointer = this.onPointer.bind(this);
    this.onKey = this.onKey.bind(this);
  }

  App.prototype.start = function () {
    var self = this;
    this.platform.onPointer(this.onPointer);
    this.platform.onKey(this.onKey);
    this.platform.onResize(function (w, h) { self.resize(w, h); });
    this.platform.requestFrame(this.loop);
  };

  App.prototype.resize = function (w, h) {
    this.cssW = Math.max(1, w);
    this.cssH = Math.max(1, h);
    var safeTop = this.platform.safeTop || 0;
    var safeBottom = this.platform.safeBottom || 0;
    var availH = Math.max(1, this.cssH - safeTop - safeBottom);
    var scale = Math.min(this.cssW / Shapes.W, availH / Shapes.H);
    this.view = {
      scale: scale,
      ox: (this.cssW - Shapes.W * scale) / 2,
      oy: safeTop + (availH - Shapes.H * scale) / 2
    };
  };

  App.prototype.bleedView = function () {
    var v = this.view;
    var x0 = -v.ox / v.scale;
    var y0 = -v.oy / v.scale;
    var x1 = (this.cssW - v.ox) / v.scale;
    var y1 = (this.cssH - v.oy) / v.scale;
    return { x0: x0, y0: y0, x1: x1, y1: y1, w: x1 - x0, h: y1 - y0 };
  };

  App.prototype.toLogical = function (x, y) {
    return { x: (x - this.view.ox) / this.view.scale, y: (y - this.view.oy) / this.view.scale };
  };

  App.prototype.hit = function (r, x, y, pad) {
    var p = pad === undefined ? 6 : pad;
    return x >= r.x - p && x <= r.x + r.w + p && y >= r.y - p && y <= r.y + r.h + p;
  };

  App.prototype.setSkin = function (skin) {
    if (!skin) return;
    this.skin = skin;
    this.bgCache = null;
    this.effects.setSkin(skin);
    this.platform.storage.set(STORAGE_KEY, skin.id);
    this.skinSwitches++;
    this.toast = '皮肤 · ' + skin.name;
    this.toastT = 1.8;
  };

  App.prototype.switchSkin = function () {
    this.setSkin(SkinList.next(this.skin.id));
  };

  App.prototype.startRun = function (seed) {
    this.runSeed = seed === undefined ? (Date.now() % 1000000000) : seed;
    this.battle = new Battle({ seed: this.runSeed });
    this.battle.setHeroTarget(this.battle.hero.x);
    this.effects.reset();
    this.screen = 'battle';
    this.drag = null;
    this.acc = 0;
    this.toast = '';
    this.toastT = 0;
    this.debug.open = false;
    this.debug.slow = false;
    this.debug.showHit = false;
  };

  App.prototype.showToast = function (text, seconds) {
    this.toast = text;
    this.toastT = seconds === undefined ? 2 : seconds;
  };

  App.prototype.requestRevive = function () {
    var self = this;
    if (this.adBusy || !this.battle || this.battle.reviveUsed) return;
    this.adBusy = true;
    this.ads.show().then(function (res) {
      self.adBusy = false;
      if (res.ok && self.battle.revive()) {
        self.screen = 'battle';
        self.showToast('复活成功 · 4 秒护盾', 2.4);
      } else {
        self.showToast(res.ok ? '复活失败' : '广告未看完，未复活', 2.2);
      }
    }).catch(function () {
      self.adBusy = false;
      self.showToast('广告异常，未复活', 2.2);
    });
  };

  App.prototype.debugAction = function (id) {
    var b = this.battle;
    if (id === 'hit') this.debug.showHit = !this.debug.showHit;
    else if (id === 'slow') this.debug.slow = !this.debug.slow;
    else if (id === 'freeze') b.freeze = !b.freeze;
    else if (id === 'shield') b.shieldUntil = b.shielded() ? 0 : b.time + 9999;
    else if (id === 'wave') b.debugAddWave();
    else if (id === 'left') b.debugSpawnProp('left');
    else if (id === 'right') b.debugSpawnProp('right');
    else if (id === 'clear') b.debugKillAll();
  };

  App.prototype.onPointer = function (p) {
    var pt = this.toLogical(p.x, p.y);
    var x = pt.x;
    var y = pt.y;
    if (this.adBusy) return;

    if (p.type === 'down') {
      if (this.screen === 'title') {
        var tl = Scene.titleLayout();
        for (var i = 0; i < tl.cards.length; i++) {
          if (this.hit(tl.cards[i].rect, x, y, 4)) {
            this.setSkin(this.skins[tl.cards[i].index]);
            return;
          }
        }
        if (this.hit(tl.start, x, y, 0)) this.startRun();
        return;
      }
      if (this.screen === 'battle') {
        var lay = Hud.layout();
        var dlay = DebugPanel.layout(this.debug.open);
        if (this.debug.open) {
          if (this.hit(dlay.close, x, y, 6)) {
            this.debug.open = false;
            return;
          }
          for (var k = 0; k < dlay.items.length; k++) {
            if (this.hit(dlay.items[k].rect, x, y, 2)) {
              this.debugAction(dlay.items[k].id);
              return;
            }
          }
          if (dlay.panel && x >= dlay.panel.x && x <= dlay.panel.x + dlay.panel.w &&
            y >= dlay.panel.y && y <= dlay.panel.y + dlay.panel.h) return;
        }
        if (this.hit(lay.skinButton, x, y, 4)) {
          this.switchSkin();
          return;
        }
        if (this.hit(lay.debugButton, x, y, 4)) {
          this.debug.open = !this.debug.open;
          return;
        }
        this.drag = { offset: this.battle.hero.x - x };
        this.battle.setHeroTarget(x + this.drag.offset);
        return;
      }
      if (this.screen === 'result') {
        var rl = Scene.resultLayout();
        if (this.hit(rl.revive, x, y, 0) && !this.battle.reviveUsed) this.requestRevive();
        else if (this.hit(rl.restart, x, y, 0)) this.startRun();
        else if (this.hit(rl.skin, x, y, 2)) this.switchSkin();
        return;
      }
    }
    if (p.type === 'move' && this.drag && this.screen === 'battle') {
      this.battle.setHeroTarget(x + this.drag.offset);
    }
    if (p.type === 'up') this.drag = null;
  };

  App.prototype.onKey = function (e) {
    if (e.key === 'ArrowLeft') this.keys.left = e.type === 'down';
    else if (e.key === 'ArrowRight') this.keys.right = e.type === 'down';
    else if (e.type === 'down' && (e.key === 's' || e.key === 'S')) this.switchSkin();
    else if (e.type === 'down' && (e.key === 'd' || e.key === 'D')) this.debug.open = !this.debug.open;
    else if (e.type === 'down' && (e.key === 'Enter' || e.key === ' ')) {
      if (this.screen === 'title') this.startRun();
      else if (this.screen === 'result') this.startRun();
    }
  };

  App.prototype.update = function (dt) {
    this.time += dt;
    if (this.toastT > 0) {
      this.toastT -= dt;
      if (this.toastT <= 0) this.toast = '';
    }
    if (this.screen === 'battle') {
      if (this.keys.left) this.battle.moveHeroBy(-Shapes.W * dt);
      if (this.keys.right) this.battle.moveHeroBy(Shapes.W * dt);
      var scale = this.debug.slow ? 0.35 : 1;
      this.acc += dt * scale;
      var step = 1 / 60;
      var guard = 0;
      while (this.acc >= step && guard < 6) {
        this.acc -= step;
        guard++;
        this.battle.update(step);
        var events = this.battle.drainEvents();
        for (var i = 0; i < events.length; i++) this.effects.handleEvent(events[i], this.battle);
        if (this.battle.phase !== 'running') {
          this.screen = 'result';
          break;
        }
      }
      this.effects.update(dt);
    } else if (this.screen === 'result') {
      this.effects.update(dt);
    }
  };

  /** 背景是静态的：按皮肤缓存到离屏画布，避免每帧重画砖石/纸纹/幕布 */
  App.prototype.ensureBackground = function () {
    var margin = 140;
    var cacheScale = 2;
    if (this.bgCache && this.bgCache.key === this.skin.id) return this.bgCache;
    var canvas = this.platform.createCanvas((Shapes.W + margin * 2) * cacheScale, (Shapes.H + margin * 2) * cacheScale);
    var g = canvas.getContext('2d');
    g.setTransform(cacheScale, 0, 0, cacheScale, margin * cacheScale, margin * cacheScale);
    this.skin.drawBackground(g, {
      x0: -margin, y0: -margin, x1: Shapes.W + margin, y1: Shapes.H + margin,
      w: Shapes.W + margin * 2, h: Shapes.H + margin * 2
    }, null, 0);
    this.bgCache = { key: this.skin.id, canvas: canvas, margin: margin };
    return this.bgCache;
  };

  App.prototype.render = function () {
    var ctx = this.platform.ctx;
    var pal = this.skin.palette;
    var v = this.view;
    var view = this.bleedView();
    ctx.save();
    ctx.clearRect(0, 0, this.cssW, this.cssH);
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, this.cssW, this.cssH);
    ctx.translate(v.ox, v.oy);
    ctx.scale(v.scale, v.scale);
    ctx.imageSmoothingEnabled = true;
    var bg = this.ensureBackground();
    ctx.drawImage(bg.canvas, -bg.margin, -bg.margin,
      Shapes.W + bg.margin * 2, Shapes.H + bg.margin * 2);

    if (this.screen === 'title') {
      Scene.drawTitle(ctx, {
        skin: this.skin, skins: this.skins, view: view, time: this.time,
        adLabel: this.ads.describe(), input: this, skipBackground: true
      });
    } else {
      var shake = this.battle.shake;
      ctx.save();
      if (shake > 0.1) {
        ctx.translate(Math.sin(this.time * 90) * shake * 0.5, Math.cos(this.time * 77) * shake * 0.35);
      }
      Scene.drawWorld(ctx, {
        skin: this.skin,
        battle: this.battle,
        effects: this.effects,
        view: view,
        time: this.time,
        showHit: this.debug.showHit,
        skipBackground: true
      });
      ctx.restore();

      Hud.draw(ctx, this.battle, this.skin, {
        time: this.time,
        debugOpen: this.debug.open
      });
      DebugPanel.draw(ctx, this.debug, this.battle, this.skin, this.debug.open);
      if (this.screen === 'result') {
        Scene.drawResult(ctx, {
          battle: this.battle, skin: this.skin, adLabel: this.ads.describe()
        });
      }
    }
    if (this.adBusy) {
      Scene.drawAdOverlay(ctx, { time: this.time, adUnitId: this.ads.adUnitId });
    }
    if (this.toast) Scene.drawToast(ctx, this.toast, 1 - this.toastT / 2, this.skin);

    ctx.restore();
  };

  App.prototype.loop = function (now) {
    var dt = (now - this.last) / 1000;
    this.last = now;
    if (!(dt > 0) || dt > 0.25) dt = 1 / 60;
    this.update(dt);
    this.render();
    this.platform.requestFrame(this.loop);
  };

  App.prototype.snapshot = function () {
    var snap = this.battle.snapshot();
    snap.screen = this.screen;
    snap.skin = this.skin.id;
    snap.skinName = this.skin.name;
    snap.skinSwitches = this.skinSwitches;
    snap.adMode = this.ads.mode;
    snap.adLabel = this.ads.describe();
    snap.adReason = this.ads.reason;
    snap.view = { scale: +this.view.scale.toFixed(4), ox: +this.view.ox.toFixed(2), oy: +this.view.oy.toFixed(2) };
    return snap;
  };

  App.prototype.setSkinById = function (id) {
    for (var i = 0; i < this.skins.length; i++) {
      if (this.skins[i].id === id) {
        this.setSkin(this.skins[i]);
        return true;
      }
    }
    return false;
  };

  return App;
}));

/**
 * 应用层：页面状态、输入、帧循环、存档、离线结算与调试句柄。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./core/config.js'),
      require('./core/economy.js'),
      require('./core/game.js'),
      require('./core/save.js'),
      require('./render/geom.js'),
      require('./render/world.js'),
      require('./render/hud.js')
    );
  } else {
    root.SlapStorm = root.SlapStorm || {};
    root.SlapStorm.App = factory(
      root.SlapStorm.Config,
      root.SlapStorm.Economy,
      root.SlapStorm.Game,
      root.SlapStorm.Save,
      root.SlapStorm.Geom,
      root.SlapStorm.World,
      root.SlapStorm.HUD
    );
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (CONFIG, Economy, Game, Save, Geom, World, HUD) {
  'use strict';

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function nowMs() {
    return Date.now();
  }

  function App(platform, options) {
    options = options || {};
    this.platform = platform;
    this.ctx = platform.ctx;
    this.layout = Geom.makeLayout(platform);
    this.world = new World(platform, this.layout);
    this.hud = new HUD(platform, this.layout);
    this.game = new Game({ seed: options.seed === undefined ? (nowMs() & 0xffffffff) : options.seed });
    this.state = {
      screen: 'title',
      modal: null,
      pressedId: null,
      flash: {},
      toasts: [],
      offline: null,
      time: 0
    };
    this.hold = null;
    this.running = false;
    this.lastFrame = 0;
    this.lastDt = 1 / 60;
    this.saveTimer = 0;
    this.offlineReward = null;
    this.helpFromPause = false;
    this.openingSeeded = false;
    this.sessionStart = nowMs();

    this.load();
    this.bindInput();
  }

  App.prototype.load = function () {
    var data = null;
    try {
      data = Save.read(this.platform.storage, CONFIG.saveKey);
    } catch (error) {
      data = null;
    }
    if (!data) return;
    this.game.loadObject(data);
    var reward = this.game.computeOffline(data.lastSeen, nowMs());
    if (reward) {
      this.game.applyOffline(reward);
      this.offlineReward = reward;
      // 立刻落盘，避免在标题页反复刷新重复领取离线收益
      this.save();
    }
    this.game.drainEvents();
  };

  App.prototype.save = function () {
    try {
      Save.write(this.platform.storage, this.game.serialize(nowMs()), CONFIG.saveKey);
    } catch (error) { /* 存储不可用时静默降级 */ }
  };

  App.prototype.resetProgress = function () {
    this.game.reset({ seed: nowMs() & 0xffffffff });
    this.world = new World(this.platform, this.layout);
    this.state.modal = null;
    this.state.screen = 'play';
    this.state.toasts = [];
    this.state.flash = {};
    this.offlineReward = null;
    this.hold = null;
    this.openingSeeded = false;
    Save.clear(this.platform.storage, CONFIG.saveKey);
    this.pushToast('已重新开始', '金币与升级已清空');
    this.save();
  };

  /* ------------------------------------------------------------------ *
   * 输入
   * ------------------------------------------------------------------ */

  App.prototype.bindInput = function () {
    var self = this;
    this.platform.onPointerDown(function (x, y) { self.onDown(x, y); });
    this.platform.onPointerMove(function (x, y) { self.onMove(x, y); });
    this.platform.onPointerUp(function (x, y) { self.onUp(x, y); });
    this.platform.onResize(function () {
      self.layout = Geom.makeLayout(self.platform);
      self.world.resize(self.layout);
      self.hud.resize(self.layout);
    });
  };

  App.prototype.findButton = function (x, y) {
    var list = this.hud.buttons || [];
    for (var i = list.length - 1; i >= 0; i--) {
      var b = list[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
    }
    return null;
  };

  App.prototype.onDown = function (x, y) {
    var b = this.findButton(x, y);
    if (!b || b.disabled) return;
    this.state.pressedId = b.id;
    if (b.action === 'buy') {
      this.tryBuy(b.data);
      this.hold = { id: b.id, key: b.data, t: 0, next: 0.42 };
    } else if (b.action === 'open') {
      var target = String(b.data || '').replace('open:', '');
      this.openModal(target);
    } else if (b.action === 'start') {
      this.startGame();
    } else if (b.action === 'close') {
      this.closeModal();
    } else if (b.action === 'collect') {
      this.state.offline = null;
      this.state.modal = null;
      this.pushToast('离线收益已入账', this.offlineReward ? '+' + Economy.formatNumber(this.offlineReward.gold) + ' 金币' : '');
      this.offlineReward = null;
      this.save();
    } else if (b.action === 'resume') {
      this.state.modal = null;
    } else if (b.action === 'help') {
      this.helpFromPause = this.state.modal === 'pause';
      this.state.modal = 'help';
    } else if (b.action === 'reset') {
      this.state.modal = 'reset';
    } else if (b.action === 'cancelReset') {
      this.state.modal = 'pause';
    } else if (b.action === 'confirmReset') {
      this.resetProgress();
    } else if (b.action === 'skin') {
      if (this.game.setSkin(b.data)) {
        var def = this.game.skinDef();
        this.pushToast('已装备 ' + def.name, '巴掌外观焕然一新');
      }
    }
  };

  App.prototype.onMove = function () {
    // 目前只需要按下 / 抬起，移动用于未来拖拽扩展
  };

  App.prototype.onUp = function () {
    this.state.pressedId = null;
    this.hold = null;
  };

  App.prototype.openModal = function (name) {
    if (name === 'pause' && this.state.screen !== 'play') return;
    this.state.modal = name;
    this.hold = null;
  };

  App.prototype.closeModal = function () {
    if (this.state.modal === 'help' && this.helpFromPause) {
      this.state.modal = 'pause';
      this.helpFromPause = false;
      return;
    }
    this.state.modal = null;
  };

  App.prototype.startGame = function () {
    if (!this.openingSeeded) {
      this.openingSeeded = true;
      this.game.seedOpeningCrowd();
    }
    this.state.screen = 'play';
    this.state.modal = this.offlineReward ? 'offline' : null;
    if (this.offlineReward) this.state.offline = this.offlineReward;
    this.save();
  };

  App.prototype.tryBuy = function (key) {
    var result = this.game.buy(key);
    if (result.ok) {
      this.state.flash[key] = 0.36;
      this.world.emit({ type: 'upgrade', key: key, level: result.level });
    }
    return result;
  };

  App.prototype.pushToast = function (text, sub) {
    this.state.toasts.push({ text: text, sub: sub || '', t: 0, life: sub ? 2.8 : 2.2 });
    if (this.state.toasts.length > 3) this.state.toasts.shift();
  };

  /* ------------------------------------------------------------------ *
   * 帧循环
   * ------------------------------------------------------------------ */

  App.prototype.start = function () {
    if (this.running) return;
    this.running = true;
    var self = this;
    this.lastFrame = this.platform.now();
    function frame() {
      if (!self.running) return;
      self.frame();
      self.rafId = self.platform.raf(frame);
    }
    this.rafId = this.platform.raf(frame);

    if (this.platform.isTT && typeof tt !== 'undefined') {
      try {
        if (tt.onHide) tt.onHide(function () {
          self.save();
          if (self.state.screen === 'play' && !self.state.modal) self.state.modal = 'pause';
        });
      } catch (error) { /* 兼容旧基础库 */ }
    } else if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) self.save();
      });
      window.addEventListener('pagehide', function () { self.save(); });
      window.addEventListener('keydown', function (event) {
        if (event.key === ' ' || event.key === 'Enter') {
          if (self.state.screen === 'title') self.startGame();
          event.preventDefault();
        } else if (event.key === 'Escape' || event.key === 'p' || event.key === 'P') {
          if (self.state.screen === 'play') {
            self.state.modal = self.state.modal ? null : 'pause';
          }
        }
      });
    }
  };

  App.prototype.stop = function () {
    this.running = false;
    if (this.rafId !== undefined) this.platform.cancelRaf(this.rafId);
  };

  App.prototype.frame = function () {
    var now = this.platform.now();
    var dt = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    if (!isFinite(dt) || dt < 0) dt = 0;
    dt = Math.min(dt, 0.05);
    this.lastDt = dt;
    this.tick(dt);
    this.render();
  };

  App.prototype.tick = function (dt) {
    this.state.time += dt;
    var canStep = this.state.screen === 'play' ? !this.state.modal : this.state.screen === 'title';
    if (this.state.screen === 'title' && this.state.modal) canStep = false;

    if (canStep) {
      this.game.step(dt);
      this.consumeEvents();
    }
    this.world.update(canStep ? dt : 0, this.game);
    this.updateUi(dt);
    this.saveTimer += dt;
    if (this.saveTimer >= 6) {
      this.saveTimer = 0;
      this.save();
    }
  };

  App.prototype.consumeEvents = function () {
    var events = this.game.drainEvents();
    for (var i = 0; i < events.length; i++) {
      var e = events[i];
      this.world.emit(e);
      if (e.type === 'upgrade') {
        this.state.flash[e.key] = 0.36;
      } else if (e.type === 'achievement') {
        this.pushToast('成就达成 · ' + e.name, '金币收益 +' + Math.round(e.bonus * 100) + '%');
      } else if (e.type === 'crowded') {
        this.pushToast('小人挤满了', '升级巴巴掌速度或数量来清场');
      }
    }
  };

  App.prototype.updateUi = function (dt) {
    var i;
    for (var key in this.state.flash) {
      if (!Object.prototype.hasOwnProperty.call(this.state.flash, key)) continue;
      this.state.flash[key] -= dt;
      if (this.state.flash[key] <= 0) delete this.state.flash[key];
    }
    for (i = this.state.toasts.length - 1; i >= 0; i--) {
      this.state.toasts[i].t += dt;
      if (this.state.toasts[i].t >= this.state.toasts[i].life) this.state.toasts.splice(i, 1);
    }
    if (this.hold) {
      this.hold.t += dt;
      if (this.hold.t > 0.4) {
        this.hold.next -= dt;
        if (this.hold.next <= 0) {
          this.hold.next = 0.16;
          this.tryBuy(this.hold.key);
        }
      }
    }
  };

  App.prototype.render = function () {
    var ctx = this.ctx;
    var layout = this.layout;
    ctx.setTransform(this.platform.dpr, 0, 0, this.platform.dpr, 0, 0);
    ctx.clearRect(0, 0, layout.width, layout.height);
    this.world.render(this.game, this.lastDt);
    this.hud.render(this.game, this.state);
  };

  /* ------------------------------------------------------------------ *
   * 调试句柄（自动化测试与截图用，不参与正式玩法）
   * ------------------------------------------------------------------ */

  App.prototype.debug = function () {
    var self = this;
    return {
      app: this,
      game: this.game,
      platform: this.platform,
      state: this.state,
      step: function (seconds) {
        var left = Math.max(0, Number(seconds) || 0);
        var guard = 0;
        while (left > 0 && guard < 60 * 1800) {
          var d = Math.min(1 / 60, left);
          self.game.step(d);
          self.consumeEvents();
          self.world.update(d, self.game);
          self.state.time += d;
          left -= d;
          guard++;
        }
        self.updateUi(0);
        return self.game.snapshot();
      },
      render: function () { self.render(); },
      start: function () { self.startGame(); },
      open: function (name) { self.state.modal = name || null; },
      buy: function (key) { return self.tryBuy(key); },
      addGold: function (n) { self.game.debugAddGold(n); return self.game.gold; },
      spawn: function (type, x, z) {
        var v = self.game.spawnVillager(type || 'normal');
        if (typeof x === 'number') v.x = x;
        if (typeof z === 'number') v.z = z;
        return v;
      },
      setSkin: function (id) { return self.game.setSkin(id); },
      save: function () { self.save(); return true; },
      reset: function () { self.resetProgress(); },
      snapshot: function () { return self.game.snapshot(); },
      buttons: function () { return self.hud.buttons.slice(); }
    };
  };

  return App;
}));

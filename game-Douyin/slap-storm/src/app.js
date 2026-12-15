/**
 * 应用层：标题 → 章节选关 → 关卡 → 结算；多指触摸、点按/长按、音频、存档。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./core/config.js'),
      require('./core/economy.js'),
      require('./core/game.js'),
      require('./core/save.js'),
      require('./core/levels.js'),
      require('./render/geom.js'),
      require('./render/world.js'),
      require('./render/hud.js'),
      require('./audio.js')
    );
  } else {
    root.SlapStorm = root.SlapStorm || {};
    root.SlapStorm.App = factory(
      root.SlapStorm.Config,
      root.SlapStorm.Economy,
      root.SlapStorm.Game,
      root.SlapStorm.Save,
      root.SlapStorm.Levels,
      root.SlapStorm.Geom,
      root.SlapStorm.World,
      root.SlapStorm.HUD,
      root.SlapStorm.Audio
    );
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (CONFIG, Economy, Game, Save, Levels, Geom, World, HUD, Audio) {
  'use strict';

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
    this.audio = new Audio(platform);
    this.state = {
      screen: 'title',
      modal: null,
      pressedId: null,
      flash: {},
      toasts: [],
      offline: null,
      time: 0,
      selectedLevel: 0,
      levelResult: null,
      aim: null,
      mute: false,
      freeze: 0
    };
    this.hold = null;
    this.pointers = {};
    this.pointerSeq = 1;
    this.running = false;
    this.lastFrame = 0;
    this.lastDt = 1 / 60;
    this.saveTimer = 0;
    this.offlineReward = null;
    this.helpFromPause = false;
    this.openingSeeded = false;
    this.energyWarnAt = 0;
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
    this.state.selectedLevel = Math.max(0, Math.min(Levels.count - 1, this.game.progress.unlocked - 1));
    this.state.mute = !!data.audioMuted;
    this.audio.setMuted(this.state.mute);
    var reward = this.game.computeOffline(data.lastSeen, nowMs());
    if (reward) {
      this.game.applyOffline(reward);
      this.offlineReward = reward;
      this.save();
    }
    this.game.drainEvents();
  };

  App.prototype.save = function () {
    try {
      var data = this.game.serialize(nowMs());
      data.audioMuted = !!this.state.mute;
      Save.write(this.platform.storage, data, CONFIG.saveKey);
    } catch (error) { /* 存储不可用时静默降级 */ }
  };

  App.prototype.resetProgress = function () {
    this.game.reset({ seed: nowMs() & 0xffffffff });
    this.world = new World(this.platform, this.layout);
    this.state.modal = null;
    this.state.screen = 'levels';
    this.state.toasts = [];
    this.state.flash = {};
    this.state.selectedLevel = 0;
    this.state.levelResult = null;
    this.offlineReward = null;
    this.hold = null;
    this.pointers = {};
    this.openingSeeded = false;
    Save.clear(this.platform.storage, CONFIG.saveKey);
    this.pushToast('已重新开始', '金币、升级与关卡进度已清空');
    this.save();
  };

  /* ------------------------------------------------------------------ *
   * 输入
   * ------------------------------------------------------------------ */

  App.prototype.bindInput = function () {
    var self = this;
    this.platform.onPointerDown(function (x, y, id) { self.onDown(x, y, id); });
    this.platform.onPointerMove(function (x, y, id) { self.onMove(x, y, id); });
    this.platform.onPointerUp(function (x, y, id) { self.onUp(x, y, id); });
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

  App.prototype.onDown = function (x, y, id) {
    id = id === undefined ? 1 : id;
    this.audio.unlock();
    var b = this.findButton(x, y);
    if (b) {
      this.pointers[id] = { mode: 'ui' };
      if (b.disabled) return;
      this.state.pressedId = b.id;
      this.handleAction(b);
      return;
    }
    if (this.state.screen === 'play' && !this.state.modal &&
        this.game.mode === 'level' && this.game.levelState === 'playing') {
      this.pointers[id] = { mode: 'arena', x: x, y: y, start: this.state.time, charged: false };
      this.updateAim();
    } else {
      this.pointers[id] = { mode: 'bg' };
    }
  };

  App.prototype.onMove = function (x, y, id) {
    id = id === undefined ? 1 : id;
    var p = this.pointers[id];
    if (!p || p.mode !== 'arena') return;
    p.x = x;
    p.y = y;
    this.updateAim();
  };

  App.prototype.onUp = function (x, y, id) {
    id = id === undefined ? 1 : id;
    var p = this.pointers[id];
    delete this.pointers[id];
    this.state.pressedId = null;
    this.hold = null;
    if (p && p.mode === 'arena') {
      var held = Math.max(0, this.state.time - p.start);
      var power = held >= CONFIG.manual.holdTime ? 2 : 1;
      this.doManual(x, y, power);
    }
    this.updateAim();
  };

  App.prototype.updateAim = function () {
    var chosen = null;
    for (var key in this.pointers) {
      if (!Object.prototype.hasOwnProperty.call(this.pointers, key)) continue;
      var p = this.pointers[key];
      if (p.mode === 'arena') {
        chosen = p;
        break;
      }
    }
    if (!chosen) {
      this.state.aim = null;
      return;
    }
    var world = this.layout.camera.unprojectGround(chosen.x, chosen.y);
    var held = Math.max(0, this.state.time - chosen.start);
    this.state.aim = {
      x: world.x,
      z: world.z,
      sx: chosen.x,
      sy: chosen.y,
      held: held,
      charged: held >= CONFIG.manual.holdTime
    };
  };

  App.prototype.doManual = function (sx, sy, power) {
    var aim = this.state.aim;
    var world = aim && aim.sx === sx && aim.sy === sy
      ? aim
      : this.layout.camera.unprojectGround(sx, sy);
    var cost = power === 2 ? CONFIG.manual.heavyCost : CONFIG.manual.lightCost;
    if (this.game.manualEnergy < cost) {
      if (this.state.time - this.energyWarnAt > 1.2) {
        this.energyWarnAt = this.state.time;
        this.pushToast('掌力不足', '等掌力格恢复，或升级巴掌自动清场');
      }
      return null;
    }
    var result = this.game.manualSlap(world.x, world.z, power);
    if (result.ok) {
      this.audio.play(power === 2 ? 'slap' : 'tap');
      this.consumeEvents();
    }
    return result;
  };

  App.prototype.handleAction = function (b) {
    if (b.action === 'buy') {
      this.tryBuy(b.data);
      this.hold = { id: b.id, key: b.data, t: 0, next: 0.42 };
    } else if (b.action === 'open') {
      var target = String(b.data || '').replace('open:', '');
      this.openModal(target);
    } else if (b.action === 'start') {
      this.toLevels();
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
      this.state.modal = this.state.screen === 'play' ? 'pause' : null;
    } else if (b.action === 'confirmReset') {
      this.resetProgress();
    } else if (b.action === 'skin') {
      if (this.game.setSkin(b.data)) {
        var def = this.game.skinDef();
        this.pushToast('已装备 ' + def.name, '巴掌外观焕然一新');
      }
    } else if (b.action === 'level') {
      this.startLevel(Number(b.data));
    } else if (b.action === 'backTitle') {
      this.state.screen = 'title';
      this.state.modal = null;
      this.game.startEndless();
    } else if (b.action === 'toLevels') {
      this.toLevels();
    } else if (b.action === 'retry') {
      this.startLevel(this.state.levelResult ? this.state.levelResult.index : this.state.selectedLevel);
    } else if (b.action === 'next') {
      var next = this.state.levelResult ? this.state.levelResult.index + 1 : this.state.selectedLevel + 1;
      this.startLevel(Math.min(Levels.count - 1, next));
    } else if (b.action === 'mute') {
      this.state.mute = this.audio.toggle();
      this.pushToast(this.state.mute ? '已静音' : '已开启音效', '拍击 / 暴击 / 升级 / 通关 / 失败');
      this.save();
    }
  };

  App.prototype.openModal = function (name) {
    if (name === 'pause' && this.state.screen !== 'play') return;
    this.state.modal = name;
    this.hold = null;
    this.pointers = {};
    this.state.aim = null;
  };

  App.prototype.closeModal = function () {
    if (this.state.modal === 'help' && this.helpFromPause) {
      this.state.modal = 'pause';
      this.helpFromPause = false;
      return;
    }
    this.state.modal = null;
  };

  App.prototype.toLevels = function () {
    this.state.screen = 'levels';
    this.state.modal = this.offlineReward ? 'offline' : null;
    if (this.offlineReward) this.state.offline = this.offlineReward;
    this.state.selectedLevel = Math.max(0, this.game.progress.unlocked - 1);
    this.game.startEndless();
    this.save();
  };

  App.prototype.startLevel = function (index) {
    var result = this.game.startLevel(index);
    if (!result.ok) {
      this.pushToast('关卡未解锁', '先通关上一关');
      return false;
    }
    this.audio.unlock();
    this.state.screen = 'play';
    this.state.modal = null;
    this.state.levelResult = null;
    this.state.selectedLevel = index;
    this.state.aim = null;
    this.pointers = {};
    this.hold = null;
    this.pushToast('第 ' + result.level.id + ' 关 · ' + result.level.name,
      result.level.kind === 'boss' ? '击败 Boss 即可通关' :
        (result.level.kind === 'challenge' ? '限时目标：' + Economy.formatNumber(this.game.goalTarget()) + ' 金币' :
          '目标：拍扁 ' + this.game.goalTarget() + ' 个小人'));
    if (result.level.kind === 'boss') this.audio.play('boss');
    this.save();
    return true;
  };

  App.prototype.tryBuy = function (key) {
    var result = this.game.buy(key);
    if (result.ok) {
      this.state.flash[key] = 0.36;
      this.consumeEvents();
    }
    return result;
  };

  // 兼容旧入口 / ?play=1 参数：直接进入章节选关
  App.prototype.startGame = function () {
    this.toLevels();
    return true;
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
          if (self.state.screen === 'title') self.toLevels();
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
    if (this.state.freeze > 0) {
      this.state.freeze = Math.max(0, this.state.freeze - dt);
    }
    var canStep = false;
    if (this.state.screen === 'title') canStep = !this.state.modal;
    else if (this.state.screen === 'play') canStep = !this.state.modal && this.state.freeze <= 0;
    if (canStep) {
      this.game.step(dt);
      this.consumeEvents();
    }
    this.world.update(canStep ? dt : (this.state.screen === 'play' ? dt : 0), this.game);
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
        this.audio.play('upgrade');
      } else if (e.type === 'achievement') {
        this.pushToast('成就达成 · ' + e.name, '金币收益 +' + Math.round(e.bonus * 100) + '%');
        this.audio.play('upgrade');
      } else if (e.type === 'crowded') {
        this.pushToast('小人挤满了', '升级巴巴掌速度或数量来清场');
      } else if (e.type === 'kill' && e.crit) {
        this.audio.play('crit');
        this.state.freeze = Math.max(this.state.freeze, 0.045);
      } else if (e.type === 'slap') {
        if (!e.empty) this.audio.play('slap');
      } else if (e.type === 'manual') {
        if (e.hits > 0) this.audio.play('slap');
      } else if (e.type === 'bossSpawn') {
        this.pushToast('Boss 登场', '别让它走到台前');
        this.audio.play('boss');
        this.state.freeze = Math.max(this.state.freeze, 0.08);
      } else if (e.type === 'bossDown') {
        this.audio.play('crit');
        this.state.freeze = Math.max(this.state.freeze, 0.12);
      } else if (e.type === 'phase') {
        this.pushToast('第 ' + (e.index + 1) + ' 波 · ' + e.tag, e.rest ? '喘息波：金币 ×1.45' : '密度与速度变化');
      } else if (e.type === 'levelClear') {
        this.state.modal = 'clear';
        this.state.levelResult = e;
        this.audio.play('clear');
        this.pushToast('通关！', '获得 ' + Economy.formatNumber(e.reward) + ' 金币');
        this.save();
      } else if (e.type === 'levelFail') {
        this.state.modal = 'fail';
        this.state.levelResult = e;
        this.audio.play('fail');
        this.save();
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
    this.updateAim();
  };

  App.prototype.render = function () {
    var ctx = this.ctx;
    var layout = this.layout;
    ctx.setTransform(this.platform.dpr, 0, 0, this.platform.dpr, 0, 0);
    ctx.clearRect(0, 0, layout.width, layout.height);
    this.world.render(this.game, this.lastDt, this.state);
    this.hud.render(this.game, this.state);
  };

  /* ------------------------------------------------------------------ *
   * 调试句柄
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
      start: function () { self.toLevels(); },
      startLevel: function (index) { return self.startLevel(index); },
      toLevels: function () { self.toLevels(); },
      open: function (name) { self.state.modal = name || null; },
      buy: function (key) { return self.tryBuy(key); },
      addGold: function (n) { self.game.debugAddGold(n); return self.game.gold; },
      manual: function (x, z, power) {
        self.audio.unlock();
        var result = self.game.manualSlap(x, z, power || 1);
        if (result.ok) self.consumeEvents();
        return result;
      },
      tapAt: function (x, y) {
        self.onDown(x, y, 99);
        self.onUp(x, y, 99);
      },
      holdAt: function (x, y, seconds) {
        self.onDown(x, y, 98);
        var n = Math.max(1, Math.floor((seconds || 0.5) * 60));
        for (var i = 0; i < n; i++) self.tick(1 / 60);
        self.onUp(x, y, 98);
      },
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
      buttons: function () { return self.hud.buttons.slice(); },
      unlockAll: function () {
        self.game.progress.unlocked = Levels.count;
        return true;
      }
    };
  };

  return App;
}));

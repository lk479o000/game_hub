/**
 * 应用层：屏幕状态机 + 输入 + 帧循环 + 音效/特效编排。
 * 规则在 core/battle.js，画面在 render/，这里只做接线。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory({
      Platform: require('./platform.js'),
      Audio: require('./audio.js'),
      Battle: require('./core/battle.js'),
      Levels: require('./core/levels.js'),
      Units: require('./core/units.js'),
      Save: require('./core/save.js'),
      Layout: require('./render/layout.js'),
      Field: require('./render/field.js'),
      Hud: require('./render/hud.js')
    });
  } else {
    root.ZiBing = root.ZiBing || {};
    root.ZiBing.App = factory({
      Platform: root.ZiBing.Platform,
      Audio: root.ZiBing.Audio,
      Battle: root.ZiBing.Battle,
      Levels: root.ZiBing.Levels,
      Units: root.ZiBing.Units,
      Save: root.ZiBing.Save,
      Layout: root.ZiBing.Layout,
      Field: root.ZiBing.Field,
      Hud: root.ZiBing.Hud
    });
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (M) {
  'use strict';

  var L = M.Layout;

  function App(platform) {
    this.platform = platform;
    this.ctx = platform.ctx;
    this.audio = new M.Audio(platform);
    this.battle = new M.Battle();
    this.level = null;
    this.screen = 'title';
    this.effects = [];
    this.save = M.Save.load(platform.storage);
    this.audio.muted = !!this.save.muted;
    this.ui = { selected: null, drag: null, press: null, toast: null };
    this.stats = this.emptyStats();
    this.view = { scale: 1, offX: 0, offY: 0, dpr: 1 };
    this.time = 0;
    this.last = 0;
    this.running = false;
    this.buttons = {};
    this.menuTime = 0;
    this.levelRects = [];
    this.resultButtons = [];
    this.pauseButtons = [];
    this.pendingLevel = null;
    this.frameCount = 0;
  }

  App.prototype.emptyStats = function () {
    return { deploys: 0, merges: 0, upgrades: 0, captures: 0, kills: 0, time: 0, playerBase: 0, playerBaseMax: 1 };
  };

  App.prototype.start = function () {
    var self = this;
    this.platform.onPointer(
      function (x, y) { self.onDown(x, y); },
      function (x, y) { self.onMove(x, y); },
      function (x, y) { self.onUp(x, y); }
    );
    this.platform.onResize(function () { self.resize(); });
    this.resize();
    this.running = true;
    this.last = this.platform.now();
    var loop = function () {
      var now = self.platform.now();
      var dt = Math.min(0.05, Math.max(0, (now - self.last) / 1000));
      self.last = now;
      self.update(dt);
      self.render();
      if (self.running) self.platform.raf(loop);
    };
    this.platform.raf(loop);
  };

  App.prototype.resize = function () {
    var p = this.platform;
    var scale = Math.min(p.width / L.W, p.height / L.H);
    this.view = {
      scale: scale,
      offX: (p.width - L.W * scale) / 2,
      offY: (p.height - L.H * scale) / 2,
      dpr: p.dpr || 1
    };
  };

  function toDesign(view, x, y) {
    return { x: (x - view.offX) / view.scale, y: (y - view.offY) / view.scale };
  }

  App.prototype.goto = function (screen) {
    this.screen = screen;
    this.ui.press = null;
    this.ui.drag = null;
  };

  App.prototype.startLevel = function (id, seed) {
    var level = M.Levels.get(id);
    if (!level) return false;
    this.level = level;
    this.battle.reset(level, seed === undefined ? (id * 7919 + 13) : seed);
    this.stats = this.emptyStats();
    this.effects.length = 0;
    this.ui.selected = null;
    this.ui.drag = null;
    this.ui.toast = null;
    this.paused = false;
    this.goto('battle');
    this.audio.unlock();
    return true;
  };

  /** 把战斗事件翻译成音效 + 特效 + 统计。 */
  App.prototype.onEvents = function (events) {
    for (var i = 0; i < events.length; i++) {
      var e = events[i];
      if (e.type === 'hit') {
        this.addEffect({ type: 'hit', x: e.x, lane: e.lane, dur: 0.32, seed: (e.id || 1) * 1.7 });
        this.audio.play('hit');
      } else if (e.type === 'kill') {
        this.audio.play('kill');
      } else if (e.type === 'merge') {
        this.addEffect({ type: 'merge', x: e.x, lane: e.lane, dur: 0.55 });
        this.audio.play('merge');
        this.stats.merges++;
      } else if (e.type === 'capture') {
        this.addEffect({ type: 'capture', x: e.x, lane: 1, dur: 0.9, side: e.side });
        this.audio.play('capture');
        this.platform.vibrate(28);
        if (e.side === 'player') this.stats.captures++;
      } else if (e.type === 'fireOil') {
        this.addEffect({ type: 'fireOil', x: e.x, lane: e.lane, dur: 0.7, seed: e.x });
        this.audio.play('hit');
      } else if (e.type === 'baseHit') {
        this.addEffect({ type: 'baseHit', x: e.x, lane: 2, dur: 0.5 });
        this.audio.play('hit');
        this.platform.vibrate(12);
      } else if (e.type === 'shot') {
        this.audio.play('arrow');
      } else if (e.type === 'deploy') {
        this.stats.deploys++;
        this.audio.play('deploy');
      } else if (e.type === 'upgrade') {
        this.stats.upgrades++;
        this.audio.play('upgrade');
      } else if (e.type === 'skill') {
        this.audio.play('skill');
        this.platform.vibrate(30);
      } else if (e.type === 'win' || e.type === 'lose') {
        this.finish(e.type === 'win');
      }
    }
  };

  App.prototype.addEffect = function (e) {
    e.t = 0;
    this.effects.push(e);
    if (this.effects.length > 48) this.effects.shift();
  };

  App.prototype.finish = function (win) {
    var b = this.battle;
    this.stats.time = b.time;
    this.stats.playerBase = b.sides.player.baseHp;
    this.stats.playerBaseMax = b.sides.player.baseMaxHp;
    this.stats.kills = b.sides.player.kills;
    if (win) {
      var id = this.level.id;
      this.save.cleared = Math.max(this.save.cleared, id);
      var ratio = b.sides.player.baseHp / b.sides.player.baseMaxHp;
      var stars = ratio >= 0.8 ? 3 : ratio >= 0.5 ? 2 : 1;
      if (!this.save.stars) this.save.stars = [];
      this.save.stars[id - 1] = Math.max(this.save.stars[id - 1] || 0, stars);
      this.save.totalKills = (this.save.totalKills || 0) + b.sides.player.kills;
      M.Save.save(this.platform.storage, this.save);
    }
    this.audio.play(win ? 'win' : 'lose');
    this.platform.vibrate(win ? 40 : 60);
    this.goto('result');
  };

  App.prototype.update = function (dt) {
    this.time += dt;
    if (this.screen === 'battle' && !this.paused) {
      var events = this.battle.update(dt);
      this.onEvents(events);
      for (var i = this.effects.length - 1; i >= 0; i--) {
        this.effects[i].t += dt;
        if (this.effects[i].t >= this.effects[i].dur) this.effects.splice(i, 1);
      }
      if (this.ui.toast) {
        this.ui.toast.t += dt;
        if (this.ui.toast.t > 1.6) this.ui.toast = null;
      }
    } else {
      this.menuTime += dt;
    }
    this.frameCount++;
  };

  App.prototype.render = function () {
    var ctx = this.ctx;
    var p = this.platform;
    var v = this.view;
    ctx.setTransform(p.dpr, 0, 0, p.dpr, 0, 0);
    ctx.fillStyle = '#14100c';
    ctx.fillRect(0, 0, p.width, p.height);
    ctx.setTransform(p.dpr * v.scale, 0, 0, p.dpr * v.scale, p.dpr * v.offX, p.dpr * v.offY);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, L.W, L.H);
    ctx.clip();

    if (this.screen === 'title') {
      this.buttons.title = M.Hud.drawTitle(ctx, this.ui, this.menuTime, this.save);
    } else if (this.screen === 'levels') {
      var res = M.Hud.drawLevels(ctx, this.save, this.menuTime);
      this.levelRects = res.levels;
      this.buttons.back = res.back;
    } else if (this.screen === 'battle' || this.screen === 'pause' || this.screen === 'result') {
      M.Field.draw(ctx, this.battle, this.time, this.effects);
      M.Hud.drawBattle(ctx, this.battle, this.level, this.ui, this.time, this.effects);
      this.drawDragHint(ctx);
      if (this.screen === 'battle') this.drawToast(ctx);
      if (this.screen === 'pause') this.pauseButtons = M.Hud.drawPause(ctx);
      if (this.screen === 'result') {
        this.resultButtons = M.Hud.drawResult(ctx, this.battle.status === 'win', this.stats, this.level, this.level.id < M.Levels.count());
      }
    }
    ctx.restore();
  };

  App.prototype.drawDragHint = function (ctx) {
    if (!this.ui.drag || !this.ui.drag.active) return;
    var lane = L.laneAt(this.ui.drag.y);
    if (lane < 0) return;
    var y = L.lane(lane);
    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = '#1b1512';
    ctx.fillRect(L.field.left, y - 40, L.field.right - L.field.left, 76);
    ctx.restore();
    ctx.strokeStyle = 'rgba(27,21,18,0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(L.field.left, y + 36);
    ctx.lineTo(L.field.right, y + 36);
    ctx.stroke();
  };

  App.prototype.drawToast = function (ctx) {
    if (!this.ui.toast) return;
    var t = this.ui.toast;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t.t / 1.6);
    var w = Math.max(120, t.text.length * 13 + 24);
    ctx.fillStyle = 'rgba(20,16,12,0.86)';
    M.Hud.roundRect(ctx, (L.W - w) / 2, 566, w, 34, 8);
    ctx.fill();
    M.Hud.text(ctx, t.text, L.W / 2, 588, 13, '#f2e9d6', 'center', 600);
    ctx.restore();
  };

  App.prototype.toast = function (msg) {
    this.ui.toast = { text: msg, t: 0 };
  };

  // ---------- 输入 ----------

  App.prototype.onDown = function (cssX, cssY) {
    var p = toDesign(this.view, cssX, cssY);
    this.audio.unlock();
    this.ui.press = { x: p.x, y: p.y, dragFrom: null };

    if (this.screen === 'title') {
      if (M.Hud && this.buttons.title && L.hit(this.buttons.title, p.x, p.y)) {
        this.audio.play('tap');
        this.goto('levels');
      }
      return;
    }
    if (this.screen === 'levels') {
      for (var i = 0; i < this.levelRects.length; i++) {
        if (L.hit(this.levelRects[i], p.x, p.y)) {
          if (this.levelRects[i].locked) {
            this.audio.play('tap');
            return;
          }
          this.audio.play('tap');
          this.startLevel(this.levelRects[i].index + 1);
          return;
        }
      }
      if (this.buttons.back && L.hit(this.buttons.back, p.x, p.y)) {
        this.audio.play('tap');
        this.goto('title');
      }
      return;
    }
    if (this.screen === 'pause') {
      this.handlePanelButtons(this.pauseButtons, p, 'pause');
      return;
    }
    if (this.screen === 'result') {
      this.handlePanelButtons(this.resultButtons, p, 'result');
      return;
    }
    if (this.screen !== 'battle') return;

    // 暂停
    if (L.hit(L.pauseBtn, p.x, p.y)) {
      this.audio.play('tap');
      this.goto('pause');
      return;
    }
    // 战法
    if (L.hit(L.skillBtn, p.x, p.y)) {
      if (this.battle.skill()) this.audio.play('skill');
      else this.toast(this.battle.sides.player.ink < 8 ? '墨不足（需 8）' : '擂鼓冷却中');
      return;
    }
    // 兵牌
    var keys = this.battle.availableKeys();
    var rects = L.cards(keys.length);
    for (var k = 0; k < rects.length; k++) {
      if (!L.hit(rects[k], p.x, p.y)) continue;
      var key = keys[k];
      var ub = L.upgradeButton(rects[k]);
      if (L.hit(ub, p.x, p.y)) {
        if (this.battle.upgrade(key)) this.audio.play('upgrade');
        else this.toast(this.battle.upgradeLevel(key) >= 4 ? '已满级' : '墨不足（需 ' + this.battle.upgradeCost(key) + '）');
        return;
      }
      this.ui.press.wasSelected = this.ui.selected === key;
      this.ui.selected = key;
      this.ui.press.dragFrom = key;
      this.audio.play('tap');
      return;
    }
    // 点兵道出兵
    if (L.inField(p.x, p.y)) {
      var lane = L.laneAt(p.y);
      if (lane >= 0 && this.ui.selected) this.deploySelected(lane);
    }
  };

  App.prototype.onMove = function (cssX, cssY) {
    var p = toDesign(this.view, cssX, cssY);
    if (this.screen !== 'battle' || !this.ui.press || !this.ui.press.dragFrom) return;
    var dx = p.x - this.ui.press.x;
    var dy = p.y - this.ui.press.y;
    if (Math.sqrt(dx * dx + dy * dy) < 14 && !(this.ui.drag && this.ui.drag.active)) return;
    this.ui.drag = { key: this.ui.press.dragFrom, x: p.x, y: p.y, active: true };
  };

  App.prototype.onUp = function (cssX, cssY) {
    var p = toDesign(this.view, cssX, cssY);
    var press = this.ui.press;
    if (this.screen === 'battle' && this.ui.drag && this.ui.drag.active) {
      var lane = L.laneAt(p.y);
      if (lane >= 0 && L.inField(p.x, p.y)) this.deploySelected(lane, this.ui.drag.key);
    } else if (press && press.dragFrom && press.wasSelected) {
      // 再点一次已选中的兵牌 = 取消选择
      this.ui.selected = null;
    }
    this.ui.drag = null;
    this.ui.press = null;
  };

  App.prototype.deploySelected = function (lane, explicitKey) {
    var key = explicitKey || this.ui.selected;
    if (!key) return;
    if (this.battle.deploy(key, lane)) {
      // 出兵后保留选中，方便连点
      this.audio.play('deploy');
    } else {
      var t = M.Units.def(key);
      this.toast(t && this.battle.sides.player.supply < t.cost ? '兵符不足' : '冷却中');
    }
  };

  App.prototype.handlePanelButtons = function (rects, p, mode) {
    if (!rects) return;
    for (var i = 0; i < rects.length; i++) {
      if (!L.hit(rects[i], p.x, p.y)) continue;
      this.audio.play('tap');
      if (mode === 'pause') {
        if (i === 0) this.goto('battle');
        else if (i === 1) this.startLevel(this.level.id);
        else this.goto('levels');
      } else {
        var win = this.battle.status === 'win';
        if (win && this.level.id < M.Levels.count()) {
          if (i === 0) this.startLevel(this.level.id + 1);
          else if (i === 1) this.startLevel(this.level.id);
          else this.goto('levels');
        } else {
          if (i === 0) this.startLevel(this.level.id);
          else this.goto('levels');
        }
      }
      return;
    }
  };

  App.prototype.debug = function () {
    return {
      screen: this.screen,
      level: this.level ? this.level.id : null,
      status: this.battle.status,
      time: this.battle.time,
      playerBase: this.battle.sides.player.baseHp,
      enemyBase: this.battle.sides.enemy.baseHp,
      units: this.battle.units.length,
      supply: this.battle.sides.player.supply,
      ink: this.battle.sides.player.ink,
      forts: this.battle.forts.map(function (f) { return f.owner; }),
      stats: this.stats,
      paused: !!this.paused,
      save: this.save,
      effects: this.effects.length
    };
  };

  /** 供测试/调试直接驱动（不经过触摸）。 */
  App.prototype.forceDeploy = function (key, lane) {
    return this.battle.deploy(key, lane);
  };

  /**
   * 以固定步长推进 N 秒（不依赖真实时间），用于无头截图与 E2E 断言。
   * withBot=true 时用一个固定策略自动出兵，画面里才会有兵。
   */
  App.prototype.stepFor = function (seconds, withBot) {
    var steps = Math.round(seconds * 60);
    for (var i = 0; i < steps; i++) {
      if (withBot && this.screen === 'battle') this.botStep(i);
      this.update(1 / 60);
      if (this.screen !== 'battle') break;
    }
    return this.debug();
  };

  App.prototype.botStep = function (i) {
    if (i % 24 !== 0) return;
    var b = this.battle;
    var keys = b.availableKeys();
    var s = b.sides.player;
    if (!keys.length) return;
    // 升级优先
    var upOrder = ['zu', 'dao', 'gong', 'jia', 'jiang'];
    for (var u = 0; u < upOrder.length; u++) {
      var k = upOrder[u];
      if (keys.indexOf(k) < 0) continue;
      if (s.ink >= b.upgradeCost(k) && b.upgradeLevel(k) < 4) {
        b.upgrade(k);
        break;
      }
    }
    var loads = [0, 0, 0];
    for (var n = 0; n < b.units.length; n++) {
      var un = b.units[n];
      if (un.side === 'player' && !un.dead) loads[un.lane]++;
    }
    var lane = 0;
    for (var l = 1; l < 3; l++) if (loads[l] < loads[lane]) lane = l;
    var order = i % 72 === 48 ? ['gong', 'dao', 'zu', 'jia'] : ['zu', 'dao', 'jia', 'gong'];
    for (var o = 0; o < order.length; o++) {
      if (keys.indexOf(order[o]) < 0) continue;
      if (b.canDeploy(order[o], 'player')) {
        b.deploy(order[o], lane);
        break;
      }
    }
    if (b.sides.player.ink >= 8 && b.sides.player.skillCd <= 0) b.skill();
  };

  return App;
}));

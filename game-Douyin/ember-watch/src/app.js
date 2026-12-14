/**
 * 应用状态机：开始页 / 引导 / 游玩 / 暂停 / 结算，输入与事件反馈。
 * 平台差异（canvas、触摸、存储、震动、声音）全部由 adapter 提供。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./core/config'),
      require('./core/battle'),
      require('./render/layout'),
      require('./render/effects'),
      require('./render/painter')
    );
  } else {
    root.EmberWatch = root.EmberWatch || {};
    root.EmberWatch.App = factory(
      root.EmberWatch.Config,
      root.EmberWatch.Battle,
      root.EmberWatch.Layout,
      root.EmberWatch.Effects,
      root.EmberWatch.Painter
    );
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (C, Battle, UI, Effects, Painter) {
  'use strict';

  var STORAGE_BEST = 'ember:best';
  var STORAGE_MUTED = 'ember:muted';
  var STORAGE_GUIDE = 'ember:guide';

  var REJECT_TEXT = {
    coins: '余烬币不足',
    occupied: '这格已经有守夜符了',
    campfire: '篝火格不能放符印',
    type: '需要同种符印才能合成',
    level: '需要同阶符印才能合成',
    max: '已经是最高阶了',
    horn: '号角还在冷却',
    invalid: '这里放不了',
    ended: '这一局已经结束了'
  };

  function App(adapter) {
    this.adapter = adapter;
    this.ctx = adapter.ctx;
    this.screen = 'start';
    this.battle = null;
    this.time = 0;
    this.speed = 1;
    this.paused = false;
    this.selection = null;
    this.press = null;
    this.drag = null;
    this.hoverCell = -1;
    this.effects = new Effects();
    this.toast = null;
    this.endTimer = 0;
    this.lastSummary = null;
    this.isNewBest = false;
    this.tipStage = 0;
    this.hitFlashes = {};
    this.attackAnims = {};
    this.heroPulse = null;
    this.view = { scale: 1, offsetX: 0, offsetY: 0 };
    this.lastTimestamp = 0;
    this.running = false;

    this.best = this.readNumber(STORAGE_BEST, 0);
    this.muted = this.adapter.storage.get(STORAGE_MUTED) === '1';
    this.guideSeen = this.adapter.storage.get(STORAGE_GUIDE) === '1';
    if (this.adapter.sound && this.adapter.sound.setMuted) {
      this.adapter.sound.setMuted(this.muted);
    }
  }

  /* ------------------------------ 生命周期 ------------------------------ */

  App.prototype.start = function () {
    var self = this;
    this.adapter.onResize(function (width, height) { self.resize(width, height); });
    this.adapter.onPointer({
      down: function (x, y) { self.onDown(x, y); },
      move: function (x, y) { self.onMove(x, y); },
      up: function (x, y) { self.onUp(x, y); }
    });
    this.resize(this.adapter.width, this.adapter.height);
    this.running = true;
    this.lastTimestamp = 0;
    var loop = function (timestamp) {
      if (!self.running) return;
      self.frame(timestamp);
      self.adapter.requestFrame(loop);
    };
    this.adapter.requestFrame(loop);
  };

  App.prototype.frame = function (timestamp) {
    var now = typeof timestamp === 'number' ? timestamp : Date.now();
    if (!this.lastTimestamp) this.lastTimestamp = now - 16;
    var dt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    dt = Math.min(Math.max(dt, 0), 0.05);
    this.update(dt);
    this.render();
  };

  App.prototype.update = function (dt) {
    this.time += dt;
    this.effects.update(dt);

    if (this.toast) {
      this.toast.life -= dt;
      if (this.toast.life <= 0) this.toast = null;
    }

    for (var id in this.hitFlashes) {
      if (this.hitFlashes[id] < this.time) delete this.hitFlashes[id];
    }

    for (var cell in this.attackAnims) {
      var anim = this.attackAnims[cell];
      anim.life -= dt;
      if (anim.life <= 0) delete this.attackAnims[cell];
    }

    if (this.heroPulse) {
      this.heroPulse.life -= dt;
      if (this.heroPulse.life <= 0) this.heroPulse = null;
    }

    if (this.screen === 'playing' && !this.paused) {
      this.battle.update(dt * this.speed);
      this.consumeEvents();
      if (this.endTimer > 0) {
        this.endTimer -= dt;
        if (this.endTimer <= 0) this.finish();
      }
    }
  };

  App.prototype.render = function () {
    var ctx = this.ctx;
    var dpr = this.adapter.dpr || 1;
    var view = this.view;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#080b06';
    ctx.fillRect(0, 0, this.ctx.canvas.width, this.ctx.canvas.height);
    ctx.setTransform(
      view.scale * dpr, 0, 0, view.scale * dpr,
      view.offsetX * dpr, view.offsetY * dpr
    );
    Painter.render(ctx, this);
  };

  App.prototype.resize = function (width, height) {
    if (!(width > 0) || !(height > 0)) return;
    this.width = width;
    this.height = height;
    var scale = Math.min(width / C.WIDTH, height / C.HEIGHT);
    this.view.scale = scale;
    this.view.offsetX = (width - C.WIDTH * scale) / 2;
    this.view.offsetY = (height - C.HEIGHT * scale) / 2;
    if (this.adapter.resizeCanvas) this.adapter.resizeCanvas(width, height);
  };

  App.prototype.toLogical = function (px, py) {
    return {
      x: (px - this.view.offsetX) / this.view.scale,
      y: (py - this.view.offsetY) / this.view.scale
    };
  };

  /* ------------------------------ 输入 ------------------------------ */

  App.prototype.onDown = function (px, py) {
    if (this.adapter.sound && this.adapter.sound.unlock) this.adapter.sound.unlock();
    var p = this.toLogical(px, py);

    if (this.screen === 'start') {
      if (UI.pointInCircle(p.x, p.y, UI.start.sound)) {
        this.toggleMute();
        return;
      }
      if (UI.pointInRect(p.x, p.y, UI.start.play)) {
        this.playSound('click');
        if (this.guideSeen) this.startBattle();
        else this.screen = 'guide';
        return;
      }
      if (UI.pointInRect(p.x, p.y, UI.start.guide)) {
        this.playSound('click');
        this.screen = 'guide';
        return;
      }
      return;
    }

    if (this.screen === 'guide') {
      if (UI.pointInRect(p.x, p.y, UI.guide.start)) {
        this.playSound('click');
        this.guideSeen = true;
        this.adapter.storage.set(STORAGE_GUIDE, '1');
        this.startBattle();
        return;
      }
      if (UI.pointInRect(p.x, p.y, UI.guide.back)) {
        this.playSound('click');
        this.screen = 'start';
        return;
      }
      return;
    }

    if (this.screen === 'result') {
      if (UI.pointInRect(p.x, p.y, UI.result.again)) {
        this.playSound('click');
        this.startBattle();
        return;
      }
      if (UI.pointInRect(p.x, p.y, UI.result.home)) {
        this.playSound('click');
        this.goHome();
        return;
      }
      return;
    }

    if (this.screen !== 'playing') return;

    if (this.paused) {
      if (UI.pointInRect(p.x, p.y, UI.pause.resume)) {
        this.playSound('click');
        this.paused = false;
        return;
      }
      if (UI.pointInRect(p.x, p.y, UI.pause.restart)) {
        this.playSound('click');
        this.startBattle();
        return;
      }
      if (UI.pointInRect(p.x, p.y, UI.pause.home)) {
        this.playSound('click');
        this.goHome();
        return;
      }
      return;
    }

    if (UI.pointInRect(p.x, p.y, UI.hud.speed)) {
      this.speed = this.speed === 1 ? 2 : 1;
      this.playSound('click');
      this.showToast('速度 x' + this.speed);
      return;
    }
    if (UI.pointInRect(p.x, p.y, UI.hud.pause)) {
      this.playSound('click');
      this.paused = true;
      this.selection = null;
      this.drag = null;
      return;
    }
    if (UI.pointInCircle(p.x, p.y, UI.horn)) {
      this.battle.useHorn();
      this.consumeEvents();
      return;
    }

    var cell = this.cellAt(p.x, p.y);
    if (cell >= 0 && cell !== C.CAMPFIRE_INDEX) {
      this.press = {
        cell: cell,
        startX: p.x,
        startY: p.y,
        moved: false
      };
    } else if (cell === C.CAMPFIRE_INDEX) {
      this.selection = null;
    } else {
      this.selection = null;
    }
  };

  App.prototype.onMove = function (px, py) {
    if (!this.press) return;
    var p = this.toLogical(px, py);
    var dx = p.x - this.press.startX;
    var dy = p.y - this.press.startY;
    if (!this.press.moved && dx * dx + dy * dy > 90) this.press.moved = true;
    if (this.press.moved) {
      this.drag = { from: this.press.cell, x: p.x, y: p.y, moved: true };
      this.hoverCell = this.cellAt(p.x, p.y);
    }
  };

  App.prototype.onUp = function (px, py) {
    if (!this.press) return;
    var press = this.press;
    var wasMoved = press.moved;
    this.press = null;
    this.drag = null;
    this.hoverCell = -1;

    if (!wasMoved) {
      this.onCellTap(press.cell);
      return;
    }

    var point = this.toLogical(px, py);
    var target = this.cellAt(point.x, point.y);
    var from = press.cell;
    if (target >= 0 && target !== from && target !== C.CAMPFIRE_INDEX) {
      if (this.battle.board.canMerge(from, target)) {
        this.battle.merge(from, target);
      } else if (this.battle.board.at(target)) {
        this.battle.move(from, target);
      } else {
        this.battle.move(from, target);
      }
      this.selection = null;
      this.consumeEvents();
    }
  };

  App.prototype.onCellTap = function (index) {
    var battle = this.battle;
    if (!battle) return;
    var item = battle.board.at(index);
    if (!item) {
      if (this.selection !== null && this.selection >= 0) {
        battle.move(this.selection, index);
        this.selection = null;
      } else {
        battle.buy(index);
      }
      this.consumeEvents();
      return;
    }
    if (this.selection === null || this.selection === undefined) {
      this.selection = index;
      this.playSound('click');
      return;
    }
    if (this.selection === index) {
      this.selection = null;
      return;
    }
    if (battle.board.canMerge(this.selection, index)) {
      battle.merge(this.selection, index);
      this.selection = null;
      this.consumeEvents();
      return;
    }
    var selected = battle.board.at(this.selection);
    if (selected && selected.type === item.type && selected.level === item.level) {
      this.showToast('已经是最高阶了', 'warn');
      this.selection = null;
      return;
    }
    if (selected && selected.type === item.type) {
      this.showToast('需要同阶符印才能合成', 'warn');
      this.selection = index;
      return;
    }
    this.selection = index;
  };

  App.prototype.cellAt = function (x, y) {
    for (var i = 0; i < C.GRID * C.GRID; i++) {
      if (UI.pointInRect(x, y, UI.cellRect(i))) return i;
    }
    return -1;
  };

  /* ------------------------------ 流程 ------------------------------ */

  App.prototype.startBattle = function (seed) {
    this.battle = new Battle({
      seed: seed === undefined ? ((Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0) : seed
    });
    this.screen = 'playing';
    this.paused = false;
    this.speed = 1;
    this.selection = null;
    this.press = null;
    this.drag = null;
    this.hoverCell = -1;
    this.endTimer = 0;
    this.lastSummary = null;
    this.isNewBest = false;
    this.tipStage = 0;
    this.hitFlashes = {};
    this.attackAnims = {};
    this.heroPulse = null;
    this.effects.clear();
    this.toast = null;
  };

  App.prototype.goHome = function () {
    this.screen = 'start';
    this.battle = null;
    this.paused = false;
    this.selection = null;
    this.drag = null;
    this.press = null;
    this.endTimer = 0;
    this.attackAnims = {};
    this.heroPulse = null;
    this.effects.clear();
    this.toast = null;
  };

  App.prototype.finish = function () {
    if (!this.battle || this.screen !== 'playing') return;
    var summary = this.battle.getSummary();
    this.lastSummary = summary;
    this.isNewBest = summary.score > this.best;
    if (this.isNewBest) {
      this.best = summary.score;
      this.adapter.storage.set(STORAGE_BEST, String(this.best));
    }
    this.screen = 'result';
    this.paused = false;
    this.selection = null;
    this.drag = null;
    this.press = null;
    this.endTimer = 0;
    this.adapter.vibrate('heavy');
  };

  App.prototype.pauseBySystem = function () {
    if (this.screen === 'playing' && !this.paused) this.paused = true;
  };

  App.prototype.toggleMute = function () {
    this.muted = !this.muted;
    this.adapter.storage.set(STORAGE_MUTED, this.muted ? '1' : '0');
    if (this.adapter.sound && this.adapter.sound.setMuted) {
      this.adapter.sound.setMuted(this.muted);
    }
    this.playSound('click');
    this.showToast(this.muted ? '已静音' : '声音已开启');
  };

  App.prototype.readNumber = function (key, fallback) {
    var raw = this.adapter.storage.get(key);
    var value = parseInt(raw, 10);
    return isFinite(value) ? value : fallback;
  };

  App.prototype.playSound = function (name) {
    if (this.muted) return;
    try {
      this.adapter.sound.play(name);
    } catch (error) {
      // 音频失败不影响游戏
    }
  };

  App.prototype.showToast = function (text, tone) {
    this.toast = { text: text, tone: tone || 'info', life: 1.9 };
  };

  /* ------------------------------ 事件反馈 ------------------------------ */

  App.prototype.consumeEvents = function () {
    if (!this.battle) return;
    var events = this.battle.drainEvents();
    for (var i = 0; i < events.length; i++) {
      var e = events[i];
      var pos = (e.x !== undefined) ? UI.worldToScreen(e.x, e.y) : null;
      switch (e.t) {
        case 'buy': {
          var cell = UI.cellCenter(e.index);
          var def = C.ITEMS[e.type];
          this.effects.ring(cell.x, cell.y, 46, def.accent, 0.4, 2);
          this.effects.sparks(cell.x, cell.y, def.accent, 5, 70);
          this.playSound('buy');
          this.tipStage = Math.max(this.tipStage, 1);
          break;
        }
        case 'merge': {
          var target = UI.cellCenter(e.to);
          var itemDef = C.ITEMS[e.type];
          this.effects.ring(target.x, target.y, 52, '#ffe6a0', 0.5, 3);
          this.effects.sparks(target.x, target.y, itemDef.accent, 10, 120);
          this.effects.text(target.x, target.y - 44, e.level + ' 阶！', '#ffe8a8', 14);
          this.playSound('merge');
          this.adapter.vibrate('light');
          this.tipStage = Math.max(this.tipStage, 2);
          break;
        }
        case 'reject': {
          this.showToast(REJECT_TEXT[e.reason] || '操作失败', 'warn');
          this.playSound('error');
          break;
        }
        case 'hit': {
          if (e.id !== undefined) this.hitFlashes[e.id] = this.time + 0.1;
          var hitColor = e.kind === 'flame' ? '#ffb35c'
            : (e.kind === 'ember' ? '#ff9a5a' : (e.kind === 'bow' ? '#ffe3a0' : '#d7efff'));
          this.effects.sparks(pos.x, pos.y, hitColor, e.kind === 'ember' ? 1 : 2, 64);
          if (e.amount >= 7 || e.kind === 'ember' || Math.random() < 0.3) {
            this.effects.text(pos.x, pos.y - 14, String(e.amount),
              e.kind === 'ember' ? '#ffb07a' : '#fff4cc', e.kind === 'ember' ? 9 : 10.5, -34);
          }
          this.playSound('hit');
          break;
        }
        case 'kill': {
          var tier = e.tier || 'normal';
          var enemyColor = (C.ENEMIES[e.type] && C.ENEMIES[e.type].color) || '#ffd98a';
          var scale = tier === 'boss' ? 2.3 : (tier === 'elite' ? 1.5 : 1);
          this.effects.death(pos.x, pos.y, enemyColor, scale);
          if (tier !== 'normal') {
            this.effects.ring(pos.x, pos.y, tier === 'boss' ? 82 : 48,
              tier === 'boss' ? '#ff8a5a' : '#ffd27a', 0.5, 3);
            this.effects.shakeBy(tier === 'boss' ? 7 : 2);
          }
          this.effects.text(pos.x, pos.y - 22, '+' + e.reward, '#ffd76e', 12.5, -44);
          this.playSound(tier === 'boss' ? 'campfire' : 'kill');
          break;
        }
        case 'campfireHit': {
          var center = UI.worldToScreen(0, 0);
          this.effects.ring(center.x, center.y, 122, '#ff9a6a', 0.6, 4);
          this.effects.ring(center.x, center.y, 54, '#ffd0a0', 0.3, 3);
          this.effects.sparks(pos.x, pos.y, '#ffb06a', 12, 150);
          this.effects.embers(pos.x, pos.y, 8);
          this.effects.text(center.x, center.y - 66, '-' + e.damage, '#ff9a86', 15, -40);
          this.effects.shakeBy(5 + Math.min(7, e.damage * 0.35));
          this.effects.flash(0.16, '226,80,60');
          this.playSound('campfire');
          this.adapter.vibrate('heavy');
          break;
        }
        case 'heal': {
          var c = UI.worldToScreen(0, 0);
          this.attackAnims[e.index] = { type: 'herb', life: 0.5, maxLife: 0.5, angle: 0 };
          this.effects.heal(c.x + 10, c.y - 10);
          this.effects.text(c.x + 40, c.y - 54, '+' + e.amount, '#a8f0a0', 12, -36);
          this.playSound('herb');
          break;
        }
        case 'flame': {
          var fc = UI.worldToScreen(0, 0);
          this.attackAnims[e.index] = { type: 'flame', life: 0.45, maxLife: 0.45, angle: 0 };
          this.effects.ring(fc.x, fc.y, e.radius * UI.worldScale, '#ffb35c', 0.5, 6);
          this.effects.embers(fc.x, fc.y, 6);
          this.playSound('flame');
          break;
        }
        case 'shoot': {
          var sc = UI.cellCenter(e.index);
          this.attackAnims[e.index] = {
            type: e.kind, life: e.kind === 'bow' ? 0.18 : 0.26,
            maxLife: e.kind === 'bow' ? 0.18 : 0.26, angle: e.angle || 0
          };
          this.effects.sparks(sc.x, sc.y, e.kind === 'bow' ? '#ffe3a0' : '#d7efff', 2, 46);
          this.playSound(e.kind);
          break;
        }
        case 'heroStep': {
          this.playSound('step');
          break;
        }
        case 'heroEnter': {
          if (e.reaction === 'monster') {
            this.effects.sparks(pos.x, pos.y, '#ffd08a', 4, 84);
            this.playSound('hero_monster');
          } else if (e.reaction === 'sigil') {
            var sigilCell = UI.cellCenter(e.index);
            var def = C.ITEMS[(e.reactionInfo || {}).type];
            this.effects.ring(sigilCell.x, sigilCell.y, 34,
              (def && def.accent) || '#ffe6a0', 0.4, 2);
            this.playSound('hero_sigil');
          } else {
            this.effects.embers(pos.x, pos.y, 3);
            this.playSound('hero_campfire');
          }
          this.heroPulse = {
            x: pos.x, y: pos.y, kind: e.reaction, life: 0.45, maxLife: 0.45
          };
          break;
        }
        case 'waveStart': {
          this.showToast('第 ' + e.wave + ' 波 · 夜袭来袭');
          this.playSound('wave');
          break;
        }
        case 'waveClear': {
          this.showToast('第 ' + e.wave + ' 波守住 · +' + e.bonus + ' 余烬币');
          this.playSound('clear');
          break;
        }
        case 'horn': {
          var hc = UI.worldToScreen(0, 0);
          this.effects.ring(hc.x, hc.y, 150, '#e8b955', 0.8, 4);
          this.playSound('horn');
          this.adapter.vibrate('light');
          this.showToast('号角吹响 · 敌人减速');
          break;
        }
        case 'victory': {
          this.endTimer = 1.8;
          this.effects.flash(0.18, '150,220,110');
          this.playSound('win');
          this.adapter.vibrate('heavy');
          break;
        }
        case 'defeat': {
          this.endTimer = 2.2;
          this.effects.flash(0.3, '220,70,50');
          this.playSound('lose');
          this.adapter.vibrate('heavy');
          break;
        }
        default:
          break;
      }
    }
  };

  return App;
}));

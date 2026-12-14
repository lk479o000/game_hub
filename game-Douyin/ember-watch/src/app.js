/**
 * 应用状态机：开始页 / 玩法说明 / 关卡选择 / 携带符印 / 游玩 / 暂停 / 结算。
 * 平台差异（canvas、触摸、存储、震动、声音）全部由 adapter 提供。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./core/config'),
      require('./core/sigils'),
      require('./core/battle'),
      require('./render/layout'),
      require('./render/effects'),
      require('./render/painter')
    );
  } else {
    root.EmberWatch = root.EmberWatch || {};
    root.EmberWatch.App = factory(
      root.EmberWatch.Config,
      root.EmberWatch.Sigils,
      root.EmberWatch.Battle,
      root.EmberWatch.Layout,
      root.EmberWatch.Effects,
      root.EmberWatch.Painter
    );
  }
}(typeof globalThis !== 'undefined' ? globalThis : this,
function (C, Sigils, Battle, UI, Effects, Painter) {
  'use strict';

  var STORAGE_MUTED = 'ember:muted';
  var STORAGE_GUIDE = 'ember:guide';
  var STORAGE_SEEN = 'ember:sigilSeen';
  var STORAGE_PROGRESS = 'ember:progress';

  function bestKey(levelId) {
    return 'ember:best:' + levelId;
  }

  var REJECT_TEXT = {
    coins: '余烬币不足',
    occupied: '这格已经有守夜符了',
    campfire: '篝火格不能放符印',
    type: '需要同种符印才能合成',
    level: '需要同阶符印才能合成',
    max: '已经是最高阶了',
    horn: '号角还在冷却',
    invalid: '这里放不了',
    ended: '这一局已经结束了',
    limitCount: '已达到本关的符印数量上限',
    limitType: '已达到本关的符印种类上限'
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
    this.newlyUnlocked = false;
    this.tipStage = 0;
    this.hitFlashes = {};
    this.attackAnims = {};
    this.chargePulse = {};
    this.heroPulse = null;
    this.view = { scale: 1, offsetX: 0, offsetY: 0 };
    this.lastTimestamp = 0;
    this.running = false;

    this.levelIndex = 0;
    this.loadout = [];
    this.introCard = null;
    this.introQueue = [];
    this.unlocked = C.clamp(this.readNumber(STORAGE_PROGRESS, 0), 0, C.LEVELS.length - 1);
    this.seenSigils = Sigils.parseSeen(this.adapter.storage.get(STORAGE_SEEN));
    this.levelBest = {};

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

    var clock = (typeof performance !== 'undefined' && performance.now)
      ? performance.now() : Date.now();
    this.update(dt);
    var mid = (typeof performance !== 'undefined' && performance.now)
      ? performance.now() : Date.now();
    this.render();
    var end = (typeof performance !== 'undefined' && performance.now)
      ? performance.now() : Date.now();
    this.recordPerf(dt, mid - clock, end - mid);
  };

  /** 帧时间采样：p50/p95 帧时间、掉帧数、模拟/绘制耗时 */
  App.prototype.recordPerf = function (dt, simMs, drawMs) {
    if (!this.perf) {
      this.perf = {
        frames: 0, samples: [], maxDt: 0, drops: 0,
        simSum: 0, drawSum: 0, maxDraw: 0, startTime: this.time
      };
    }
    var p = this.perf;
    p.frames++;
    p.maxDt = Math.max(p.maxDt, dt);
    if (dt > 1 / 45) p.drops++;
    p.simSum += simMs;
    p.drawSum += drawMs;
    p.maxDraw = Math.max(p.maxDraw, drawMs);
    p.samples.push(dt * 1000);
    if (p.samples.length > 600) p.samples.shift();
  };

  App.prototype.perfReport = function () {
    var p = this.perf;
    if (!p || !p.frames) return { frames: 0 };
    var sorted = p.samples.slice().sort(function (a, b) { return a - b; });
    var pick = function (q) {
      return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] || 0;
    };
    return {
      frames: p.frames,
      seconds: +(this.time - p.startTime).toFixed(2),
      p50: +pick(0.5).toFixed(2),
      p95: +pick(0.95).toFixed(2),
      max: +(p.maxDt * 1000).toFixed(2),
      drops: p.drops,
      fps: +(p.frames / Math.max(0.001, this.time - p.startTime)).toFixed(1),
      simMs: +(p.simSum / p.frames).toFixed(2),
      drawMs: +(p.drawSum / p.frames).toFixed(2),
      maxDrawMs: +p.maxDraw.toFixed(2)
    };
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

    for (var c in this.chargePulse) {
      this.chargePulse[c].life -= dt;
      if (this.chargePulse[c].life <= 0) delete this.chargePulse[c];
    }

    if (this.heroPulse) {
      this.heroPulse.life -= dt;
      if (this.heroPulse.life <= 0) this.heroPulse = null;
    }

    // 引导卡片会暂停战斗，讲完再继续
    if (this.screen === 'playing' && !this.paused && !this.introCard) {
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

  /* ------------------------------ 进度 / 存档 ------------------------------ */

  App.prototype.levelBestOf = function (level) {
    var id = typeof level === 'string' ? level : level.id;
    if (this.levelBest[id] === undefined) {
      this.levelBest[id] = this.readNumber(bestKey(id), 0);
    }
    return this.levelBest[id];
  };

  App.prototype.totalBest = function () {
    var best = 0;
    for (var i = 0; i < C.LEVELS.length; i++) {
      best = Math.max(best, this.levelBestOf(C.LEVELS[i]));
    }
    return best;
  };

  App.prototype.isUnlocked = function (index) {
    return index >= 0 && index <= this.unlocked && index < C.LEVELS.length;
  };

  App.prototype.markSeen = function (type) {
    if (this.seenSigils.indexOf(type) >= 0) return;
    this.seenSigils.push(type);
    this.adapter.storage.set(STORAGE_SEEN, Sigils.serializeSeen(this.seenSigils));
  };

  App.prototype.markAllSeen = function () {
    for (var i = 0; i < C.SIGIL_ORDER.length; i++) {
      if (this.seenSigils.indexOf(C.SIGIL_ORDER[i]) < 0) this.seenSigils.push(C.SIGIL_ORDER[i]);
    }
    this.adapter.storage.set(STORAGE_SEEN, Sigils.serializeSeen(this.seenSigils));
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
        if (this.guideSeen) this.openLevels();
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
        this.openLevels();
        return;
      }
      if (UI.pointInRect(p.x, p.y, UI.guide.back)) {
        this.playSound('click');
        this.screen = 'start';
        return;
      }
      return;
    }

    if (this.screen === 'levels') {
      for (var i = 0; i < C.LEVELS.length; i++) {
        if (!UI.pointInRect(p.x, p.y, this.levelRow(i))) continue;
        this.playSound('click');
        if (this.isUnlocked(i)) this.openLoadout(i);
        else this.showToast('先通过上一关再解锁', 'warn');
        return;
      }
      if (UI.pointInRect(p.x, p.y, UI.levels.back)) {
        this.playSound('click');
        this.screen = 'start';
        return;
      }
      return;
    }

    if (this.screen === 'loadout') {
      var level = C.LEVELS[this.levelIndex];
      // 右上角的「−」先把选中的符印减一
      for (var m = 0; m < level.pool.length; m++) {
        if (!UI.pointInRect(p.x, p.y, this.loadoutMinusRect(m))) continue;
        this.removeLoadout(level.pool[m]);
        return;
      }
      for (var k = 0; k < level.pool.length; k++) {
        if (!UI.pointInRect(p.x, p.y, this.loadoutCard(k))) continue;
        this.toggleLoadout(level.pool[k]);
        return;
      }
      if (UI.pointInRect(p.x, p.y, UI.loadout.start)) {
        var check = Sigils.validateLoadout(level, this.loadout);
        if (!check.ok) {
          this.playSound('error');
          this.showToast(check.reason === 'empty' ? '至少携带一枚守夜符' : '携带组合超出本关限制', 'warn');
          return;
        }
        this.playSound('click');
        this.startBattle(this.levelIndex, this.loadout);
        return;
      }
      if (UI.pointInRect(p.x, p.y, UI.loadout.back)) {
        this.playSound('click');
        this.openLevels();
        return;
      }
      return;
    }

    if (this.screen === 'result') {
      if (UI.pointInRect(p.x, p.y, UI.result.again)) {
        this.playSound('click');
        this.startBattle(this.levelIndex, this.loadout);
        return;
      }
      if (this.canNextLevel() && UI.pointInRect(p.x, p.y, UI.result.next)) {
        this.playSound('click');
        this.openLoadout(this.levelIndex + 1);
        return;
      }
      if (!this.canNextLevel() && UI.pointInRect(p.x, p.y, UI.result.next)) {
        this.playSound('click');
        this.startBattle(this.levelIndex, this.loadout);
        return;
      }
      if (UI.pointInRect(p.x, p.y, UI.result.home)) {
        this.playSound('click');
        this.openLevels();
        return;
      }
      return;
    }

    if (this.screen !== 'playing') return;

    if (this.introCard) {
      if (UI.pointInRect(p.x, p.y, UI.intro.ok)) {
        this.playSound('click');
        this.dismissIntro();
      }
      return;
    }

    if (this.paused) {
      if (UI.pointInRect(p.x, p.y, UI.pause.resume)) {
        this.playSound('click');
        this.paused = false;
        return;
      }
      if (UI.pointInRect(p.x, p.y, UI.pause.restart)) {
        this.playSound('click');
        this.startBattle(this.levelIndex, this.loadout);
        return;
      }
      if (UI.pointInRect(p.x, p.y, UI.pause.home)) {
        this.playSound('click');
        this.openLevels();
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

  App.prototype.levelRow = function (index) {
    var row = UI.levels.row;
    return { x: row.x, y: row.y + index * row.spacing, w: row.w, h: row.h };
  };

  App.prototype.loadoutCard = function (index) {
    var card = UI.loadout.card;
    var col = index % 2;
    var row = Math.floor(index / 2);
    return {
      x: card.x + col * (card.w + card.gapX),
      y: card.y + row * (card.h + card.gapY),
      w: card.w,
      h: card.h
    };
  };

  /** 已选卡片右上角的「−」按钮命中区 */
  App.prototype.loadoutMinusRect = function (index) {
    var rect = this.loadoutCard(index);
    return { x: rect.x + rect.w - 36, y: rect.y + 2, w: 34, h: 28 };
  };

  /* ------------------------------ 流程 ------------------------------ */

  App.prototype.openLevels = function () {
    this.screen = 'levels';
    this.battle = null;
    this.paused = false;
    this.selection = null;
    this.drag = null;
    this.press = null;
    this.introCard = null;
    this.introQueue.length = 0;
    this.endTimer = 0;
    this.attackAnims = {};
    this.chargePulse = {};
    this.heroPulse = null;
    this.effects.clear();
    this.toast = null;
  };

  App.prototype.openLoadout = function (index) {
    this.levelIndex = C.clamp(index, 0, C.LEVELS.length - 1);
    this.screen = 'loadout';
    this.battle = null;
    this.paused = false;
    this.introCard = null;
    this.introQueue.length = 0;
    this.loadout = Sigils.defaultLoadout(C.LEVELS[this.levelIndex]);
    this.effects.clear();
    this.toast = null;
  };

  App.prototype.toggleLoadout = function (type) {
    this.addLoadout(type);
  };

  App.prototype.addLoadout = function (type) {
    var level = C.LEVELS[this.levelIndex];
    if (this.loadout.length >= level.countLimit) {
      this.playSound('error');
      this.showToast('数量上限 ' + level.countLimit + ' 枚', 'warn');
      return;
    }
    var types = {};
    for (var i = 0; i < this.loadout.length; i++) types[this.loadout[i]] = true;
    if (!types[type] && Object.keys(types).length >= level.typeLimit) {
      this.playSound('error');
      this.showToast('种类上限 ' + level.typeLimit + ' 种', 'warn');
      return;
    }
    this.loadout.push(type);
    this.playSound('click');
  };

  App.prototype.removeLoadout = function (type) {
    var at = this.loadout.indexOf(type);
    if (at < 0) return;
    this.loadout.splice(at, 1);
    this.playSound('click');
  };

  App.prototype.startBattle = function (levelIndex, loadout, seed) {
    this.levelIndex = levelIndex === undefined ? this.levelIndex : levelIndex;
    var level = C.LEVELS[this.levelIndex];
    var used = loadout && loadout.length ? loadout.slice() : Sigils.defaultLoadout(level);
    var check = Sigils.validateLoadout(level, used);
    if (!check.ok) used = Sigils.defaultLoadout(level);
    this.loadout = used.slice();

    this.battle = new Battle({
      seed: seed === undefined
        ? ((Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0)
        : (seed >>> 0),
      levelIndex: this.levelIndex,
      loadout: this.loadout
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
    this.newlyUnlocked = false;
    this.tipStage = 0;
    this.hitFlashes = {};
    this.attackAnims = {};
    this.chargePulse = {};
    this.heroPulse = null;
    this.introCard = null;
    this.introQueue.length = 0;
    this.effects.clear();
    this.toast = null;
    this.consumeEvents();
  };

  App.prototype.canNextLevel = function () {
    return this.lastSummary && this.lastSummary.victory
      && this.levelIndex + 1 < C.LEVELS.length;
  };

  App.prototype.finish = function () {
    if (!this.battle || this.screen !== 'playing') return;
    var summary = this.battle.getSummary();
    this.lastSummary = summary;
    var level = C.LEVELS[summary.levelIndex];
    var best = this.levelBestOf(level);
    this.isNewBest = summary.score > best;
    if (this.isNewBest) {
      this.levelBest[level.id] = summary.score;
      this.adapter.storage.set(bestKey(level.id), String(summary.score));
    }
    this.newlyUnlocked = false;
    if (summary.victory) {
      var next = summary.levelIndex + 1;
      if (next < C.LEVELS.length && next > this.unlocked) {
        this.unlocked = next;
        this.newlyUnlocked = true;
        this.adapter.storage.set(STORAGE_PROGRESS, String(next));
      }
    }
    this.screen = 'result';
    this.paused = false;
    this.introCard = null;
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

  /* ------------------------------ 新符印引导 ------------------------------ */

  App.prototype.showNextIntro = function () {
    while (this.introQueue.length > 0) {
      var type = this.introQueue.shift();
      if (this.seenSigils.indexOf(type) >= 0) continue;
      this.introCard = { type: type };
      this.playSound('clear');
      return;
    }
    this.introCard = null;
  };

  App.prototype.dismissIntro = function () {
    if (!this.introCard) return;
    this.markSeen(this.introCard.type);
    this.introCard = null;
    this.showNextIntro();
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
          var def = C.SIGILS[e.type];
          this.effects.ring(cell.x, cell.y, 40, def.accent, 0.4, 2);
          this.effects.sparks(cell.x, cell.y, def.accent, 5, 70);
          this.playSound('buy');
          this.tipStage = Math.max(this.tipStage, 1);
          break;
        }
        case 'merge': {
          var target = UI.cellCenter(e.to);
          var itemDef = C.SIGILS[e.type];
          this.effects.ring(target.x, target.y, 46, '#ffe6a0', 0.5, 3);
          this.effects.sparks(target.x, target.y, itemDef.accent, 10, 120);
          this.effects.text(target.x, target.y - 40, e.level + ' 阶！', '#ffe8a8', 13);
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
        case 'sigilIntro': {
          if (this.seenSigils.indexOf(e.type) >= 0) break;
          this.introQueue.push(e.type);
          if (!this.introCard) this.showNextIntro();
          break;
        }
        case 'sigilCharge': {
          var cc = UI.cellCenter(e.index);
          var cdef = C.SIGILS[e.type];
          this.chargePulse[e.index] = {
            life: e.full ? 0.16 : 0.1, maxLife: e.full ? 0.16 : 0.1, full: !!e.full
          };
          this.effects.sparks(cc.x, cc.y, e.full ? '#ffe27a' : cdef.accent, e.full ? 6 : 2, 52);
          if (e.full) this.effects.text(cc.x, cc.y - 34, '充能完成', '#ffe9a8', 11);
          this.playSound('charge');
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
          this.effects.ring(center.x, center.y, 96, '#ff9a6a', 0.6, 4);
          this.effects.ring(center.x, center.y, 46, '#ffd0a0', 0.3, 3);
          this.effects.sparks(pos.x, pos.y, '#ffb06a', 12, 150);
          this.effects.embers(pos.x, pos.y, 8);
          this.effects.text(center.x, center.y - 62, '-' + e.damage, '#ff9a86', 15, -40);
          this.effects.shakeBy(5 + Math.min(7, e.damage * 0.35));
          this.effects.flash(0.16, '226,80,60');
          this.playSound('campfire');
          this.adapter.vibrate('heavy');
          break;
        }
        case 'sigilFire': {
          var fc = UI.cellCenter(e.index);
          var life = e.kind === 'volley' ? 0.2 : 0.28;
          this.attackAnims[e.index] = {
            type: e.type, kind: e.kind, life: life, maxLife: life, angle: e.angle || 0
          };
          if (e.kind === 'heal') {
            var hc = UI.worldToScreen(0, 0);
            this.effects.heal(hc.x + 8, hc.y - 8);
            this.effects.text(hc.x + 36, hc.y - 48, '+' + e.amount, '#a8f0a0', 12, -36);
            this.playSound('herb');
          } else if (e.kind === 'aoe') {
            var ac = UI.worldToScreen(0, 0);
            this.effects.ring(ac.x, ac.y, e.radius * UI.worldScale, '#ffb35c', 0.5, 6);
            this.effects.embers(ac.x, ac.y, 6);
            this.effects.shakeBy(2);
            this.playSound('flame');
          } else if (e.kind === 'frost') {
            var zc = UI.worldToScreen(0, 0);
            this.effects.ring(zc.x, zc.y, e.radius * UI.worldScale, '#a8c8ff', 0.65, 5);
            this.effects.ring(zc.x, zc.y, e.radius * UI.worldScale * 0.6, '#dce8ff', 0.45, 2);
            this.playSound('frost');
          } else if (e.kind === 'haste') {
            this.heroPulse = {
              x: UI.worldToScreen(this.battle.hero.x, this.battle.hero.y).x,
              y: UI.worldToScreen(this.battle.hero.x, this.battle.hero.y).y,
              kind: 'haste', life: 0.45, maxLife: 0.45
            };
            this.effects.ring(fc.x, fc.y, 40, '#d6fffb', 0.5, 3);
            this.playSound('haste');
            this.showToast('疾行！守夜人加速 ' + e.seconds.toFixed(1) + 's');
          } else {
            this.effects.sparks(fc.x, fc.y, e.kind === 'volley' ? '#ffe3a0' : '#d7efff', 3, 54);
            this.playSound(e.kind === 'volley' ? 'bow' : 'spear');
          }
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
            this.playSound('hero_sigil');
          } else {
            this.effects.embers(pos.x, pos.y, 3);
            this.playSound('hero_campfire');
          }
          this.heroPulse = {
            x: pos.x, y: pos.y, kind: e.reaction, life: 0.3, maxLife: 0.3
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
          var hornCenter = UI.worldToScreen(0, 0);
          this.effects.ring(hornCenter.x, hornCenter.y, 132, '#e8b955', 0.8, 4);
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

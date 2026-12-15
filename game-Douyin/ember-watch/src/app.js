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
      require('./core/tutorial'),
      require('./core/monetize'),
      require('./core/talents'),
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
      root.EmberWatch.Tutorial,
      root.EmberWatch.Monetize,
      root.EmberWatch.Talents,
      root.EmberWatch.Layout,
      root.EmberWatch.Effects,
      root.EmberWatch.Painter
    );
  }
}(typeof globalThis !== 'undefined' ? globalThis : this,
function (C, Sigils, Battle, Tutorial, Monetize, Talents, UI, Effects, Painter) {
  'use strict';

  var STORAGE_MUTED = 'ember:muted';
  var STORAGE_GUIDE = 'ember:guide';
  var STORAGE_SEEN = 'ember:sigilSeen';
  var STORAGE_PROGRESS = 'ember:progress';
  var STORAGE_TUTORIAL = 'ember:tutorial';
  var STORAGE_MONTHCARD = 'ember:monthcard';
  var STORAGE_TALENTS = 'ember:talents';
  var STORAGE_CLEARED = 'ember:cleared';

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
    limitType: '已达到本关的符印种类上限',
    noRoom: '棋盘没有空格，也没有同种同阶可以合成',
    locked: '引导放置的符印已固定',
    phase: '这一步只能在准备阶段操作',
    blocked: '这里是障碍，放不了符印',
    pool: '本关商店不提供这种符印',
    empty: '这里没有符印',
    full: '篝火耐久已经满了',
    sealed: '长夜冰甲封住了月光 · 先冻碎冰甲才能修补',
    expired: '撤销窗口已过（5 秒内可撤销）',
    limit: '本关补给次数已用完',
    cooldown: '补给还在冷却',
    unknown: '没有这种补给',
    'ad-limit': '这个广告奖励本关已经用完了',
    'ad-state': '现在还不能用这个奖励'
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

    // 主动购买：商店选中的符印类型（点卡片 → 点空格放下）
    this.shopType = null;
    // 战斗中的商店遮罩（准备阶段商店常驻，战斗中按需展开）
    this.shopOpenUi = false;
    // 第一关分步引导（买 → 放 → 开波 → 充能），只出现一次
    this.tutorialSeen = !Tutorial.shouldShow(this.adapter.storage.get(STORAGE_TUTORIAL));
    this.tutorial = Tutorial.create();
    // 当前生效的羁绊 id（v2.15）：用来判断「刚凑齐」时飘提示
    this.synergyIds = [];
    // mock 广告遮罩（本地倒计时，不发真实请求）
    this.ad = null;
    this.monthCard = Monetize.parseMonthCard(this.adapter.storage.get(STORAGE_MONTHCARD));

    // 局外养成（v2.14）：首次通关累计「守夜印记」，可随时免费重置天赋
    this.cleared = Talents.parseCleared(this.adapter.storage.get(STORAGE_CLEARED));
    this.talents = Talents.parse(this.adapter.storage.get(STORAGE_TALENTS));
    // 旧存档迁移：v2.13 及以前只存了「解锁到第几关」，没有首通清单；
    // 解锁数 = 已通关数（只有通关才会解锁下一关），据此补出一份首通记录。
    if (!this.cleared.length && this.unlocked > 0) {
      for (var clearedIndex = 0; clearedIndex < this.unlocked; clearedIndex++) {
        this.cleared.push(C.LEVELS[clearedIndex].id);
      }
      this.saveTalents();
    }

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

    // mock 广告：本地倒计时结束后才发奖，期间暂停战斗
    if (this.ad) {
      this.ad.remaining -= dt;
      if (this.ad.remaining <= 0) this.finishAd();
    }

    // 引导卡片会暂停战斗，讲完再继续
    if (this.screen === 'playing' && !this.paused && !this.introCard && !this.ad) {
      // 第一关分步引导没走完时暂停准备倒计时，避免玩家被倒计时打断学习
      this.battle.prepPaused = !!(this.tutorialActive() && !this.tutorial.done);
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
    // 全面屏（19.5:9）比 480×854 更细长，等比缩放后上下会留出黑边。
    // 这里把黑边换算成逻辑单位交给背景做「铺满」（painter.drawBackground），
    // 交互区域仍然是 480×854，所以不会出现按钮跑到奇怪的位置。
    this.view.bleedX = this.view.offsetX / scale;
    this.view.bleedY = this.view.offsetY / scale;
    if (this.adapter.resizeCanvas) this.adapter.resizeCanvas(width, height);
  };

  /**
   * 宽松命中：小按钮在 360px 屏上只有 20~30 物理像素高，按不准。
   * 逻辑坐标下把矩形向外扩到「至少 44 物理像素」再判一次，
   * 视觉不变、热区变大，这是抖音小游戏常见做法。
   */
  App.prototype.hitRect = function (x, y, rect) {
    if (UI.pointInRect(x, y, rect)) return true;
    var scale = this.view && this.view.scale > 0 ? this.view.scale : 1;
    var min = 44 / scale;
    var w = Math.max(rect.w, min);
    var h = Math.max(rect.h, min);
    return UI.pointInRect(x, y, {
      x: rect.x - (w - rect.w) / 2,
      y: rect.y - (h - rect.h) / 2,
      w: w,
      h: h
    });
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
      if (this.hitRect(p.x, p.y, UI.start.play)) {
        this.playSound('click');
        if (this.guideSeen) this.openLevels();
        else this.screen = 'guide';
        return;
      }
      if (this.hitRect(p.x, p.y, UI.start.guide)) {
        this.playSound('click');
        this.screen = 'guide';
        return;
      }
      if (this.hitRect(p.x, p.y, UI.start.talents)) {
        this.playSound('click');
        this.openTalents();
        return;
      }
      return;
    }

    if (this.screen === 'talents') {
      for (var t = 0; t < Talents.BRANCHES.length; t++) {
        if (this.hitRect(p.x, p.y, this.talentRow(t))) {
          this.upgradeTalent(Talents.BRANCHES[t].id);
          return;
        }
      }
      if (this.hitRect(p.x, p.y, UI.talents.reset)) {
        this.resetTalents();
        return;
      }
      if (this.hitRect(p.x, p.y, UI.talents.back)) {
        this.playSound('click');
        this.screen = 'start';
        return;
      }
      return;
    }

    if (this.screen === 'guide') {
      if (this.hitRect(p.x, p.y, UI.guide.start)) {
        this.playSound('click');
        this.guideSeen = true;
        this.adapter.storage.set(STORAGE_GUIDE, '1');
        this.openLevels();
        return;
      }
      if (this.hitRect(p.x, p.y, UI.guide.back)) {
        this.playSound('click');
        this.screen = 'start';
        return;
      }
      return;
    }

    if (this.screen === 'levels') {
      for (var i = 0; i < C.LEVELS.length; i++) {
        if (!this.hitRect(p.x, p.y, this.levelRow(i))) continue;
        this.playSound('click');
        if (this.isUnlocked(i)) this.openLoadout(i);
        else this.showToast('先通过上一关再解锁', 'warn');
        return;
      }
      if (this.hitRect(p.x, p.y, UI.levels.month)) {
        this.playSound('click');
        this.monthCardAction();
        return;
      }
      if (this.hitRect(p.x, p.y, UI.levels.back)) {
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
        if (!this.hitRect(p.x, p.y, this.loadoutMinusRect(m))) continue;
        this.removeLoadout(level.pool[m]);
        return;
      }
      for (var k = 0; k < level.pool.length; k++) {
        if (!this.hitRect(p.x, p.y, this.loadoutCard(k))) continue;
        this.toggleLoadout(level.pool[k]);
        return;
      }
      if (this.hitRect(p.x, p.y, UI.loadout.start)) {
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
      if (this.hitRect(p.x, p.y, UI.loadout.back)) {
        this.playSound('click');
        this.openLevels();
        return;
      }
      return;
    }

    if (this.screen === 'result') {
      if (this.ad) return;
      if (this.lastSummary && this.lastSummary.defeat
        && this.lastSummary.defeatReason !== 'dawn'
        && this.lastSummary.defeatReason !== 'ember'
        && this.hitRect(p.x, p.y, UI.result.revive)) {
        this.startAd('revive');
        return;
      }
      if (this.hitRect(p.x, p.y, UI.result.again)) {
        this.playSound('click');
        this.startBattle(this.levelIndex, this.loadout);
        return;
      }
      if (this.canNextLevel() && this.hitRect(p.x, p.y, UI.result.next)) {
        this.playSound('click');
        this.openLoadout(this.levelIndex + 1);
        return;
      }
      if (!this.canNextLevel() && this.hitRect(p.x, p.y, UI.result.next)) {
        this.playSound('click');
        this.startBattle(this.levelIndex, this.loadout);
        return;
      }
      if (this.hitRect(p.x, p.y, UI.result.change)) {
        this.playSound('click');
        this.openLoadout(this.levelIndex);
        return;
      }
      if (this.hitRect(p.x, p.y, UI.result.home)) {
        this.playSound('click');
        this.openLevels();
        return;
      }
      return;
    }

    if (this.screen !== 'playing') return;

    // mock 广告播放期间不接受任何操作（倒计时结束自动发奖）
    if (this.ad) return;

    if (this.introCard) {
      if (this.hitRect(p.x, p.y, UI.intro.ok)) {
        this.playSound('click');
        this.dismissIntro();
      }
      return;
    }

    if (this.paused) {
      if (this.hitRect(p.x, p.y, UI.pause.resume)) {
        this.playSound('click');
        this.paused = false;
        return;
      }
      if (this.hitRect(p.x, p.y, UI.pause.restart)) {
        this.playSound('click');
        this.startBattle(this.levelIndex, this.loadout);
        return;
      }
      if (this.hitRect(p.x, p.y, UI.pause.home)) {
        this.playSound('click');
        this.openLevels();
        return;
      }
      return;
    }

    if (this.hitRect(p.x, p.y, UI.hud.speed)) {
      this.speed = this.speed === 1 ? 2 : 1;
      this.playSound('click');
      this.showToast('速度 x' + this.speed);
      return;
    }
    if (this.hitRect(p.x, p.y, UI.hud.pause)) {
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

    // mock 商业化入口（全部本地模拟，不发真实请求）
    if (this.hitRect(p.x, p.y, UI.ads.coins)) {
      this.startAd('coins');
      return;
    }
    if (this.hitRect(p.x, p.y, UI.ads.month)) {
      this.playSound('click');
      this.monthCardAction();
      return;
    }

    // 第一关引导：随时可以跳过
    if (this.tutorialActive() && this.hitRect(p.x, p.y, UI.tutorial.skip)) {
      this.skipTutorial();
      return;
    }

    // 战场补给：第 1 波后金币的消耗口（战斗中/波间可用）
    if (this.battle.state !== 'prep' && !this.battle.isTerminal()
      && UI.supply) {
      // 商店开关：战斗中也能随时展开买符印（取消购买限制）
      if (UI.shop.toggle && this.hitRect(p.x, p.y, UI.shop.toggle)) {
        this.toggleShop();
        return;
      }
      if (this.shopOpenUi) {
        // 商店展开时，面板上的「收起」按钮优先接管点击
        if (this.hitRect(p.x, p.y, UI.shop.start)) {
          this.toggleShop();
          return;
        }
      } else {
        for (var sp = 0; sp < C.SUPPLY_ORDER.length; sp++) {
          var supplyId = C.SUPPLY_ORDER[sp];
          if (!this.hitRect(p.x, p.y, UI.supply[supplyId])) continue;
          this.useSupply(supplyId);
          return;
        }
      }
    }

    // 准备阶段操作：开始波次 / 撤销出售 / 出售 / 商店选符印（战斗中商店不再关闭）
    if (this.battle.state === 'prep' && this.battle.canUndoSell()
      && this.hitRect(p.x, p.y, UI.shop.undo)) {
      this.undoSell();
      return;
    }
    if (this.battle.state === 'prep' && this.hitRect(p.x, p.y, UI.shop.start)) {
      this.startWave();
      return;
    }
    if (this.battle.state === 'prep' && this.selection !== null && this.selection !== undefined
      && this.hitRect(p.x, p.y, UI.shop.sell)) {
      this.sellSelected();
      return;
    }
    var shopIndex = this.shopVisible() ? this.shopCardAt(p.x, p.y) : -1;
    if (shopIndex >= 0) {
      var type = this.battle.shopTypes[shopIndex];
      if (!type) return;
      this.shopType = this.shopType === type ? null : type;
      if (this.shopType) {
        this.playSound('click');
        this.advanceTutorial('select');
      }
      return;
    }

    var cell = this.cellAt(p.x, p.y);
    if (cell >= 0) {
      this.press = {
        cell: cell,
        startX: p.x,
        startY: p.y,
        moved: false
      };
    } else {
      this.selection = null;
      this.shopType = null;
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
    if (target >= 0 && target !== from) {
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
    if (battle.board.isBlocked(index) || battle.board.isCampfire(index)) {
      this.selection = null;
      return;
    }
    var item = battle.board.at(index);

    // 空位：商店已选中类型 → 买下并放到这里
    if (!item) {
      if (this.shopType) {
        var bought = battle.buy(this.shopType, index);
        if (bought.ok) {
          this.playSound('buy');
          if (bought.altar) {
            this.showToast('余烬祭坛 · ' + C.SIGILS[bought.type].name + ' 直接 2 阶');
          }
          // 第一关引导的第一枚：放好后固定，开战前不允许再调整
          if (this.tutorialActive() && this.tutorialCurrent()
            && this.tutorialCurrent().id === 'place' && bought.item) {
            bought.item.locked = true;
            this.showToast('引导放置已固定 · 开战后可以自由调整');
          }
          this.shopType = null;
          this.advanceTutorial('place');
        } else {
          this.playSound('error');
          this.showToast(REJECT_TEXT[bought.reason] || '这里放不了', 'warn');
        }
        this.consumeEvents();
        return;
      }
      if (this.selection !== null && this.selection !== undefined) {
        battle.move(this.selection, index);
        this.selection = null;
      } else {
        this.showToast(battle.shopOpen()
          ? '先在下方商店选一种守夜符（战斗中也能买）'
          : '战斗中：点左下「商店」可以继续买', 'warn');
      }
      this.consumeEvents();
      return;
    }

    // 商店选中类型 + 点同种 1 阶符印 → 买下即合成（棋盘铺满时的唯一继续购买方式）
    if (this.shopType && item.type === this.shopType && item.level === 1) {
      var quick = battle.buy(this.shopType, index);
      if (quick.ok) {
        this.playSound('buy');
        this.showToast('买下即合成 · ' + C.SIGILS[quick.type].name + ' 2 阶');
        this.shopType = null;
      } else {
        this.playSound('error');
        this.showToast(REJECT_TEXT[quick.reason] || '现在不能合成', 'warn');
      }
      this.advanceTutorial('merge');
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
      this.advanceTutorial('merge');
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
    var size = this.battle ? this.battle.layout.size : UI.layout.size;
    for (var i = 0; i < size; i++) {
      if (this.battle && (this.battle.board.isBlocked(i) || this.battle.board.isCampfire(i))) continue;
      if (UI.pointInRect(x, y, UI.cellRect(i))) return i;
    }
    return -1;
  };

  /** 商店当前是否可见：准备阶段常驻；战斗中需要点「商店」展开 */
  App.prototype.shopVisible = function () {
    var battle = this.battle;
    if (!battle || !battle.shopOpen()) return false;
    return battle.state === 'prep' || !!this.shopOpenUi;
  };

  /** 战斗中商店遮罩的开关（收起时清掉已选类型，避免误放） */
  App.prototype.toggleShop = function () {
    this.shopOpenUi = !this.shopOpenUi;
    if (!this.shopOpenUi) this.shopType = null;
    this.playSound('click');
  };

  /** 商店卡片命中：返回 shopTypes 的下标 */
  App.prototype.shopCardAt = function (x, y) {
    var battle = this.battle;
    if (!battle) return -1;
    var card = UI.shop.card;
    for (var i = 0; i < battle.shopTypes.length; i++) {
      var col = i % card.cols;
      var row = Math.floor(i / card.cols);
      var rect = {
        x: card.x + col * (card.w + card.gapX),
        y: card.y + row * (card.h + card.gapY),
        w: card.w, h: card.h
      };
      if (UI.pointInRect(x, y, rect)) return i;
    }
    return -1;
  };

  /**
   * 关卡行热区：6 关以内单列；10 关改成两列网格，
   * 否则第 7 行会画到月卡入口和底栏下面。
   */
  App.prototype.levelRow = function (index) {
    var row = UI.levels.row;
    if (C.LEVELS.length <= 6) {
      return { x: row.x, y: row.y + index * row.spacing, w: row.w, h: row.h };
    }
    var col = index % 2;
    var line = Math.floor(index / 2);
    // 12 关以内用 78px 卡片；13 关起压到 70px / 76px 行距，避免第 7 行压住月卡入口
    var compact = C.LEVELS.length > 12;
    var w = 204;
    var h = compact ? 70 : 78;
    var top = compact ? 184 : 190;
    return {
      x: 30 + col * 216,
      y: top + line * (h + 6),
      w: w,
      h: h
    };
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

  /* ------------------------------ 准备阶段 / 主动购买 ------------------------------ */

  App.prototype.tutorialActive = function () {
    return this.screen === 'playing' && !!this.battle
      && this.battle.levelIndex === 0 && !this.tutorialSeen;
  };

  App.prototype.tutorialCurrent = function () {
    return Tutorial.current(this.tutorial);
  };

  App.prototype.monthCardStatus = function () {
    return Monetize.status(this.monthCard);
  };

  App.prototype.advanceTutorial = function (event) {
    if (!this.tutorialActive()) return;
    var result = Tutorial.advance(this.tutorial, event);
    if (result.completed) this.saveTutorial();
  };

  App.prototype.saveTutorial = function () {
    this.tutorialSeen = true;
    this.adapter.storage.set(STORAGE_TUTORIAL, '1');
  };

  App.prototype.skipTutorial = function () {
    Tutorial.skip(this.tutorial);
    this.saveTutorial();
    this.playSound('click');
    this.showToast('已跳过第一关引导');
  };

  /** 开始波次：第一关引导只要求「选商店 → 放第一枚」 */
  App.prototype.canStartWave = function () {
    if (!this.battle || this.battle.state !== 'prep') return false;
    if (!this.tutorialActive()) return true;
    return Tutorial.canStartWave(this.tutorial);
  };

  App.prototype.startWave = function () {
    if (!this.battle || this.battle.state !== 'prep') return;
    if (!this.canStartWave()) {
      this.playSound('error');
      this.showToast('先跟着引导：买 → 放第一枚', 'warn');
      return;
    }
    var result = this.battle.startWave();
    if (result.ok) {
      this.advanceTutorial('start');
      this.shopType = null;
      this.consumeEvents();
    }
  };

  App.prototype.sellSelected = function () {
    var battle = this.battle;
    if (!battle || this.selection === null || this.selection === undefined) return;
    var result = battle.sell(this.selection);
    this.selection = null;
    if (result.ok) {
      this.playSound('buy');
      this.showToast('出售 ' + C.SIGILS[result.type].name + ' · +' + result.refund
        + ' 余烬币（5 秒内可撤销）');
    }
    this.consumeEvents();
  };

  App.prototype.undoSell = function () {
    var battle = this.battle;
    if (!battle) return;
    var result = battle.undoSell();
    if (result.ok) {
      this.playSound('click');
      this.showToast('已撤销 · ' + C.SIGILS[result.type].name + ' 回到原位');
    } else {
      this.playSound('error');
      this.showToast(REJECT_TEXT[result.reason] || '无法撤销', 'warn');
    }
    this.consumeEvents();
  };

  /** 战场补给：修补篝火 / 疾风，扣金币、进冷却、记账 */
  App.prototype.useSupply = function (id) {
    var battle = this.battle;
    if (!battle) return;
    var result = battle.useSupply(id);
    if (!result.ok) {
      this.showToast(REJECT_TEXT[result.reason] || '补给不可用', 'warn');
    }
    this.consumeEvents();
  };

  /* ------------------------------ mock 商业化 ------------------------------ */

  App.prototype.startAd = function (kind) {
    if (!this.battle) return;
    if (this.ad) return;
    var check = Monetize.canUse(this.battle, kind);
    if (!check.ok) {
      this.playSound('error');
      this.showToast(REJECT_TEXT['ad-' + check.reason] || '现在还不能用这个奖励', 'warn');
      return;
    }
    this.playSound('click');
    var wait = Monetize.adWaitSeconds(this.monthCard);
    this.ad = { kind: kind, remaining: wait, total: Math.max(0.001, wait) };
    if (wait <= 0.001) this.finishAd();
  };

  App.prototype.finishAd = function () {
    var ad = this.ad;
    this.ad = null;
    if (!ad || !this.battle) return;
    var result = Monetize.apply(this.battle, ad.kind);
    if (!result.ok) {
      this.showToast('奖励不可用', 'warn');
      return;
    }
    if (ad.kind === 'coins') {
      this.showToast('MOCK 广告奖励 · +' + result.coins + ' 余烬币');
    } else if (ad.kind === 'double') {
      this.showToast('下一波波次奖励翻倍');
    } else if (ad.kind === 'revive') {
      this.screen = 'playing';
      this.lastSummary = null;
      this.endTimer = 0;
      this.paused = false;
      this.showToast('篝火复燃 · 敌人退回森林');
    }
    this.playSound('clear');
    this.consumeEvents();
  };

  /** 月卡：未开通 → mock 开通；未领 → 领每日金币；已领 → 切去广告 */
  App.prototype.monthCardAction = function () {
    var status = Monetize.status(this.monthCard);
    if (!status.owned) {
      var bought = Monetize.purchase(this.monthCard);
      if (bought.ok) {
        this.adapter.storage.set(STORAGE_MONTHCARD, Monetize.serializeMonthCard(this.monthCard));
        this.showToast('MOCK 月卡已开通（¥0，不接支付）');
      }
      return;
    }
    if (status.claimable) {
      var claim = Monetize.claim(this.monthCard);
      if (claim.ok) {
        if (this.battle) this.battle.coins += claim.coins;
        this.adapter.storage.set(STORAGE_MONTHCARD, Monetize.serializeMonthCard(this.monthCard));
        this.showToast('MOCK 月卡每日 +' + claim.coins + ' 余烬币');
      }
      return;
    }
    var toggled = Monetize.toggleNoAds(this.monthCard);
    this.adapter.storage.set(STORAGE_MONTHCARD, Monetize.serializeMonthCard(this.monthCard));
    if (toggled.ok) this.showToast('MOCK 月卡免广告：' + (toggled.noAds ? '开' : '关'));
  };

  /* ------------------------------ 流程 ------------------------------ */

  App.prototype.openLevels = function () {
    this.screen = 'levels';
    this.battle = null;
    this.paused = false;
    this.selection = null;
    this.shopType = null;
    this.drag = null;
    this.press = null;
    this.introCard = null;
    this.introQueue.length = 0;
    this.endTimer = 0;
    this.ad = null;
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
    this.shopType = null;
    this.shopOpenUi = false;
    this.introCard = null;
    this.introQueue.length = 0;
    this.loadout = Sigils.defaultLoadout(C.LEVELS[this.levelIndex]);
    UI.setLayout(C.LEVELS[this.levelIndex]);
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
      loadout: this.loadout,
      talents: this.talents
    });
    UI.setLayout(level);
    this.screen = 'playing';
    this.paused = false;
    this.speed = 1;
    this.selection = null;
    this.shopType = null;
    // 战斗中的商店遮罩：点「商店」按钮展开（准备阶段默认展开）
    this.shopOpenUi = false;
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
    this.ad = null;
    this.tutorial = Tutorial.create();
    this.effects.clear();
    this.toast = null;
    this.synergyIds = [];
    // 关卡机制：进关先说清楚「这一关在教我什么 / 考我什么」
    if (level.rule && level.rule.tip && this.levelIndex > 0) {
      this.showToast(level.rule.name + ' · ' + level.rule.tip);
    }
    this.consumeEvents();
  };

  App.prototype.canNextLevel = function () {
    return this.lastSummary && this.lastSummary.victory
      && this.levelIndex + 1 < C.LEVELS.length;
  };

  /* --------------------------- 局外养成：守夜人天赋 --------------------------- */

  /** 可用印记 = 首次通关数 × 2 − 已花费 */
  App.prototype.marksAvailable = function () {
    return Talents.available(this.talents, this.cleared.length);
  };

  App.prototype.saveTalents = function () {
    this.adapter.storage.set(STORAGE_TALENTS, Talents.serialize(this.talents));
    this.adapter.storage.set(STORAGE_CLEARED, JSON.stringify(this.cleared));
  };

  /** 卡片热区（整张卡都能点，右侧另有 + 号提示） */
  App.prototype.talentRow = function (index) {
    var card = UI.talents.card;
    return {
      x: card.x,
      y: card.y + index * (card.h + card.gap),
      w: card.w,
      h: card.h
    };
  };

  App.prototype.upgradeTalent = function (id) {
    var result = Talents.upgrade(this.talents, id, this.cleared.length);
    if (!result.ok) {
      this.playSound('error');
      this.showToast(result.reason === 'max' ? '这条天赋已经满级'
        : ('守夜印记不足（需要 ' + (result.need || 1) + '）'), 'warn');
      return false;
    }
    this.talents = result.state;
    this.saveTalents();
    this.playSound('merge');
    this.showToast(Talents.branchOf(id).name + ' 提升到 ' + result.level + ' 级');
    return true;
  };

  App.prototype.resetTalents = function () {
    if (Talents.spent(this.talents) === 0) {
      this.showToast('还没有投入印记', 'warn');
      return;
    }
    this.talents = Talents.reset();
    this.saveTalents();
    this.playSound('click');
    this.showToast('已重置天赋，印记全部返还');
  };

  App.prototype.openTalents = function () {
    this.screen = 'talents';
    this.selection = null;
    this.shopType = null;
  };

  /** 供渲染层读取的天赋视图（不把 Talents 模块塞进 painter） */
  App.prototype.talentView = function () {
    var available = this.marksAvailable();
    var spent = Talents.spent(this.talents);
    var rows = [];
    for (var i = 0; i < Talents.BRANCHES.length; i++) {
      var def = Talents.BRANCHES[i];
      var level = this.talents[def.id] || 0;
      var check = Talents.canUpgrade(this.talents, def.id, this.cleared.length);
      rows.push({
        id: def.id,
        name: def.name,
        glyph: def.glyph,
        desc: def.desc,
        tip: def.tip,
        level: level,
        max: def.max,
        cost: check.ok ? check.cost : 0,
        canUpgrade: check.ok,
        maxed: level >= def.max
      });
    }
    return {
      rows: rows,
      available: available,
      spent: spent,
      cleared: this.cleared.length,
      total: C.LEVELS.length
    };
  };

  App.prototype.finish = function () {
    if (!this.battle || this.screen !== 'playing') return;
    // 结算页不再显示战斗中的飘字（否则会盖住失败诊断的标题）
    this.toast = null;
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
      // 首次通关给「守夜印记」，重复通关不再叠加（避免刷关卡刷天赋）
      if (this.cleared.indexOf(level.id) < 0) {
        this.cleared.push(level.id);
        this.saveTalents();
        this.showToast('首次通关 · 守夜印记 +' + Talents.MARKS_PER_CLEAR);
      }
    }
    this.screen = 'result';
    this.paused = false;
    this.introCard = null;
    this.selection = null;
    this.shopType = null;
    this.shopOpenUi = false;
    this.drag = null;
    this.press = null;
    this.endTimer = 0;
    this.ad = null;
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
          this.advanceTutorial('charge');
          break;
        }
        case 'sell': {
          var sc = UI.cellCenter(e.index);
          this.effects.text(sc.x, sc.y - 30, '+' + e.refund, '#ffd76e', 12, -36);
          this.effects.sparks(sc.x, sc.y, '#d9c08a', 5, 70);
          break;
        }
        case 'undoSell': {
          var uc = UI.cellCenter(e.index);
          this.effects.ring(uc.x, uc.y, 34, '#ffe6a0', 0.4, 2);
          this.effects.text(uc.x, uc.y - 30, '撤销', '#ffe6a0', 11, -30);
          this.playSound('buy');
          break;
        }
        case 'supply': {
          if (e.kind === 'repair') {
            var hc0 = UI.worldToScreen(0, 0);
            this.effects.heal(hc0.x + 6, hc0.y - 6);
            this.effects.ring(hc0.x, hc0.y, 66, '#a8e07a', 0.55, 3);
            this.effects.text(hc0.x + 26, hc0.y - 58, '+' + e.heal, '#a8f0a0', 13, -38);
            this.playSound('herb');
            this.showToast('紧急修补 · 篝火 +' + e.heal + '（−' + e.cost + ' 余烬）');
            this.adapter.vibrate('light');
          } else if (e.kind === 'sprint') {
            this.heroPulse = {
              x: UI.worldToScreen(this.battle.hero.x, this.battle.hero.y).x,
              y: UI.worldToScreen(this.battle.hero.x, this.battle.hero.y).y,
              kind: 'haste', life: 0.45, maxLife: 0.45
            };
            this.playSound('haste');
            this.showToast('疾风 · 守夜人加速 ' + e.seconds.toFixed(0) + ' 秒（−' + e.cost + ' 余烬）');
            this.adapter.vibrate('light');
          }
          break;
        }
        case 'laneCharge': {
          var sideName = { left: '左', right: '右', top: '上', bottom: '下' }[e.side] || e.side;
          this.showToast('夜袭冲锋 · ' + sideName + '侧来怪加速（移速 ×' + e.speed + '）');
          this.effects.flash(0.14, '226,90,60');
          this.playSound('wave');
          this.adapter.vibrate('medium');
          break;
        }
        case 'reinforceBlocked': {
          var bc = UI.cellCenter(e.index);
          this.effects.ring(bc.x, bc.y, 32, '#ffb066', 0.5, 3);
          this.effects.text(bc.x, bc.y - 30, '堵塞 ' + e.lock + 's', '#ffb066', 11, -28);
          this.playSound('error');
          this.showToast('没有空格 · 空投箱压住了符印，' + e.lock + ' 秒不能充能');
          break;
        }
        case 'affix': {
          var affixDef = C.ELITE_AFFIXES[e.affix] || {};
          this.effects.ring(pos.x, pos.y, 26, affixDef.color || '#f0d08a', 0.45, 2);
          this.effects.sparks(pos.x, pos.y, affixDef.color || '#f0d08a', 8, 90);
          this.effects.text(pos.x, pos.y - 30, affixDef.name || '词缀', affixDef.color || '#f0d08a', 11, -30);
          this.playSound('merge');
          break;
        }
        case 'split': {
          this.effects.ring(pos.x, pos.y, 20, '#b7d47a', 0.35, 2);
          this.playSound('hit');
          break;
        }
        case 'evolve': {
          this.effects.ring(pos.x, pos.y, 40, '#f2e3b0', 0.6, 3);
          this.effects.sparks(pos.x, pos.y, '#f2e3b0', 10, 110);
          this.effects.text(pos.x, pos.y - 28, '结茧羽化', '#f2d79a', 11, -34);
          this.playSound('merge');
          this.adapter.vibrate('medium');
          this.showToast('蚀根虫结茧羽化 · 石背獾加入兽潮（冻住可以打断结茧）', 'warn');
          break;
        }
        case 'wardPierce': {
          var wpAt = UI.worldToScreen(0, 0);
          this.effects.text(wpAt.x + 30, wpAt.y - 34, '穿盾', '#ffb066', 10.5, -26);
          break;
        }
        case 'dawn': {
          this.effects.flash(0.36, '240,200,130');
          this.effects.shakeBy(8);
          this.playSound('lose');
          this.adapter.vibrate('heavy');
          this.showToast('黎明已至 · 兽潮还剩 ' + e.left + ' 只没清完', 'warn');
          break;
        }
        case 'wardAbsorb': {
          var wc = UI.worldToScreen(0, 0);
          this.effects.ring(wc.x, wc.y, 58, '#9fe8ff', 0.4, 3);
          this.effects.text(wc.x + 34, wc.y - 40, '霜盾 -' + e.absorbed, '#9fe8ff', 11, -28);
          break;
        }
        case 'chillBurst': {
          this.effects.text(pos.x, pos.y - 24, '冰爆 -' + e.amount, '#a8d8ff', 11, -30);
          this.effects.ring(pos.x, pos.y, 24, '#bde6ff', 0.32, 2);
          break;
        }
        case 'crateSqueeze': {
          var capAt = UI.worldToScreen(0, 0);
          var lost = this.battle.maxHp - e.cap;
          this.effects.ring(capAt.x, capAt.y, 72, '#d08a5a', 0.55, 3);
          this.effects.text(capAt.x, capAt.y - 44, '上限 -' + lost, '#ffb066', 11, -28);
          this.playSound('error');
          this.showToast('空投箱压住火头 · 篝火耐久上限降到 ' + e.cap, 'warn');
          break;
        }
        case 'armorBreak': {
          this.effects.ring(pos.x, pos.y, 34, '#9fe8ff', 0.5, 3);
          this.playSound('merge');
          this.showToast(e.left > 0
            ? '冰甲冻裂 · 还剩 ' + e.left + ' 层（长夜仍在侵蚀篝火、治疗仍被封）'
            : '冰甲全碎 · 长夜侵蚀停止，月光草恢复生效');
          break;
        }
        case 'nightDrain': {
          var ndAt = UI.worldToScreen(0, 0);
          this.effects.ring(ndAt.x, ndAt.y, 58, '#8fb6ff', 0.4, 2);
          this.effects.text(ndAt.x, ndAt.y - 48, '长夜 -' + e.amount, '#9fbcff', 11, -26);
          break;
        }
        case 'reinforce': {
          var rc = UI.cellCenter(e.index);
          this.effects.ring(rc.x, rc.y, 36, '#7fc6c4', 0.6, 3);
          this.effects.text(rc.x, rc.y - 34, '空投 ' + C.SIGILS[e.type].name, '#bff2ee', 11, -34);
          this.playSound('buy');
          this.showToast('空投增援 · 白得一枚 ' + C.SIGILS[e.type].name);
          break;
        }
        case 'spawn': {
          if (e.tier === 'boss') {
            var bossName = (C.ENEMIES[e.type] && C.ENEMIES[e.type].name) || '首领';
            this.showToast('首领来袭 · ' + bossName);
            this.effects.shakeBy(4);
            this.effects.ring(pos.x, pos.y, 64, '#ff8a5a', 0.7, 4);
            this.playSound('wave');
            this.adapter.vibrate('heavy');
          }
          break;
        }
        case 'bossEnrage': {
          this.showToast('首领狂暴 · 冲撞伤害提升，尽快击杀');
          this.effects.shakeBy(6);
          this.effects.flash(0.2, '226,90,60');
          this.playSound('campfire');
          this.adapter.vibrate('heavy');
          break;
        }
        case 'prep': {
          this.showToast('准备阶段 · 买/放/合成后开始第 ' + e.wave + ' 波');
          break;
        }
        case 'intermission': {
          this.shopType = null;
          this.showToast('第 ' + e.wave + ' 波 · ' + e.seconds.toFixed(1) + ' 秒后自动开始');
          break;
        }
        case 'doubleBonus': {
          this.showToast('MOCK 双倍奖励 · 本波 +' + e.bonus + ' 余烬币');
          break;
        }
        case 'revive': {
          var rc = UI.worldToScreen(0, 0);
          this.effects.ring(rc.x, rc.y, 120, '#a8e07a', 0.8, 5);
          this.effects.flash(0.2, '150,220,110');
          this.adapter.vibrate('heavy');
          break;
        }
        case 'adReward': {
          this.showToast('MOCK 广告奖励 · ' + e.kind);
          break;
        }
        case 'hit': {
          if (e.id !== undefined) this.hitFlashes[e.id] = this.time + 0.1;
          var hitColor = e.kind === 'flame' ? '#ffb35c'
            : (e.kind === 'ember' ? '#ff9a5a' : (e.kind === 'bow' ? '#ffe3a0' : '#d7efff'));
          this.effects.sparks(pos.x, pos.y, hitColor, e.kind === 'ember' ? 1 : 2, 64);
          if (e.crit) {
            // 暴击：更大的爆点 + 明确文字，读得出来才叫战斗交互
            this.effects.ring(pos.x, pos.y, 26, '#ffe27a', 0.32, 3);
            this.effects.text(pos.x, pos.y - 18, '暴击 ' + e.amount, '#ffe27a', 13, -40);
            this.effects.shakeBy(1.6);
          } else if (e.combo && e.combo > 1.1) {
            this.effects.text(pos.x, pos.y - 14, String(e.amount),
              e.combo > 1.3 ? '#ffd06a' : '#fff4cc', 11, -34);
          } else if (e.amount >= 7 || e.kind === 'ember' || Math.random() < 0.3) {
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
            if (e.sealed) {
              // 长夜冰甲封住月光：治疗没生效，给一次明确的失败反馈
              this.effects.ring(hc.x, hc.y, 52, '#7d93b8', 0.4, 2);
              this.effects.text(hc.x, hc.y - 44, '月光被封', '#9fb6d8', 11, -30);
              this.playSound('error');
            } else {
              this.effects.heal(hc.x + 8, hc.y - 8);
              this.effects.text(hc.x + 36, hc.y - 48, '+' + e.amount, '#a8f0a0', 12, -36);
              this.playSound('herb');
            }
            // 「月光回响」：月光顺手给矛/弓补了一枪，要在牌面上读得出来
            if (e.overcharge >= 0) {
              var op = UI.cellCenter(e.overcharge);
              this.effects.ring(op.x, op.y, 30, '#b6f0c0', 0.4, 2);
              this.effects.text(op.x, op.y - 18, '月光回响', '#c8f4cc', 9.5, -26);
            }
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
        case 'escort': {
          var ep = UI.worldToScreen(e.x, e.y);
          this.effects.ring(ep.x, ep.y, 34, '#ffd88a', 0.5, 2);
          this.showToast('提灯人出发 · 护他到篝火就能补火');
          break;
        }
        case 'escortHold': {
          var hp0 = UI.worldToScreen(e.x, e.y);
          this.effects.ring(hp0.x, hp0.y, 52, '#ffd88a', 0.6, 3);
          this.effects.embers(hp0.x, hp0.y, 5);
          this.showToast('提灯人守住结界边 · 附近怪物被他吸引（' + e.seconds.toFixed(0) + 's）');
          break;
        }
        case 'escortHit': {
          var eh = UI.worldToScreen(e.x, e.y);
          this.effects.sparks(eh.x, eh.y, '#ffcf88', 3, 60);
          break;
        }
        case 'escortReturn': {
          var er = UI.worldToScreen(e.x, e.y);
          this.effects.ring(er.x, er.y, 30, '#ffe0a0', 0.4, 2);
          break;
        }
        case 'escortLost': {
          var el0 = UI.worldToScreen(e.x, e.y);
          this.effects.death(el0.x, el0.y, '#ffb07a', 1.2);
          this.showToast('提灯人倒下了 · 这一波没有补给', 'warn');
          this.playSound('error');
          break;
        }
        case 'escortArrive': {
          var ea = UI.worldToScreen(0, 0);
          this.effects.heal(ea.x + 10, ea.y - 10);
          this.effects.ring(ea.x, ea.y, 70, '#ffe0a0', 0.6, 3);
          if (e.gain > 0) {
            this.effects.text(ea.x, ea.y - 56, '火更旺 +' + e.gain, '#ffe9a8', 12, -36);
            this.showToast('提灯人抵达 · 篝火 +' + e.amount + '，耐久上限 +' + e.gain);
          } else {
            this.effects.text(ea.x, ea.y - 56, '+' + e.amount, '#a8f0a0', 12, -36);
            this.showToast('提灯人抵达 · 篝火 +' + e.amount);
          }
          this.playSound('herb');
          break;
        }
        case 'lanternBurn': {
          var lb = UI.worldToScreen(e.x, e.y);
          this.effects.embers(lb.x, lb.y, 2);
          break;
        }
        case 'pin': {
          var pp = UI.worldToScreen(e.x, e.y);
          this.effects.ring(pp.x, pp.y, 26, '#a8c8ff', 0.4, 2);
          this.effects.text(pp.x, pp.y - 26, '定身', '#cfe4ff', 10, -28);
          break;
        }
        case 'lampAbsorb': {
          var lp = UI.worldToScreen(0, 0);
          this.effects.ring(lp.x, lp.y, 46, '#ffe3a8', 0.35, 2);
          this.effects.text(lp.x - 26, lp.y - 44, '护罩 -' + e.absorbed, '#ffe9b0', 9.5, -26);
          break;
        }
        case 'emberFail': {
          this.showToast('天亮时篝火只剩 ' + Math.round(e.ratio * 100) + '%，没守住', 'warn');
          this.playSound('error');
          break;
        }
        case 'waveStart': {
          this.shopType = null;
          this.showToast('第 ' + e.wave + ' 波 · ' + (e.auto ? '倒计时结束，自动开始' : '夜袭来袭'));
          this.playSound('wave');
          break;
        }
        case 'waveClear': {
          this.showToast('第 ' + e.wave + ' 波守住 · +' + e.bonus + ' 余烬币'
            + (e.interest ? ' · 利息 +' + e.interest : ''));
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
    this.refreshSynergies();
  };

  /**
   * 羁绊提示（v2.15）：棋盘上第一次凑齐一对符印时飘一条，之后只做静默记录，
   * 避免每买一枚都刷屏。
   */
  App.prototype.refreshSynergies = function () {
    if (!this.battle) {
      this.synergyIds = [];
      return;
    }
    var active = this.battle.activeSynergies();
    var ids = active.map(function (def) { return def.id; });
    if (!this.synergyIds) this.synergyIds = [];
    for (var i = 0; i < active.length; i++) {
      if (this.synergyIds.indexOf(active[i].id) < 0) {
        this.showToast('羁绊 · ' + active[i].name + ' 生效', 'good');
        this.playSound('clear');
      }
    }
    this.synergyIds = ids;
  };

  return App;
}));

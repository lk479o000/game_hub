/**
 * 应用层：界面路由、输入（点选/拖拽/队列）、战斗循环、音效与存档。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./platform.js'), require('./audio.js'),
      require('./core/config.js'), require('./core/battle.js'), require('./core/save.js'), require('./core/rng.js'),
      require('./render/pen.js'), require('./render/units.js'), require('./render/field.js'),
      require('./render/hud.js'), require('./render/ui.js')
    );
  } else {
    root.InkSiege = root.InkSiege || {};
    root.InkSiege.App = factory(
      root.InkSiege.Platform, root.InkSiege.Audio,
      root.InkSiege.Config, root.InkSiege.Battle, root.InkSiege.Save, root.InkSiege.Rng,
      root.InkSiege.Pen, root.InkSiege.Units, root.InkSiege.Field, root.InkSiege.Hud, root.InkSiege.Ui
    );
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (PlatformMod, AudioMod, Config, BattleMod, SaveMod, RngMod, Pen, Units, FieldMod, Hud, Ui) {
  'use strict';

  var RULE = Config.RULE;
  var Field = FieldMod.Field;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function App(platform) {
    this.platform = platform || PlatformMod.create();
    this.ctx = this.platform.ctx;
    this.audio = AudioMod.create(this.platform);
    this.save = SaveMod.create(this.platform.storage);
    this.screen = 'title';
    this.modal = null;
    this.time = 0;
    this.last = 0;
    this.field = new Field();
    this.battle = null;
    this.levelId = clamp(this.save.data.lastLevel || 1, 1, 10);
    this.matchingT = 0;
    this.vsT = 0;
    this.finishT = 0;
    this.announce = null;
    this.drag = null;
    this.selectedIndex = -1;
    this.resultInfo = null;
    this.logLines = [];
    this.rankRows = [];
    this.opponent = null;
    this.paused = false;
    this.today = todayKey();
    this.dailyCardId = this.pickDailyCard();
    this.buildLayouts();
    this.bindInput();
    this.rebuildMeta();
  }

  App.prototype.pickDailyCard = function () {
    var ids = Config.CARD_IDS;
    var seed = RngMod.hash(this.today + this.save.data.wins);
    return ids[seed % ids.length];
  };

  App.prototype.buildLayouts = function () {
    var w = this.platform.width, h = this.platform.height;
    var st = this.platform.safeTop, sb = this.platform.safeBottom;
    this.layouts = {
      title: Ui.buildTitle(w, h, st, sb),
      home: Ui.buildHome(w, h, st, sb, this.save, Config.levelById(this.levelId)),
      level: Ui.buildLevel(w, h, st, sb, Config.levelById(this.levelId)),
      deck: Ui.buildDeck(w, h, st, sb),
      matching: Ui.buildMatching(w, h, st, sb),
      vs: Ui.buildVs(w, h, st, sb),
      pause: Ui.buildPause(w, h),
      result: Ui.buildResult(w, h, st, sb),
      daily: Ui.buildDaily(w, h),
      settings: Ui.buildSettings(w, h),
      log: Ui.buildLog(w, h),
      rank: Ui.buildRank(w, h)
    };
    this.w = w;
    this.h = h;
  };

  App.prototype.rebuildMeta = function () {
    var names = Config.AI_NAMES.slice();
    var rng = RngMod.create('rank' + this.save.data.wins);
    var rows = [];
    for (var i = 0; i < 9; i++) {
      rows.push({
        name: names[i % names.length],
        score: Math.max(3, 40 - i * 3 + Math.floor(rng.next() * 6))
      });
    }
    rows.push({ name: '我（' + this.save.data.wins + ' 胜）', score: 20 + this.save.data.wins * 2 });
    this.rankRows = rows;

    var lines = [];
    var cleared = this.save.data.cleared;
    for (var c = cleared.length - 1; c >= 0 && lines.length < 4; c--) {
      lines.push({ text: '第 ' + cleared[c] + ' 关 ' + Config.levelById(cleared[c]).name + ' · 已破敌城', win: true });
    }
    if (this.save.data.losses) lines.push({ text: '累计失守 ' + this.save.data.losses + ' 次，墨债未清', win: false });
    if (this.save.data.wins) lines.push({ text: '累计破城 ' + this.save.data.wins + ' 次', win: true });
    if (!lines.length) {
      lines.push({ text: '营中无战报，先去打一仗。', win: false });
      lines.push({ text: '提示：墨色相溶即散，别让红墨贴上来。', win: true });
    }
    this.logLines = lines;
  };

  App.prototype.opponentFor = function (levelId) {
    var lv = Config.levelById(levelId);
    var rng = RngMod.create('foe' + levelId + this.save.data.wins);
    var name = Config.AI_NAMES[rng.int(0, Config.AI_NAMES.length - 1)];
    var rank = lv.aiSkill <= 2 ? '乡勇' : lv.aiSkill <= 4 ? '亭长' : lv.aiSkill <= 6 ? '军侯' : lv.aiSkill <= 8 ? '校尉' : '中郎将';
    return { name: name, rank: rank, skill: lv.aiSkill };
  };

  App.prototype.bindInput = function () {
    var self = this;
    this.platform.onPointer(
      function (x, y) { self.onDown(x, y); },
      function (x, y) { self.onMove(x, y); },
      function (x, y) { self.onUp(x, y); }
    );
    this.platform.onResize(function () { self.buildLayouts(); });
    if (!this.platform.isTT && typeof window !== 'undefined') {
      window.addEventListener('resize', function () {
        self.platform.resize();
        self.buildLayouts();
      });
      window.addEventListener('orientationchange', function () {
        setTimeout(function () { self.platform.resize(); self.buildLayouts(); }, 120);
      });
    }
  };

  App.prototype.start = function () {
    var self = this;
    this.last = this.platform.now();
    function frame(now) {
      var dt = (now - self.last) / 1000;
      if (!isFinite(dt) || dt < 0) dt = 0.016;
      self.last = now;
      dt = Math.min(0.05, dt);
      self.update(dt);
      self.render();
      self.platform.raf(frame);
    }
    this.platform.raf(frame);
  };

  /* ---------------- 状态流转 ---------------- */

  App.prototype.goto = function (screen) {
    this.screen = screen;
    this.modal = null;
    this.drag = null;
    this.selectedIndex = -1;
    if (screen === 'home') {
      this.layouts.home = Ui.buildHome(this.w, this.h, this.platform.safeTop, this.platform.safeBottom, this.save, Config.levelById(this.levelId));
      this.rebuildMeta();
    }
  };

  App.prototype.startLevel = function (id) {
    this.levelId = clamp(id || 1, 1, Config.LEVELS.length);
    this.save.data.lastLevel = this.levelId;
    this.save.flush();
    this.layouts.level = Ui.buildLevel(this.w, this.h, this.platform.safeTop, this.platform.safeBottom, Config.levelById(this.levelId));
    this.opponent = this.opponentFor(this.levelId);
    this.matchingT = 0;
    this.goto('matching');
    this.audio.play('match');
  };

  App.prototype.beginBattle = function () {
    var lv = Config.levelById(this.levelId);
    this.battle = BattleMod.create({
      level: lv,
      seed: 'battle-' + this.levelId + '-' + Date.now() % 100000,
      blueDeck: this.save.deck()
    });
    this.field.reset();
    this.finishT = 0;
    this.resultInfo = null;
    this.paused = false;
    this.announce = null;
    this.goto('battle');
    var hint = lv.tutorial || '拖兵牌到战场，先占据点再破城';
    this.setAnnounce('战起', hint, 3.4);
    this.audio.play('capture');
  };

  App.prototype.setAnnounce = function (text, sub, life) {
    this.announce = { text: text, sub: sub, age: 0, life: life || 2.2 };
  };

  App.prototype.quitToHome = function () {
    this.battle = null;
    this.paused = false;
    this.goto('home');
  };

  App.prototype.restart = function () {
    this.modal = null;
    this.beginBattle();
  };

  /* ---------------- 更新 ---------------- */

  App.prototype.update = function (dt) {
    this.time += dt;
    if (this.screen === 'matching') {
      this.matchingT += dt;
      if (this.matchingT > 1.6) {
        this.vsT = 0;
        this.screen = 'vs';
      }
    } else if (this.screen === 'vs') {
      this.vsT += dt;
      if (this.vsT > 1.5) this.beginBattle();
    } else if (this.screen === 'battle' && this.battle && !this.modal) {
      this.updateBattle(dt);
    }
    if (this.announce) {
      this.announce.age += dt;
      if (this.announce.age > this.announce.life) this.announce = null;
    }
    if (this.modal === 'result' && this.resultInfo) {
      // 结算界面不再推进战局
    }
  };

  App.prototype.updateBattle = function (dt) {
    var sim = this.battle;
    if (sim.status === 'running') {
      sim.update(dt);
    }
    var fx = sim.drainFx();
    for (var i = 0; i < fx.length; i++) {
      var f = fx[i];
      this.field.addFx(f);
      this.handleFxSound(f);
    }
    this.field.update(dt);
    if (sim.status !== 'running') {
      this.finishT += dt;
      if (this.finishT > 0.9 && this.modal !== 'result') this.showResult();
    }
  };

  App.prototype.handleFxSound = function (f) {
    if (f.t === 'deploy') this.audio.play('deploy');
    else if (f.t === 'annihilate') this.audio.play('ink');
    else if (f.t === 'capture') {
      this.audio.play('capture');
      this.setAnnounce(f.side === 'blue' ? '据点入手' : '据点失守', this.nodeName(f.node), 1.8);
      this.platform.vibrate(18);
    } else if (f.t === 'arrow') this.audio.play('arrow');
    else if (f.t === 'build') this.audio.play('build');
    else if (f.t === 'cast') {
      this.audio.play('skill');
      if (f.kind === 'fire') this.audio.play('fire');
    } else if (f.t === 'combo') {
      this.audio.play('combo');
      this.lastCombo = f.name;
      this.setAnnounce(f.name, f.detail + ' · 敌军 ' + (f.n || 1) + ' 队受创', 2.2);
      this.platform.vibrate(20);
    } else if (f.t === 'summon') {
      this.audio.play('deploy');
    } else if (f.t === 'final') {
      this.lastPhase = 'final';
      this.setAnnounce('决战', '最后三十秒 · 双方回墨 +50%', 3);
      this.audio.play('match');
      this.platform.vibrate(26);
    } else if (f.t === 'boom') {
      this.audio.play('fire');
    } else if (f.t === 'gateHit') {
      this.audio.play('gate');
      this.platform.vibrate(24);
    } else if (f.t === 'end') {
      this.audio.play(f.status === 'win' ? 'win' : 'lose');
    }
  };

  App.prototype.nodeName = function (id) {
    var sim = this.battle;
    if (!sim) return '';
    for (var i = 0; i < sim.nodes.length; i++) if (sim.nodes[i].id === id) return sim.nodes[i].name;
    return '';
  };

  App.prototype.showResult = function () {
    var sim = this.battle;
    this.modal = 'result';
    this.paused = true;
    var win = sim.status === 'win';
    var draw = sim.status === 'draw';
    var result = draw ? 'draw' : (win ? 'win' : 'lose');
    if (this.resultInfo) return;
    this.resultInfo = {
      result: result,
      reason: sim.endReason,
      timeText: Math.floor(sim.t / 60) + ':' + pad2(Math.floor(sim.t % 60)),
      captures: sim.stats.captures,
      kills: sim.sides.blue.kills,
      combos: sim.stats.combos,
      skills: sim.stats.skills,
      hp: sim.sides.blue.coreHp,
      hpMax: sim.sides.blue.coreMax,
      hasNext: win && this.levelId < Config.LEVELS.length
    };
    this.save.record(this.levelId, win ? 'win' : (draw ? 'draw' : 'lose'), sim.t);
    this.rebuildMeta();
  };

  /* ---------------- 输入 ---------------- */

  App.prototype.onDown = function (x, y) {
    this.audio.unlock();
    var lay = this.layouts;
    if (this.screen === 'title') {
      this.goto('home');
      this.audio.play('tap');
      return;
    }
    if (this.modal) {
      this.handleModalDown(x, y);
      return;
    }
    if (this.screen === 'home') {
      this.handleHomeDown(x, y);
      return;
    }
    if (this.screen === 'level') {
      this.handleLevelDown(x, y);
      return;
    }
    if (this.screen === 'battle' && this.battle) {
      var hit = Hud.hit(this.hudLay(), x, y);
      if (!hit) return;
      if (hit.type === 'pause') {
        this.modal = 'pause';
        this.audio.play('tap');
        return;
      }
      if (hit.type === 'refresh') {
        if (this.battle.refresh('blue')) this.audio.play('tap');
        return;
      }
      if (hit.type === 'card') {
        var cardId = this.battle.sides.blue.hand[hit.index];
        if (!cardId) return;
        this.selectedIndex = hit.index;
        this.drag = {
          index: hit.index, cardId: cardId, x: x, y: y, startX: x, startY: y, moved: false, overField: false
        };
        this.audio.play('tap');
        return;
      }
      if (hit.type === 'field') {
        if (this.selectedIndex >= 0) {
          this.deployAt(this.selectedIndex, x, y);
        }
      }
      return;
    }
    void lay;
  };

  App.prototype.onMove = function (x, y) {
    if (this.screen === 'battle' && this.drag) {
      this.drag.x = x;
      this.drag.y = y;
      if (Math.abs(x - this.drag.startX) + Math.abs(y - this.drag.startY) > 8) this.drag.moved = true;
      this.drag.overField = FieldMod.inField(this.hudLay().field, x, y);
    }
  };

  App.prototype.onUp = function (x, y) {
    if (this.screen === 'battle' && this.drag) {
      var drag = this.drag;
      this.drag = null;
      var lay = this.hudLay();
      if (FieldMod.inField(lay.field, x, y)) {
        this.deployAt(drag.index, x, y);
      } else if (!drag.moved) {
        // 单击选中：下一次点战场即出兵
        this.selectedIndex = drag.index;
      } else {
        this.selectedIndex = -1;
      }
    }
  };

  App.prototype.deployAt = function (index, x, y) {
    var sim = this.battle;
    if (!sim || sim.status !== 'running') return;
    var lay = this.hudLay();
    var world = FieldMod.toWorld(lay.field, x, y);
    var cardId = sim.sides.blue.hand[index];
    if (!cardId) return;
    var res = sim.deployHand('blue', index, world.x / Config.WORLD.w, world.y / Config.WORLD.h);
    if (res.ok) {
      this.audio.play('deploy');
      this.platform.vibrate(10);
      this.selectedIndex = -1;
    } else if (res.reason === 'ink') {
      // 墨不够：进队列，回墨自动出
      if (sim.queueCard('blue', cardId, world.x / Config.WORLD.w, world.y / Config.WORLD.h)) {
        this.setAnnounce('墨不足', '已入出兵队列', 1.4);
        this.audio.play('tap');
        this.selectedIndex = -1;
      }
    } else if (res.reason === 'cd') {
      this.setAnnounce('收令', '稍候再出兵', 1.0);
    }
  };

  App.prototype.handleHomeDown = function (x, y) {
    var lay = this.layouts.home;
    if (this.hitRect(lay.start, x, y, lay.start.r)) {
      this.startLevel(this.levelId);
      return;
    }
    for (var i = 0; i < lay.sideBtns.length; i++) {
      var b = lay.sideBtns[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        this.modal = b.id === 'settings' ? 'settings' : (b.id === 'log' ? 'log' : 'rank');
        this.audio.play('tap');
        return;
      }
    }
    if (x >= lay.daily.x && x <= lay.daily.x + lay.daily.w && y >= lay.daily.y && y <= lay.daily.y + lay.daily.h) {
      this.modal = 'daily';
      this.audio.play('tap');
      return;
    }
    var dx = x - lay.stage.x, dy = y - lay.stage.y;
    if (dx * dx + dy * dy < lay.stage.r * lay.stage.r * 2.4) {
      this.goto('level');
      this.audio.play('tap');
    }
  };

  App.prototype.handleLevelDown = function (x, y) {
    var lay = this.layouts.level;
    if (Math.abs(x - lay.back.x) < 26 && Math.abs(y - lay.back.y) < 26) {
      this.goto('home');
      this.audio.play('tap');
      return;
    }
    if (this.hitRect(lay.pvp, x, y)) {
      this.startLevel(this.levelId);
      return;
    }
    if (this.hitRect(lay.three, x, y) || this.hitRect(lay.team, x, y)) {
      this.setToast('该模式需更高军阶，暂未开放');
      return;
    }
    if (this.hitRect(lay.deck, x, y)) {
      this.deckDraft = this.save.deck();
      this.modal = 'deck';
      this.audio.play('tap');
    }
  };

  /** 卡组编辑：点卡上/下阵（草稿态），凑满 8 张且至少 3 张兵卡才能出征。 */
  App.prototype.handleDeckDown = function (x, y) {
    var lay = this.layouts.deck;
    if (!this.deckDraft) this.deckDraft = this.save.deck();
    if (Math.abs(x - lay.back.x) < 26 && Math.abs(y - lay.back.y) < 26) {
      this.deckDraft = null;
      this.modal = null;
      this.audio.play('tap');
      return;
    }
    if (this.hitRect(lay.done, x, y)) {
      if (!Config.validateDeck(this.deckDraft)) {
        this.setToast('卡组需 8 张、且至少 3 张兵卡');
        return;
      }
      this.save.setDeck(this.deckDraft);
      this.deckDraft = null;
      this.setToast('卡组已更新');
      this.modal = null;
      this.audio.play('tap');
      return;
    }
    for (var i = 0; i < lay.cards.length; i++) {
      var c = lay.cards[i];
      if (x < c.x - 4 || x > c.x + c.w + 4 || y < c.y - 4 || y > c.y + c.h + 4) continue;
      var at = this.deckDraft.indexOf(c.id);
      if (at >= 0) {
        this.deckDraft.splice(at, 1);
      } else {
        if (this.deckDraft.length >= Config.RULE.deckSize) {
          this.setToast('卡组已满，先下阵一张');
          return;
        }
        this.deckDraft.push(c.id);
      }
      this.audio.play('tap');
      return;
    }
  };

  App.prototype.setToast = function (text) {
    this.toast = { text: text, age: 0, life: 1.8 };
  };

  App.prototype.handleModalDown = function (x, y) {
    var lay = this.layouts;
    if (this.modal === 'deck') {
      this.handleDeckDown(x, y);
      return;
    }
    if (this.modal === 'pause') {
      var p = lay.pause;
      if (this.hitRect(p.resume, x, y)) { this.modal = null; this.audio.play('tap'); return; }
      if (this.hitRect(p.restart, x, y)) { this.restart(); return; }
      if (this.hitRect(p.quit, x, y)) { this.quitToHome(); return; }
      return;
    }
    if (this.modal === 'result') {
      var r = lay.result;
      if (this.hitRect(r.again, x, y)) { this.restart(); return; }
      if (this.hitRect(r.next, x, y)) {
        if (this.resultInfo && this.resultInfo.hasNext) {
          this.levelId = Math.min(Config.LEVELS.length, this.levelId + 1);
          this.startLevel(this.levelId);
        }
        return;
      }
      if (this.hitRect(r.home, x, y)) { this.quitToHome(); return; }
      return;
    }
    if (this.modal === 'daily') {
      var d = lay.daily;
      if (this.hitRect(d.claim, x, y)) {
        if (this.save.claimDaily(this.today)) {
          this.save.data.ink = (this.save.data.ink || 97) + 60;
          this.save.flush();
          this.setToast('已领取：墨 +60');
          this.audio.play('capture');
        }
        this.modal = null;
        return;
      }
      if (Math.abs(x - (d.close.x + 14)) < 22 && Math.abs(y - (d.close.y + 14)) < 22) {
        this.modal = null;
        return;
      }
      return;
    }
    if (this.modal === 'settings') {
      var s = lay.settings;
      if (this.hitRect(s.sound, x, y)) {
        this.save.setSound(!this.save.data.sound);
        this.audio.setMuted(!this.save.data.sound);
        this.audio.play('tap');
        return;
      }
      if (this.hitRect(s.reset, x, y)) {
        this.save.reset();
        this.audio.setMuted(false);
        this.levelId = 1;
        this.modal = null;
        this.rebuildMeta();
        this.setToast('进度已重置');
        return;
      }
      if (this.hitRect(s.close, x, y)) { this.modal = null; return; }
      return;
    }
    if (this.modal === 'log') {
      if (this.hitRect(lay.log.close, x, y)) { this.modal = null; return; }
      return;
    }
    if (this.modal === 'rank') {
      if (this.hitRect(lay.rank.close, x, y)) { this.modal = null; return; }
      return;
    }
  };

  App.prototype.hitRect = function (r, x, y, radius) {
    if (radius !== undefined) {
      var dx = x - r.x, dy = y - r.y;
      return dx * dx + dy * dy <= radius * radius * 1.3;
    }
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  };

  App.prototype.hudLay = function () {
    if (!this._hudCache || this._hudW !== this.w || this._hudH !== this.h) {
      this._hudCache = Hud.buildLayout(this.w, this.h, this.platform.safeTop, this.platform.safeBottom, Config.levelById(this.levelId));
      this._hudW = this.w;
      this._hudH = this.h;
    }
    return this._hudCache;
  };

  /* ---------------- 渲染 ---------------- */

  App.prototype.render = function () {
    var ctx = this.ctx;
    var dpr = this.platform.dpr || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    var state = {
      platform: this.platform, save: this.save, today: this.today,
      logLines: this.logLines, rankRows: this.rankRows, dailyCardId: this.dailyCardId,
      deckDraft: this.deckDraft
    };
    if (this.screen === 'title') {
      Ui.renderTitle(ctx, this.layouts.title, state, this.time);
    } else if (this.screen === 'home') {
      Ui.renderHome(ctx, this.layouts.home, state, this.time);
    } else if (this.screen === 'level') {
      Ui.renderLevel(ctx, this.layouts.level, state, this.time);
    } else if (this.screen === 'matching') {
      Ui.renderMatching(ctx, this.layouts.matching, state, this.time, { text: '正在寻找同阶对手…' });
    } else if (this.screen === 'vs') {
      Ui.renderVs(ctx, this.layouts.vs, state, this.time, {
        ourName: '我', ourRank: this.opponent ? this.opponent.rank : '乡勇',
        foeName: this.opponent ? this.opponent.name : '墨十三',
        foeRank: this.opponent ? this.opponent.rank : '乡勇',
        readyText: '整军待发…'
      });
    } else if (this.screen === 'battle' && this.battle) {
      this.renderBattle(ctx);
    }

    if (this.modal === 'pause') Ui.renderPause(ctx, this.layouts.pause, state);
    else if (this.modal === 'deck') Ui.renderDeck(ctx, this.layouts.deck, state);
    else if (this.modal === 'result' && this.resultInfo) Ui.renderResult(ctx, this.layouts.result, state, this.resultInfo);
    else if (this.modal === 'daily') Ui.renderDaily(ctx, this.layouts.daily, state, this.time);
    else if (this.modal === 'settings') Ui.renderSettings(ctx, this.layouts.settings, state);
    else if (this.modal === 'log') Ui.renderLog(ctx, this.layouts.log, state);
    else if (this.modal === 'rank') Ui.renderRank(ctx, this.layouts.rank, state);

    // 轻提示
    if (this.toast) {
      this.toast.age += 0.016;
      if (this.toast.age > this.toast.life) this.toast = null;
      else {
        ctx.save();
        ctx.globalAlpha = 0.9;
        var tw = Math.min(this.w * 0.7, 260);
        Pen.inkBanner(ctx, this.w / 2 - tw / 2, this.h * 0.38, tw, 34, 'toast', 0.86);
        Pen.text(ctx, this.toast.text, this.w / 2, this.h * 0.38 + 17, 12, '#f3e9d6', 'center', 'middle', 'bold');
        ctx.restore();
      }
    }
  };

  App.prototype.renderBattle = function (ctx) {
    var sim = this.battle;
    var lay = this.hudLay();
    var preview = null;
    if (this.drag && this.drag.overField) {
      var w = FieldMod.toWorld(lay.field, this.drag.x, this.drag.y);
      var card = Config.CARDS[this.drag.cardId];
      var ok = sim.sides.blue.ink + 1e-6 >= card.cost;
      var lane = sim.laneOf(w.x / Config.WORLD.w);
      var laneName = lane === 'left' ? '左路' : (lane === 'right' ? '右路' : '中路');
      preview = {
        x: clamp(w.x, 20, Config.WORLD.w - 20),
        y: clamp(w.y, 20, Config.WORLD.h - 20),
        ok: ok,
        lane: lane,
        laneName: laneName,
        route: [
          { x: sim.sides.blue.core.x, y: sim.sides.blue.core.y },
          { x: sim.laneX(lane), y: sim.sides.blue.core.y - 110 },
          { x: clamp(w.x, 20, Config.WORLD.w - 20), y: clamp(w.y, 20, Config.WORLD.h - 20) }
        ],
        label: card.name + ' → ' + laneName + (ok ? '' : ' · 墨不足入队')
      };
    } else if (this.selectedIndex >= 0) {
      preview = null;
    }
    this.field.render(ctx, sim, lay.field, {
      platform: this.platform,
      dark: false,
      preview: preview
    });
    Hud.render(ctx, sim, lay, {
      platform: this.platform,
      dragging: this.drag ? {
        index: this.drag.index, x: this.drag.x, y: this.drag.y,
        card: Config.CARDS[this.drag.cardId]
      } : null,
      selectedIndex: this.selectedIndex,
      announce: this.announce,
      safeTop: this.platform.safeTop
    });
  };

  App.prototype.debug = function () {
    return {
      screen: this.screen,
      modal: this.modal,
      levelId: this.levelId,
      time: this.time,
      platform: { w: this.w, h: this.h, isTT: this.platform.isTT },
      battle: this.battle ? this.battle.debugInfo() : null,
      save: this.save.data,
      selectedIndex: this.selectedIndex,
      queue: this.battle ? this.battle.sides.blue.queue.length : 0
    };
  };

  return App;
}));

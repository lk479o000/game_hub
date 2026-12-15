/**
 * 长坂护幼 · 应用编排
 * 负责屏幕状态、输入分发、音效、Mock 商业化、主循环与浏览器/抖音启动。
 */
(function (root, factory) {
  'use strict';
  var mod = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  root.CBH = root.CBH || {};
  root.CBH.Main = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  var hasNode = typeof module === 'object' && module.exports && typeof require === 'function';
  var Config = hasNode ? require('./config.js') : root.CBH.Config;
  var Core = hasNode ? require('./core.js') : root.CBH.Core;
  var FxMod = hasNode ? require('./fx.js') : root.CBH.Fx;
  var VfxMod = hasNode ? require('./vfx.js') : root.CBH.Vfx;
  var RendererMod = hasNode ? require('./renderer.js') : root.CBH.Renderer;
  var Theme = hasNode ? require('./theme.js') : root.CBH.Theme;
  var HitFxMod = hasNode ? require('./hitfx.js') : root.CBH.HitFx;
  var Layout = hasNode ? require('./layout.js') : root.CBH.Layout;
  var PlatformMod = hasNode ? require('./platform.js') : root.CBH.Platform;
  var InputMod = hasNode ? require('./input.js') : root.CBH.Input;
  var AudioKit = hasNode ? require('./audio.js') : root.CBH.AudioKit;

  var STORAGE = {
    audio: 'cbh_audio',
    best: 'cbh_best',
    tutorial: 'cbh_tutorial',
    coach: 'cbh_coach',
    settings: 'cbh_settings',
    difficulty: 'cbh_difficulty',
    records: 'cbh_records'
  };

  /**
   * 首局教练：三步走完就算学会开局（合成 → 出阵 → 回防）。
   * 事件驱动而不是按时间弹窗，玩家做到哪一步就进哪一步；走完写 localStorage，不再出现。
   */
  var COACH_STEPS = [
    '合成：点第一张兵符，再点同兵种同级的第二张',
    '出阵：点兵符选中，再点棋盘一格，让他替你守一路',
    '护幼：阿斗掉命就输，用威喝把敌人拉到自己身上'
  ];

  var SETTINGS_DEFAULT = { audio: true, shake: true, damage: true };
  var RATING_ORDER = 'SABCD';

  function parseJson(raw, fallback) {
    if (!raw) return fallback;
    try {
      var obj = JSON.parse(raw);
      return obj && typeof obj === 'object' ? obj : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function emptyRecords() {
    var out = {};
    Config.DIFFICULTIES.forEach(function (d) {
      out[d.id] = { best: 0, bestTime: 0, bestRating: '' };
    });
    return out;
  }

  function App(platform) {
    this.platform = platform;
    this.seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
    this.difficultyId = platform.storage.get(STORAGE.difficulty, 'normal') || 'normal';
    this.core = new Core.GameCore({ seed: this.seed, difficulty: this.difficultyId });
    this.fx = new FxMod.Fx();
    // 汉字特效运行时：所有时长/倍率来自 spec/vfx-contract.json，这里不写死任何特效参数
    this.hitfx = HitFxMod ? new HitFxMod.HitFx() : null;
    this.vfx = new VfxMod.GlyphFx();
    this.renderer = new RendererMod.Renderer(platform.canvas);

    var s = platform.getSize();
    this.renderer.resize(s.width, s.height, s.dpr);
    // 长屏会把棋盘整体下移（layout.fit），阿斗的营位必须跟着走
    this.core.adou.y = Config.ADOU.camp.y;

    this.screen = 'menu';
    this.tutorialReturn = 'menu';
    this.tutorialSeen = platform.storage.get(STORAGE.tutorial, '0') === '1';
    // 首局教练：没走完之前，前两波按新手护航出怪（见 Config.NOVICE）
    this.coach = {
      active: platform.storage.get(STORAGE.coach, '0') !== '1',
      step: 0
    };
    this.coachTotal = COACH_STEPS.length;
    // 设置：兼容旧的单音频开关
    var saved = parseJson(platform.storage.get(STORAGE.settings, ''), null);
    this.settings = {
      audio: saved ? saved.audio !== false : platform.storage.get(STORAGE.audio, '1') !== '0',
      shake: saved ? saved.shake !== false : true,
      damage: saved ? saved.damage !== false : true
    };
    this.fx.settings = this.settings;
    var selfFx = this;
    this.vfx.onShake = function (n) { selfFx.fx.addShake(n); };
    this.audioEnabled = this.settings.audio;
    this.records = parseJson(platform.storage.get(STORAGE.records, ''), null) || emptyRecords();
    Config.DIFFICULTIES.forEach(function (d) {
      if (!this.records[d.id]) this.records[d.id] = { best: 0, bestTime: 0, bestRating: '' };
    }, this);
    this.best = this.records[this.difficultyId] ? this.records[this.difficultyId].best : 0;
    this.prevBest = this.best;
    this.settingsOpen = false;
    this.lastRating = null;
    this.newRecord = false;

    this.audioBank = AudioKit.buildBank(Config.AUDIO.sampleRate);
    var self = this;
    this.audio = platform.createAudio(this.audioBank, function () { return self.audioEnabled; }, Config.AUDIO.volume);

    this.input = new InputMod.InputSystem(this);
    this.mockAd = { active: false, kind: '', remain: 0, total: 3 };
    this.shopOpen = false;
    this.traySel = -1;
    // 出阵放置模式：选了兵符之后，等玩家点/拖一个格子
    this.placeMode = null;
    // 换位模式：点了已出阵友军之后，等玩家点一个空格
    this.moveMode = null;
    this.adCoinsUsed = false;
    this.toast = { text: '', t: 0 };
    this.evolutionToast = '';
    this.pressedSkill = { dash: 0, shield: 0, taunt: 0 };
    this.hoverUpgrade = -1;
    this.frameDt = 0.016;
    this.frameDts = [];
    this.manual = false;
    this.soundCd = {};
    this.lastTime = 0;
    this.rafId = null;
    this.running = true;

    this.input.attach();

    platform.onResize(function (w, h, dpr) {
      self.renderer.resize(w, h, dpr);
      if (self.core && self.core.adou) self.core.adou.y = Config.ADOU.camp.y;
    });

    root.__cbhOnHide = function () {
      if (self.screen === 'battle' && self.core.state === 'battle') self.core.pause();
    };
    root.__cbhOnShow = function () {};

    this.installDebug();
  }

  App.prototype.installDebug = function () {
    var self = this;
    root.__CBH_DEBUG__ = {
      app: self,
      getState: function () {
        var snap = self.core.getSnapshot();
        snap.screen = self.screen;
        snap.audioEnabled = self.audioEnabled;
        snap.settings = { audio: self.settings.audio, shake: self.settings.shake, damage: self.settings.damage };
        snap.best = self.best;
        snap.records = self.records;
        snap.difficultyId = self.difficultyId;
        snap.settingsOpen = self.settingsOpen;
        snap.shopOpen = self.shopOpen;
        snap.traySel = self.traySel;
        snap.placeMode = self.placeMode
          ? { slot: self.placeMode.slot, kind: self.placeMode.kind, level: self.placeMode.level, hover: self.placeMode.hover }
          : null;
        snap.moveMode = self.moveMode
          ? { cid: self.moveMode.cid, col: self.moveMode.col, row: self.moveMode.row, hover: self.moveMode.hover }
          : null;
        snap.coins = self.core.coins;
        snap.tray = self.core.getSnapshot().tray;
        snap.newRecord = self.newRecord;
        snap.lastRating = self.lastRating;
        snap.adCoinsUsed = self.adCoinsUsed;
        snap.mockAd = { active: self.mockAd.active, kind: self.mockAd.kind, remain: self.mockAd.remain };
        snap.tutorialSeen = self.tutorialSeen;
        snap.toast = self.toast.text;
        snap.loseReason = self.core.lastLoseReason;
        snap.loseSource = self.core.lastAdouSource;
        snap.lastPlayerSource = self.core.lastPlayerSource || '';
        snap.loseAdvice = self.core.state === 'lose' ? self.core.loseAdvice() : null;
        snap.coach = { active: self.coach.active, step: self.coach.step, total: self.coachTotal, text: self.coachText() };
        snap.reinforceT = +(self.core.reinforceT || 0).toFixed(2);
        return snap;
      },
      startRun: function () { self.beginRun(); },
      setSetting: function (key, value) {
        if (self.settings[key] == null) return false;
        self.settings[key] = !!value;
        self.saveSettings();
        return self.settings[key];
      },
      setDifficulty: function (id) { self.action('setDifficulty', id); },
      // 美术方案：?art=ink|cel|neon，或这里手动切
      setArt: function (id) {
        var def = Theme.apply(Theme.normalize(id));
        self.art = def.id;
        try { if (root.localStorage) root.localStorage.setItem('cbh.art', def.id); } catch (e) {}
        return def;
      },
      art: function () { return Theme.art(); },
      openSettings: function () { self.settingsOpen = true; },
      closeSettings: function () { self.settingsOpen = false; },
      spawnAt: function (type, x, y) {
        var e = self.core.debugSpawnAt(type, x, y);
        if (e) e.spawning = 0;
        self.handleEvents(self.core.drainEvents());
        return !!e;
      },
      setAdouHearts: function (n) { self.core.adou.hearts = n; },
      setPlayerHp: function (hp) { self.core.player.hp = hp; },
      setCoins: function (n) { self.core.coins = n; },
      trayTap: function (slot) { self.onTrayTap(slot); },
      mergeTray: function (i, j) {
        var ok = self.core.mergeTray(i, j);
        self.handleEvents(self.core.drainEvents());
        return ok;
      },
      deployTray: function (i) {
        var ok = self.core.deployTray(i);
        self.handleEvents(self.core.drainEvents());
        return ok;
      },
      // ---- 出阵放置（E2E / QA 走真实接口，不另开测试后门）----
      beginPlace: function (slot) { return self.beginPlace(slot); },
      cancelPlace: function () { return self.cancelPlace(); },
      placeTray: function (slot, col, row) {
        self.beginPlace(slot);
        var ok = self.placeAtCell(col, row);
        return ok;
      },
      placeCheck: function (slot, col, row) { return self.core.placeCheck(slot, col, row); },
      // ---- 换位 / 友军血量 ----
      beginMove: function (cid) { return self.beginMove(cid); },
      cancelMove: function () { return self.cancelMove(); },
      moveTray: function (cid, col, row) {
        self.beginMove(cid);
        return self.moveAtCell(col, row);
      },
      moveCheck: function (cid, col, row) { return self.core.moveCheck(cid, col, row); },
      hurtCompanion: function (cid, dmg) {
        var c = self.core.findCompanion(cid);
        if (!c) return false;
        c.hitFlash = 0;
        return self.core.damageCompanion(c, dmg || 10, null);
      },
      cellRect: function (col, row) { return Layout.boardCellRect(col, row); },
      cellAt: function (x, y) { return self.core.cellAt(x, y); },
      cellCenter: function (col, row) { return self.core.cellCenter(col, row); },
      applyUpgrade: function (id) {
        var u = null;
        for (var i = 0; i < Config.UPGRADES.length; i++) {
          if (Config.UPGRADES[i].id === id) { u = Config.UPGRADES[i]; break; }
        }
        if (!u) return false;
        u.apply(self.core.stats, self.core);
        if (self.core.buildTags[u.cat] != null) self.core.buildTags[u.cat] += 1;
        self.handleEvents(self.core.drainEvents());
        return true;
      },
      recruit: function () {
        var ok = self.core.recruit();
        self.handleEvents(self.core.drainEvents());
        return ok;
      },
      openShop: function () { self.shopOpen = true; },
      closeShop: function () { self.shopOpen = false; },
      buyShop: function (i, free) {
        var item = Config.SHOP[i];
        if (!item) return false;
        var ok = self.core.buyShop(item.id, !!free);
        self.handleEvents(self.core.drainEvents());
        return ok;
      },
      finishWave: function () {
        self.core.debugFinishWave();
        self.handleEvents(self.core.drainEvents());
      },
      skipToWave: function (n) {
        self.core.debugSkipToWave(n);
        self.handleEvents(self.core.drainEvents());
      },
      damageAdou: function (n) {
        self.core.adou.invuln = 0;
        self.core.damageAdou(n || 1);
        self.handleEvents(self.core.drainEvents());
      },
      killPlayer: function () {
        self.core.player.invuln = 0;
        self.core.player.hp = 1;
        self.core.damagePlayer(999, null);
        self.handleEvents(self.core.drainEvents());
      },
      forceWin: function () {
        self.core.win();
        self.handleEvents(self.core.drainEvents());
      },
      forceLose: function (reason) {
        self.core.lose(reason || 'hp');
        self.handleEvents(self.core.drainEvents());
      },
      clearCooldowns: function () {
        self.core.player.dashCd = 0;
        self.core.player.shieldCd = 0;
        self.core.player.tauntCd = 0;
      },
      // ---- 动作状态机 / 重击 / 稀有度（E2E 走真实接口）----
      forceHeavy: function () {
        var p = self.core.player;
        p.attackCd = 0;
        p.attackSeq = Config.PLAYER.attack.heavy.every - 1;
        return true;
      },
      setTrayRarity: function (slot, rarity) {
        var t = self.core.tray[slot];
        if (!t) return false;
        t.rarity = rarity;
        return true;
      },
      setMotion: function (next) {
        self.core.setMotion(self.core.player, next || 'idle');
        return self.core.player.motion;
      },
      clickLogical: function (x, y) {
        self.input.handleDown(9001, x, y);
      },
      // ---- 汉字特效（QA 用同一套真实 API，不另开测试后门）----
      vfxPlay: function (unit, state, opts) {
        return self.vfx.trigger(unit, state, opts || {});
      },
      vfxSample: function (key, unit) {
        return self.vfx.sample(key, unit);
      },
      vfxInstance: function (key) {
        var it = self.vfx.instanceOf(key);
        return it ? { key: it.key, unit: it.unitKey, state: it.state, t: it.t, dur: it.dur } : null;
      },
      vfxSnapshot: function () { return self.vfx.snapshot(); },
      vfxStopAll: function () { self.vfx.stopAll(); },
      // ---- 可复现时间轴：手动步进，按 1/240 切片，保证 0.08/0.18/0.25 采样准确 ----
      setManual: function (on) { self.manual = !!on; return self.manual; },
      step: function (seconds) {
        var remain = Math.max(0, seconds || 0);
        var fixed = 1 / 240;
        while (remain > 1e-9) {
          var d = Math.min(fixed, remain);
          self.frameDt = d;
          self.tick(d);
          remain -= d;
        }
        self.renderer.render(self);
        return { vfx: self.vfx.time, sim: self.core.time };
      },
      fps: function () {
        var arr = self.frameDts || [];
        if (!arr.length) return { avgMs: 0, fps: 0, samples: 0 };
        var sum = 0;
        for (var i = 0; i < arr.length; i++) sum += arr[i];
        var avg = sum / arr.length;
        return { avgMs: Number((avg * 1000).toFixed(2)), fps: Math.round(1 / avg), samples: arr.length };
      }
    };
  };

  App.prototype.play = function (name, cd) {
    if (!this.audioEnabled) return;
    var now = this.platform.now();
    var gap = cd == null ? 45 : cd;
    if (this.soundCd[name] && now - this.soundCd[name] < gap) return;
    this.soundCd[name] = now;
    try { this.audio.play(name); } catch (e) { /* ignore */ }
  };

  App.prototype.saveSettings = function () {
    this.audioEnabled = this.settings.audio;
    this.platform.storage.set(STORAGE.settings, JSON.stringify(this.settings));
    this.platform.storage.set(STORAGE.audio, this.settings.audio ? '1' : '0');
    this.fx.settings = this.settings;
  };

  App.prototype.saveAudio = function () {
    this.settings.audio = this.audioEnabled;
    this.saveSettings();
  };

  App.prototype.saveDifficulty = function () {
    this.platform.storage.set(STORAGE.difficulty, this.difficultyId);
  };

  App.prototype.currentRecords = function () {
    if (!this.records[this.difficultyId]) {
      this.records[this.difficultyId] = { best: 0, bestTime: 0, bestRating: '' };
    }
    return this.records[this.difficultyId];
  };

  /** 保存本局成绩：最高军功、最快通关、最佳评级（按难度分开） */
  App.prototype.saveBest = function () {
    var rec = this.currentRecords();
    var prevScore = rec.best;
    var prevTime = rec.bestTime;
    var prevRating = rec.bestRating;
    var changed = false;
    if (this.core.score > rec.best) { rec.best = this.core.score; changed = true; }
    if (this.core.state === 'win') {
      var t = Math.round(this.core.time * 10) / 10;
      if (!rec.bestTime || t < rec.bestTime) { rec.bestTime = t; changed = true; }
    }
    var rating = this.core.ratingInfo();
    if (rating && rating.letter && (RATING_ORDER.indexOf(rating.letter) < RATING_ORDER.indexOf(rec.bestRating || 'D') || !rec.bestRating)) {
      rec.bestRating = rating.letter;
      changed = true;
    }
    this.newRecord = changed && (
      rec.best > prevScore ||
      (this.core.state === 'win' && rec.bestTime !== prevTime) ||
      rec.bestRating !== prevRating
    );
    this.best = rec.best;
    this.lastRating = rating;
    this.platform.storage.set(STORAGE.records, JSON.stringify(this.records));
  };

  App.prototype.toastMsg = function (text, time) {
    this.toast.text = text;
    this.toast.t = time || 2.2;
  };

  App.prototype.coachText = function () {
    if (!this.coach || !this.coach.active) return '';
    return COACH_STEPS[this.coach.step] || '';
  };

  /** 教练推进：只认「那一步真的做出来了」的事件，不认时间 */
  App.prototype.coachEvent = function (type) {
    if (!this.coach || !this.coach.active) return;
    var step = this.coach.step;
    var hit = step === 0 ? type === 'tileMerge'
      : step === 1 ? type === 'tileDeploy'
        : (type === 'taunt' || type === 'adouGuard');
    if (!hit) return;
    this.coach.step++;
    if (this.coach.step >= this.coachTotal) {
      this.coach.active = false;
      this.platform.storage.set(STORAGE.coach, '1');
      this.toastMsg('教练完成 · 之后按你自己的打法突围', 2.6);
      this.play('upgrade', 0);
    } else {
      this.toastMsg('教练 ' + (this.coach.step + 1) + '/' + this.coachTotal + ' · ' + this.coachText(), 2.8);
      this.play('click', 0);
    }
  };

  App.prototype.beginRun = function () {
    var seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
    this.seed = seed;
    // 每局按 localStorage 重新判定教练状态：走完就不再出现，没走完下一局接着教
    this.coach.active = this.platform.storage.get(STORAGE.coach, '0') !== '1';
    this.core = new Core.GameCore({ seed: seed, difficulty: this.difficultyId, novice: this.coach.active });
    this.fx.reset();
    this.fx.settings = this.settings;
    this.vfx.stopAll();
    this.screen = 'battle';
    this.settingsOpen = false;
    this.shopOpen = false;
    this.traySel = -1;
    this.placeMode = null;
    this.moveMode = null;
    this.adCoinsUsed = false;
    this.best = this.currentRecords().best;
    this.prevBest = this.best;
    this.newRecord = false;
    this.lastRating = null;
    this.mockAd.active = false;
    this.hoverUpgrade = -1;
    this.pressedSkill.dash = 0;
    this.pressedSkill.shield = 0;
    this.pressedSkill.taunt = 0;
    this.input.joyId = null;
    this.input.joyOrigin = null;
    this.input.drag = null;
    this.input.move.x = 0;
    this.input.move.y = 0;
    this.input.pendingDash = false;
    this.input.pendingShield = false;
    this.input.pendingTaunt = false;
    this.core.startRun(seed);
    this.audio.unlock();
    this.handleEvents(this.core.drainEvents());
    var diff = Config.getDifficulty(this.difficultyId);
    this.toastMsg('拖动移动 · 长枪自动横扫 · ' + diff.name + '难度', 2.6);
    this.play('click');
  };

  App.prototype.goHome = function () {
    this.saveBest();
    this.core.toMenu();
    this.screen = 'menu';
    this.mockAd.active = false;
    this.placeMode = null;
    this.moveMode = null;
    this.traySel = -1;
    this.fx.reset();
    this.vfx.stopAll();
    this.adCoinsUsed = false;
    this.toast.t = 0;
    this.play('click');
  };

  App.prototype.action = function (type, arg) {
    var self = this;
    switch (type) {
      case 'toggleAudio':
        this.settings.audio = !this.settings.audio;
        this.audioEnabled = this.settings.audio;
        this.saveSettings();
        if (this.audioEnabled) {
          this.audio.unlock();
          this.play('click', 0);
        }
        this.toastMsg(this.audioEnabled ? '音效已开启' : '音效已关闭', 1.4);
        break;
      case 'toggleSetting':
        if (arg !== 'audio' && arg !== 'shake' && arg !== 'damage') break;
        this.settings[arg] = !this.settings[arg];
        this.saveSettings();
        this.play('click', 0);
        break;
      case 'openSettings':
        this.settingsOpen = true;
        this.play('click', 0);
        break;
      case 'closeSettings':
        this.settingsOpen = false;
        this.play('click', 0);
        break;
      case 'setDifficulty':
        var list = Config.DIFFICULTIES;
        var idx = typeof arg === 'number' ? arg : Config.difficultyIndex(arg);
        if (idx < 0 || idx >= list.length) break;
        this.difficultyId = list[idx].id;
        this.saveDifficulty();
        this.core.setDifficulty(this.difficultyId);
        this.best = this.currentRecords().best;
        this.play('click', 0);
        this.toastMsg('难度：' + list[idx].name + ' · ' + list[idx].desc, 2.6);
        break;
      case 'start':
        this.play('click');
        if (!this.tutorialSeen) {
          this.tutorialReturn = 'run';
          this.screen = 'tutorial';
        } else {
          this.beginRun();
        }
        break;
      case 'howto':
        this.tutorialReturn = 'menu';
        this.screen = 'tutorial';
        this.play('click');
        break;
      case 'tutorialGo':
        this.tutorialSeen = true;
        this.platform.storage.set(STORAGE.tutorial, '1');
        this.beginRun();
        break;
      case 'tutorialBack':
        this.screen = 'menu';
        this.play('click');
        break;
      case 'pause':
        if (this.core.pause()) {
          this.play('click');
        }
        break;
      case 'resume':
        if (this.core.resume()) {
          this.play('click');
        }
        break;
      case 'restart':
        this.beginRun();
        break;
      case 'home':
        this.goHome();
        break;
      case 'skill':
        if (this.core.useSkill(arg)) {
          this.pressedSkill[arg] = 0.18;
          this.handleEvents(this.core.drainEvents());
          if (arg === 'dash') this.platform.vibrate('light');
        }
        break;
      case 'chooseUpgrade':
        var id = this.core.upgradeChoices[arg];
        if (id && this.core.chooseUpgrade(id)) {
          this.evolutionToast = '';
          this.handleEvents(this.core.drainEvents());
          this.play('upgrade', 0);
          // 质变播报优先：别被后续的波次提示或普通强化提示盖掉
          if (this.evolutionToast) this.toastMsg(this.evolutionToast, 3.4);
          else this.toastMsg('已获得强化：' + this.upgradeName(id), 2);
        }
        break;
      case 'recruit':
        if (this.core.recruit()) {
          this.handleEvents(this.core.drainEvents());
          this.play('pickup', 0);
        } else {
          this.play('click', 0);
          this.toastMsg('兵符钱不足，先击杀敌军', 1.4);
        }
        break;
      case 'trayTap':
        this.onTrayTap(arg);
        break;
      case 'openShop':
        this.shopOpen = true;
        this.traySel = -1;
        this.cancelPlace(true);
        this.play('click', 0);
        break;
      case 'closeShop':
        this.shopOpen = false;
        this.play('click', 0);
        break;
      case 'buyShop':
        var item = Config.SHOP[arg];
        if (!item) break;
        if (item.ad) {
          this.startMockAd('shop:' + item.id);
        } else if (this.core.buyShop(item.id, false)) {
          this.handleEvents(this.core.drainEvents());
          this.play('upgrade', 0);
          this.toastMsg('购得：' + item.name, 1.6);
        } else {
          this.toastMsg('兵符钱不足', 1.4);
        }
        break;
      case 'mockRevive':
        this.startMockAd('revive');
        break;
      case 'mockCoins':
        this.startMockAd('coins');
        break;
      case 'mockAdClaim':
        this.claimMockAd();
        break;
      default:
        break;
    }
  };

  App.prototype.upgradeName = function (id) {
    for (var i = 0; i < Config.UPGRADES.length; i++) {
      if (Config.UPGRADES[i].id === id) return Config.UPGRADES[i].name;
    }
    return id;
  };

  /** 兵营托盘：点第一张选中，点同兵种同级的第二张合成；再点一次 Lv.2+ 进入放置 */
  App.prototype.onTrayTap = function (slot) {
    var core = this.core;
    if (core.state !== 'battle') return;
    var t = core.tray[slot];
    if (this.placeMode) {
      if (this.placeMode.slot === slot) { this.cancelPlace(); return; }
      this.beginPlace(slot);
      return;
    }
    if (this.traySel === slot) {
      if (t && t.level >= Config.MERGE.deployMinLevel) {
        this.beginPlace(slot);
      } else if (t) {
        this.toastMsg('Lv.1 可直接出阵；合到 Lv.2 更强（伤害 x1.6）', 1.8);
        this.traySel = -1;
      }
      return;
    }
    var cur = this.traySel >= 0 ? core.tray[this.traySel] : null;
    if (cur && t && cur.kind === t.kind && cur.level === t.level) {
      if (core.mergeTray(this.traySel, slot)) {
        var merged = core.tray[slot];
        this.handleEvents(core.drainEvents());
        this.play('upgrade', 80);
        this.toastMsg('合成 Lv.' + merged.level + ' ' + Config.TILE_KINDS[merged.kind].name + ' · 再点一次出阵', 1.9);
        this.traySel = -1;
        return;
      }
    }
    this.traySel = t ? slot : -1;
    if (this.traySel >= 0 && t) {
      this.vfx.handleEvents([{ type: 'traySelected', slot: slot, kind: t.kind }]);
    }
    this.play('click', 0);
  };

  /* ------------------------------ 出阵放置 ------------------------------ */

  App.prototype.beginPlace = function (slot) {
    var core = this.core;
    if (core.state !== 'battle') return false;
    var t = core.tray[slot];
    if (!t) return false;
    if (t.level < Config.MERGE.deployMinLevel) {
      this.toastMsg('Lv.1 可直接出阵；合到 Lv.2 更强（伤害 x1.6）', 1.8);
      return false;
    }
    if (core.companions.length >= Config.COMPANION.max) {
      this.toastMsg('最多同时 4 名友军', 1.5);
      this.play('click', 0);
      return false;
    }
    this.placeMode = { slot: slot, kind: t.kind, level: t.level, hover: null };
    this.traySel = slot;
    this.toastMsg('选一格放下 Lv.' + t.level + ' ' + Config.TILE_KINDS[t.kind].name + ' · 点兵符取消', 2.2);
    this.play('pickup', 0);
    return true;
  };

  App.prototype.updatePlaceHover = function (x, y) {
    if (!this.placeMode) return;
    this.placeMode.hover = this.core.cellAt(x, y);
  };

  App.prototype.cancelPlace = function (silent) {
    if (!this.placeMode) return false;
    this.placeMode = null;
    this.traySel = -1;
    if (!silent) {
      this.toastMsg('已取消出阵', 1.2);
      this.play('click', 0);
    }
    return true;
  };

  App.prototype.commitPlace = function (x, y) {
    if (!this.placeMode) return false;
    var cell = this.core.cellAt(x, y);
    if (!cell) { this.cancelPlace(); return false; }
    return this.placeAtCell(cell.col, cell.row);
  };

  App.prototype.placeAtCell = function (col, row) {
    if (!this.placeMode) return false;
    var res = this.core.placeCompanion(this.placeMode.slot, col, row);
    if (!res.ok) {
      var reason = {
        empty: '兵符已空', level: '需要 Lv.2 兵符', max: '最多同时 4 名友军',
        bounds: '棋盘外不能放', camp: '营地格要留给阿斗', occupied: '这一格已有友军'
      };
      this.toastMsg(reason[res.reason] || '这一格不能放', 1.6);
      this.play('click', 0);
      return false;
    }
    this.handleEvents(this.core.drainEvents());
    this.placeMode = null;
    this.traySel = -1;
    return true;
  };

  /* ------------------------------ 友军换位 ------------------------------ */

  App.prototype.beginMove = function (cid) {
    var core = this.core;
    if (core.state !== 'battle' || this.placeMode) return false;
    var c = core.findCompanion(cid);
    if (!c || c.down) return false;
    var mv = Config.COMPANION.move;
    if ((core.companionMoveCd || 0) > 0) {
      this.toastMsg('换位冷却中 ' + core.companionMoveCd.toFixed(1) + 's', 1.4);
      this.play('click', 0);
      return false;
    }
    if (core.coins < mv.cost) {
      this.toastMsg('换位要 ' + mv.cost + ' 兵符钱', 1.4);
      this.play('click', 0);
      return false;
    }
    this.moveMode = { cid: cid, col: c.col, row: c.row, col0: c.col, row0: c.row, hover: null };
    this.traySel = -1;
    this.toastMsg('换位：点空格移动 · ' + mv.cost + ' 兵 · 再点友军取消', 2.2);
    this.play('pickup', 0);
    return true;
  };

  App.prototype.updateMoveHover = function (x, y) {
    if (this.moveMode) this.moveMode.hover = this.core.cellAt(x, y);
  };

  App.prototype.cancelMove = function (silent) {
    if (!this.moveMode) return false;
    this.moveMode = null;
    if (!silent) {
      this.toastMsg('已取消换位', 1.2);
      this.play('click', 0);
    }
    return true;
  };

  App.prototype.moveAtCell = function (col, row) {
    if (!this.moveMode) return false;
    var res = this.core.moveCompanion(this.moveMode.cid, col, row);
    if (!res.ok) {
      var reason = {
        none: '这名友军已经不在了', down: '友军已溃散', cooldown: '换位冷却中',
        coins: '兵符钱不足', bounds: '棋盘外不能放', same: '已经在这一格',
        camp: '营地格要留给阿斗', occupied: '这一格已有友军'
      };
      var text = reason[res.reason] || '这一格不能换';
      if (res.reason === 'cooldown' && res.cd != null) text += ' ' + res.cd.toFixed(1) + 's';
      this.toastMsg(text, 1.6);
      this.play('click', 0);
      return false;
    }
    this.handleEvents(this.core.drainEvents());
    this.moveMode = null;
    return true;
  };

  App.prototype.shopItemName = function (id) {
    for (var i = 0; i < Config.SHOP.length; i++) {
      if (Config.SHOP[i].id === id) return Config.SHOP[i].name;
    }
    return '';
  };

  App.prototype.startMockAd = function (kind) {
    this.mockAd.active = true;
    this.mockAd.kind = kind;
    this.mockAd.total = kind === 'revive' ? 3 : 2;
    this.mockAd.remain = this.mockAd.total;
    this.audio.unlock();
    this.play('click', 0);
  };

  App.prototype.updateMockAd = function (dt) {
    if (!this.mockAd.active) return;
    this.mockAd.remain = Math.max(0, this.mockAd.remain - dt);
  };

  App.prototype.claimMockAd = function () {
    if (!this.mockAd.active || this.mockAd.remain > 0) return;
    var kind = this.mockAd.kind;
    this.mockAd.active = false;
    if (kind === 'revive') {
      if (this.core.revive()) {
        this.screen = 'battle';
        this.handleEvents(this.core.drainEvents());
        this.toastMsg('Mock 广告：赵云再战，阿斗无恙', 2.2);
        this.play('win', 0);
      }
    } else if (kind.indexOf('shop:') === 0) {
      var sid = kind.slice(5);
      if (this.core.buyShop(sid, true)) {
        this.handleEvents(this.core.drainEvents());
        this.toastMsg('模拟广告：' + (this.shopItemName(sid) || '补给') + ' 已到手', 1.9);
        this.play('upgrade', 0);
      }
    } else {
      this.core.score *= 2;
      this.adCoinsUsed = true;
      this.saveBest();
      this.toastMsg('Mock 广告：军功翻倍！', 2.2);
      this.play('upgrade', 0);
    }
  };

  App.prototype.handleEvents = function (events) {
    if (!events || !events.length) return;
    this.fx.handle(events);
    // 逻辑层只把事件交给契约绑定表，单位/状态/时长全部由 spec/vfx-contract.json 决定
    if (this.vfx) this.vfx.handleEvents(events);
    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      switch (ev.type) {
        case 'slash': this.play('slash', 45); break;
        case 'damage':
          this.play(ev.crit ? 'crit' : 'hit', 40);
          // 命中：形状/颜色/碎片数按「被打的是谁」取，重击才加冲击波
          if (this.hitfx && ev.enemyType) {
            this.hitfx.spawnHit(ev.enemyType, ev.x, ev.y, { heavy: ev.heavy, crit: ev.crit });
          }
          break;
        case 'companionShot':
          // 我方兵种出手：枪=突刺、刀=弧月、弓=箭线、骑=楔形冲击
          if (this.hitfx) {
            var c = null;
            for (var ci = 0; ci < this.core.companions.length; ci++) {
              if (this.core.companions[ci].id === ev.cid) { c = this.core.companions[ci]; break; }
            }
            this.hitfx.spawnShot(ev.kind, ev.x, ev.y, ev.tx, ev.ty, { rarity: c && c.rarity });
          }
          break;
        // 重击：只有命中才播重音，空挥不占听觉
        case 'heavySlash':
          if (ev.hits) {
            this.play('heavy', 0);
            this.platform.vibrate('medium');
          } else {
            this.play('slash', 120);
          }
          break;
        case 'stun': this.play('stun', 140); break;
        // 督战旗：立旗给一次警示音与播报，破旗给一次回报
        case 'bannerSpawn':
          this.play('warn', 0);
          this.toastMsg('督战旗立起 · 圈内敌军伤害 +28%，每 5.4s 齐射（可闪），破旗即解', 2.4);
          break;
        case 'bannerBreak':
          this.play('stun', 60);
          this.platform.vibrate('medium');
          this.toastMsg('督战旗已破 · 军功 +' + ev.score + (ev.boss ? ' · 首领停手一拍' : ''), 2);
          break;
        case 'bannerAim': this.play('warn', 260); break;
        case 'bannerVolley': this.play('arrow', 0); break;
        case 'bossDrum':
          this.play('shout', 0);
          this.platform.vibrate('medium');
          this.toastMsg('战鼓调兵 · 都督追加 ' + ev.count + ' 名猎幼兵（破旗可断）', 2.2);
          break;
        case 'playerHurt':
          this.play('hurt', 120);
          this.platform.vibrate('heavy');
          break;
        case 'adouHurt':
          this.play('adou', 0);
          this.platform.vibrate('heavy');
          this.toastMsg(ev.danger ? '阿斗垂危！用威喝把敌人拉走' : '阿斗受创！', 1.8);
          break;
        case 'arrow': this.play('arrow', 55); break;
        case 'dash': this.play('dash', 0); break;
        case 'shield': this.play('shield', 0); break;
        case 'taunt':
          this.play('shout', 0);
          this.platform.vibrate('light');
          this.toastMsg('威喝：敌人转向赵云' +
            (ev.pulled ? '（' + ev.pulled + ' 人）' : '') +
            (ev.volley ? ' · 营地齐射 ' + ev.volley + ' 箭' : ''), 1.8);
          this.coachEvent('taunt');
          break;
        case 'campVolley':
          this.play('arrow', 60);
          break;
        case 'adouGuard':
          this.play('shield', 0);
          this.platform.vibrate('light');
          this.toastMsg('守营友军代阿斗挡下一击（第 ' + ev.total + ' 次）', 1.8);
          this.coachEvent('adouGuard');
          break;
        case 'companionHurt':
          this.play('hurt', 120);
          break;
        case 'companionDown':
          this.play('hurt', 0);
          this.platform.vibrate('medium');
          this.toastMsg('友军溃散，格子已空出', 1.8);
          break;
        case 'companionMove':
          this.play('click', 0);
          this.toastMsg('换位到' + (ev.roleName || '') + ' · 剩 ' + ev.coins + ' 兵符钱', 1.8);
          break;
        case 'telegraph':
          if (ev.kind === 'charge') this.play('warn', 320);
          else this.play('warn', 160);
          break;
        case 'chargeStart': this.play('arrow', 90); break;
        case 'chargeHit':
          this.play('hurt', 90);
          this.platform.vibrate('heavy');
          break;
        case 'dropCollect': this.play('pickup', 80); break;
        case 'tileMerge':
          this.play('upgrade', 60);
          this.coachEvent('tileMerge');
          break;
        case 'tileDeploy':
          this.play('shout', 60);
          this.toastMsg('友军出阵：Lv.' + ev.level + ' ' + Config.TILE_KINDS[ev.kind].name +
            (ev.rarityName ? ' · ' + ev.rarityName : '') +
            (ev.roleName ? ' · ' + ev.roleName : '') +
            (ev.rarityScore ? '（军功 +' + ev.rarityScore + '）' : ''), 1.8);
          this.coachEvent('tileDeploy');
          break;
        case 'recruit':
          this.play('pickup', 60);
          break;
        case 'shopBuy':
          this.play('upgrade', 0);
          break;
        case 'coinGain':
          this.play('pickup', 260);
          break;
        case 'bossSpawn':
          this.play('boss', 0);
          this.toastMsg('曹军都督登场', 2.2);
          break;
        case 'bossSlam':
          this.play('hit', 80);
          this.platform.vibrate('heavy');
          break;
        case 'bossPhase':
          this.play('phase', 0);
          this.platform.vibrate('heavy');
          this.toastMsg('都督第 ' + ev.phase + ' 阶段 · ' + (ev.name || '') + '：' + (ev.hint || ''), 3);
          break;
        case 'evolution':
          this.play('evolve', 0);
          this.platform.vibrate('medium');
          this.evolutionToast = '路线质变 · ' + ev.title + '：' + ev.up;
          this.toastMsg(this.evolutionToast, 3.4);
          break;
        case 'bossDown':
          this.play('win', 0);
          this.toastMsg('都督已破，突围在即', 2.2);
          break;
        case 'waveStart':
          this.play('warn', 200);
          if (ev.tip) this.toastMsg(ev.tip, 2.6);
          break;
        case 'waveClear': this.play('upgrade', 0); break;
        case 'upgradeChosen': this.play('upgrade', 0); break;
        case 'adouHeal': this.play('pickup', 120); break;
        case 'revive': this.play('win', 0); break;
        case 'win':
          this.settingsOpen = false;
          this.saveBest();
          this.play('win', 0);
          this.platform.vibrate('heavy');
          break;
        case 'lose':
          this.settingsOpen = false;
          this.saveBest();
          this.play('lose', 0);
          this.platform.vibrate('heavy');
          break;
        default: break;
      }
    }
  };

  App.prototype.tick = function (dt) {
    var i;
    for (i in this.pressedSkill) {
      if (this.pressedSkill[i] > 0) this.pressedSkill[i] = Math.max(0, this.pressedSkill[i] - dt);
    }
    if (this.toast.t > 0) this.toast.t = Math.max(0, this.toast.t - dt);

    if (this.screen === 'battle') {
      // 神秘商人 / 设置打开时暂停战局，避免看菜单时被打死
      if (this.shopOpen && this.core.state === 'battle') {
        this.input.poll();
        this.fx.update(dt * 0.25);
        this.vfx.update(dt * 0.25);
        return;
      }
      if (this.core.state === 'battle') {
        var input = this.input.poll();
        // 合兵/放置时自动减速：手忙脚乱是操作问题，不是数值问题
        var slow = (this.traySel >= 0 || this.placeMode) ? 0.55 : 1;
        this.core.update(dt * slow, input);
        this.handleEvents(this.core.drainEvents());
      } else {
        this.input.poll();
        if (this.placeMode) this.cancelPlace(true);
        if (this.moveMode) this.cancelMove(true);
      }
      this.fx.update(dt);
      this.vfx.update(dt);
      if (this.hitfx) this.hitfx.update(dt);
      if (this.mockAd.active) this.updateMockAd(dt);
      // 教练只覆盖开局阶段：4 分钟后收起（不写存储，下一局从当前步骤继续教）
      if (this.coach.active && this.core.time > 240) this.coach.active = false;
    } else {
      this.fx.update(dt * 0.5);
      this.vfx.update(dt * 0.5);
    }
  };

  App.prototype.frame = function (now) {
    var dt = this.lastTime ? (now - this.lastTime) / 1000 : 1 / 60;
    this.lastTime = now;
    if (!(dt > 0)) dt = 1 / 60;
    if (dt > 0.05) dt = 0.05;
    this.frameDt = dt;
    this.frameDts.push(dt);
    if (this.frameDts.length > 90) this.frameDts.shift();
    // QA 手动步进时只渲染，不自行推进时间，保证 0.00/0.08/0.18/0.25 可复现
    if (!this.manual) this.tick(dt);
    this.renderer.render(this);
    var self = this;
    this.rafId = this.platform.raf(function (t) { self.frame(t); });
  };

  App.prototype.startLoop = function () {
    var self = this;
    this.lastTime = this.platform.now();
    this.rafId = this.platform.raf(function (t) { self.frame(t); });
  };

  /** 启动参数：art 选美术方案；auto=1 直接开局（对比页/截图用） */
  function applyBootParams(app) {
    var q = '';
    try {
      if (root.location && root.location.search) q = String(root.location.search);
    } catch (e) { q = ''; }
    var m = /[?&]art=([a-z]+)/.exec(q);
    var id = m ? Theme.normalize(m[1]) : null;
    if (!id) {
      try { id = root.localStorage ? root.localStorage.getItem('cbh.art') : null; } catch (e) { id = null; }
    }
    app.art = Theme.apply(Theme.normalize(id || 'ink')).id;
    if (/[?&]auto=1/.test(q)) {
      setTimeout(function () {
        try {
          app.beginRun();
          app.core.coins = 120;
          app.core.tray[0] = { kind: 'qiang', level: 2, rarity: 4 };
          app.core.tray[1] = { kind: 'dao', level: 2, rarity: 2 };
          app.core.tray[2] = { kind: 'gong', level: 2, rarity: 5 };
          app.placeAtCell && (function () {
            app.beginPlace(0); app.placeAtCell(1, 3);
            app.beginPlace(1); app.placeAtCell(3, 3);
            app.beginPlace(2); app.placeAtCell(1, 1);
          })();
          app.core.adou.hearts = app.core.adou.max;
          app.core.player.x = 360; app.core.player.y = 690;
          if (app.core.debugSkipToWave) app.core.debugSkipToWave(6);
          app.core.debugSpawnAt && app.core.debugSpawnAt('boss', 360, 300);
          app.core.debugSpawnAt && app.core.debugSpawnAt('charge', 470, 440);
          app.handleEvents(app.core.drainEvents());
        } catch (e) { /* 截图辅助，失败不影响游戏 */ }
      }, 120);
    }
  }

  function start() {
    if (root.__CBH_STARTED__) return root.__CBH_APP__;
    root.__CBH_STARTED__ = true;
    var platform = PlatformMod.create();
    var app = new App(platform);
    root.__CBH_APP__ = app;
    applyBootParams(app);
    app.startLoop();
    return app;
  }

  return { App: App, start: start };
});

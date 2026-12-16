/**
 * 应用层：界面路由、输入（点选卡牌 / 圈选兵 / 下令移动）、战斗循环、音效、存档与 Mock 广告。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./platform.js'), require('./audio.js'),
      require('./core/config.js'), require('./core/battle.js'), require('./core/save.js'), require('./core/rng.js'),
      require('./render/pen.js'), require('./render/units.js'), require('./render/field.js'),
      require('./render/hud.js'), require('./render/guide.js'), require('./render/ui.js')
    );
  } else {
    root.InkSiege = root.InkSiege || {};
    root.InkSiege.App = factory(
      root.InkSiege.Platform, root.InkSiege.Audio,
      root.InkSiege.Config, root.InkSiege.Battle, root.InkSiege.Save, root.InkSiege.Rng,
      root.InkSiege.Pen, root.InkSiege.Units, root.InkSiege.Field, root.InkSiege.Hud,
      root.InkSiege.Guide, root.InkSiege.Ui
    );
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (PlatformMod, AudioMod, Config, BattleMod, SaveMod, RngMod, Pen, Units, FieldMod, Hud, Guide, Ui) {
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
    this.levelId = clamp(this.save.data.lastLevel || 1, 1, Config.LEVELS.length);
    this.mapId = Config.MAPS[this.save.data.lastMapId] ? this.save.data.lastMapId : '';
    this.mapFilter = { factions: 0, theme: 0 };
    this.mapPage = 0;
    this.matchingT = 0;
    this.vsT = 0;
    this.finishT = 0;
    this.announce = null;
    this.drag = null;
    this.box = null;
    this.selectedIds = [];
    this.selectedIndex = -1;
    this.resultInfo = null;
    this.ad = null;
    this.logLines = [];
    this.rankRows = [];
    this.foes = [];
    this.paused = false;
    this.guide = null;
    this.guideDoneInfo = null;
    this.today = todayKey();
    this.dailyCardId = this.pickDailyCard();
    this.artStyleId = this.save.data.artStyle || 'mo';
    this.applyArtStyle(this.artStyleId, true);
    this.buildLayouts();
    this.bindInput();
    this.rebuildMeta();
  }

  /** 切画风：只换纸/墨/主色，尺寸规范与所有城池/兵/塔比例不变。 */
  App.prototype.applyArtStyle = function (id, silent) {
    var st = Config.artStyle(id);
    this.artStyleId = st.id;
    Pen.setPalette(st);
    this.save.data.artStyle = st.id;
    if (!silent) this.save.flush();
    return st;
  };

  App.prototype.cycleArtStyle = function () {
    var list = Config.ART_STYLES;
    var idx = 0;
    for (var i = 0; i < list.length; i++) if (list[i].id === this.artStyleId) idx = i;
    var st = this.applyArtStyle(list[(idx + 1) % list.length].id);
    this.setToast('画风：' + st.name + ' · ' + st.desc);
    this.audio.play('tap');
    return st;
  };

  App.prototype.pickDailyCard = function () {    var ids = Config.CARD_IDS;
    var seed = RngMod.hash(this.today + this.save.data.wins);
    return ids[seed % ids.length];
  };

  App.prototype.randomCard = function (salt) {
    var seed = RngMod.hash(String(salt || '') + this.time + this.save.data.battles + this.save.data.wins);
    var ids = Config.CARD_IDS;
    return ids[seed % ids.length];
  };

  App.prototype.buildLayouts = function () {
    var w = this.platform.width, h = this.platform.height;
    var st = this.platform.safeTop, sb = this.platform.safeBottom;
    this.layouts = {
      title: Ui.buildTitle(w, h, st, sb),
      home: Ui.buildHome(w, h, st, sb, this.save, Config.levelById(this.levelId)),
      level: Ui.buildLevel(w, h, st, sb, Config.levelById(this.levelId)),
      maps: Ui.buildMaps(w, h, st, sb),
      deck: Ui.buildDeck(w, h, st, sb),
      matching: Ui.buildMatching(w, h, st, sb),
      vs: Ui.buildVs(w, h, st, sb),
      pause: Ui.buildPause(w, h),
      result: Ui.buildResult(w, h, st, sb),
      daily: Ui.buildDaily(w, h),
      ad: Ui.buildAd(w, h),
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
      var lv = Config.levelById(cleared[c]);
      lines.push({ text: '第 ' + cleared[c] + ' 关 ' + lv.name + ' · ' + lv.players + ' 人局夺城', win: true });
    }
    if (this.save.data.losses) lines.push({ text: '累计失守 ' + this.save.data.losses + ' 次，墨债未清', win: false });
    if (this.save.data.wins) lines.push({ text: '累计夺城 ' + this.save.data.wins + ' 次', win: true });
    if (!lines.length) {
      lines.push({ text: '营中无战报，先去打一仗。', win: false });
      lines.push({ text: '提示：把兵送进空城填人口，填满就归你。', win: true });
    }
    this.logLines = lines;
  };

  App.prototype.foeListFor = function (levelId) {
    var lv = Config.levelById(levelId);
    var m = this.selectedMap();
    var players = m ? m.capacity : lv.players;
    var rng = RngMod.create('foe' + levelId + this.save.data.wins);
    var rank = lv.aiSkill <= 2 ? '乡勇' : lv.aiSkill <= 4 ? '亭长' : lv.aiSkill <= 6 ? '军侯' : lv.aiSkill <= 8 ? '校尉' : '中郎将';
    var list = [];
    var used = {};
    for (var i = 0; i < players - 1; i++) {
      var idx = rng.int(0, Config.AI_NAMES.length - 1);
      var guard = 0;
      while (used[idx] && guard++ < 20) idx = (idx + 1) % Config.AI_NAMES.length;
      used[idx] = true;
      list.push({ name: Config.AI_NAMES[idx], rank: rank, skill: lv.aiSkill });
    }
    return list;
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
    this.box = null;
    this.selectedIndex = -1;
    this.selectedIds = [];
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
    this.foes = this.foeListFor(this.levelId);
    this.matchingT = 0;
    this.goto('matching');
    this.audio.play('match');
  };

  App.prototype.beginBattle = function () {
    var lv = Config.levelById(this.levelId);
    var mapDef = this.selectedMap();
    this.battle = BattleMod.create({
      level: lv,
      seed: 'battle-' + this.levelId + '-' + (Date.now() % 100000),
      map: mapDef ? mapDef.id : undefined,
      playerDeck: this.save.deck(),
      cardLevels: this.save.cardLevels()
    });
    this.field.reset();
    this.finishT = 0;
    this.resultInfo = null;
    this.resultGranted = false;
    this.paused = false;
    this.announce = null;
    this.selectedIds = [];
    this.selectedIndex = -1;
    this.box = null;
    this.pan = null;
    this.cam = null;
    this._hudCache = null;
    this.toast = null;
    this.goto('battle');
    this.hudLay();
    if (this.hudLay().field.cam && this.hudLay().field.cam.pannable) {
      this.setToast('密图视野已放大 · 拖空地移视野');
    }
    var hint = lv.tutorial || '点自己的兵圈选，再点地面下令占城';
    void hint;
    this.guide = (lv.guide && !this.save.data.guideDone) ? Guide.create(this.levelId, this.battle) : null;
    this.guideDoneInfo = null;
    // 引导中不再叠「战起」横幅，避免和引导条抢同一块地方
    if (!this.guide) this.setAnnounce('战起', this.battle.players + ' 人局 · ' + this.battle.map.name, 3.2);
    this.audio.play('capture');
  };

  /** 跳过引导：本关以及后续新手关都不再出引导（写进存档）。 */
  App.prototype.skipGuide = function () {
    if (!this.guide) return false;
    Guide.skip(this.guide);
    this.guide = null;
    this.save.data.guideDone = true;
    this.save.flush();
    this.setToast('已跳过引导');
    this.audio.play('tap');
    return true;
  };

  App.prototype.setAnnounce = function (text, sub, life) {
    this.announce = { text: text, sub: sub, age: 0, life: life || 2.2 };
  };

  App.prototype.quitToHome = function () {
    this.battle = null;
    this.paused = false;
    this.guide = null;
    this.guideDoneInfo = null;
    this.goto('home');
  };

  App.prototype.restart = function () {
    this.modal = null;
    this.beginBattle();
  };

  /**
   * 投降：己方城池转「无主 NPC 城」（保留等级、继续出兵、只守不攻），本人退局。
   * 参照包没有主动投降，这是本项目自定规则，结算单独记一行。
   */
  App.prototype.doSurrender = function () {
    if (!this.battle || this.battle.status !== 'running') return false;
    var ok = this.battle.surrender(0);
    if (!ok) return false;
    this.modal = null;
    this.paused = true;
    this.selectedIds = [];
    this.setToast('已投降 · 城池化为守军残部');
    this.audio.play('gate');
    this.platform.vibrate(30);
    return true;
  };

  /* ---------------- 更新 ---------------- */

  App.prototype.update = function (dt) {
    this.time += dt;
    if (this.screen === 'matching') {
      this.matchingT += dt;
      if (this.matchingT > 1.5) {
        this.vsT = 0;
        this.screen = 'vs';
      }
    } else if (this.screen === 'vs') {
      this.vsT += dt;
      if (this.vsT > 1.4) this.beginBattle();
    } else if (this.screen === 'battle' && this.battle && (!this.modal || this.modal === 'result')) {
      this.updateBattle(dt);
    }
    if (this.modal === 'ad' && this.ad) {
      this.ad.left = Math.max(0, this.ad.left - dt);
    }
    if (this.announce) {
      this.announce.age += dt;
      if (this.announce.age > this.announce.life) this.announce = null;
    }
  };

  App.prototype.updateBattle = function (dt) {
    var sim = this.battle;
    if (sim.status === 'running') sim.update(dt);
    var fx = sim.drainFx();
    for (var i = 0; i < fx.length; i++) {
      this.field.addFx(fx[i]);
      this.handleFxSound(fx[i]);
    }
    this.field.update(dt);
    this.pruneSelection();
    if (this.guide) {
      Guide.tick(this.guide, dt);
      var ev = Guide.poll(this.guide, { sim: sim, selected: this.selectedIds.length });
      if (ev === 'step') this.audio.play('tap');
      else if (ev === 'finish') {
        this.guide = null;
        this.setAnnounce('引导完毕', '往下自己打', 2);
      }
    }
    if (sim.status !== 'running') {
      this.finishT += dt;
      if (this.finishT > 0.9 && this.modal !== 'result' && this.modal !== 'guideDone') {
        // 观战收尾：原来那份「已败」结算要作废重出，避免停在观战态或显示旧原因
        if (this.resultInfo && this.resultInfo.spectating) this.resultInfo = null;
        this.showResult();
      }
    }
  };

  App.prototype.pruneSelection = function () {
    if (!this.selectedIds.length || !this.battle) return;
    var alive = {};
    for (var i = 0; i < this.battle.units.length; i++) {
      var u = this.battle.units[i];
      if (!u.dead) alive[u.id] = true;
    }
    var out = [];
    for (var k = 0; k < this.selectedIds.length; k++) {
      if (alive[this.selectedIds[k]]) out.push(this.selectedIds[k]);
    }
    this.selectedIds = out;
  };

  /** 卡面音效：严格查 CARD_SFX，查不到就不发声（单测保证每张卡都有条目）。 */
  App.prototype.cardSound = function (cardId) {
    if (!cardId) return false;
    var name = Config.cardSfx(cardId);
    if (!name) return false;
    this.audio.play(name);
    return true;
  };

  App.prototype.handleFxSound = function (f) {
    if (f.t === 'deploy') {
      if (!this.cardSound(f.cardId)) this.audio.play('deploy');
    } else if (f.t === 'summon') {
      if (!this.cardSound(f.cardId)) this.audio.play('deploy');
    } else if (f.t === 'spawn') this.audio.play('deploy');
    else if (f.t === 'annihilate') this.audio.play('ink');
    else if (f.t === 'capture') {
      this.audio.play('capture');
      if (f.faction === 0) this.setAnnounce('城入我手', f.name || '', 1.8);
      else if (f.from === 0) this.setAnnounce('城池易主', f.name || '', 1.6);
      this.platform.vibrate(18);
    } else if (f.t === 'upgrade') {
      this.audio.play('upgrade');
      var names = ['a', 'b', 'c', 'd', 'e'];
      var from = names[Math.max(0, (f.tier || 0) - 1)];
      var to = names[Math.min(4, f.tier || 0)];
      if (f.faction === 0) {
        this.setAnnounce('城池升级 ' + from + '→' + to, (f.name || '') + ' · 出兵更快', 1.8);
        this.setToast('人口已满 · 自动升为 ' + to + ' 级');
      }
      this.platform.vibrate(14);
    } else if (f.t === 'surrender') {
      this.platform.vibrate(10);
    } else if (f.t === 'surrenderFaction') {
      this.audio.play('gate');
      this.setAnnounce('投降', (f.name || '') + ' 退出争夺 · 城归残部', 2.6);
      this.platform.vibrate(30);
    } else if (f.t === 'broken') {
      this.audio.play('gate');
      if (f.npc) this.setAnnounce('残部覆灭', (f.name || '') + ' 归我', 2);
      else this.setAnnounce('破城', (f.name || '') + (f.faction === 0 ? ' 已归我' : ' 失守'), 2);
      this.platform.vibrate(24);
    } else if (f.t === 'absorb') this.audio.play('tap');
    else if (f.t === 'arrow') this.audio.play('arrow');
    else if (f.t === 'build') {
      if (!this.cardSound(f.cardId)) this.audio.play('build');
      this.setToast('落墨成塔');
    } else if (f.t === 'cast') {
      if (!this.cardSound(f.kind)) this.audio.play('skill');
    } else if (f.t === 'towerShot') {
      // 塔的攻击音：按塔卡取音，0.09 秒节流，避免多塔叠成噪音
      var now = Date.now();
      if (!this._towerSnd || now - this._towerSnd > 90) {
        this._towerSnd = now;
        if (!this.cardSound(f.cardId)) this.audio.play('arrow');
      }
    }
    else if (f.t === 'boom') this.audio.play('fire');
    else if (f.t === 'order') this.audio.play('tap');
    else if (f.t === 'final') {
      this.setAnnounce('决战', '最后三十秒 · 回墨 +50%', 3);
      this.audio.play('match');
      this.platform.vibrate(26);
    } else if (f.t === 'end') {
      this.audio.play(f.status === 'win' ? 'win' : 'lose');
    }
  };

  App.prototype.cityName = function (id) {
    var sim = this.battle;
    if (!sim) return '';
    for (var i = 0; i < sim.cities.length; i++) if (sim.cities[i].id === id) return sim.cities[i].name;
    return '';
  };

  App.prototype.showResult = function () {
    var sim = this.battle;
    var win = sim.status === 'win';
    var draw = sim.status === 'draw';
    // 新手关：过关只给「任务达成」+ 下一关，不给战利品（与参照包的节奏一致）
    if (win && sim.level.guide) {
      this.modal = 'guideDone';
      this.paused = true;
      this.guideDoneInfo = {
        levelId: this.levelId,
        name: sim.level.name,
        hasNext: this.levelId < Config.LEVELS.length,
        button: this.levelId < Config.LEVELS.length ? '下一关' : '回营'
      };
      this.save.record(this.levelId, 'win', sim.t);
      this.rebuildMeta();
      return;
    }
    this.modal = 'result';
    this.paused = true;
    this.announce = null;
    if (this.resultInfo) return;
    var me = sim.factions[0];
    var gained = this.resultGranted ? null : this.save.grantCard(this.randomCard('reward' + this.levelId));
    this.resultGranted = true;
    var npcCities = 0;
    for (var ci = 0; ci < sim.cities.length; ci++) if (sim.cities[ci].npc) npcCities++;
    this.resultInfo = {
      result: draw ? 'draw' : (win ? 'win' : 'lose'),
      reason: sim.endReason,
      note: me.surrendered
        ? ('你已投降：' + npcCities + ' 座城化为无主残部（继续出兵、只守不攻）')
        : (sim.spectating ? '' : (npcCities ? ('场上 ' + npcCities + ' 座投降残部城') : '')),
      timeText: Math.floor(sim.t / 60) + ':' + pad2(Math.floor(sim.t % 60)),
      captures: me.captures,
      broken: sim.stats.broken,
      kills: me.kills,
      place: sim.place,
      players: sim.players,
      reward: gained ? { id: gained.id, level: gained.after, leveled: gained.leveled } : null,
      adClaimed: false,
      tripleClaimed: false,
      spectating: false,
      surrendered: !!me.surrendered,
      npcCities: npcCities,
      hasNext: win && this.levelId < Config.LEVELS.length
    };
    this.save.record(this.levelId, win ? 'win' : (draw ? 'draw' : 'lose'), sim.t);
    this.rebuildMeta();
  };

  /* ---------------- 输入 ---------------- */

  App.prototype.onDown = function (x, y) {
    this.audio.unlock();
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
    if (this.screen === 'maps') {
      this.handleMapsDown(x, y);
      return;
    }
    if (this.screen === 'battle' && this.battle) {
      if (this.guide && Guide.hitSkip(this.guide, this.w, this.h, this.platform.safeTop, x, y)) {
        this.skipGuide();
        return;
      }
      var lay = this.hudLay();
      var hit = Hud.hit(lay, x, y);
      if (!hit) return;
      if (hit.type === 'pause') {
        this.modal = 'pause';
        this.audio.play('tap');
        return;
      }
      if (hit.type === 'refresh') {
        if (this.battle.refresh(0)) this.audio.play('tap');
        return;
      }
      if (hit.type === 'card') {
        var cardId = this.battle.factions[0].hand[hit.index];
        if (!cardId) return;
        this.selectedIndex = hit.index;
        this.drag = {
          index: hit.index, cardId: cardId, x: x, y: y, startX: x, startY: y, moved: false, overField: false
        };
        this.audio.play('tap');
        return;
      }
      if (hit.type === 'field') {
        var w = FieldMod.toWorld(lay.field, x, y);
        var cam = lay.field.cam;
        // 放大过的密图：拖「空地」平移视野，靠近自家部队才走框选
        if (cam && cam.pannable && !this.nearOwnUnit(w.x, w.y, 46 / lay.field.scale)) {
          this.pan = { sx: x, sy: y, cx: cam.cx, cy: cam.cy, moved: false };
          return;
        }
        this.box = { x0: w.x, y0: w.y, x1: w.x, y1: w.y, sx: x, sy: y, moved: false };
      }
      return;
    }
  };

  /** 落点附近有没有自家部队（决定这一拖是「框选」还是「移视野」）。 */
  App.prototype.nearOwnUnit = function (wx, wy, r) {
    if (!this.battle) return false;
    for (var i = 0; i < this.battle.units.length; i++) {
      var u = this.battle.units[i];
      if (u.dead || u.faction !== 0) continue;
      var dx = u.x - wx, dy = u.y - wy;
      if (dx * dx + dy * dy <= r * r) return true;
    }
    return false;
  };

  App.prototype.onMove = function (x, y) {
    if (this.screen !== 'battle') return;
    if (this.drag) {
      this.drag.x = x;
      this.drag.y = y;
      if (Math.abs(x - this.drag.startX) + Math.abs(y - this.drag.startY) > 8) this.drag.moved = true;
      this.drag.overField = FieldMod.inField(this.hudLay().field, x, y);
    }
    if (this.pan) {
      var pl = this.hudLay().field;
      this.pan.moved = this.pan.moved || Math.abs(x - this.pan.sx) + Math.abs(y - this.pan.sy) > 6;
      this.cam = {
        cx: this.pan.cx - (x - this.pan.sx) / pl.scale,
        cy: this.pan.cy - (y - this.pan.sy) / pl.scale
      };
      var rel = this.hudLay().field.cam;
      // 把布局钳制后的中心写回，避免拖到边界后继续累积
      this.cam = { cx: rel.cx, cy: rel.cy };
    }
    if (this.box) {
      var lay = this.hudLay();
      var w = FieldMod.toWorld(lay.field, x, y);
      this.box.x1 = w.x;
      this.box.y1 = w.y;
      if (Math.abs(x - this.box.sx) + Math.abs(y - this.box.sy) > 14) this.box.moved = true;
    }
  };

  App.prototype.onUp = function (x, y) {
    if (this.screen !== 'battle' || !this.battle) return;
    var lay = this.hudLay();
    if (this.pan) {
      var pan = this.pan;
      this.pan = null;
      if (!pan.moved) this.pickAt(x, y, lay);
      return;
    }
    if (this.drag) {
      var drag = this.drag;
      this.drag = null;
      if (FieldMod.inField(lay.field, x, y)) {
        this.deployAt(drag.index, x, y);
      } else if (!drag.moved) {
        this.selectedIndex = drag.index;
      } else {
        this.selectedIndex = -1;
      }
      return;
    }
    if (this.box) {
      var box = this.box;
      this.box = null;
      if (!FieldMod.inField(lay.field, x, y) && !box.moved) return;
      if (box.moved) {
        var ids = this.battle.selectUnits(box.x0, box.y0, box.x1, box.y1, 0);
        this.selectedIds = ids;
        if (ids.length) this.setAnnounce('已选 ' + ids.length + ' 兵', '点地面下令移动', 1.2);
        this.audio.play('tap');
        return;
      }
      // 单击：有选中部队就下令移动，否则点选最近的一小队
      this.pickAt(x, y, lay);
    }
  };

  /** 战场单击（未拖动）：有选中部队就下令，否则点选最近的一小队 / 最近一座城。 */
  App.prototype.pickAt = function (x, y, lay) {
    var world = FieldMod.toWorld(lay.field, x, y);
    if (this.selectedIds.length) {
      var moved = this.battle.orderMove(0, this.selectedIds, world.x, world.y);
      if (moved) {
        this.audio.play('tap');
        this.platform.vibrate(8);
      }
      return;
    }
    var near = this.battle.selectUnits(world.x - 42, world.y - 42, world.x + 42, world.y + 42, 0);
    this.selectedIds = near;
    if (near.length) { this.audio.play('tap'); return; }
    // 点空地时顺手看一下点没点到城：点到己方城就讲清楚「怎么升」
    var c = this.cityAt(world.x, world.y, 30 / lay.field.scale);
    if (c && c.owner === 0) {
      if (c.tier >= c.maxLevel) {
        this.setAnnounce(c.name, '已至本级上限 · 换更高级的城打', 1.8);
      } else {
        var need = Config.RULE.popNeed[Math.min(Config.RULE.popNeed.length - 1, c.tier)];
        this.setAnnounce(c.name + '  ' + c.pop + '/' + need, '送兵回城填人口 · 人满自动升级', 2.4);
      }
      this.audio.play('tap');
    }
  };

  /** 点选命中最近一座城（热区半径按屏幕像素换算到世界坐标）。 */
  App.prototype.cityAt = function (wx, wy, r) {
    if (!this.battle) return null;
    var best = null, bd = r * r;
    for (var i = 0; i < this.battle.cities.length; i++) {
      var c = this.battle.cities[i];
      var dx = c.x - wx, dy = c.y - wy;
      var d = dx * dx + dy * dy;
      if (d <= bd) { bd = d; best = c; }
    }
    return best;
  };

  App.prototype.deployAt = function (index, x, y) {
    var sim = this.battle;
    if (!sim || sim.status !== 'running') return;
    var lay = this.hudLay();
    var world = FieldMod.toWorld(lay.field, x, y);
    var cardId = sim.factions[0].hand[index];
    if (!cardId) return;
    var def = sim.cardDef(cardId);
    var nx = world.x / Config.WORLD.w, ny = world.y / Config.WORLD.h;
    if (def && (def.cat === 'unit' || (def.cat === 'tower') || def.target === 'city')) {
      var city = sim.nearestOwnCity(0, world.x, world.y, 200);
      if (!city) {
        city = sim.nearestOwnCity(0, world.x, world.y);
        if (city) {
          nx = city.x / Config.WORLD.w;
          ny = city.y / Config.WORLD.h;
        }
      }
      if (!city) {
        this.setToast('没有己方城池');
        return;
      }
    }
    var res = sim.deployHand(0, index, nx, ny);
    if (res.ok) {
      this.audio.play('deploy');
      this.platform.vibrate(10);
      this.selectedIndex = -1;
    } else if (res.reason === 'ink') {
      if (sim.queueCard(0, cardId, nx, ny)) {
        this.setAnnounce('墨不足', '已入出兵队列', 1.4);
        this.audio.play('tap');
        this.selectedIndex = -1;
      }
    } else if (res.reason === 'city') {
      this.setToast('需要己方城池');
    } else if (res.reason === 'cd') {
      this.setAnnounce('收令', '稍候再出兵', 0.9);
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
    if (x >= lay.video.x && x <= lay.video.x + lay.video.w && y >= lay.video.y && y <= lay.video.y + lay.video.h) {
      this.openAd('home');
      return;
    }
    if (lay.art && x >= lay.art.x && x <= lay.art.x + lay.art.w && y >= lay.art.y && y <= lay.art.y + lay.art.h) {
      this.cycleArtStyle();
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
      this.setToast('多人模式已并入本关：本局 ' + Config.levelById(this.levelId).players + ' 人');
      return;
    }
    if (this.hitRect(lay.deck, x, y)) {
      this.deckDraft = this.save.deck();
      this.modal = 'deck';
      this.audio.play('tap');
      return;
    }
    if (lay.maps && this.hitRect(lay.maps, x, y)) {
      this.openMaps();
    }
  };

  /* ---------------- 选图 ---------------- */

  /** 本局实际用的图：选图页选过的优先，否则用关卡默认图。 */
  App.prototype.selectedMap = function () {
    var id = this.mapId || Config.levelById(this.levelId).mapId;
    return Config.MAPS[id] || null;
  };

  App.prototype.mapScreenInfo = function () {
    var lay = this.layouts.maps;
    var list = Config.filterMaps(this.mapFilter);
    var size = lay.pageSize || 12;
    var pages = Math.max(1, Math.ceil(list.length / size));
    if (this.mapPage > pages - 1) this.mapPage = pages - 1;
    if (this.mapPage < 0) this.mapPage = 0;
    var page = this.mapPage;
    var pick = this.selectedMap();
    return {
      items: list.slice(page * size, page * size + size),
      total: list.length,
      page: page,
      pages: pages,
      filter: this.mapFilter,
      selected: pick ? pick.id : '',
      levelMapId: Config.levelById(this.levelId).mapId
    };
  };

  App.prototype.openMaps = function () {
    if (!this.mapFilter) this.mapFilter = { factions: 0, theme: 0 };
    this.layouts.maps = Ui.buildMaps(this.w, this.h, this.platform.safeTop, this.platform.safeBottom);
    this.goto('maps');
    this.audio.play('tap');
  };

  App.prototype.chooseMap = function (id) {
    var m = Config.MAPS[id];
    if (!m) return;
    this.mapId = id;
    this.save.data.lastMapId = id;
    this.save.flush();
    this.setToast('已选 图 ' + m.refId + ' · ' + m.capacity + ' 方 · ' + m.cityCount + ' 城');
    this.audio.play('capture');
    this.goto('level');
  };

  App.prototype.handleMapsDown = function (x, y) {
    var lay = this.layouts.maps;
    if (Math.abs(x - lay.back.x) < 26 && Math.abs(y - lay.back.y) < 26) {
      this.goto('level');
      this.audio.play('tap');
      return;
    }
    var i;
    for (i = 0; i < lay.factions.length; i++) {
      if (!this.hitRect(lay.factions[i], x, y)) continue;
      this.mapFilter.factions = lay.factions[i].key;
      this.mapPage = 0;
      this.audio.play('tap');
      return;
    }
    for (i = 0; i < lay.themes.length; i++) {
      if (!this.hitRect(lay.themes[i], x, y)) continue;
      this.mapFilter.theme = lay.themes[i].key;
      this.mapPage = 0;
      this.audio.play('tap');
      return;
    }
    var info = this.mapScreenInfo();
    var g = lay.grid;
    var row = Math.floor((y - g.y) / (g.tileH + g.gap));
    var col = Math.floor((x - g.x) / (g.tileW + g.gap));
    if (row >= 0 && row < lay.rows && col >= 0 && col < g.cols) {
      var idx = row * g.cols + col;
      if (idx < info.items.length) {
        this.chooseMap(info.items[idx].id);
        return;
      }
    }
    if (this.hitRect(lay.pager.prev, x, y)) {
      this.mapPage = Math.max(0, this.mapPage - 1);
      this.audio.play('tap');
      return;
    }
    if (this.hitRect(lay.pager.next, x, y)) {
      this.mapPage = Math.min(info.pages - 1, this.mapPage + 1);
      this.audio.play('tap');
    }
  };

  /** 卡组编辑：点卡上/下阵（草稿态），凑满 8 张且至少 2 张兵卡才能出征。 */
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
        this.setToast('卡组需 8 张、且至少 2 张兵卡');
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

  /* ---------------- Mock 广告 ---------------- */

  App.prototype.openAd = function (purpose) {
    this.ad = { purpose: purpose, left: 2.2 };
    this.modal = 'ad';
    this.audio.play('match');
  };

  App.prototype.claimAd = function () {
    if (!this.ad || this.ad.left > 0) return;
    var purpose = this.ad.purpose;
    this.ad = null;
    if (purpose === 'triple') {
      this.modal = 'result';
      if (this.resultInfo && !this.resultInfo.tripleClaimed) {
        this.resultInfo.tripleClaimed = true;
        this.save.data.ink = (this.save.data.ink || 0) + 120;
        this.save.flush();
        this.setToast('三倍军饷：墨 +120');
      }
      this.audio.play('capture');
      return;
    }
    this.modal = purpose === 'home' ? null : 'result';
    var id = this.randomCard('ad' + purpose + this.save.data.adCards);
    var got = this.save.grantCard(id, true);
    var def = got ? Config.cardTier(got.id, got.after) : null;
    if (purpose === 'home') {
      this.setToast(def ? ('获得 ' + def.name + ' ' + Config.CARD_LEVELS[def.level - 1]) : '卡牌已满级，折算墨 +40');
    } else if (this.resultInfo) {
      this.resultInfo.adClaimed = true;
      this.resultInfo.adReward = got ? { id: got.id, level: got.after } : null;
      this.setToast(def ? ('额外获得 ' + def.name + ' ' + Config.CARD_LEVELS[def.level - 1]) : '卡牌已满级，折算墨 +40');
    }
    this.audio.play('capture');
  };

  App.prototype.handleModalDown = function (x, y) {
    var lay = this.layouts;
    if (this.modal === 'deck') {
      this.handleDeckDown(x, y);
      return;
    }
    if (this.modal === 'ad') {
      if (this.ad && this.ad.left <= 0 && this.hitRect(lay.ad.claim, x, y)) this.claimAd();
      return;
    }
    if (this.modal === 'pause') {
      var p = lay.pause;
      if (this.hitRect(p.resume, x, y)) { this.modal = null; this.audio.play('tap'); return; }
      if (this.hitRect(p.restart, x, y)) { this.restart(); return; }
      if (p.surrender && this.hitRect(p.surrender, x, y)) { this.doSurrender(); return; }
      if (this.hitRect(p.quit, x, y)) { this.quitToHome(); return; }
      return;
    }
    if (this.modal === 'guideDone') {
      if (Guide.hitDone(this.w, this.h, this.platform.safeTop, this.platform.safeBottom, x, y)) {
        var info = this.guideDoneInfo;
        if (info && info.hasNext) {
          this.levelId = Math.min(Config.LEVELS.length, this.levelId + 1);
          this.startLevel(this.levelId);
        } else {
          this.quitToHome();
        }
      }
      return;
    }
    if (this.modal === 'result') {
      var r = lay.result;
      if (this.hitRect(r.ad, x, y)) {
        if (this.resultInfo && !this.resultInfo.adClaimed) this.openAd('battle');
        return;
      }
      if (this.hitRect(r.ad3, x, y)) {
        if (this.resultInfo && !this.resultInfo.tripleClaimed) this.openAd('triple');
        return;
      }
      if (this.hitRect(r.spectate, x, y)) {
        if (this.resultInfo && !this.resultInfo.spectating && this.battle && this.battle.spectate) {
          // 只有还有别的玩家活着才允许观战；全灭直接提示结束
          if (this.battle.othersAlive(0) < 1) {
            this.setToast('无人可看 · 本局已终');
            this.audio.play('tap');
            return;
          }
          if (this.battle.spectate()) {
            this.resultInfo.spectating = true;
            this.modal = null;
            this.paused = false;
            this.setToast('继续观战 · 剩余玩家打完即收尾');
            this.audio.play('tap');
          }
        }
        return;
      }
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
    var sim = this.battle;
    var mapId = sim && sim.map ? sim.map.id : '';
    var cam = this.cam;
    var cx = cam ? cam.cx : 0;
    var cy = cam ? cam.cy : 0;
    if (!this._hudCache || this._hudW !== this.w || this._hudH !== this.h ||
      this._hudLevel !== this.levelId || this._hudMap !== mapId ||
      this._hudCx !== cx || this._hudCy !== cy) {
      this._hudCache = Hud.buildLayout(this.w, this.h, this.platform.safeTop, this.platform.safeBottom,
        Config.levelById(this.levelId), sim ? sim.map : null, this.cam);
      this._hudW = this.w;
      this._hudH = this.h;
      this._hudLevel = this.levelId;
      this._hudMap = mapId;
      this._hudCx = cx;
      this._hudCy = cy;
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
      artStyleId: this.artStyleId,
      deckDraft: this.deckDraft,
      map: this.selectedMap()
    };
    if (this.screen === 'title') {
      Ui.renderTitle(ctx, this.layouts.title, state, this.time);
    } else if (this.screen === 'home') {
      Ui.renderHome(ctx, this.layouts.home, state, this.time);
    } else if (this.screen === 'level') {
      Ui.renderLevel(ctx, this.layouts.level, state, this.time);
    } else if (this.screen === 'maps') {
      Ui.renderMaps(ctx, this.layouts.maps, state, this.time, this.mapScreenInfo());
    } else if (this.screen === 'matching') {
      Ui.renderMatching(ctx, this.layouts.matching, state, this.time, { text: '正在寻找同阶对手…' });
    } else if (this.screen === 'vs') {
      Ui.renderVs(ctx, this.layouts.vs, state, this.time, {
        title: (this.selectedMap() ? this.selectedMap().capacity : Config.levelById(this.levelId).players) + ' 人混战',
        ourName: '我', ourRank: Config.levelById(this.levelId).officer,
        foes: this.foes,
        mapName: Config.pickMap ? '随机地图' : '',
        readyText: '整军待发…'
      });
    } else if (this.screen === 'battle' && this.battle) {
      this.renderBattle(ctx);
    }

    if (this.modal === 'pause') Ui.renderPause(ctx, this.layouts.pause, state);
    else if (this.modal === 'deck') Ui.renderDeck(ctx, this.layouts.deck, state);
    else if (this.modal === 'guideDone' && this.guideDoneInfo) {
      Guide.renderDone(ctx, {
        w: this.w, h: this.h,
        safeTop: this.platform.safeTop, safeBottom: this.platform.safeBottom,
        button: this.guideDoneInfo.button,
        sub: this.guideDoneInfo.name + ' · ' + this.guideDoneInfo.levelId + ' / ' + Config.LEVELS.length
      });
    }
    else if (this.modal === 'result' && this.resultInfo) Ui.renderResult(ctx, this.layouts.result, state, this.resultInfo);
    else if (this.modal === 'daily') Ui.renderDaily(ctx, this.layouts.daily, state, this.time);
    else if (this.modal === 'ad') Ui.renderAd(ctx, this.layouts.ad, state, this.ad);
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
        var tw = Math.min(this.w * 0.78, 280);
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
      var def = sim.cardDef(this.drag.cardId);
      var ok = sim.factions[0].ink + 1e-6 >= def.cost;
      if (def.cat === 'unit' || def.cat === 'tower' || def.target === 'city') {
        var city = sim.nearestOwnCity(0, w.x, w.y, 200) || sim.nearestOwnCity(0, w.x, w.y);
        preview = {
          x: w.x, y: w.y, ok: !!city,
          label: city ? (def.name + ' → ' + city.name) : '需要己方城池',
          city: city ? { x: city.x, y: city.y, r: 40 * lay.scale } : null
        };
      } else {
        preview = { x: w.x, y: w.y, ok: ok, radius: def.radius || 0, label: def.name + (ok ? '' : ' · 墨不足') };
      }
    }
    var sel = null;
    if (this.box) {
      sel = { x0: this.box.x0, y0: this.box.y0, x1: this.box.x1, y1: this.box.y1 };
    }
    this.field.render(ctx, sim, lay.field, {
      platform: this.platform,
      dark: false,
      preview: preview,
      selection: sel,
      selectedIds: this.selectedIds
    });
    Hud.render(ctx, sim, lay, {
      platform: this.platform,
      dragging: this.drag ? {
        index: this.drag.index, x: this.drag.x, y: this.drag.y,
        card: sim.cardDef(this.drag.cardId)
      } : null,
      selectedIndex: this.selectedIndex,
      selectedCount: this.selectedIds.length,
      announce: this.announce,
      safeTop: this.platform.safeTop
    });
    if (this.guide) {
      Guide.draw(ctx, {
        state: this.guide, sim: sim, field: lay.field,
        w: this.w, h: this.h, safeTop: this.platform.safeTop
      });
    }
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
      selected: this.selectedIds.length,
      queue: this.battle ? this.battle.factions[0].queue.length : 0,
      guide: Guide.summary(this.guide),
      guideDone: this.modal === 'guideDone' ? this.guideDoneInfo : null
    };
  };

  return App;
}));

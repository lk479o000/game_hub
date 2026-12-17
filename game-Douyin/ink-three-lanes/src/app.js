/**
 * App：主界面 / 关卡 / 修炼 / 战斗 / 奇遇 / 结算 状态机，输入、广告、音频、性能采样。
 * 战斗数值全部在 core/；这里只编排。切皮肤不改动任何战斗字段。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./core/battle.js'), require('./core/ads.js'), require('./core/shapes.js'),
      require('./core/config.js'), require('./core/levels.js'), require('./core/meta.js'),
      require('./core/bestiary.js'),
      require('./render/skins/index.js'), require('./render/effects.js'), require('./render/scene.js'),
      require('./render/hud.js'), require('./render/debug.js'), require('./audio.js')
    );
  } else {
    root.InkLanes = root.InkLanes || {};
    root.InkLanes.App = factory(
      root.InkLanes.Battle, root.InkLanes.Ads, root.InkLanes.Shapes, root.InkLanes.Config,
      root.InkLanes.Levels, root.InkLanes.Meta, root.InkLanes.Bestiary, root.InkLanes.SkinList,
      root.InkLanes.Effects, root.InkLanes.Scene, root.InkLanes.Hud, root.InkLanes.DebugPanel,
      root.InkLanes.Audio
    );
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Battle, Ads, Shapes, Config, Levels, Meta, Bestiary, SkinList, Effects, Scene, Hud, DebugPanel, AudioEngine) {
  'use strict';

  function App(platform, options) {
    options = options || {};
    this.platform = platform;
    // 渲染层只认显式传入的画布/上下文：抖音由入口 tt.createCanvas() 建好后注入
    this.canvas = options.canvas || platform.canvas;
    this.ctx = options.ctx || (this.canvas && this.canvas.getContext ? this.canvas.getContext('2d') : platform.ctx);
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
    this.adSlot = 'revive';
    this.skinSwitches = 0;
    this.debug = { open: false, showHit: false, slow: false, audio: true };
    this.hitstop = 0;
    this.breakFlash = 0;
    this.runRewarded = false;
    this.resultCoins = 0;
    /** 点击道具暂停查看说明 */
    this.inspectProp = null;

    var loaded = Meta.load(platform.storage);
    this.meta = loaded.state;
    this.metaMigrated = loaded.migrated;
    this.levelId = Math.max(1, Math.min(Levels.count(), this.meta.unlocked || 1));
    this.level = Levels.get(this.levelId);

    this.skin = this.skins[0];
    for (var i = 0; i < this.skins.length; i++) {
      if (this.skins[i].id === this.meta.skin) this.skin = this.skins[i];
    }

    this.ads = new Ads.AdManager(platform, {
      adUnits: options.adUnits,
      mockDelay: options.mockDelay === undefined ? Config.ADS.mockDelay : options.mockDelay
    });

    this.effects = new Effects();
    this.effects.setSkin(this.skin);
    this.audio = new AudioEngine(platform, { enabled: options.audio !== false });
    this.runSeed = options.seed === undefined ? 20261216 : options.seed;
    this.battle = new Battle({ seed: this.runSeed, level: this.level, metaBonus: Meta.bonus(this.meta) });
    this.battle.setHeroTarget(this.battle.hero.x);
    this.resize(this.cssW, this.cssH);

    this.perf = {
      start: this.last, frames: 0, frameMs: [], longFrames: 0,
      samples: [], heapSamples: [], maxHeapDelta: 0, lastSample: 0, lastHeap: null
    };
    this.bgCache = null;
    this.loop = this.loop.bind(this);
    this.onPointer = this.onPointer.bind(this);
    this.onKey = this.onKey.bind(this);
    this.saveMeta();
  }

  App.prototype.start = function () {
    var self = this;
    this.platform.onPointer(this.onPointer);
    this.platform.onKey(this.onKey);
    this.platform.onResize(function (w, h) { self.resize(w, h); });
    this.platform.requestFrame(this.loop);
  };

  App.prototype.saveMeta = function () {
    Meta.save(this.platform.storage, this.meta);
    try { this.platform.storage.set(Meta.LEGACY_SKIN_KEY, this.skin.id); } catch (e) { /* ignore */ }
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

  /** 点中任意槽位道具（未来槽略小但仍可点，用于暂停查看说明） */
  App.prototype.findPropAt = function (x, y) {
    var props = this.battle.props || [];
    var scales = [1, 0.84, 0.68, 0.54];
    var best = null;
    var bestD = 1e9;
    for (var i = 0; i < props.length; i++) {
      var p = props[i];
      var sc = scales[Math.min(p.slot || 0, 3)];
      var r = (Shapes.UNIT.prop.hit || 23) * sc * 1.35;
      var dx = x - p.x;
      var dy = y - p.y;
      var d2 = dx * dx + dy * dy;
      if (d2 <= r * r && d2 < bestD) {
        best = p;
        bestD = d2;
      }
    }
    return best;
  };

  App.prototype.setSkin = function (skin) {
    if (!skin) return;
    this.skin = skin;
    this.meta.skin = skin.id;
    this.bgCache = null;
    this.effects.setSkin(skin);
    this.skinSwitches++;
    this.saveMeta();
    this.toast = '皮肤 · ' + skin.name;
    this.toastT = 1.8;
  };

  App.prototype.switchSkin = function () {
    this.setSkin(SkinList.next(this.skin.id));
  };

  App.prototype.startRun = function (seed, opts) {
    if (seed && typeof seed === 'object') {
      opts = seed;
      seed = opts.seed;
    }
    opts = opts || {};
    this.endless = false;
    this.level = Levels.get(this.levelId);
    this.runSeed = seed === undefined ? (Date.now() % 1000000000) : seed;
    this.battle = new Battle({
      seed: this.runSeed,
      level: this.level,
      metaBonus: Meta.bonus(this.meta),
      autoPerk: false,
      mercy: this.mercyLevel()
    });
    this.battle.setHeroTarget(this.battle.hero.x);
    if (opts.doubleFire) this.battle.grantDoubleFire(Config.BATTLE.adDoubleSeconds);
    this.effects.reset();
    this.screen = 'battle';
    this.drag = null;
    this.acc = 0;
    this.hitstop = 0;
    this.breakFlash = 0;
    this.runRewarded = false;
    this.runGain = null;
    this.adUsed = false;
    this.resultCoins = 0;
    this.inspectProp = null;
    this.toast = '';
    this.toastT = 0;
    this.debug.open = false;
    this.debug.slow = false;
    this.debug.showHit = false;
    this.audio.unlock();
    if (this.levelId <= 5) {
      this.showToast('中路清怪 · 空档打两侧道具（点道具可看说明）· 道具有限', 3.8);
    }
  };

  /** 无尽模式：第 100 关通关后解锁，永久记录最高到达波数 */
  App.prototype.startEndless = function (seed) {
    if (!Meta.endlessUnlocked(this.meta)) {
      this.showToast('通关第 100 关后解锁无尽', 2);
      return;
    }
    this.endless = true;
    this.level = null;
    this.runSeed = seed === undefined ? (Date.now() % 1000000000) : seed;
    this.battle = new Battle({
      seed: this.runSeed,
      endless: true,
      metaBonus: Meta.bonus(this.meta),
      autoPerk: false,
      mercy: this.mercyLevel()
    });
    this.battle.setHeroTarget(this.battle.hero.x);
    this.effects.reset();
    this.screen = 'battle';
    this.drag = null;
    this.acc = 0;
    this.hitstop = 0;
    this.breakFlash = 0;
    this.runRewarded = false;
    this.runGain = null;
    this.adUsed = false;
    this.resultCoins = 0;
    this.inspectProp = null;
    this.toast = '';
    this.toastT = 0;
    this.debug.open = false;
    this.audio.unlock();
  };

  /** 动态难度（温和修正）：连续失败最多降 3 档，不改种子 */
  App.prototype.mercyLevel = function () {
    var key = this.endless ? 'endless' : String(this.levelId);
    var streak = (this.meta.streak && this.meta.streak[key]) || 0;
    return Math.min(3, Math.max(0, streak));
  };

  App.prototype.todayKey = function () {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  };

  App.prototype.dailyClaimed = function () {
    return this.meta.dailyKey === this.todayKey();
  };

  App.prototype.showToast = function (text, seconds) {
    this.toast = text;
    this.toastT = seconds === undefined ? 2 : seconds;
  };

  App.prototype.showAd = function (placement) {
    var self = this;
    if (this.adBusy) return;
    var slot = this.ads.get(placement);
    if (!slot) return;
    this.adBusy = true;
    this.adSlot = placement;
    this.audio.unlock();
    slot.show().then(function (res) {
      self.adBusy = false;
      if (!res.ok) {
        self.showToast(res.label || '广告未看完', 2.2);
        return;
      }
      if (placement === 'double') {
        self.startRun({ doubleFire: true });
        self.showToast('开局双倍火力 · 60 秒', 2.4);
      } else if (placement === 'revive') {
        if (self.battle.revive()) {
          self.screen = 'battle';
          self.runRewarded = true;
          self.showToast('复活成功 · 4 秒护盾', 2.4);
        } else {
          self.showToast('复活失败', 2.2);
        }
      } else if (placement === 'grow') {
        if (self.adUsed) {
          self.showToast('本局已领过成长补给', 2);
          return;
        }
        var gain = Meta.grantAdCoins(self.meta);
        self.adUsed = true;
        self.saveMeta();
        if (self.runGain) self.runGain.coins += gain.coins;
        self.resultCoins += gain.coins;
        self.showToast('成长补给 · 铜钱 +' + gain.coins, 2.2);
      }
    }).catch(function () {
      self.adBusy = false;
      self.showToast('广告异常', 2.2);
    });
  };

  App.prototype.requestRevive = function () { this.showAd('revive'); };
  App.prototype.requestDoubleFire = function () { this.showAd('double'); };
  App.prototype.requestAdCoins = function () { this.showAd('grow'); };

  /** 连续失败计数：只用于温和动态难度，不参与随机 */
  App.prototype.updateStreak = function (victory) {
    if (!this.meta.streak) this.meta.streak = {};
    var key = this.endless ? 'endless' : String(this.levelId);
    if (victory) delete this.meta.streak[key];
    else this.meta.streak[key] = Math.min(5, (this.meta.streak[key] || 0) + 1);
  };

  App.prototype.finishRun = function () {
    if (this.screen === 'result') return;
    var battle = this.battle;
    if (!this.runRewarded) {
      if (this.endless) {
        this.runGain = Meta.recordEndless(this.meta, { wave: battle.wave, kills: battle.kills, time: battle.time });
        this.updateStreak(false);
      } else {
        var victory = battle.phase === 'victory';
        this.runGain = Meta.grantRun(this.meta, {
          battle: battle, victory: victory, level: this.level, kills: battle.kills
        });
        this.updateStreak(victory);
      }
      this.resultCoins = this.runGain.coins;
      this.battle.coinsEarned = this.runGain.coins;
      this.saveMeta();
      this.runRewarded = true;
    }
    this.screen = 'result';
    // 失败瞬间 shake=14；结算页不再跑 battle.update，若不清零会一直抖
    this.battle.shake = 0;
    this.inspectProp = null;
    this.audio.play(battle.phase === 'victory' ? 'perk' : 'coin');
    if (battle.phase === 'victory') this.platform.vibrate();
    // 第 100 关通关演出：墨雨 + 结局题字
    if (battle.phase === 'victory' && this.level && this.level.id === Levels.count()) {
      this.finaleT = 2.4;
      this.effects.text(240, 300, '墨守成章', '#ffe3a0', 28, 1);
      for (var fi = 0; fi < 8; fi++) {
        this.effects.burst(90 + fi * 40, 190 + (fi % 4) * 40, '#ffe3a0', 6, 1.6);
      }
    } else {
      this.finaleT = 0;
    }
  };

  /* -------- 失败后成长：三条来源按钮 -------- */
  App.prototype.claimDaily = function () {
    var res = Meta.claimDaily(this.meta, this.todayKey());
    if (!res.ok) {
      this.showToast(res.reason === 'claimed' ? '今日已领取，明日再来' : '领取失败', 2);
      return false;
    }
    this.saveMeta();
    this.audio.play('coin');
    if (this.runGain) {
      this.runGain.coins += res.coins;
      this.runGain.gems += res.gems;
      this.runGain.shards += res.shards;
    }
    this.resultCoins += res.coins;
    this.showToast('每日免费 · 铜钱 +' + res.coins + ' 钻石 +' + res.gems + ' 碎片 +' + res.shards, 2.4);
    return true;
  };

  App.prototype.openMember = function () {
    var res = Meta.buyMember(this.meta);
    if (!res.ok) {
      this.showToast('会员已开通', 1.8);
      return false;
    }
    this.saveMeta();
    this.audio.play('perk');
    if (this.runGain) this.runGain.gems += res.gems;
    this.showToast('会员开通 · 钻石 +' + res.gems + ' · 结算铜钱 +40%', 2.6);
    return true;
  };

  App.prototype.exchangeGems = function () {
    var res = Meta.gemToCoins(this.meta, 10);
    if (!res.ok) {
      this.showToast('钻石不足（需要 10）', 1.8);
      return false;
    }
    this.saveMeta();
    this.audio.play('coin');
    this.showToast('钻石 10 → 铜钱 +' + res.coins, 2);
    return true;
  };

  App.prototype.shardRevive = function () {
    var res = Meta.useShardRevive(this.meta);
    if (!res.ok) {
      this.showToast('碎片不足（需要 ' + res.cost + '）', 2);
      return false;
    }
    if (!this.battle.revive()) {
      this.showToast('本局已用过复活', 1.8);
      return false;
    }
    this.saveMeta();
    this.screen = 'battle';
    this.runRewarded = true;
    this.showToast('碎片复活 · 4 秒护盾', 2.2);
    return true;
  };

  App.prototype.buyUpgrade = function (id) {
    var res = Meta.buy(this.meta, id);
    if (res.ok) {
      this.saveMeta();
      this.audio.play('coin');
      this.showToast('修炼成功 · Lv.' + res.level, 1.8);
    } else if (res.reason === 'coins') {
      this.showToast('铜钱不足（需要 ' + res.cost + '）', 1.8);
    } else if (res.reason === 'max') {
      this.showToast('已经满级', 1.6);
    }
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
    else if (id === 'audio') {
      this.debug.audio = !this.debug.audio;
      this.audio.enabled = this.debug.audio;
      if (!this.audio.enabled) this.showToast('音效已关闭', 1.4);
      else { this.audio.unlock(); this.audio.play('perk'); this.showToast('音效已开启', 1.4); }
    }
  };

  App.prototype.onPointer = function (p) {
    var pt = this.toLogical(p.x, p.y);
    var x = pt.x;
    var y = pt.y;
    this.audio.unlock();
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
        if (this.hit(tl.start, x, y, 0)) { this.startRun(); return; }
        if (this.hit(tl.adDouble, x, y, 0)) { this.requestDoubleFire(); return; }
        if (this.hit(tl.endless, x, y, 0)) { this.startEndless(); return; }
        if (this.hit(tl.nav[0], x, y, 0)) { this.screen = 'levels'; return; }
        if (this.hit(tl.nav[1], x, y, 0)) { this.screen = 'meta'; return; }
        if (this.hit(tl.nav[2], x, y, 0)) { this.screen = 'codex'; return; }
        if (this.hit(tl.nav[3], x, y, 0)) { this.switchSkin(); return; }
        return;
      }
      if (this.screen === 'codex') {
        var cl = Scene.codexLayout();
        if (this.hit(cl.back, x, y, 4)) { this.screen = 'title'; return; }
        var list = Bestiary.list();
        for (var ci = 0; ci < cl.cards.length; ci++) {
          if (this.hit(cl.cards[ci].rect, x, y, 2) && list[cl.cards[ci].index]) {
            var entry = list[cl.cards[ci].index];
            this.showToast(entry.name + ' · ' + (entry.mech ? '【' + entry.mech + '】' + entry.mechCounter : entry.counter), 3.6);
            return;
          }
        }
        return;
      }
      if (this.screen === 'levels') {
        var ll = Scene.levelsLayout();
        if (this.hit(ll.back, x, y, 4)) { this.screen = 'title'; return; }
        for (var j = 0; j < ll.cards.length; j++) {
          if (this.hit(ll.cards[j].rect, x, y, 2)) {
            if (ll.cards[j].id <= (this.meta.unlocked || 1)) {
              this.levelId = ll.cards[j].id;
              this.level = Levels.get(this.levelId);
              this.startRun();
            } else {
              this.showToast('先通关上一关', 1.5);
            }
            return;
          }
        }
        return;
      }
      if (this.screen === 'meta') {
        var ml = Scene.metaLayout();
        if (this.hit(ml.back, x, y, 4)) { this.screen = 'title'; return; }
        for (var k = 0; k < ml.rows.length; k++) {
          if (this.hit(ml.rows[k].buy, x, y, 2)) {
            this.buyUpgrade(Meta.UPGRADES[ml.rows[k].index].id);
            return;
          }
        }
        return;
      }
      if (this.screen === 'battle') {
        if (this.battle.pendingPerk) {
          var pl = Scene.perkLayout();
          for (var q = 0; q < pl.cards.length && q < this.battle.pendingPerk.length; q++) {
            if (this.hit(pl.cards[q].rect, x, y, 0)) {
              var id = this.battle.pendingPerk[q].id;
              if (this.battle.choosePerk(id)) this.audio.play('perk');
              return;
            }
          }
          return;
        }
        if (this.inspectProp) {
          var il = Scene.propInspectLayout();
          if (this.hit(il.close, x, y, 0) || !this.hit(il.panel, x, y, 0)) {
            this.inspectProp = null;
          }
          return;
        }
        var lay = Hud.layout();
        var dlay = DebugPanel.layout(this.debug.open);
        if (this.debug.open) {
          if (this.hit(dlay.close, x, y, 6)) { this.debug.open = false; return; }
          for (var d = 0; d < dlay.items.length; d++) {
            if (this.hit(dlay.items[d].rect, x, y, 2)) {
              this.debugAction(dlay.items[d].id);
              return;
            }
          }
          if (dlay.panel && x >= dlay.panel.x && x <= dlay.panel.x + dlay.panel.w &&
            y >= dlay.panel.y && y <= dlay.panel.y + dlay.panel.h) return;
        }
        if (this.hit(lay.skinButton, x, y, 4)) { this.switchSkin(); return; }
        if (this.hit(lay.debugButton, x, y, 4)) { this.debug.open = !this.debug.open; return; }
        var tapped = this.findPropAt(x, y);
        if (tapped) {
          this.inspectProp = tapped;
          this.audio.play('buff');
          return;
        }
        this.drag = { active: true };
        this.battle.dragHeroTo(x);
        return;
      }
      if (this.screen === 'result') {
        var rl = Scene.resultLayout(this.battle.phase === 'victory');
        if (this.battle.phase === 'victory') {
          if (this.hit(rl.next, x, y, 0)) {
            if (this.endless) { this.startEndless(); return; }
            if (this.levelId < Levels.count()) {
              this.levelId++;
              this.level = Levels.get(this.levelId);
              this.startRun();
            } else {
              this.startEndless();
            }
            return;
          }
        } else {
          for (var gi = 0; gi < rl.growth.length; gi++) {
            if (this.hit(rl.growth[gi].btn, x, y, 0)) {
              if (rl.growth[gi].id === 'ad') this.requestAdCoins();
              else if (rl.growth[gi].id === 'member') this.openMember();
              else this.claimDaily();
              return;
            }
          }
          if (this.hit(rl.revive, x, y, 0) && !this.battle.reviveUsed) { this.requestRevive(); return; }
          if (this.hit(rl.shard, x, y, 0) && !this.battle.reviveUsed) { this.shardRevive(); return; }
        }
        if (this.hit(rl.retry, x, y, 0)) { this.endless ? this.startEndless() : this.startRun(); return; }
        if (this.hit(rl.home, x, y, 0)) {
          this.endless = false;
          this.level = Levels.get(this.levelId);
          this.screen = 'title';
          return;
        }
        return;
      }
    }
    if (p.type === 'move' && this.drag && this.screen === 'battle') {
      this.battle.dragHeroTo(x);
    }
    if (p.type === 'up') {
      this.drag = null;
      if (this.screen === 'battle') this.battle.setHeroTarget(this.battle.hero.targetX);
    }
  };

  App.prototype.onKey = function (e) {
    if (e.key === 'ArrowLeft') this.keys.left = e.type === 'down';
    else if (e.key === 'ArrowRight') this.keys.right = e.type === 'down';
    else if (e.type === 'down' && (e.key === 's' || e.key === 'S')) this.switchSkin();
    else if (e.type === 'down' && (e.key === 'd' || e.key === 'D')) this.debug.open = !this.debug.open;
    else if (e.type === 'down' && (e.key === 'Enter' || e.key === ' ')) {
      if (this.screen === 'title') this.startRun();
      else if (this.screen === 'result') this.startRun();
    } else if (e.type === 'down' && e.key === 'Escape') {
      if (this.screen === 'levels' || this.screen === 'meta' || this.screen === 'codex') this.screen = 'title';
    }
  };

  App.prototype.update = function (dt) {
    this.time += dt;
    if (this.toastT > 0) {
      this.toastT -= dt;
      if (this.toastT <= 0) this.toast = '';
    }
    this.breakFlash = Math.max(0, this.breakFlash - dt * 5);
    if (this.screen !== 'battle') {
      if (this.screen === 'result') this.effects.update(dt);
      return;
    }
    if (this.adBusy) return;
    if (this.battle.pendingPerk) {
      // 奇遇弹窗期间不跑战斗逻辑，但必须清零 shake，否则击杀掉在峰值永不衰减
      this.battle.shake = 0;
      this.effects.update(dt * 0.2);
      return;
    }
    if (this.inspectProp) {
      // 道具仍在场上才继续展示；已被打碎则自动关闭
      if (this.battle.props.indexOf(this.inspectProp) < 0) this.inspectProp = null;
      else {
        this.effects.update(dt * 0.15);
        return;
      }
    }
    if (this.keys.left) this.battle.moveHeroBy(-Shapes.W * dt);
    if (this.keys.right) this.battle.moveHeroBy(Shapes.W * dt);

    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - dt);
      this.effects.update(dt * 0.12);
      return;
    }

    var scale = this.debug.slow ? 0.35 : 1;
    this.acc += dt * scale;
    var step = 1 / 60;
    var guard = 0;
    while (this.acc >= step && guard < 6) {
      this.acc -= step;
      guard++;
      this.battle.update(step);
      var events = this.battle.drainEvents();
      for (var i = 0; i < events.length; i++) {
        var ev = events[i];
        this.effects.handleEvent(ev, this.battle);
        this.audio.playEvent(ev);
        if (ev.type === 'break') {
          this.hitstop = Math.max(this.hitstop, ev.hitstop || 0.07);
          this.breakFlash = Math.max(this.breakFlash, 0.18);
          this.platform.vibrate();
        } else if (ev.type === 'kill' && ev.boss) {
          this.platform.vibrate();
        } else if (ev.type === 'hit' && ev.crit) {
          this.breakFlash = Math.max(this.breakFlash, 0.05);
        }
      }
      if (this.battle.phase !== 'running') {
        this.finishRun();
        break;
      }
    }
    this.effects.update(dt);
  };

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
    var ctx = this.ctx;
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
        adLabel: this.ads.short(), skipBackground: true,
        coins: this.meta.coins, unlocked: this.meta.unlocked,
        levelId: this.level ? this.level.id : 0, levelName: this.level ? this.level.name : '无尽',
        endlessUnlocked: Meta.endlessUnlocked(this.meta),
        endlessBest: this.meta.endless ? this.meta.endless.bestWave : 0
      });
    } else if (this.screen === 'levels') {
      Scene.drawLevels(ctx, { skin: this.skin, meta: this.meta });
    } else if (this.screen === 'meta') {
      Scene.drawMeta(ctx, { skin: this.skin, meta: this.meta, upgrades: Meta.UPGRADES });
    } else if (this.screen === 'codex') {
      Scene.drawCodex(ctx, { skin: this.skin });
    } else {
      var shake = (this.screen === 'result' || this.battle.pendingPerk) ? 0 : this.battle.shake;
      ctx.save();
      if (shake > 0.1) {
        ctx.translate(Math.sin(this.time * 90) * shake * 0.5, Math.cos(this.time * 77) * shake * 0.35);
      }
      Scene.drawWorld(ctx, {
        skin: this.skin, battle: this.battle, effects: this.effects, view: view,
        time: this.time, showHit: this.debug.showHit, skipBackground: true
      });
      ctx.restore();

      Hud.draw(ctx, this.battle, this.skin, {
        time: this.time, debugOpen: this.debug.open, level: this.level,
        endlessBest: this.meta.endless ? this.meta.endless.bestWave : 0
      });
      DebugPanel.draw(ctx, this.debug, this.battle, this.skin, this.debug.open);
      if (this.battle.pendingPerk) {
        Scene.drawPerk(ctx, { skin: this.skin, battle: this.battle, options: this.battle.pendingPerk });
      }
      if (this.inspectProp && this.screen === 'battle') {
        Scene.drawPropInspect(ctx, {
          skin: this.skin,
          prop: this.inspectProp,
          stacks: this.battle.stacks[this.inspectProp.buff] || 0
        });
      }
      if (this.screen === 'result') {
        Scene.drawResult(ctx, {
          battle: this.battle, skin: this.skin, level: this.level,
          coins: this.resultCoins, gain: this.runGain, meta: this.meta,
          adUsed: this.adUsed, dailyClaimed: this.dailyClaimed(),
          endlessBest: this.meta.endless ? this.meta.endless.bestWave : 0,
          adLabel: this.ads.short(),
          ending: (this.level && this.level.id === Levels.count()) ? Levels.ENDING : null
        });
      }
    }
    if (this.breakFlash > 0.01) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.32, this.breakFlash * 1.6);
      ctx.fillStyle = '#fff6e0';
      ctx.fillRect(view.x0, view.y0, view.w, view.h);
      ctx.restore();
    }
    if (this.adBusy) {
      var slot = this.ads.get(this.adSlot);
      Scene.drawAdOverlay(ctx, {
        time: this.time,
        adUnitId: slot ? slot.adUnitId : 'adunit-placeholder',
        placementLabel: Config.ADS.placements[this.adSlot] ? Config.ADS.placements[this.adSlot].label : this.adSlot
      });
    }
    if (this.toast) Scene.drawToast(ctx, this.toast, 1 - this.toastT / 2, this.skin);

    ctx.restore();
  };

  App.prototype.recordFrame = function (dt) {
    var p = this.perf;
    var ms = dt * 1000;
    p.frames++;
    p.frameMs.push(ms);
    if (p.frameMs.length > 180) p.frameMs.shift();
    if (ms > 20) p.longFrames++;
    if (this.time - p.lastSample >= 1) {
      p.lastSample = this.time;
      var arr = p.frameMs.slice().sort(function (a, b) { return a - b; });
      var sum = 0;
      for (var i = 0; i < arr.length; i++) sum += arr[i];
      var p95 = arr[Math.min(arr.length - 1, Math.floor(arr.length * 0.95))] || 0;
      var heap = 0;
      try {
        if (typeof performance !== 'undefined' && performance.memory) heap = performance.memory.usedJSHeapSize;
      } catch (e) { /* ignore */ }
      if (heap && p.lastHeap) {
        var delta = heap - p.lastHeap;
        if (Math.abs(delta) > Math.abs(p.maxHeapDelta)) p.maxHeapDelta = delta;
      }
      if (heap) p.lastHeap = heap;
      p.samples.push({
        t: +this.time.toFixed(1),
        avg: +(sum / Math.max(1, arr.length)).toFixed(2),
        p95: +p95.toFixed(2),
        max: +arr[arr.length - 1].toFixed(2),
        count: this.battle.monsters.length + this.battle.bullets.length + this.battle.props.length,
        particles: this.effects.particles.length,
        texts: this.effects.texts.length,
        heapMB: heap ? +(heap / 1048576).toFixed(1) : 0
      });
      if (p.samples.length > 120) p.samples.shift();
    }
  };

  App.prototype.loop = function (now) {
    var dt = (now - this.last) / 1000;
    this.last = now;
    if (!(dt > 0) || dt > 0.25) dt = 1 / 60;
    this.recordFrame(dt);
    this.update(dt);
    this.render();
    this.platform.requestFrame(this.loop);
  };

  App.prototype.perfSummary = function () {
    var p = this.perf;
    var arr = p.frameMs.slice().sort(function (a, b) { return a - b; });
    var sum = 0;
    for (var i = 0; i < arr.length; i++) sum += arr[i];
    return {
      frames: p.frames,
      avgMs: +(sum / Math.max(1, arr.length)).toFixed(2),
      p95Ms: +(arr[Math.min(arr.length - 1, Math.floor(arr.length * 0.95))] || 0).toFixed(2),
      maxMs: +(arr[arr.length - 1] || 0).toFixed(2),
      longFrames: p.longFrames,
      samples: p.samples.slice(),
      maxHeapDeltaMB: +(p.maxHeapDelta / 1048576).toFixed(2),
      objects: {
        monsters: this.battle.monsters.length,
        bullets: this.battle.bullets.length,
        props: this.battle.props.length,
        particles: this.effects.particles.length,
        texts: this.effects.texts.length,
        rings: this.effects.rings.length
      },
      pools: {
        bullets: this.battle.bulletPool.stats(),
        monsters: this.battle.monsterPool.stats(),
        particles: this.effects.particlePool.stats(),
        texts: this.effects.textPool.stats()
      }
    };
  };

  App.prototype.snapshot = function () {
    var snap = this.battle.snapshot();
    snap.screen = this.screen;
    snap.skin = this.skin.id;
    snap.skinName = this.skin.name;
    snap.skinSwitches = this.skinSwitches;
    snap.levelId = this.endless ? 0 : this.levelId;
    snap.levelName = this.level ? this.level.name : '无尽';
    snap.endless = !!this.endless;
    snap.runGain = this.runGain;
    snap.meta = {
      coins: this.meta.coins, unlocked: this.meta.unlocked, highest: this.meta.highest,
      upgrades: Object.assign({}, this.meta.upgrades), runs: this.meta.runs,
      gems: this.meta.gems, shards: this.meta.shards, member: this.meta.member,
      dailyKey: this.meta.dailyKey, streak: Object.assign({}, this.meta.streak),
      endless: Object.assign({}, this.meta.endless),
      endlessUnlocked: Meta.endlessUnlocked(this.meta)
    };
    snap.audio = this.audio.stats();
    snap.adModes = this.ads.modes();
    snap.adLabel = this.ads.describeAll();
    snap.resultCoins = this.resultCoins;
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

  App.prototype.setLevel = function (id) {
    this.levelId = Math.max(1, Math.min(Levels.count(), Number(id) || 1));
    this.level = Levels.get(this.levelId);
    return this.level;
  };

  return App;
}));

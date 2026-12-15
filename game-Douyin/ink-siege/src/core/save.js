/**
 * 存档：关卡进度 / 胜负场次 / 设置 / 每日奖励领取日 / 出征卡组。
 * 由 app 注入 platform.storage（浏览器 localStorage / 抖音 tt storage）。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./config.js'));
  else {
    root.InkSiege = root.InkSiege || {};
    root.InkSiege.Save = factory(root.InkSiege.Config);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Config) {
  'use strict';

  var KEY = 'ink-siege.save.v1';

  function defaults() {
    return {
      version: 1,
      unlocked: 1,
      cleared: [],          // 通关关卡 id
      stars: {},            // id -> 1..3
      wins: 0,
      losses: 0,
      bestTime: {},         // id -> 最快通关秒数
      sound: true,
      lastDaily: '',        // yyyy-mm-dd
      lastLevel: 1,
      deck: Config.DEFAULT_DECK.slice()
    };
  }

  function Save(storage) {
    this.storage = storage || { get: function () { return null; }, set: function () {} };
    this.data = defaults();
    this.load();
  }

  Save.prototype.load = function () {
    var raw = this.storage.get(KEY);
    if (!raw) return this.data;
    try {
      var parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (parsed && parsed.version === 1) {
        var base = defaults();
        for (var k in parsed) if (Object.prototype.hasOwnProperty.call(parsed, k)) base[k] = parsed[k];
        this.data = base;
      }
    } catch (e) { /* 损坏则重置 */ }
    return this.data;
  };

  Save.prototype.flush = function () {
    try { this.storage.set(KEY, JSON.stringify(this.data)); } catch (e) { /* ignore */ }
    return this.data;
  };

  Save.prototype.reset = function () {
    this.data = defaults();
    return this.flush();
  };

  Save.prototype.unlockNext = function (id) {
    var next = Math.min(10, id + 1);
    if (next > this.data.unlocked) this.data.unlocked = next;
    return this.flush();
  };

  Save.prototype.record = function (levelId, result, seconds) {
    if (result === 'win') {
      this.data.wins++;
      if (this.data.cleared.indexOf(levelId) < 0) this.data.cleared.push(levelId);
      this.unlockNext(levelId);
      var prev = this.data.bestTime[levelId];
      if (!prev || seconds < prev) this.data.bestTime[levelId] = Math.round(seconds);
    } else if (result === 'lose') {
      this.data.losses++;
    }
    this.data.lastLevel = levelId;
    return this.flush();
  };

  Save.prototype.setSound = function (on) {
    this.data.sound = !!on;
    return this.flush();
  };

  Save.prototype.claimDaily = function (today) {
    if (this.data.lastDaily === today) return false;
    this.data.lastDaily = today;
    this.flush();
    return true;
  };

  Save.prototype.canDaily = function (today) {
    return this.data.lastDaily !== today;
  };

  Save.prototype.starsFor = function (id) {
    return this.data.stars[id] || 0;
  };

  /** 卡组：只接受合法组合（8 张、无重复、至少 3 张兵卡），否则回退默认。 */
  Save.prototype.setDeck = function (ids) {
    if (!Config.validateDeck(ids)) return false;
    this.data.deck = ids.slice();
    this.flush();
    return true;
  };

  Save.prototype.deck = function () {
    if (!Config.validateDeck(this.data.deck)) this.data.deck = Config.DEFAULT_DECK.slice();
    return this.data.deck.slice();
  };

  return { create: function (storage) { return new Save(storage); }, Save: Save, KEY: KEY, defaults: defaults };
}));

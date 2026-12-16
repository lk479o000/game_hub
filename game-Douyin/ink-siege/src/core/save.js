/**
 * 存档：关卡进度 / 胜负场次 / 设置 / 每日奖励领取日 / 出征卡组 / 卡牌收藏与级别。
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

  var KEY = 'ink-siege.save.v2';

  function defaultCollection() {
    var out = {};
    for (var i = 0; i < Config.CARD_IDS.length; i++) out[Config.CARD_IDS[i]] = 1;
    return out;
  }

  function defaults() {
    return {
      version: 2,
      unlocked: 1,
      cleared: [],
      stars: {},
      wins: 0,
      losses: 0,
      bestTime: {},
      sound: true,
      lastDaily: '',
      lastLevel: 1,
      lastMapId: '',                      // 选图页最后选中的参照图（空 = 用关卡默认图）
      deck: Config.DEFAULT_DECK.slice(),
      collection: defaultCollection(),   // 卡牌 -> 级别 1/2/3
      adCards: 0,                         // 通过看视频获得的卡牌数
      guideDone: false,                   // 是否已跳过新手引导
      battles: 0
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
      if (parsed && (parsed.version === 1 || parsed.version === 2)) {
        var base = defaults();
        for (var k in parsed) if (Object.prototype.hasOwnProperty.call(parsed, k)) base[k] = parsed[k];
        for (var c in base.collection) {
          if (!Object.prototype.hasOwnProperty.call(base.collection, c)) continue;
          if (!base.collection[c]) base.collection[c] = 1;
        }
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
    var next = Math.min(Config.LEVELS.length, id + 1);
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
    this.data.battles = (this.data.battles || 0) + 1;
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

  /** 卡组：只接受合法组合（8 张、无重复、至少 2 张兵卡），否则回退默认。 */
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

  Save.prototype.cardLevel = function (id) {
    var lv = this.data.collection ? this.data.collection[id] : 1;
    return Math.max(1, Math.min(3, lv || 1));
  };

  Save.prototype.cardLevels = function () {
    var out = {};
    for (var i = 0; i < Config.CARD_IDS.length; i++) out[Config.CARD_IDS[i]] = this.cardLevel(Config.CARD_IDS[i]);
    return out;
  };

  /** 获得一张卡：未满级就升一级，满级则折算成墨。 */
  Save.prototype.grantCard = function (id, fromAd) {
    if (Config.CARD_IDS.indexOf(id) < 0) return null;
    if (!this.data.collection) this.data.collection = defaultCollection();
    var before = this.cardLevel(id);
    var after = before;
    if (before < 3) {
      after = before + 1;
      this.data.collection[id] = after;
    } else {
      this.data.ink = (this.data.ink || 0) + 40;
    }
    if (fromAd) this.data.adCards = (this.data.adCards || 0) + 1;
    this.flush();
    return { id: id, before: before, after: after, leveled: after > before };
  };

  return { create: function (storage) { return new Save(storage); }, Save: Save, KEY: KEY, defaults: defaults };
}));

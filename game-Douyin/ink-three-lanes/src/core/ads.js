/**
 * 激励视频广告封装。
 *
 * - 抖音环境且配置了真实 adUnitId：走 tt.createRewardedVideoAd；
 * - 占位广告位 / 非抖音环境 / 创建失败 / 播放失败：自动回退 Mock，并带 `label` 明确标注；
 * - 无论真假，调用方只拿到 { ok, source, label }，不关心平台细节。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./config.js'));
  else {
    root.InkLanes = root.InkLanes || {};
    root.InkLanes.Ads = factory(root.InkLanes.Config);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Config) {
  'use strict';

  function isPlaceholder(id) {
    return !id || String(id).indexOf('placeholder') >= 0;
  }

  function Ads(platform, options) {
    options = options || {};
    this.platform = platform || {};
    this.placement = options.placement || 'default';
    this.adUnitId = options.adUnitId || Config.ADS.adUnitId;
    this.mockDelay = options.mockDelay === undefined ? Config.ADS.mockDelay : options.mockDelay;
    this.mode = 'mock';
    this.reason = '浏览器 / 未配置真实广告位：使用 Mock';
    this.loaded = false;
    this.playing = false;
    this.ad = null;
    this.init();
  }

  Ads.prototype.init = function () {
    var tt = this.platform.tt;
    if (!tt || typeof tt.createRewardedVideoAd !== 'function') {
      this.mode = 'mock';
      this.reason = '当前环境没有 tt.createRewardedVideoAd';
      return;
    }
    if (isPlaceholder(this.adUnitId)) {
      this.mode = 'mock';
      this.reason = '占位广告位 ' + this.adUnitId + '：使用 Mock';
      return;
    }
    var self = this;
    try {
      var ad = tt.createRewardedVideoAd({ adUnitId: this.adUnitId });
      this.ad = ad;
      this.mode = 'real';
      this.reason = '真实广告位 ' + this.adUnitId;
      if (typeof ad.onLoad === 'function') {
        ad.onLoad(function () { self.loaded = true; });
      }
      if (typeof ad.onError === 'function') {
        ad.onError(function (err) {
          self.loaded = false;
          self.fallback('广告加载失败（' + (err && err.errMsg ? err.errMsg : 'unknown') + '），已回退 Mock');
        });
      }
      if (typeof ad.load === 'function') {
        try {
          var p = ad.load();
          if (p && p.catch) p.catch(function () {});
        } catch (error) { /* 由 onError 兜底 */ }
      }
    } catch (error) {
      this.fallback('创建广告失败，已回退 Mock');
    }
  };

  Ads.prototype.fallback = function (reason) {
    this.mode = 'mock';
    this.reason = reason;
    this.loaded = true;
    this.ad = null;
  };

  Ads.prototype.describe = function () {
    var tag = this.placement === 'default' ? '' : (Config.ADS.placements[this.placement] ? Config.ADS.placements[this.placement].label + '：' : this.placement + '：');
    return this.mode === 'real'
      ? tag + '真实广告 ' + this.adUnitId
      : tag + '模拟广告（' + this.adUnitId + '）';
  };

  Ads.prototype.mockResult = function () {
    return { ok: true, source: 'mock', label: '模拟广告' };
  };

  Ads.prototype.show = function () {
    var self = this;
    if (this.playing) return Promise.resolve({ ok: false, source: 'busy', label: '广告播放中' });
    this.playing = true;
    if (this.mode === 'real' && this.ad) {
      return new Promise(function (resolve) {
        var settled = false;
        var ad = self.ad;
        var finish = function (result) {
          if (settled) return;
          settled = true;
          self.playing = false;
          resolve(result);
        };
        var onClose = function (res) {
          var ended = !res || res.isEnded !== false;
          if (ended) {
            finish({ ok: true, source: 'real', label: '真实广告' });
          } else {
            finish({ ok: false, source: 'real', label: '广告未看完' });
          }
        };
        var onError = function () {
          self.fallback('广告播放失败，已回退 Mock');
          finish(self.mockResult());
        };
        if (typeof ad.onClose === 'function') ad.onClose(onClose);
        if (typeof ad.onError === 'function') ad.onError(onError);
        try {
          var p = ad.show();
          if (p && p.catch) {
            p.catch(function () { onError(); });
          }
        } catch (error) {
          onError();
        }
      });
    }
    return new Promise(function (resolve) {
      if (self.mockDelay <= 0) {
        self.playing = false;
        resolve(self.mockResult());
        return;
      }
      setTimeout(function () {
        self.playing = false;
        resolve(self.mockResult());
      }, self.mockDelay);
    });
  };

  /** 多广告位管理：复活 + 开局双倍火力，各自独立真实/Mock 状态 */
  function AdManager(platform, options) {
    options = options || {};
    this.platform = platform || {};
    this.slots = {};
    var units = options.adUnits || Config.ADS.adUnits || {};
    var self = this;
    Object.keys(Config.ADS.placements).forEach(function (id) {
      self.slots[id] = new Ads(platform, {
        adUnitId: units[id] || Config.ADS.adUnitId,
        mockDelay: options.mockDelay,
        placement: id
      });
    });
  }

  AdManager.prototype.get = function (id) { return this.slots[id] || null; };
  AdManager.prototype.describe = function (id) {
    var slot = this.slots[id];
    return slot ? slot.describe() : '无广告位';
  };
  AdManager.prototype.describeAll = function () {
    var parts = [];
    var self = this;
    Object.keys(this.slots).forEach(function (id) { parts.push(self.slots[id].describe()); });
    return parts.join(' · ');
  };
  AdManager.prototype.short = function () {
    var real = [];
    var self = this;
    Object.keys(this.slots).forEach(function (id) {
      if (self.slots[id].mode === 'real') {
        var p = Config.ADS.placements[id];
        real.push(p ? p.label : id);
      }
    });
    return real.length ? ('真实广告 · ' + real.join('/')) : '模拟广告（占位广告位）';
  };
  AdManager.prototype.modes = function () {
    var out = {};
    var self = this;
    Object.keys(this.slots).forEach(function (id) { out[id] = self.slots[id].mode; });
    return out;
  };

  Ads.isPlaceholder = isPlaceholder;
  Ads.AdManager = AdManager;

  return Ads;
}));

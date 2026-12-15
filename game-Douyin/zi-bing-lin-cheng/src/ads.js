/**
 * 广告层：把抖音激励视频 / 插屏 / Banner 封装成一套接口，游戏层只谈「广告位 + 奖励」。
 *
 * 真实接口：tt.createRewardedVideoAd / tt.createInterstitialAd / tt.createBannerAd
 *   - 监听 load / error / close；
 *   - 激励视频只有 close 回调里 isEnded === true 才发奖；
 *   - show() 被拒时先 load() 再 show() 重试一次。
 *
 * 未发布 / DEBUG / 环境缺少 tt 广告 API：一律走 Mock，
 *   界面明确标注「模拟广告 · 未发布」，倒计时结束视为完整观看。
 *
 * 任何失败都只回调 onFail，不抛异常、不阻塞主流程。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./core/ad-state.js'));
  } else {
    root.ZiBing = root.ZiBing || {};
    root.ZiBing.Ads = factory(root.ZiBing.AdState);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (AdState) {
  'use strict';

  var MOCK_LABEL = '模拟广告 · 未发布';

  var CONFIG = {
    // 未正式发布：即使拿到真实 adUnitId 也先走 Mock，避免开发期空请求。
    published: false,
    bannerId: 'adunit-zb-banner',
    interstitialId: 'adunit-zb-interstitial',
    rewardedId: 'adunit-zb-rewarded',
    mockRewardSeconds: 2.4,
    mockInterSeconds: 1.6,
    bannerHeight: 68
  };

  function hasNative() {
    return typeof tt !== 'undefined' && tt &&
      typeof tt.createRewardedVideoAd === 'function' &&
      typeof tt.createInterstitialAd === 'function';
  }

  function Ads(platform, options) {
    this.platform = platform;
    this.cfg = {};
    for (var k in CONFIG) {
      if (Object.prototype.hasOwnProperty.call(CONFIG, k)) this.cfg[k] = CONFIG[k];
    }
    if (options) {
      for (var o in options) {
        if (Object.prototype.hasOwnProperty.call(options, o)) this.cfg[o] = options[o];
      }
    }
    this.mock = !this.cfg.published || !hasNative();
    this.state = AdState.create();
    this.pending = null;
    this.active = null;
    this.bannerVisible = false;
    this.bannerAd = null;
    this.rewardedAd = null;
    this.interstitialAd = null;
    this.lastError = '';
    this.loads = 0;
    this.closes = 0;
  }

  Ads.MOCK_LABEL = MOCK_LABEL;
  Ads.CONFIG = CONFIG;
  Ads.SLOTS = AdState.SLOTS;

  Ads.prototype.now = function () {
    return (this.platform.now ? this.platform.now() : Date.now()) / 1000;
  };

  Ads.prototype.isMock = function () {
    return this.mock;
  };

  Ads.prototype.canShow = function (slot) {
    if (this.pending || this.active) return { ok: false, reason: 'busy' };
    var r = AdState.canShow(this.state, slot, this.now());
    if (!r.ok) return r;
    if (!this.mock && !hasNative()) return { ok: false, reason: 'backoff' };
    return r;
  };

  Ads.prototype.whyText = function (reason) {
    if (reason === 'busy') return '广告还在播放';
    return AdState.reasonText(reason);
  };

  /** 激励视频。返回 false 表示没开始（被频控 / 环境不支持），主流程继续。 */
  Ads.prototype.showRewarded = function (slot, handlers) {
    handlers = handlers || {};
    var gate = this.canShow(slot);
    if (!gate.ok) return false;
    var def = AdState.SLOTS[slot];
    if (!def || def.kind !== 'rewarded') return false;

    AdState.markShown(this.state, slot, this.now());
    if (this.mock) {
      this.startMock('rewarded', slot, handlers, handlers.title || def.name, this.cfg.mockRewardSeconds);
      return true;
    }
    var ad = this.ensureRewarded();
    if (!ad) {
      AdState.markFail(this.state, slot, this.now());
      this.emitFail(handlers, 'unavailable');
      return false;
    }
    this.active = { kind: 'rewarded', slot: slot, handlers: handlers };
    this.safeShow(ad, 'rewarded');
    return true;
  };

  /** 插屏。afterResult 之后调用；失败也回调 onClose(true) 让流程继续。 */
  Ads.prototype.showInterstitial = function (handlers) {
    handlers = handlers || {};
    var gate = this.canShow('interstitial');
    if (!gate.ok) return false;
    AdState.markShown(this.state, 'interstitial', this.now());
    if (this.mock) {
      this.startMock('interstitial', 'interstitial', handlers, handlers.title || '结算插屏', this.cfg.mockInterSeconds);
      return true;
    }
    var ad = this.ensureInterstitial();
    if (!ad) {
      AdState.markFail(this.state, 'interstitial', this.now());
      this.emitFail(handlers, 'unavailable');
      return false;
    }
    this.active = { kind: 'interstitial', slot: 'interstitial', handlers: handlers };
    this.safeShow(ad, 'interstitial');
    return true;
  };

  Ads.prototype.startMock = function (kind, slot, handlers, title, duration) {
    this.pending = {
      kind: kind,
      slot: slot,
      title: title,
      label: MOCK_LABEL,
      t: 0,
      duration: duration,
      onReward: handlers.onReward || null,
      onClose: handlers.onClose || null
    };
  };

  /** 由 app 每帧调用，驱动 Mock 倒计时。 */
  Ads.prototype.update = function (dt) {
    var p = this.pending;
    if (!p) return;
    p.t += Math.max(0, dt);
    if (p.t >= p.duration) this.finishMock(true);
  };

  /** Mock 结束（测试可直接调用 finishMock(false) 模拟「中途关闭」）。 */
  Ads.prototype.finishMock = function (ended) {
    var p = this.pending;
    if (!p) return false;
    this.pending = null;
    this.closes++;
    if (p.kind === 'rewarded') {
      if (ended) {
        AdState.markRewarded(this.state);
        AdState.markOk(this.state, p.slot);
        if (p.onReward) p.onReward();
      }
      if (p.onClose) p.onClose(!!ended);
    } else if (p.onClose) {
      p.onClose(true);
    }
    return true;
  };

  /** 真实广告的 show() 可能因未加载被拒：load 后重试一次。 */
  Ads.prototype.safeShow = function (ad, kind) {
    var self = this;
    function fail(err) {
      if (err) self.lastError = String(err.errMsg || err.message || err);
      self.failActive(kind);
    }
    try {
      var p = ad.show();
      if (!p || typeof p.catch !== 'function') return;
      p.catch(function () {
        try {
          var loaded = ad.load && ad.load();
          if (loaded && typeof loaded.then === 'function') {
            return loaded.then(function () { return ad.show(); });
          }
          return ad.show();
        } catch (e) {
          throw e;
        }
      }).catch(fail);
    } catch (e) {
      fail(e);
    }
  };

  Ads.prototype.ensureRewarded = function () {
    if (this.rewardedAd) return this.rewardedAd;
    if (!hasNative()) return null;
    var self = this;
    try {
      var ad = tt.createRewardedVideoAd({ adUnitId: this.cfg.rewardedId });
      ad.onLoad(function () { self.loads++; });
      ad.onError(function (err) {
        self.lastError = String((err && err.errMsg) || err || '');
        if (self.active && self.active.kind === 'rewarded') self.failActive('rewarded');
      });
      ad.onClose(function (res) {
        // 只有完整看完才发奖，这是广告平台约定，也是防误点。
        var ended = !!(res && res.isEnded === true);
        self.closeActive('rewarded', ended);
      });
      if (ad.load) {
        try { ad.load(); } catch (e) { /* 交给 show 的失败路径 */ }
      }
      this.rewardedAd = ad;
      return ad;
    } catch (e) {
      this.lastError = String(e && e.message || e);
      return null;
    }
  };

  Ads.prototype.ensureInterstitial = function () {
    if (this.interstitialAd) return this.interstitialAd;
    if (!hasNative()) return null;
    var self = this;
    try {
      var ad = tt.createInterstitialAd({ adUnitId: this.cfg.interstitialId });
      if (ad.onLoad) ad.onLoad(function () { self.loads++; });
      if (ad.onError) {
        ad.onError(function (err) {
          self.lastError = String((err && err.errMsg) || err || '');
          if (self.active && self.active.kind === 'interstitial') self.failActive('interstitial');
        });
      }
      if (ad.onClose) ad.onClose(function () { self.closeActive('interstitial', true); });
      this.interstitialAd = ad;
      return ad;
    } catch (e) {
      this.lastError = String(e && e.message || e);
      return null;
    }
  };

  Ads.prototype.closeActive = function (kind, ended) {
    var a = this.active;
    if (!a || a.kind !== kind) return;
    this.active = null;
    this.closes++;
    if (kind === 'rewarded') {
      AdState.markOk(this.state, a.slot);
      if (ended) {
        AdState.markRewarded(this.state);
        if (a.handlers.onReward) a.handlers.onReward();
      }
      if (a.handlers.onClose) a.handlers.onClose(!!ended);
    } else if (a.handlers.onClose) {
      a.handlers.onClose(true);
    }
  };

  Ads.prototype.failActive = function (kind) {
    var a = this.active;
    if (!a || a.kind !== kind) return;
    this.active = null;
    AdState.markFail(this.state, a.slot, this.now());
    this.emitFail(a.handlers, 'error');
  };

  Ads.prototype.emitFail = function (handlers, reason) {
    if (handlers && handlers.onFail) handlers.onFail(reason);
    // 插屏失败必须让流程继续，否则玩家会卡在结算页。
    if (handlers && handlers.onClose && reason === 'unavailable') handlers.onClose(true);
  };

  Ads.prototype.bannerShow = function () {
    if (this.bannerVisible) return true;
    this.bannerVisible = true;
    if (this.mock) return true;
    if (!hasNative() || typeof tt.createBannerAd !== 'function') return false;
    var self = this;
    try {
      var w = Math.max(200, Math.min(this.platform.width, 640));
      var h = this.cfg.bannerHeight;
      var ad = tt.createBannerAd({
        adUnitId: this.cfg.bannerId,
        style: { left: (this.platform.width - w) / 2, top: this.platform.height - h, width: w }
      });
      if (ad.onResize) {
        ad.onResize(function (size) {
          if (ad.style && size) ad.style.top = self.platform.height - size.height;
        });
      }
      if (ad.onError) ad.onError(function () {});
      ad.show();
      this.bannerAd = ad;
      return true;
    } catch (e) {
      this.lastError = String(e && e.message || e);
      return false;
    }
  };

  Ads.prototype.bannerHide = function () {
    this.bannerVisible = false;
    if (this.bannerAd) {
      try { this.bannerAd.hide(); } catch (e) { /* ignore */ }
    }
    return true;
  };

  Ads.prototype.debug = function () {
    return {
      mock: this.mock,
      label: MOCK_LABEL,
      banner: this.bannerVisible,
      pending: this.pending ? { kind: this.pending.kind, slot: this.pending.slot, t: this.pending.t, duration: this.pending.duration } : null,
      shown: this.state.shown,
      rewarded: this.state.rewarded,
      lastError: this.lastError,
      loads: this.loads,
      closes: this.closes
    };
  };

  return Ads;
}));

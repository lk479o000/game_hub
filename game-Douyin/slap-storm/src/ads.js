/**
 * 抖音广告层：激励视频 / 插屏 / Banner。
 * - 真机：tt.createRewardedVideoAd / createInterstitialAd / createBannerAd
 * - 浏览器、未发布或强制 Mock：本地模拟，画面明确标注「模拟广告」
 * 任何失败都只回调失败，不抛出、不阻断游戏主流程。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.SlapStorm = root.SlapStorm || {};
    root.SlapStorm.Ads = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function num(v, fallback) {
    v = Number(v);
    return isFinite(v) ? v : fallback;
  }

  function Ads(platform, options) {
    options = options || {};
    this.platform = platform;
    this.config = options.config || {};
    this.units = this.config.units || {};
    this.tt = options.tt || (typeof tt !== 'undefined' ? tt : null);
    this.forceMock = !!options.mock;
    // 广告位仍是占位 ID 时视为未发布，自动走 Mock，避免真机请求空广告位
    this.placeholderUnits = !this.units.rewarded || /0000000000/.test(String(this.units.rewarded));
    var canTT = !this.forceMock && !this.placeholderUnits &&
      this.tt && typeof this.tt.createRewardedVideoAd === 'function';
    this.mode = canTT ? 'tt' : 'mock';
    this.busy = false;
    this.pending = null;
    this.mock = null;
    this.mockInter = null;
    this.bannerRect = null;
    this.bannerAd = null;
    this.lastError = '';
    this.rewardedCount = 0;
  }

  Ads.prototype.label = function () {
    return this.mode === 'tt' ? '抖音激励视频' : '模拟广告（未发布）';
  };

  Ads.prototype.mockSeconds = function () {
    return Math.max(0.4, num(this.config.mockSeconds, 1.6));
  };

  /* ------------------------------------------------------------------ *
   * 激励视频
   * ------------------------------------------------------------------ */

  Ads.prototype.showRewarded = function (options) {
    options = options || {};
    var self = this;
    var onDone = typeof options.onDone === 'function' ? options.onDone : function () {};
    if (this.busy) {
      onDone(false, { reason: 'busy' });
      return false;
    }
    this.busy = true;
    if (this.mode === 'mock') {
      this.pending = { onDone: onDone, placement: options.placement || 'reward' };
      this.mock = {
        active: true,
        placement: options.placement || 'reward',
        title: options.title || '激励视频',
        rewardText: options.rewardText || '',
        duration: this.mockSeconds(),
        t: 0
      };
      return true;
    }

    var finished = false;
    var ad;
    try {
      ad = this.tt.createRewardedVideoAd({ adUnitId: this.units.rewarded || '' });
    } catch (error) {
      this.busy = false;
      this.lastError = error && error.message ? error.message : 'create failed';
      onDone(false, { reason: 'create', message: this.lastError });
      return false;
    }
    function done(ok, info) {
      if (finished) return;
      finished = true;
      self.busy = false;
      if (ok) self.rewardedCount += 1;
      onDone(ok, info || {});
    }
    if (ad.onClose) {
      ad.onClose(function (res) {
        // 必须明确 isEnded === true 才发奖；未看完 / 中途关闭都算失败
        var ended = !!(res && res.isEnded === true);
        done(ended, { reason: ended ? 'ended' : 'not_end', mode: 'tt' });
      });
    }
    if (ad.onLoad) {
      ad.onLoad(function () { self.lastLoadedAt = Date.now(); });
    }
    if (ad.onError) {
      ad.onError(function (error) {
        self.lastError = error && (error.errMsg || error.message) ? (error.errMsg || error.message) : 'ad error';
        done(false, { reason: 'error', message: self.lastError });
      });
    }
    var showTimer = setTimeout(function () {
      if (!finished) {
        self.lastError = 'show timeout';
        done(false, { reason: 'timeout' });
      }
    }, 9000);
    try {
      var loading = ad.load ? ad.load() : null;
      Promise.resolve(loading).then(function () {
        return ad.show();
      }).then(function () {
        // show 成功后等待 onClose，不做超时；看多久都应该被尊重
        clearTimeout(showTimer);
        if (typeof ad.onClose !== 'function') done(false, { reason: 'no_close' });
      }).catch(function (error) {
        clearTimeout(showTimer);
        self.lastError = error && (error.errMsg || error.message) ? (error.errMsg || error.message) : 'show failed';
        done(false, { reason: 'show', message: self.lastError });
      });
    } catch (error) {
      clearTimeout(showTimer);
      this.busy = false;
      this.lastError = error && error.message ? error.message : 'show exception';
      done(false, { reason: 'show', message: this.lastError });
    }
    return true;
  };

  Ads.prototype.cancel = function () {
    if (this.mock && this.pending) {
      var p = this.pending;
      this.pending = null;
      this.mock = null;
      this.busy = false;
      p.onDone(false, { reason: 'cancel' });
      return true;
    }
    return false;
  };

  /* ------------------------------------------------------------------ *
   * 插屏
   * ------------------------------------------------------------------ */

  Ads.prototype.showInterstitial = function (options) {
    options = options || {};
    var self = this;
    var onDone = typeof options.onDone === 'function' ? options.onDone : function () {};
    if (this.mode === 'mock') {
      this.mockInter = {
        active: true,
        duration: Math.max(0.4, num(this.config.mockInterstitialSeconds, 1.1)),
        t: 0
      };
      this.pendingInter = onDone;
      return true;
    }
    var finished = false;
    function done(ok, info) {
      if (finished) return;
      finished = true;
      onDone(ok, info || {});
    }
    try {
      var ad = this.tt.createInterstitialAd({ adUnitId: this.units.interstitial || '' });
      if (ad.onClose) ad.onClose(function () { done(true, { mode: 'tt' }); });
      if (ad.onError) ad.onError(function (error) {
        self.lastError = error && (error.errMsg || error.message) ? (error.errMsg || error.message) : 'interstitial error';
        done(false, { reason: 'error' });
      });
      Promise.resolve(ad.load ? ad.load() : null).then(function () {
        return ad.show();
      }).catch(function () {
        done(false, { reason: 'show' });
      });
    } catch (error) {
      this.lastError = error && error.message ? error.message : 'interstitial exception';
      done(false, { reason: 'create' });
    }
    return true;
  };

  /* ------------------------------------------------------------------ *
   * Banner
   * ------------------------------------------------------------------ */

  Ads.prototype.showBanner = function (rect) {
    if (!rect) return;
    this.bannerRect = { x: rect.x, y: rect.y, w: rect.w, h: rect.h || 48 };
    if (this.mode !== 'tt' || typeof this.tt.createBannerAd !== 'function') return;
    var self = this;
    try {
      if (!this.bannerAd) {
        this.bannerAd = this.tt.createBannerAd({
          adUnitId: this.units.banner || '',
          style: {
            left: Math.round(rect.x),
            top: Math.round(rect.y),
            width: Math.round(rect.w)
          }
        });
        if (this.bannerAd.onResize) {
          this.bannerAd.onResize(function (res) {
            if (self.bannerRect) {
              var oldH = self.bannerRect.h;
              self.bannerRect.h = Math.round(res.height || oldH);
              // Banner 贴底：高度变化时向上扩展，避免超出屏幕
              self.bannerRect.y = Math.round(self.bannerRect.y + oldH - self.bannerRect.h);
            }
          });
        }
        if (this.bannerAd.onError) {
          this.bannerAd.onError(function (error) {
            self.lastError = error && (error.errMsg || error.message) ? (error.errMsg || error.message) : 'banner error';
            self.bannerRect = null;
          });
        }
      }
      if (typeof this.bannerAd.show === 'function') this.bannerAd.show();
    } catch (error) {
      this.lastError = error && error.message ? error.message : 'banner exception';
    }
  };

  Ads.prototype.hideBanner = function () {
    this.bannerRect = null;
    if (this.bannerAd && typeof this.bannerAd.hide === 'function') {
      try { this.bannerAd.hide(); } catch (error) { /* ignore */ }
    }
  };

  /* ------------------------------------------------------------------ *
   * 状态
   * ------------------------------------------------------------------ */

  Ads.prototype.tick = function (dt) {
    dt = Math.max(0, Number(dt) || 0);
    if (this.mock) {
      this.mock.t += dt;
      if (this.mock.t >= this.mock.duration) {
        var pending = this.pending;
        this.pending = null;
        this.mock = null;
        this.busy = false;
        if (pending) pending.onDone(true, { mode: 'mock' });
      }
    }
    if (this.mockInter) {
      this.mockInter.t += dt;
      if (this.mockInter.t >= this.mockInter.duration) {
        var cb = this.pendingInter;
        this.pendingInter = null;
        this.mockInter = null;
        if (cb) cb(true, { mode: 'mock' });
      }
    }
  };

  Ads.prototype.state = function () {
    return {
      mode: this.mode,
      label: this.label(),
      active: !!(this.mock || this.mockInter),
      rewarded: this.mock ? {
        active: true,
        placement: this.mock.placement,
        title: this.mock.title,
        rewardText: this.mock.rewardText,
        progress: this.mock.duration > 0 ? Math.min(1, this.mock.t / this.mock.duration) : 1,
        left: Math.max(0, this.mock.duration - this.mock.t)
      } : null,
      interstitial: this.mockInter ? {
        active: true,
        progress: this.mockInter.duration > 0 ? Math.min(1, this.mockInter.t / this.mockInter.duration) : 1
      } : null,
      banner: this.bannerRect ? {
        x: this.bannerRect.x,
        y: this.bannerRect.y,
        w: this.bannerRect.w,
        h: this.bannerRect.h
      } : null,
      error: this.lastError
    };
  };

  return Ads;
}));

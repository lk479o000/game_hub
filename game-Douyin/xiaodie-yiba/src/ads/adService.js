/**
 * 统一广告适配层。
 *
 * 业务层只调用 AdService，不直接触碰 tt.createXxxAd：
 * - 真实环境走抖音创建广告位 + 校验 isEnded 发奖；
 * - 开发环境 / 无 SDK / 占位广告位时走应用内 Mock，界面明确标注；
 * - 所有失败都返回 unavailable，由业务层降级提示，绝不阻塞游戏主流程。
 */
'use strict';

var AD_CONFIG = require('./adConfig').AD_CONFIG;
var isPlaceholderAdUnit = require('./adConfig').isPlaceholderAdUnit;
var mockAd = require('./mockAd');

function createAdService(platform) {
  var rewarded = null;
  var interstitial = null;
  var rewardedPending = null;

  function isMock(scene) {
    if (AD_CONFIG.useMock) return true;
    if (!platform.isTT) return true;
    if (scene === 'result') {
      return !platform.createInterstitialAd || isPlaceholderAdUnit(AD_CONFIG.interstitialUnitId);
    }
    return !platform.createRewardedVideoAd || isPlaceholderAdUnit(AD_CONFIG.rewardedUnitId);
  }

  function ensureRewarded() {
    if (!rewarded) {
      rewarded = platform.createRewardedVideoAd({ adUnitId: AD_CONFIG.rewardedUnitId });
    }
    return rewarded;
  }

  /** 启动 / 进入对局时预加载，Mock 环境不发任何真实请求 */
  function preload() {
    if (!platform.isTT || AD_CONFIG.useMock) return;
    if (!isMock('hint')) {
      try {
        var ad = ensureRewarded();
        if (ad.load) Promise.resolve(ad.load()).catch(function () {});
      } catch (err) {
        console.warn('[AdService] rewarded preload failed', err);
      }
    }
    if (!isMock('result')) {
      try {
        if (!interstitial) {
          interstitial = platform.createInterstitialAd({ adUnitId: AD_CONFIG.interstitialUnitId });
        }
        if (interstitial.load) Promise.resolve(interstitial.load()).catch(function () {});
      } catch (err) {
        console.warn('[AdService] interstitial preload failed', err);
      }
    }
  }

  function mockRewarded(scene) {
    console.log('[AdService][mock] rewarded scene=', scene);
    return mockAd.requestMockAd(scene).then(function (result) {
      console.log('[AdService][mock] rewarded result=', result);
      return result;
    });
  }

  function showRewarded(scene) {
    if (isMock(scene)) return mockRewarded(scene);
    if (rewardedPending) return rewardedPending;

    rewardedPending = new Promise(function (resolve) {
      var settled = false;
      var timer = null;
      var ad = ensureRewarded();

      function cleanup() {
        if (timer) clearTimeout(timer);
        timer = null;
        if (ad.offClose) ad.offClose(onClose);
        if (ad.offError) ad.offError(onError);
      }
      function finish(result) {
        if (settled) return;
        settled = true;
        cleanup();
        console.log('[AdService] rewarded finish=', result, 'scene=', scene);
        resolve(result);
      }
      function onClose(data) {
        // 必须完整观看才发奖，不能仅凭关闭事件发奖
        finish(data && data.isEnded ? 'completed' : 'skipped');
      }
      function onError(err) {
        console.warn('[AdService] rewarded error=', err && (err.errCode || err.errMsg || err));
        finish('unavailable');
      }

      timer = setTimeout(function () {
        finish('unavailable');
      }, AD_CONFIG.rewardedTimeoutMs);
      ad.onClose(onClose);
      ad.onError(onError);

      Promise.resolve(ad.show()).catch(function () {
        Promise.resolve(ad.load())
          .then(function () {
            return ad.show();
          })
          .catch(onError);
      });
    }).then(function (result) {
      rewardedPending = null;
      return result;
    });

    return rewardedPending;
  }

  function showInterstitial() {
    if (isMock('result')) {
      console.log('[AdService][mock] interstitial');
      return Promise.resolve(true);
    }
    if (!platform.isTT || !platform.createInterstitialAd) return Promise.resolve(false);

    return Promise.resolve()
      .then(function () {
        if (!interstitial) {
          interstitial = platform.createInterstitialAd({ adUnitId: AD_CONFIG.interstitialUnitId });
        }
        var load = interstitial.load ? Promise.resolve(interstitial.load()).catch(function () {}) : Promise.resolve();
        return load.then(function () {
          return interstitial.show();
        });
      })
      .then(function () {
        console.log('[AdService] interstitial shown');
        return true;
      })
      .catch(function (err) {
        console.warn('[AdService] interstitial error=', err);
        return false;
      });
  }

  return {
    isMock: isMock,
    preload: preload,
    showRewarded: showRewarded,
    showInterstitial: showInterstitial,
  };
}

module.exports = { createAdService: createAdService };

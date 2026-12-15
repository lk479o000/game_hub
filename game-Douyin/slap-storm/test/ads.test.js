/**
 * 广告层单测：Mock 流程、tt 激励视频 isEnded 校验、插屏与 Banner。
 * 运行：node test/ads.test.js
 */
'use strict';

var assert = require('assert');
var CONFIG = require('../src/core/config.js');
var Ads = require('../src/ads.js');

var passed = 0;
var failed = 0;

function test(name, fn) {
  return Promise.resolve().then(fn).then(function () {
    passed++;
    console.log('  ✓ ' + name);
  }).catch(function (error) {
    failed++;
    console.log('  ✗ ' + name + '\n    ' + (error && error.message));
  });
}

function wait(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms || 0); });
}

function mockPlatform() {
  return { isTT: false };
}

// 真机分支需要非占位广告位 ID，否则 Ads 会按“未发布”自动走 Mock
var TT_ADS = JSON.parse(JSON.stringify(CONFIG.ads));
TT_ADS.units = {
  rewarded: 'adunit-real-rewarded',
  interstitial: 'adunit-real-inter',
  banner: 'adunit-real-banner'
};

function ttAdFactory(handlers, options) {
  options = options || {};
  var ad = {
    load: function () { return options.loadFail ? Promise.reject(new Error('load fail')) : Promise.resolve(); },
    show: function () { options.showCount = (options.showCount || 0) + 1; return Promise.resolve(); },
    onClose: function (cb) { handlers.close = cb; },
    onError: function (cb) { handlers.error = cb; }
  };
  return ad;
}

async function main() {
  console.log('广告层单测（Mock + tt 接口）');

  await test('Mock 激励视频：必须完整播完才发奖', async function () {
    var ads = new Ads(mockPlatform(), { config: CONFIG.ads, mock: true });
    assert.strictEqual(ads.mode, 'mock');
    var result = null;
    ads.showRewarded({
      placement: 'repeatReward', title: '复刷奖励翻倍', rewardText: '+100 金币',
      onDone: function (ok, info) { result = { ok: ok, info: info }; }
    });
    assert.strictEqual(ads.state().active, true);
    ads.tick(0.5);
    assert.strictEqual(result, null, '未播完不应发奖');
    ads.tick(5);
    assert.ok(result && result.ok === true && result.info.mode === 'mock');
    assert.strictEqual(ads.state().active, false);
    assert.strictEqual(ads.busy, false);
  });

  await test('Mock 激励视频：用户取消不发奖', async function () {
    var ads = new Ads(mockPlatform(), { config: CONFIG.ads, mock: true });
    var result = null;
    ads.showRewarded({ onDone: function (ok, info) { result = { ok: ok, info: info }; } });
    ads.cancel();
    assert.ok(result && result.ok === false && result.info.reason === 'cancel');
    assert.strictEqual(ads.state().active, false);
  });

  await test('tt 激励视频：isEnded !== true 不发奖', async function () {
    var handlers = {};
    var fakeTT = {
      createRewardedVideoAd: function () { return ttAdFactory(handlers); }
    };
    var ads = new Ads({ isTT: true }, { config: TT_ADS, tt: fakeTT });
    assert.strictEqual(ads.mode, 'tt');
    var done = new Promise(function (resolve) {
      ads.showRewarded({ onDone: function (ok, info) { resolve({ ok: ok, info: info }); } });
    });
    await wait(10);
    assert.ok(handlers.close, '未注册 onClose');
    handlers.close({ isEnded: false });
    var r = await done;
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.info.reason, 'not_end');
    assert.strictEqual(ads.busy, false);
  });

  await test('tt 激励视频：isEnded === true 才发奖', async function () {
    var handlers = {};
    var fakeTT = {
      createRewardedVideoAd: function () { return ttAdFactory(handlers); }
    };
    var ads = new Ads({ isTT: true }, { config: TT_ADS, tt: fakeTT });
    var done = new Promise(function (resolve) {
      ads.showRewarded({ onDone: function (ok, info) { resolve({ ok: ok, info: info }); } });
    });
    await wait(10);
    handlers.close({ isEnded: true });
    var r = await done;
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.info.reason, 'ended');
    assert.strictEqual(ads.rewardedCount, 1);
  });

  await test('tt 激励视频：加载失败走失败回调，不抛异常', async function () {
    var handlers = {};
    var fakeTT = {
      createRewardedVideoAd: function () { return ttAdFactory(handlers, { loadFail: true }); }
    };
    var ads = new Ads({ isTT: true }, { config: TT_ADS, tt: fakeTT });
    var r = await new Promise(function (resolve) {
      ads.showRewarded({ onDone: function (ok, info) { resolve({ ok: ok, info: info }); } });
    });
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.info.reason, 'show');
    assert.strictEqual(ads.busy, false);
  });

  await test('tt 插屏：关闭回调完成，不阻塞主流程', async function () {
    var handlers = {};
    var fakeTT = {
      createRewardedVideoAd: function () { return ttAdFactory({}); },
      createInterstitialAd: function () {
        return {
          load: function () { return Promise.resolve(); },
          show: function () { return Promise.resolve(); },
          onClose: function (cb) { handlers.close = cb; },
          onError: function (cb) { handlers.error = cb; }
        };
      }
    };
    var ads = new Ads({ isTT: true }, { config: TT_ADS, tt: fakeTT });
    var done = new Promise(function (resolve) {
      ads.showInterstitial({ onDone: function (ok) { resolve(ok); } });
    });
    await wait(10);
    handlers.close();
    assert.strictEqual(await done, true);
  });

  await test('tt Banner：按首页底栏矩形创建并显示', async function () {
    var created = null;
    var shown = 0;
    var fakeTT = {
      createRewardedVideoAd: function () { return ttAdFactory({}); },
      createBannerAd: function (opts) {
        created = opts;
        return {
          show: function () { shown += 1; },
          hide: function () {},
          onResize: function () {},
          onError: function () {}
        };
      }
    };
    var ads = new Ads({ isTT: true }, { config: TT_ADS, tt: fakeTT });
    ads.showBanner({ x: 12, y: 700, w: 366, h: 48 });
    assert.ok(created && created.style && created.style.width === 366, 'Banner 宽度未对齐');
    assert.strictEqual(created.adUnitId, TT_ADS.units.banner);
    assert.strictEqual(shown, 1);
    assert.strictEqual(ads.state().banner.w, 366);
    ads.hideBanner();
    assert.strictEqual(ads.state().banner, null);
  });

  console.log('\n广告单测：' + passed + ' 通过 / ' + failed + ' 失败');
  if (failed) process.exit(1);
}

main();

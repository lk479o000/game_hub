/**
 * 开发/验证用调试桥。
 * 发布前把 config/gameConfig.js 的 DEBUG_BRIDGE_ENABLED 改为 false。
 */
'use strict';

var cfg = require('../config/gameConfig');

function attach(app) {
  if (!cfg.DEBUG_BRIDGE_ENABLED) return null;
  var g = typeof globalThis !== 'undefined' ? globalThis : {};
  if (g.__XIAODIE_DEBUG__) return g.__XIAODIE_DEBUG__;

  var api = {
    version: '0.3.0',
    getState: function () {
      return app.actions.debugStateSummary();
    },
    start: function (count, seed) {
      app.actions.debugStartMatch(count == null ? 3 : count, seed == null ? 20261206 : seed);
      app.render();
      return app.actions.debugStateSummary();
    },
    autoPlayAll: function () {
      app.actions.debugAutoPlayAll();
      app.render();
      return app.actions.debugStateSummary();
    },
    playBest: function () {
      app.actions.debugPlayBestHuman();
      app.render();
      return app.actions.debugStateSummary();
    },
    showFreePlacement: function () {
      app.actions.debugShowFreePlacement();
      app.render();
      return app.actions.debugStateSummary();
    },
    freePlace: function () {
      app.actions.freePlace();
      app.render();
      return app.actions.debugStateSummary();
    },
    revive: function () {
      return app.actions.reviveWithAd();
    },
    restartGuide: function () {
      app.actions.restartGuide();
      app.render();
      return app.actions.debugStateSummary();
    },
    skipGuide: function () {
      app.actions.skipGuide();
      app.render();
      return app.actions.debugStateSummary();
    },
    showRewarded: function (scene) {
      return app.adService.showRewarded(scene || 'hint');
    },
    showInterstitial: function () {
      return app.adService.showInterstitial();
    },
    goHome: function () {
      app.actions.goHome();
      app.render();
      return app.actions.debugStateSummary();
    },
    tapById: function (id) {
      return app.tapById(id);
    },
    hotspotIds: function () {
      return app.hotspotIds();
    },
    render: function () {
      app.render();
      return app.actions.debugStateSummary();
    },
  };

  g.__XIAODIE_DEBUG__ = api;
  if (typeof tt !== 'undefined' && tt) {
    tt.__XIAODIE_DEBUG__ = api;
  }
  console.log('[debug] bridge attached, version=', api.version);
  return api;
}

module.exports = { attach: attach };

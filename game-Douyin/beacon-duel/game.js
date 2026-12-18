/*
 * 抖音小游戏入口（同时也是 Node 冒烟测试入口）
 * 浏览器预览走 index.html。
 */
'use strict';

var Platform = require('./src/platform.js');
var App = require('./src/app.js');

var platform = Platform.create();
var app = App.create(platform);

var api = {
  app: app,
  game: app.game,
  platform: platform,
  press: function (x, y, count) { app.onDown(x, y, count || 1); },
  move: function (x, y) { app.onMove(x, y); },
  release: function (x, y) { app.onUp(x, y); },
  setScreen: function (s) { app.setScreen(s); },
  step: function (dt) { app.step(dt); },
  render: function () { app.render(); }
};
if (typeof globalThis !== 'undefined') globalThis.__BD_DEBUG__ = api;
if (typeof module === 'object' && module.exports) module.exports = api;

if (platform.isTT) {
  try {
    tt.onHide(function () { if (app.screen === 'battle') app.setScreen('pause'); });
    tt.onShow(function () {});
  } catch (e) { /* ignore */ }
}

/*
 * 抖音小游戏入口（同时也是 Node 冒烟测试的入口）
 * 浏览器预览走 index.html，不经过这里。
 */
'use strict';

var Platform = require('./src/platform.js');
var App = require('./src/app.js');

var platform = Platform.create();
var app = App.create(platform);

// 测试与自动化用的调试句柄（不参与游戏逻辑）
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
if (typeof globalThis !== 'undefined') globalThis.__BMD_DEBUG__ = api;
if (typeof module === 'object' && module.exports) module.exports = api;

// 切后台自动暂停，回来手动继续
if (platform.isTT) {
  try {
    tt.onHide(function () { if (app.screen === 'battle') app.setScreen('pause'); });
    tt.onShow(function () { /* 交给玩家点继续 */ });
  } catch (e) { /* 老版本基础库可能没有 */ }
}

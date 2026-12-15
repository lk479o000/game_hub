/*
 * 抖音小游戏入口（compileType=game，根目录 game.js + game.json）。
 *
 * 说明：
 * - 本工程是原生 Canvas 小游戏，不需要 Taro / 小程序构建产物；
 * - 无 tt 环境（Node 冒烟测试、浏览器预览）下由 src/platform.js 兜底；
 * - 调试桥 tt.__XIAODIE_DEBUG__ 见 src/debug/bridge.js。
 */
'use strict';

var Platform = require('./src/platform.js');
var App = require('./src/app.js');

var platform = Platform.createPlatform();
var app = App.createApp(platform);
app.start();

if (platform.isTT) {
  platform.onLifecycle({
    hide: function () {
      // 小游戏切后台不做自动托管，回到前台重新绘制即可
      app.markDirty();
    },
    show: function () {
      app.render();
    },
  });
}

if (typeof module === 'object' && module.exports) {
  module.exports = { app: app, platform: platform };
}

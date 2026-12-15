/**
 * 抖音小游戏入口。
 * 用抖音开发者工具以「小游戏」项目导入本目录（含 game.json 的目录）。
 * 无构建步骤，源码为 CommonJS，可直接被 Node 冒烟测试 require。
 */
'use strict';

var Platform = require('./src/platform.js');
var App = require('./src/app.js');

var platform = Platform.create();
var app = new App(platform);
app.start();

if (typeof GameGlobal !== 'undefined') GameGlobal.__INK_SIEGE__ = app;
if (typeof globalThis !== 'undefined') globalThis.__IS_DEBUG__ = app.debug();

module.exports = {
  app: app,
  platform: platform,
  debug: app.debug()
};

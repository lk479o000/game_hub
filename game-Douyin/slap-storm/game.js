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

if (typeof GameGlobal !== 'undefined') GameGlobal.__SLAP_APP__ = app;
if (typeof globalThis !== 'undefined') globalThis.__SLAP_DEBUG__ = app.debug();

module.exports = {
  app: app,
  game: app.game,
  platform: platform,
  debug: app.debug()
};

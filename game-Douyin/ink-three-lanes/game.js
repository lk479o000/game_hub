/**
 * 抖音小游戏入口（无构建步骤，CommonJS）。
 * 用抖音开发者工具以「小游戏」项目导入本目录（含 game.json 的目录）。
 */
'use strict';

var Platform = require('./src/platform.js');
var App = require('./src/app.js');

var platform = Platform.create();
var app = new App(platform);
app.start();

if (typeof GameGlobal !== 'undefined') GameGlobal.__INK_LANES__ = app;

module.exports = { app: app, platform: platform };

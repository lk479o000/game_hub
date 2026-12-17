/**
 * 抖音小游戏入口（无构建步骤，CommonJS）。
 * 用抖音开发者工具以「小游戏」项目导入本目录（含 game.json 的目录）。
 *
 * 抖音端没有 DOM：这里先用 tt.createCanvas() 建主画布，再把 canvas 实例
 * 显式传给平台层与 App；浏览器端才由平台层去查 #game-canvas。
 */
'use strict';

var Platform = require('./src/platform.js');
var App = require('./src/app.js');

function ttApi() {
  if (typeof globalThis !== 'undefined' && globalThis.tt) return globalThis.tt;
  if (typeof tt !== 'undefined') return tt;
  return null;
}

var hostTT = ttApi();
var canvas = (hostTT && typeof hostTT.createCanvas === 'function') ? hostTT.createCanvas() : null;
var platform = Platform.create({ canvas: canvas });
var app = new App(platform, { canvas: platform.canvas, ctx: platform.ctx });
app.start();

if (typeof GameGlobal !== 'undefined') GameGlobal.__INK_LANES__ = app;

module.exports = { app: app, platform: platform, canvas: platform.canvas };

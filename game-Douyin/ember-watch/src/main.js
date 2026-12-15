/**
 * 抖音小游戏启动入口（由根目录 game.js require）。
 */
var TTAdapter = require('./platform/tt-adapter');
var App = require('./app');

var adapter = new TTAdapter();
var app = new App(adapter);
app.start();

if (typeof tt !== 'undefined' && tt.onHide) {
  tt.onHide(function () {
    app.pauseBySystem();
  });
}

module.exports = app;

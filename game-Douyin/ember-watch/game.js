/**
 * 抖音小游戏入口。
 *
 * 打开方式：使用抖音开发者工具「小游戏」项目导入本目录（包含 game.json 的目录）。
 * 运行时代码使用 CommonJS，不依赖构建步骤；核心规则在 src/core 中可直接用 Node 测试。
 */
var app = require('./src/main.js');

// 方便开发者工具里调试：GameGlobal.__EMBER_APP__ 可在 Console 中查看
if (typeof GameGlobal !== 'undefined') GameGlobal.__EMBER_APP__ = app;

module.exports = app;

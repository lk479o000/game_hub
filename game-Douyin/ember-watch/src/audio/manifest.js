/**
 * 音效清单：生成器 (tools/gen-audio.js) 与运行时音效库共用。
 * 修改后需要重新运行 `node tools/gen-audio.js`。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.EmberWatch = root.EmberWatch || {};
    root.EmberWatch.AudioManifest = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var FILES = [
    'click',        // UI 点击
    'step',         // 守夜人脚步
    'merge',        // 合成
    'buy',          // 召唤符印
    'spear',        // 守夜矛：突刺 + 直线弹道
    'bow',          // 月牙弓：连射
    'flame',        // 不灭火种：火环
    'herb',         // 月光草：治疗脉冲
    'hit',          // 怪物受击
    'kill',         // 怪物死亡
    'campfire',     // 篝火被撞
    'wave',         // 波次开始
    'clear',        // 波次守住
    'charge',       // 守夜人踩格充能
    'haste',        // 疾行铃：加速
    'frost',        // 霜纹符：冻结
    'horn',         // 号角
    'win',          // 胜利
    'lose',         // 失败
    'error',        // 无效操作
    'hero_monster', // 主角靠近怪物
    'hero_sigil',   // 主角经过符印
    'hero_campfire' // 主角靠近篝火
  ];

  return {
    sampleRate: 22050,
    files: FILES,
    volume: 0.55
  };
}));

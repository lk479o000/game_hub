/**
 * 应用内模拟激励视频。
 *
 * 小游戏没有 Taro 的页面栈，这里用「当前请求 + 回调」的方式暴露给渲染层：
 * 渲染层发现 current 不为空就画 Mock 弹层，玩家点按钮后回调 resolve。
 */
'use strict';

var current = null;

function requestMockAd(scene) {
  return new Promise(function (resolve) {
    var settled = false;
    current = {
      scene: scene,
      complete: function (result) {
        if (settled) return;
        settled = true;
        current = null;
        resolve(result);
      },
    };
  });
}

function completeMockAd(completed) {
  if (current) current.complete(completed ? 'completed' : 'skipped');
}

function getMockAd() {
  return current;
}

module.exports = {
  requestMockAd: requestMockAd,
  completeMockAd: completeMockAd,
  getMockAd: getMockAd,
};

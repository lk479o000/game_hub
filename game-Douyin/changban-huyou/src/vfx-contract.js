/**
 * 特效契约加载器：把 spec/vfx-contract.js 统一挂到 CBH.VfxContract。
 * 浏览器用 <script> 注入的全局镜像，Node/抖音小游戏走 require。
 */
(function (root, factory) {
  'use strict';
  var mod = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  root.CBH = root.CBH || {};
  root.CBH.VfxContract = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  var hasNode = typeof module === 'object' && module.exports && typeof require === 'function';
  var contract = hasNode ? require('../spec/vfx-contract.js') : root.CBH_VFX_CONTRACT;

  if (!contract) {
    throw new Error('缺少特效契约：请确认 spec/vfx-contract.js 已加载（node scripts/build-contract.mjs）');
  }

  return contract;
});

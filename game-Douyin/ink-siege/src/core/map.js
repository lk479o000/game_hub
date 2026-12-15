/**
 * 地图：把配置里的归一化据点坐标换算成战场世界坐标（600 × 980）。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./config.js'));
  else {
    root.InkSiege = root.InkSiege || {};
    root.InkSiege.Map = factory(root.InkSiege.Config);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Config) {
  'use strict';

  var WORLD = Config.WORLD;

  function create(mapKey) {
    var map = Config.MAPS[mapKey] || Config.MAPS.standard;
    return map.nodes.map(function (n) {
      return {
        id: n.id,
        name: n.name,
        x: n.x * WORLD.w,
        y: n.y * WORLD.h,
        nx: n.x,
        ny: n.y,
        type: n.type,
        buff: n.buff
      };
    });
  }

  function corePoint(sideId) {
    return sideId === 'blue'
      ? { x: WORLD.w * 0.5, y: WORLD.h - 64 }
      : { x: WORLD.w * 0.5, y: 64 };
  }

  return { create: create, corePoint: corePoint, nameOf: function (key) { return (Config.MAPS[key] || Config.MAPS.standard).name; } };
}));

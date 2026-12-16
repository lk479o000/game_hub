/**
 * 地图：把配置里的归一化城池坐标换算成战场世界坐标（600 × 980）。
 * 本轮规则：地图没有上下主城，地图中间的具名城池就是唯一的城池。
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

  /** mapDef 可以是 mapId，也可以是 Config.MAPS 里的对象。 */
  function create(mapDef) {
    var map = typeof mapDef === 'string' ? Config.MAPS[mapDef] : mapDef;
    if (!map) map = Config.MAPS[Config.MAP_IDS[0]];
    var cities = map.cities.map(function (c) {
      return {
        id: c.id,
        name: c.name,
        x: c.x * WORLD.w,
        y: c.y * WORLD.h,
        nx: c.x,
        ny: c.y,
        type: c.type,
        level: c.level || 0
      };
    });
    return {
      id: map.id,
      name: map.name,
      capacity: map.capacity,
      theme: Math.max(0, Config.MAP_IDS.indexOf(map.id)) % 4,
      cities: cities,
      startPool: map.startPool.slice()
    };
  }

  /** 按人数选图（可随机到容量更大的图）。 */
  function pick(players, rng) {
    var map = Config.pickMap(players, rng);
    return create(map);
  }

  function nameOf(mapId) {
    var map = Config.MAPS[mapId];
    return map ? map.name : '';
  }

  return { create: create, pick: pick, nameOf: nameOf };
}));

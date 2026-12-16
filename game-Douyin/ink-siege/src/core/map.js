/**
 * 地图：把数据层规整好的城池（归一化坐标 nx/ny）换算成战场世界坐标（600 × 980）。
 * 参照图自带初始归属（owner）与等级上限（maxLevel），旧手绘图仍按 level + startPool 处理。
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

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  /** mapDef 可以是 mapId，也可以是 Config.MAPS 里的对象。 */
  function create(mapDef) {
    var map = typeof mapDef === 'string' ? Config.MAPS[mapDef] : mapDef;
    if (!map) map = Config.MAPS[Config.MAP_IDS[0]];
    var cities = map.cities.map(function (c) {
      var nx = c.nx !== undefined ? c.nx : c.x;
      var ny = c.ny !== undefined ? c.ny : c.y;
      var tier = c.tier !== undefined ? c.tier : clamp((c.level || 1) - 1, 0, 4);
      var maxLevel = c.maxLevel !== undefined ? c.maxLevel : tier;
      return {
        id: c.id,
        refId: c.refId,
        name: c.name,
        x: nx * WORLD.w,
        y: ny * WORLD.h,
        nx: nx,
        ny: ny,
        type: c.type,
        level: c.level || tier + 1,
        tier: clamp(tier, 0, 4),
        maxLevel: clamp(Math.max(tier, maxLevel), tier, 4),
        owner: c.owner === undefined ? -1 : c.owner,
        towers: (c.towers || []).slice(),
        cap: c.cap
      };
    });
    var gears = (map.gears || []).map(function (g) {
      var nx = g.nx !== undefined ? g.nx : g.x / 950;
      var ny = g.ny !== undefined ? g.ny : g.y / 1825;
      return { id: g.id, refId: g.refId, x: nx * WORLD.w, y: ny * WORLD.h, nx: nx, ny: ny };
    });
    return {
      id: map.id,
      refId: map.refId,
      name: map.name,
      capacity: map.capacity,
      theme: map.refId !== undefined ? clamp((map.theme || 1) - 1, 0, 3) : Math.max(0, Config.MAP_IDS.indexOf(map.id)) % 4,
      themeName: map.themeName || '',
      cities: cities,
      gears: gears,
      owners: !!map.owners,
      startPool: (map.startPool || []).slice(),
      /** 城域包围盒 / 最近间距：渲染层据此整图缩放，战斗层据此推导城池半径。 */
      bbox: map.bbox || null,
      minGap: map.minGap || 0,
      /** 派生障碍（荆棘丛）：参照 firepit 语义，坐标由 tools/build-obstacles.js 生成。 */
      obstacles: (map.obstacles || []).map(function (o) {
        return {
          id: o.id, type: o.type, x: o.x, y: o.y, nx: o.nx, ny: o.ny,
          r: o.r, charges: o.charges, dmg: o.dmg
        };
      }),
      cityCount: cities.length
    };
  }

  /** 按人数选图（数据图按势力数精确匹配，找不到再放宽）。 */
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

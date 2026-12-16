/**
 * 数据层：把参照包还原出的 data/maps.json（115 张图 / 1419 座城 / 373 齿轮）与
 * data/tables.json（8 张表 + 45 条常量）规范成游戏可直接用的结构。
 *
 * 字段语义全部来自参照包反编译代码（见 docs/参照解包-schema.md）：
 * - kind<100  : awt.create(势力, 等级)，城池当前等级 = kind 个位
 * - kind==9   : lku 齿轮机关
 * - kind>=100 : [id,kind,rows,cols,extra] 展开成 rows*cols 座城（id + 100*行 + 列）
 * - mode      : 10*满员图标帧(wjx) + 等级上限(hew)，升级到 hew 封顶
 * - extra     : 预置附属塔 id（1..10 对应 tower 表 10 行）
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../../data/ink-data.js'), require('../../data/ink-obstacles.js'));
  else {
    root.InkSiege = root.InkSiege || {};
    root.InkSiege.Dataset = factory(root.InkSiege.DATA, root.InkSiege.OBSTACLES);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (DATA, OBST) {
  'use strict';

  /** 战场世界坐标（与渲染层一致）。 */
  var WORLD = { w: 600, h: 980 };
  /** 参照盘面：950 x 1825，格宽 25，城池直径 50。 */
  var BOARD = { w: 950, h: 1825, cell: 25, citySize: 50 };
  /**
   * createTime -> 我们单局的出兵间隔拉伸系数。
   * 参照 createTime 是 2/1.6/1.28/1.024/0.8192 秒（5 级城），直接照搬会让 150 秒的单局
   * 只出十几兵、打到时间到还分不出胜负；4.5 又太慢（见 tools/sim-levels.js 体检），
   * 取 2.2 让 1 级城 4.4 秒一兵、5 级城 1.8 秒一兵，全 AI 镜像对局从 73% 到时降到 4 成。
   */
  var PACE = 2.2;
  /** 盘面等比缩到世界坐标后的缩放与留白。 */
  var FIT = Math.min(WORLD.w / BOARD.w, WORLD.h / BOARD.h);
  var PAD_X = (WORLD.w - BOARD.w * FIT) / 2;
  var PAD_Y = (WORLD.h - BOARD.h * FIT) / 2;

  /** 城池类型：参照表没有类型列，这里按 id/等级稳定派生（原创规则，非还原值）。 */
  var TYPE_RING = ['attack', 'defense', 'resource', 'speed', 'archery', 'medic'];
  /** 城池名：参照表只存坐标，名字由坐标稳定派生（原创取名，不复用参照文案）。 */
  var PLACES = [
    '寒川', '白沟', '石门', '柳营', '雁回', '青坪', '碎石', '断桥', '古渡', '望台',
    '松岭', '烧窑', '铁角', '沙苑', '芦荡', '云梯', '墨池', '烽墩', '九曲', '孤柏',
    '平羌', '狼尾', '铜关', '鹤汀', '赤坂', '木栅', '静水', '葛坡', '虎牢', '雀台',
    '松关', '雁门', '牛渚', '鹿鸣', '龙背', '鹰嘴', '马鞍', '鹤鸣', '羊肠', '龟山'
  ];
  var THEMES = ['寒林', '赤壁', '青原', '暮关'];

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function num(v) { return typeof v === 'number' && isFinite(v) ? v : 0; }

  /** 复刻参照 window.int(v,pos,len)：从右往左取第 pos 位起的 len 位数字。 */
  function digit(v, pos, len) {
    var s = String(Math.floor(Math.abs(v)));
    var end = s.length - (pos - 1);
    var start = end - (len || 1);
    if (end <= 0) return 0;
    if (start < 0) start = 0;
    return parseInt(s.slice(start, end) || '0', 10) || 0;
  }

  function hashOf(v) {
    var s = String(v), h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = (h * 16777619) >>> 0;
    }
    return h >>> 0;
  }

  var mapsRaw = (DATA && DATA.maps && DATA.maps.maps) || [];
  var tablesRaw = (DATA && DATA.tables) || {};
  var T = tablesRaw.tables || {};
  var DERIVED = tablesRaw.derived || {};

  var cityLevelRows = (T.cityLevel || []).slice().sort(function (a, b) { return a.id - b.id; });
  var towerRows = (T.tower || []).slice().sort(function (a, b) { return a.id - b.id; });
  var towerById = {};
  for (var ti = 0; ti < towerRows.length; ti++) towerById[towerRows[ti].id] = towerRows[ti];

  /** 出兵间隔：参照 cityLevel.createTime（jly）× PACE，与我们既有手感一致。 */
  function productionOf(tier) {
    var row = cityLevelRows[clamp(tier, 0, cityLevelRows.length - 1)];
    if (!row) return null;
    return row.createTime * PACE;
  }

  /** 驻军上限：参照 cityLevel.mp 是我们当前 garrisonCap 的 2 倍量级，只暴露不直接套用。 */
  function garrisonRefOf(tier) {
    var row = cityLevelRows[clamp(tier, 0, cityLevelRows.length - 1)];
    return row ? row.mp : 0;
  }

  function cardCostOf(family) {
    var hit = DERIVED.cardCost && DERIVED.cardCost[family];
    return hit && typeof hit.ink === 'number' ? hit.ink : null;
  }

  /** 参照塔表：extra 里的 id 直接查这里。 */
  function towerOf(id) {
    return towerById[id] || null;
  }

  /** 城池名：坐标网格 -> 固定池，同图重名时加字形序号。 */
  function cityName(cityId, used) {
    var cellX = digit(cityId, 4, 2);
    var cellY = digit(cityId, 2, 2);
    var idx = (cellX * 7 + cellY * 3 + hashOf(cityId) % 5) % PLACES.length;
    var name = PLACES[idx];
    if (used && used[name]) {
      var suffix = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛'];
      var k = 0;
      while (used[name + suffix[k % suffix.length]] && k < 40) k++;
      name = name + suffix[k % suffix.length];
    }
    if (used) used[name] = true;
    return name;
  }

  function cityTypeOf(cityId, level) {
    if (level >= 5) return 'central';
    return TYPE_RING[hashOf(cityId) % TYPE_RING.length];
  }

  /** 单座城：参照原始字段 + 我们引擎需要的派生字段。 */
  function buildCity(raw, used, ownerMap) {
    var level = clamp(num(raw.level) || 1, 1, 5);
    var mode = num(raw.mode);
    var cap = clamp(digit(mode, 1), 1, 5);       // hew：等级上限
    var tier = level - 1;                         // 我们 0 基层级
    var maxLevel = clamp(Math.max(tier, cap - 1), tier, 4);
    var towers = [];
    var extra = raw.extra || [];
    for (var i = 0; i < extra.length; i++) {
      var id = num(extra[i]);
      if (id >= 1 && id <= 10) towers.push(id);
    }
    var owner = -1;
    if (raw.owner >= 1 && ownerMap) {
      owner = ownerMap[raw.owner] === undefined ? -1 : ownerMap[raw.owner];
    }
    return {
      id: 'c' + raw.id,
      refId: raw.id,
      name: cityName(raw.id, used),
      type: cityTypeOf(raw.id, level),
      level: level,
      maxLevel: maxLevel,
      tier: tier,
      owner: owner,
      refOwner: raw.owner,
      mode: mode,
      cap: cap,
      fullFrame: digit(mode, 2),
      towers: towers,
      cx: raw.x,
      cy: raw.y,
      x: raw.x,
      y: raw.y,
      nx: (raw.x * FIT + PAD_X) / WORLD.w,
      ny: (raw.y * FIT + PAD_Y) / WORLD.h
    };
  }

  /** kind>=100：成片城池块展开（参照 Scene.createMap 的同一条公式）。 */
  function expandBlocks(entries) {
    var out = [];
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      if (!e) continue;
      var id = num(e[0]);
      var kind = num(e[1]);
      if (!id) continue;
      if (kind < 100) { out.push(e.slice()); continue; }
      var rows = num(e[2]);
      var cols = num(e[3]);
      if (!rows || !cols) continue;
      var n = rows * cols;
      for (var k = 0; k < n; k++) {
        var sub = [id + 100 * Math.floor(k / cols) + (k % cols), kind];
        if (e[4] !== undefined) sub.push(null, null, e[4]);
        out.push(sub);
      }
    }
    return out;
  }

  /**
   * 障碍坐标：data/ink-obstacles.js 里是参照盘面坐标（950×1825），
   * 这里换成与城池同一套归一化坐标，渲染与逻辑都按世界单位走。
   */
  function obstaclesOf(refId) {
    var list = (OBST && OBST.maps && OBST.maps['m' + refId]) || [];
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var o = list[i];
      out.push({
        id: o.id, type: o.type || 'thorn',
        x: o.x * FIT + PAD_X,
        y: o.y * FIT + PAD_Y,
        nx: (o.x * FIT + PAD_X) / WORLD.w,
        ny: (o.y * FIT + PAD_Y) / WORLD.h,
        r: o.r * FIT,
        rRef: o.r,
        charges: o.charges || 24,
        dmg: o.dmg || 3.2
      });
    }
    return out;
  }

  /** 把一张原始图规整成引擎地图。 */
  function buildMap(raw) {
    var used = {};
    var factions = (raw.factions || []).slice().sort(function (a, b) { return a - b; });
    /** 参照势力号（1..6）不一定连续，压成 1 号=玩家=0、其余按升序 1..n-1。 */
    var ownerMap = {};
    for (var fi = 0; fi < factions.length; fi++) ownerMap[factions[fi]] = fi;
    var cities = [];
    for (var i = 0; i < raw.cities.length; i++) cities.push(buildCity(raw.cities[i], used, ownerMap));
    var gears = [];
    for (var g = 0; g < (raw.gears || []).length; g++) {
      var gr = raw.gears[g];
      gears.push({
        id: 'g' + gr.id, refId: gr.id,
        x: gr.x, y: gr.y,
        nx: (gr.x * FIT + PAD_X) / WORLD.w,
        ny: (gr.y * FIT + PAD_Y) / WORLD.h
      });
    }
    var owned = {};
    for (var c = 0; c < cities.length; c++) {
      if (cities[c].owner >= 0) owned[cities[c].owner] = (owned[cities[c].owner] || 0) + 1;
    }
    var counts = [];
    for (var f = 0; f < 6; f++) counts.push(owned[f] || 0);

    /**
     * 城域包围盒与最近城间距（世界坐标）。
     * 参照盘面 950×1825、格宽 25、城池视觉直径 50：不同图的城池疏密差别很大，
     * 如果所有图都按整块盘面缩放到同一条比例，密图的城会连成一片。
     * 这里按每张图自身的城域算包围盒与最近间距，渲染层据此整图缩放 + 推导城半径。
     */
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    var wi, wj, wa, wb, wd, minGap = Infinity;
    for (wi = 0; wi < cities.length; wi++) {
      wa = cities[wi];
      wa.wx = wa.nx * WORLD.w;
      wa.wy = wa.ny * WORLD.h;
      if (wa.wx < x0) x0 = wa.wx;
      if (wa.wx > x1) x1 = wa.wx;
      if (wa.wy < y0) y0 = wa.wy;
      if (wa.wy > y1) y1 = wa.wy;
      for (wj = wi + 1; wj < cities.length; wj++) {
        wb = cities[wj];
        wd = Math.sqrt((wa.nx - wb.nx) * (wa.nx - wb.nx) * WORLD.w * WORLD.w +
          (wa.ny - wb.ny) * (wa.ny - wb.ny) * WORLD.h * WORLD.h);
        if (wd < minGap) minGap = wd;
      }
    }
    if (!isFinite(x0)) { x0 = WORLD.w / 2; x1 = WORLD.w / 2; y0 = WORLD.h / 2; y1 = WORLD.h / 2; }
    if (!isFinite(minGap)) minGap = 40;

    return {
      id: 'm' + raw.id,
      refId: raw.id,
      name: '图 ' + raw.id + ' · ' + factions.length + ' 方',
      title: THEMES[clamp((raw.theme || 1) - 1, 0, 3)] + ' · ' + cities.length + ' 城',
      capacity: clamp(factions.length || 2, 2, 6),
      theme: raw.theme || 1,
      zoom: raw.zoom || 1,
      themeName: THEMES[clamp((raw.theme || 1) - 1, 0, 3)],
      factions: factions,
      refFactions: (raw.factions || []).slice().sort(function (a, b) { return a - b; }),
      cities: cities,
      gears: gears,
      owners: true,
      startPool: [],
      cityCount: cities.length,
      gearCount: gears.length,
      playerCities: counts[0],
      aiCities: counts.slice(1, Math.max(1, factions.length)).reduce(function (a, b) { return a + b; }, 0),
      ownerCounts: counts,
      /** 派生障碍（参照 firepit 语义，坐标按路网生成，见 tools/build-obstacles.js）。 */
      obstacles: obstaclesOf(raw.id),
      bbox: { x0: x0, y0: y0, x1: x1, y1: y1 },
      minGap: minGap,
      minGapRef: minGap / FIT
    };
  }

  var MAPS = {};
  var MAP_LIST = [];
  var MAP_IDS = [];
  for (var mi = 0; mi < mapsRaw.length; mi++) {
    var def = buildMap(mapsRaw[mi]);
    MAPS[def.id] = def;
    MAP_LIST.push(def);
    MAP_IDS.push(def.id);
  }
  MAP_LIST.sort(function (a, b) { return a.refId - b.refId; });

  /** 选图：按势力数筛选（容量恰好等于人数优先），可再叠加主题。 */
  function filterMaps(opts) {
    opts = opts || {};
    var list = MAP_LIST;
    if (opts.factions) {
      list = list.filter(function (m) { return m.capacity === opts.factions; });
    }
    if (opts.theme) {
      list = list.filter(function (m) { return m.theme === opts.theme; });
    }
    if (opts.query) {
      var q = String(opts.query);
      list = list.filter(function (m) { return String(m.refId).indexOf(q) === 0 || m.name.indexOf(q) >= 0; });
    }
    return list;
  }

  function pickFor(players, rng) {
    var exact = filterMaps({ factions: players });
    var pool = exact.length ? exact : MAP_LIST.filter(function (m) { return m.capacity >= players; });
    if (!pool.length) pool = MAP_LIST.slice();
    var r = rng ? rng.next() : Math.random();
    return pool[Math.floor(r * pool.length) % pool.length];
  }

  function autoCityNames() { return PLACES.slice(); }

  return {
    WORLD: WORLD,
    BOARD: BOARD,
    PACE: PACE,
    FIT: FIT,
    maps: MAPS,
    mapList: MAP_LIST,
    mapIds: MAP_IDS,
    buildMap: buildMap,
    expandBlocks: expandBlocks,
    digit: digit,
    filterMaps: filterMaps,
    pickFor: pickFor,
    productionOf: productionOf,
    garrisonRefOf: garrisonRefOf,
    cardCostOf: cardCostOf,
    towerOf: towerOf,
    cityName: cityName,
    autoCityNames: autoCityNames,
    cityLevelRows: cityLevelRows,
    towerRows: towerRows,
    dayRound: T.dayRound || [],
    cards: T.card || [],
    soldiers: T.soldier || [],
    constants: tablesRaw.constants || {},
    derived: DERIVED,
    themes: THEMES,
    obstacleMeta: { derived: true, radiusRefWorld: (OBST && OBST.radiusRefWorld) || 40, damageRef: (OBST && OBST.damageRef) || 5 }
  };
}));

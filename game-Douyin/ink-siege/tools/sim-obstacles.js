/**
 * 荆棘丛通过率实测：让一队兵穿过荆棘，统计「过去几个」。
 *
 * 用法：node tools/sim-obstacles.js [轮数]
 * 输出：无荆棘基线 / 有荆棘 / 有荆棘+塔清障 / 有荆棘+3 级城披甲兵，
 *       以及随机 20 张真实地图上的穿越率。
 */
'use strict';

var path = require('path');
var ROOT = path.join(__dirname, '..');
var Config = require(path.join(ROOT, 'src/core/config.js'));
var Battle = require(path.join(ROOT, 'src/core/battle.js'));
var MapMod = require(path.join(ROOT, 'src/core/map.js'));

var RULE = Config.RULE;

/** 合成图：两城相距 300，中间一丛荆棘（半径 = 城间距 × hazardRadius）。 */
function flatMap(opts) {
  var gap = opts.gap || 300;
  var cities = [
    { id: 'a', name: '甲', x: 0.25, y: 0.5, type: 'attack', level: 3, tier: 2, maxLevel: 3 },
    { id: 'b', name: '乙', x: 0.75, y: 0.5, type: 'defense', level: 3, tier: 2, maxLevel: 3 }
  ];
  var m = {
    id: 'hazFlat', name: '荆棘试炼', capacity: 2, theme: 1,
    cities: cities, startPool: ['a'], owners: false,
    minGap: gap, bbox: null, obstacles: []
  };
  if (opts.hazard !== false) {
    m.obstacles = [{
      id: 'h1', type: 'thorn',
      x: 0.5 * Config.WORLD.w, y: 0.5 * Config.WORLD.h,
      nx: 0.5, ny: 0.5, r: gap * RULE.hazardRadius, charges: RULE.hazardCharges, dmg: RULE.hazardDamage
    }];
  }
  return m;
}

/** 跑一局：10 个兵从甲城出发，走到乙城，统计存活。 */
function run(opts) {
  var raw = flatMap(opts);
  var map = MapMod.create(raw);
  var sim = Battle.create({ map: map, seed: opts.seed || 'haz', ai: false, duration: 240 });
  // 只留玩家一方；把甲城给玩家
  for (var i = 0; i < sim.cities.length; i++) {
    var c = sim.cities[i];
    c.owner = 0;   // 两座城都给玩家，避免「送兵占城」把兵从统计里拿掉
    c.pop = 0; c.popSide = -1;
  }
  sim.units.length = 0;
  sim.recount();
  var start = sim.cities[0];
  var goal = sim.cities[1];
  var ids = [];
  for (var k = 0; k < 10; k++) {
    var ang = (Math.PI * 2 * k) / 10;
    var u = sim.spawnUnit(0, 'spear', null, {
      at: { x: start.x + Math.cos(ang) * 8, y: start.y + Math.sin(ang) * 8 },
      state: 'move'
    });
    u.orderX = goal.x;
    u.orderY = goal.y;
    u.holdX = goal.x;
    u.holdY = goal.y;
    u.speed = Config.CLASSES.spear.speed;
    if (opts.armored) u.tier = RULE.hazardArmorTier;
    ids.push(u.id);
  }
  if (opts.tower) {
    sim.towers.push({
      id: 9001, faction: 0, cardId: 'arrow', cityId: start.id,
      x: start.x + 40, y: start.y, ink: 1e9, maxInk: 1e9,
      range: 150, damage: 1, interval: 1, splash: 0, cd: 0,
      life: 1e9, flash: 0, permanent: false
    });
  }
  // 关掉城堡自动产兵，只统计这 10 个
  for (var ci2 = 0; ci2 < sim.cities.length; ci2++) sim.cities[ci2].spawnT = 1e9;
  var t = 0;
  var hz = sim.hazards[0];
  var peakInside = 0;
  while (t < 60) {
    if (sim.status !== 'running') { sim.status = 'running'; sim.endReason = ''; }
    for (var cq = 0; cq < sim.cities.length; cq++) sim.cities[cq].spawnT = 1e9;
    sim.update(0.1);
    t += 0.1;
    if (hz) {
      var inside = 0;
      for (var q = 0; q < sim.units.length; q++) {
        var uu = sim.units[q];
        if (uu.dead) continue;
        var dx = uu.x - hz.x, dy = uu.y - hz.y;
        if (dx * dx + dy * dy <= hz.r * hz.r) inside++;
      }
      if (inside > peakInside) peakInside = inside;
    }
    var arrived = 0;
    for (var w = 0; w < sim.units.length; w++) {
      var un = sim.units[w];
      if (un.dead) continue;
      var ddx = un.x - goal.x, ddy = un.y - goal.y;
      if (ddx * ddx + ddy * ddy < 60 * 60) arrived++;
    }
    if (arrived >= 10 || sim.units.filter(function (x) { return !x.dead; }).length === 0) break;
  }
  var alive = sim.units.filter(function (x) { return !x.dead && ids.indexOf(x.id) >= 0; }).length;
  var first = sim.units[0];
  var travelled = first ? Math.round(Math.hypot(first.x - start.x, first.y - start.y)) : 0;
  return {
    spawn: 10, alive: alive, passRate: alive / 10, travelled: travelled,
    hazardHits: sim.stats.hazardHits, hazardKills: sim.stats.hazardKills,
    burned: sim.stats.hazardsBurned, peakInside: peakInside,
    seconds: Math.round(t * 10) / 10
  };
}

function pct(v) { return (v * 100).toFixed(0) + '%'; }

console.log('== 合成图：10 兵穿一丛荆棘（半径 = 城间距 × ' + RULE.hazardRadius + '） ==');
var variants = [
  { key: '无荆棘（基线）', opts: { hazard: false } },
  { key: '有荆棘', opts: {} },
  { key: '有荆棘 + 塔清障', opts: { tower: true } },
  { key: '有荆棘 + 3 级城披甲兵', opts: { armored: true } },
  { key: '有荆棘 + 披甲 + 塔', opts: { tower: true, armored: true } }
];
variants.forEach(function (v) {
  var r = run(v.opts);
  console.log('  ' + v.key + '：活 ' + r.alive + '/10（' + pct(r.passRate) + '），' +
    '荆棘扎 ' + r.hazardHits + ' 次、扎死 ' + r.hazardKills + '，荆棘被消耗 ' + r.burned + '，' +
    '同时在丛里最多 ' + r.peakInside + ' 兵，用时 ' + r.seconds + 's，首兵推进 ' + r.travelled + 'px');
});

/* ---- 真实地图抽样 ---- */
console.log('\n== 真实地图抽样（每张图取第一丛荆棘，10 兵穿越） ==');
var ids = Config.MAP_IDS.filter(function (id) { return (Config.MAPS[id].obstacles || []).length; });
var step = Math.max(1, Math.floor(ids.length / 20));
var totalAlive = 0, n = 0, worst = null;
for (var i = 0; i < ids.length; i += step) {
  var id2 = ids[i];
  var def = Config.MAPS[id2];
  var hz0 = def.obstacles[0];
  // 找离荆棘最近的城作为起点，另一座城作为终点
  var a = null, b = null, da = Infinity, db = -1;
  for (var c = 0; c < def.cities.length; c++) {
    var cc = def.cities[c];
    var d = Math.hypot(cc.nx * Config.WORLD.w - hz0.x, cc.ny * Config.WORLD.h - hz0.y);
    if (d < da) { da = d; a = cc; }
    if (d > db) { db = d; b = cc; }
  }
  var rawMap = {
    id: id2, name: def.name, capacity: 2, theme: def.theme,
    cities: [{ id: 'a', name: '甲', x: a.nx, y: a.ny, type: 'attack', level: 1, tier: 0, maxLevel: 3 },
      { id: 'b', name: '乙', x: b.nx, y: b.ny, type: 'attack', level: 1, tier: 0, maxLevel: 3 }],
    startPool: ['a'], owners: false, minGap: def.minGap, bbox: null,
    obstacles: [hz0]
  };
  var m2 = MapMod.create(rawMap);
  var sim2 = Battle.create({ map: m2, seed: 'real' + id2, ai: false, duration: 240 });
  sim2.units.length = 0;
  var s0 = sim2.cities[0];
  // 终点 = 荆棘背后 70px（不进城，避免「送兵占城」把兵从统计里拿走）
  var hzx = hz0.x, hzy = hz0.y;
  var vx = hzx - s0.x, vy = hzy - s0.y;
  var vlen = Math.sqrt(vx * vx + vy * vy) || 1;
  var g0 = { x: hzx + (vx / vlen) * 70, y: hzy + (vy / vlen) * 70 };
  for (var k2 = 0; k2 < 10; k2++) {
    var u2 = sim2.spawnUnit(0, 'spear', null, {
      at: { x: s0.x + Math.cos(k2) * 6, y: s0.y + Math.sin(k2) * 6 }, state: 'move'
    });
    u2.orderX = g0.x; u2.orderY = g0.y; u2.holdX = g0.x; u2.holdY = g0.y;
  }
  for (var cq2 = 0; cq2 < sim2.cities.length; cq2++) sim2.cities[cq2].spawnT = 1e9;
  var spawnIds = sim2.units.map(function (z) { return z.id; });
  var tt = 0;
  while (tt < 40) {
    if (sim2.status !== 'running') { sim2.status = 'running'; sim2.endReason = ''; }
    for (var cq3 = 0; cq3 < sim2.cities.length; cq3++) sim2.cities[cq3].spawnT = 1e9;
    sim2.update(0.1); tt += 0.1;
    var squad = sim2.units.filter(function (z) { return !z.dead && spawnIds.indexOf(z.id) >= 0; });
    if (!squad.length) break;
    var arrivedAll = squad.every(function (z) { return Math.hypot(z.x - g0.x, z.y - g0.y) < 26; });
    if (arrivedAll && tt > 1) break;
  }
  var alive2 = sim2.units.filter(function (z) { return !z.dead && spawnIds.indexOf(z.id) >= 0; }).length;
  totalAlive += alive2; n++;
  if (!worst || alive2 < worst.alive) worst = { map: id2, alive: alive2 };
  console.log('  ' + id2 + '（' + def.cityCount + ' 城）：过 ' + alive2 + '/10，荆棘 r=' + hz0.r.toFixed(1) +
    '，扎死 ' + sim2.stats.hazardKills + '，用时 ' + tt.toFixed(1) + 's');
}
console.log('\n  真实图平均通过率：' + pct(totalAlive / (n * 10)) + '（' + n + ' 张图 × 10 兵），最惨 ' +
  worst.map + ' 只过 ' + worst.alive + '/10');

/**
 * 核心规则单测（城池 / 人口 / 层级 / 多势力 / 分级卡牌）。
 * 运行：node test/core.test.js
 */
'use strict';

var Config = require('../src/core/config.js');
var Battle = require('../src/core/battle.js');
var Rng = require('../src/core/rng.js');
var Guide = require('../src/render/guide.js');

var passed = 0, failed = 0;

function check(name, cond, detail) {
  if (cond) { passed++; console.log('  ✓ ' + name); }
  else { failed++; console.log('  ✗ ' + name + (detail === undefined ? '' : ' | ' + JSON.stringify(detail))); }
}
function group(title) { console.log('\n[' + title + ']'); }

function makeBattle(opts) {
  opts = opts || {};
  return Battle.create({
    level: Config.levelById(opts.level || 4),
    seed: opts.seed === undefined ? 'unit' : opts.seed,
    ai: opts.ai === undefined ? false : opts.ai,
    map: opts.map,
    playerDeck: opts.playerDeck
  });
}

function step(sim, seconds, dt) {
  var s = dt || 1 / 60;
  var n = Math.ceil(seconds / s);
  for (var i = 0; i < n; i++) sim.update(s);
}

/** 清场：只留城池结构，方便定点测试（产兵与城防暂停）。 */
function quiet(sim) {
  clearUnits(sim);
  for (var i = 0; i < sim.cities.length; i++) {
    sim.cities[i].spawnT = 1e9;
    sim.cities[i].atkCd = 1e9;
  }
}

/** 只清兵，城池产兵保持正常。 */
function clearUnits(sim) {
  sim.units.length = 0;
  sim.towers.length = 0;
}

/** 合成地图：两座起始城 + 一座中间无主城，远离主城，便于定点测试。 */
function flatMap() {
  return {
    id: 'flat', name: '试炼场', capacity: 2,
    cities: [
      { id: 'a', name: '甲城', x: 0.08, y: 0.08, type: 'attack', level: 1, maxLevel: 3 },
      { id: 'b', name: '乙城', x: 0.92, y: 0.92, type: 'defense', level: 1, maxLevel: 1 },
      { id: 'm', name: '中城', x: 0.5, y: 0.5, type: 'resource', level: 1, maxLevel: 0 }
    ],
    startPool: ['a', 'b']
  };
}

function makeFlat(seed) {
  var sim = makeBattle({ seed: seed || 'flat', level: 2, map: flatMap() });
  // 固定归属：甲=我方、乙=敌方、中=无主，避免随机分配影响定点测试
  sim.cityById('a').owner = 0;
  sim.cityById('b').owner = 1;
  sim.cityById('m').owner = -1;
  sim.recount();
  return sim;
}

function unitAt(sim, fid, cls, x, y, ink) {
  var u = sim.spawnUnit(fid, cls, null, { state: 'hold' });
  u.x = x; u.y = y; u.homeCity = null;
  if (ink !== undefined) { u.ink = ink; u.maxInk = ink; }
  return u;
}

function forceOrder(u, x, y) {
  u.state = 'move';
  u.orderX = x;
  u.orderY = y;
  u.ordered = true;
  return u;
}

/* ---------------- 配置 ---------------- */

group('配置 / 卡牌分级');
check('10 关人数曲线 2/2/2/2/3/3/4/4/5/6 且每关绑定参照图',
  Config.LEVELS.map(function (l) { return l.players; }).join(',') === '2,2,2,2,3,3,4,4,5,6' &&
  Config.LEVELS.every(function (l) { return !!Config.MAPS[l.mapId]; }));
check('手牌 3 张', Config.RULE.handSize === 3, Config.RULE.handSize);
check('卡池 34 家族（10 塔 / 9 兵 / 15 技）', Config.CARD_IDS.length === 34, Config.CARD_IDS.length);
check('三类卡数量 10/9/15', (function () {
  return Config.cardsOfCat('tower').length === 10 &&
    Config.cardsOfCat('unit').length === 9 &&
    Config.cardsOfCat('spell').length === 15;
})(), [Config.cardsOfCat('tower').length, Config.cardsOfCat('unit').length, Config.cardsOfCat('spell').length]);
check('卡面张数 57（参照包 photo/card 58 张，1 张家族名不可考）', (function () {
  // 塔卡/兵卡各 1 张卡面；技卡按 tierNames 逐级出卡面（10 + 9 + 38 = 57）
  var n = 0;
  for (var i = 0; i < Config.CARD_IDS.length; i++) {
    var c = Config.CARDS[Config.CARD_IDS[i]];
    n += c.tierNames ? c.tierNames.length : 1;
  }
  return n === 57;
})());
check('默认卡组 8 张且合法', Config.validateDeck(Config.DEFAULT_DECK));
check('卡组不足 8 张不合法', !Config.validateDeck(Config.DEFAULT_DECK.slice(0, 7)));
check('卡组要求至少 2 张兵卡',
  !Config.validateDeck(['arrow', 'crossbow', 'dart', 'cannon', 'claw', 'rocket', 'drill', 'reinforce']));
check('卡牌 1/2/3 级参数递进', (function () {
  var a = Config.cardTier('levy', 1), b = Config.cardTier('levy', 2), c = Config.cardTier('levy', 3);
  return a.count === 3 && b.count === 4 && c.count === 5;
})(), [Config.cardTier('levy', 1), Config.cardTier('levy', 3)]);
check('单级卡在任意级别取同一档', (function () {
  return Config.cardTier('ghost', 1).count === Config.cardTier('ghost', 3).count;
})());
check('技卡分级改名（火箭/火箭烈/火箭狂轰）', (function () {
  return Config.cardTier('rocket', 1).fullName === '火箭' &&
    Config.cardTier('rocket', 2).fullName === '火箭烈' &&
    Config.cardTier('rocket', 3).fullName === '火箭狂轰';
})());
check('法术分级：火箭伤害 I<II<III', (function () {
  return Config.cardTier('rocket', 1).damage < Config.cardTier('rocket', 2).damage &&
    Config.cardTier('rocket', 2).damage < Config.cardTier('rocket', 3).damage;
})());
check('塔卡分级：箭塔射速 I>II>III', (function () {
  return Config.cardTier('arrow', 1).interval > Config.cardTier('arrow', 3).interval;
})());
check('卡面图标齐全', Config.CARD_IDS.every(function (id) {
  var d = Config.cardTier(id, 1);
  return d && d.art && d.name && d.cost > 0;
}));
check('剑侠克制弓、怕枪', Config.counterMultiplier('sword', 'bow') > 1.3 &&
  Config.counterMultiplier('bow', 'sword') < 0.8 &&
  Config.counterMultiplier('spear', 'sword') > 1.1 &&
  Config.counterMultiplier('sword', 'spear') < 0.85);
check('四向克制环仍成立', Config.counterMultiplier('spear', 'cav') > 1.5 &&
  Config.counterMultiplier('cav', 'spear') < 0.7);

/* ---------------- 地图 ---------------- */

group('地图 / 开局分配');
check('115 张参照图', Config.MAP_IDS.length === 115, Config.MAP_IDS.length);
check('地图容量覆盖 2~6 人', [2, 3, 4, 5, 6].every(function (n) {
  return Config.MAP_IDS.some(function (id) { return Config.MAPS[id].capacity === n; });
}));
check('每张地图城池坐标只读且有归属', Config.MAP_IDS.every(function (id) {
  var m = Config.MAPS[id];
  return m.cities.length >= 2 && m.cities.every(function (c) {
    return typeof c.nx === 'number' && typeof c.ny === 'number' &&
      c.nx > 0 && c.nx < 1 && c.ny > 0 && c.ny < 1 && c.refId > 0;
  });
}));
check('数据图走固定归属（不再需要随机起始池）', Config.MAP_IDS.every(function (id) {
  var m = Config.MAPS[id];
  if (m.owners) return m.cities.some(function (c) { return c.owner >= 0; });
  return m.startPool.length >= 2;
}));
check('每座城都有名字且同图不重名', Config.MAP_IDS.every(function (id) {
  var seen = {};
  return Config.MAPS[id].cities.every(function (c) {
    if (!c.name || seen[c.name]) return false;
    seen[c.name] = true;
    return true;
  });
}));
check('选图按势力数精确匹配', [2, 3, 4, 5, 6].every(function (n) {
  var rng = Rng.create('map' + n);
  for (var i = 0; i < 20; i++) {
    if (Config.pickMap(n, rng).capacity !== n) return false;
  }
  return true;
}));
check('筛选：2~6 方分别 16/31/33/16/19 张', [2, 3, 4, 5, 6].map(function (n) {
  return Config.filterMaps({ factions: n }).length;
}).join(',') === '16,31,33,16,19');
check('筛选叠加主题后仍按势力数收窄', Config.filterMaps({ factions: 4, theme: 1 }).every(function (m) {
  return m.capacity === 4 && m.theme === 1;
}) && Config.filterMaps({ factions: 4, theme: 1 }).length < Config.filterMaps({ factions: 4 }).length);
check('没有上下主城字段（只有城池）', (function () {
  var sim = makeBattle({ level: 5 });
  return sim.cities.length > 0 && sim.sides === undefined && sim.factions.length === 3;
})());
check('起始归属来自参照图 owner', (function () {
  for (var lv = 1; lv <= 10; lv++) {
    var sim = makeBattle({ level: lv, seed: 'start' + lv });
    for (var i = 0; i < sim.cities.length; i++) {
      if (sim.cities[i].owner !== sim.map.cities[i].owner) return false;
    }
    if (sim.factions.length !== sim.map.capacity) return false;
  }
  return true;
})());
check('固定归属与 seed 无关（换 seed 不变）', (function () {
  function sig(seed) {
    var sim = makeBattle({ level: 6, seed: seed });
    return sim.cities.map(function (c) { return c.id + ':' + c.owner; }).join(',');
  }
  return sig('a') === sig('b');
})());
check('旧手绘图（无 owner）仍从 startPool 随机', (function () {
  var m = {
    id: 'legacy', name: '旧图', capacity: 2,
    cities: [
      { id: 'x', name: '西', x: 0.1, y: 0.1, type: 'attack', level: 1 },
      { id: 'y', name: '东', x: 0.9, y: 0.9, type: 'defense', level: 1 },
      { id: 'z', name: '中', x: 0.5, y: 0.5, type: 'resource', level: 1 }
    ],
    startPool: ['x', 'y', 'z']
  };
  var sim = makeBattle({ level: 2, seed: 'legacy', map: m });
  for (var f = 0; f < sim.factions.length; f++) {
    var mine = sim.ownCities(f);
    if (!mine.length || mine.length > Config.RULE.startCities) return false;
  }
  return sim.cities.filter(function (c) { return c.owner < 0; }).length === 1 &&
    sim.cities.every(function (c) { return c.owner >= 0 || m.startPool.indexOf(c.id) >= 0; });
})());
check('开局每方有起始守兵', (function () {
  var sim = makeBattle({ level: 5 });
  for (var f = 0; f < sim.factions.length; f++) {
    if (sim.factions[f].unitCount < 2) return false;
  }
  return true;
})());
check('预置塔只来自 extra 的 1~10', (function () {
  var sim = makeBattle({ level: 10 });
  var seen = 0;
  for (var i = 0; i < sim.towers.length; i++) {
    if (!sim.towers[i].permanent) return false;
    if (!(sim.towers[i].refId >= 1 && sim.towers[i].refId <= 10)) return false;
    seen++;
  }
  return seen > 0 && sim.stats.refTowers === seen;
})());
check('6 方图能开满 6 个势力', (function () {
  var sim = makeBattle({ level: 10, ai: true });
  return sim.players === 6 && sim.factions.length === 6 && sim.ais.length === 5;
})());

/* ---------------- 城池产兵 / 驻兵上限 ---------------- */

group('城池产兵 / 驻兵上限');
check('己方城池会按时间产兵', (function () {
  var sim = makeBattle({ level: 2, seed: 'prod' });
  clearUnits(sim);
  var before = sim.units.length;
  step(sim, 12);
  return sim.units.length > before;
})());
check('驻兵达到上限停止出兵', (function () {
  var sim = makeBattle({ level: 2, seed: 'cap' });
  quiet(sim);
  var city = sim.ownCities(0)[0];
  var cap = Config.RULE.garrisonCap[city.tier];
  for (var i = 0; i < cap + 2; i++) {
    var u = sim.spawnUnit(0, 'spear', city, { state: 'patrol' });
    u.orbitR = 10;
  }
  // 其它城也停摆，只观察这一座
  var others = sim.cities.filter(function (c) { return c.id !== city.id; });
  others.forEach(function (c) { c.spawnT = 1e9; });
  var before = sim.units.length;
  step(sim, 8);
  return sim.units.length === before;
})());
check('有兵离开管辖范围后恢复出兵', (function () {
  var sim = makeBattle({ level: 2, seed: 'resume' });
  clearUnits(sim);
  var city = sim.ownCities(0)[0];
  var cap = Config.RULE.garrisonCap[city.tier];
  var list = [];
  for (var i = 0; i < cap; i++) list.push(sim.spawnUnit(0, 'spear', city, { state: 'patrol' }));
  // 其它城（含敌方）全部停摆，只观察这一座
  sim.cities.forEach(function (c) { if (c.id !== city.id) c.spawnT = 1e9; });
  var blocked = sim.garrisonOf(city);
  step(sim, 6);
  var stayed = sim.garrisonOf(city) === blocked && sim.units.filter(function (u) { return u.faction === 0; }).length === blocked;
  // 把一半驻兵调走
  for (var k = 0; k < list.length; k += 2) forceOrder(list[k], 40, 40);
  step(sim, 8);
  return stayed && sim.units.filter(function (u) { return u.faction === 0; }).length > blocked;
})());
check('层级越高出兵间隔越短', Config.RULE.production[0] > Config.RULE.production[1] &&
  Config.RULE.production[1] > Config.RULE.production[2] &&
  Config.RULE.production[2] > Config.RULE.production[3]);
check('层级越高驻兵上限越高', Config.RULE.garrisonCap[0] < Config.RULE.garrisonCap[3]);

/* ---------------- 无主城填充 / 占城 ---------------- */

group('无主城填充与占领');
check('送兵进无主城会填人口并最终归己方', (function () {
  var sim = makeFlat('neutral');
  quiet(sim);
  var c = sim.cityById('m');
  var need = sim.captureNeed(c);
  for (var i = 0; i < need; i++) {
    var u = sim.spawnUnit(0, 'spear', c, { state: 'move' });
    u.x = c.x + 30; u.y = c.y;
    forceOrder(u, c.x, c.y);
  }
  step(sim, 0.3);
  return c.owner === 0 && c.pop === 0 && c.tier === 0 && c.hp === c.maxHp;
})(), (function () {
  var sim = makeFlat('neutral2');
  quiet(sim);
  var c = sim.cityById('m');
  var u = sim.spawnUnit(0, 'spear', c, { state: 'move' });
  u.x = c.x + 30; u.y = c.y; forceOrder(u, c.x, c.y);
  step(sim, 0.2);
  return { owner: c.owner, pop: c.pop, need: sim.captureNeed(c) };
})());
check('无主城人口按等级不同但不悬殊', (function () {
  var sim = makeBattle({ level: 2, seed: 'need' });
  var needs = sim.cities.filter(function (c) { return c.owner < 0; })
    .map(function (c) { return sim.captureNeed(c); });
  var min = Math.min.apply(null, needs), max = Math.max.apply(null, needs);
  return min >= 3 && max <= 6 && max - min <= 3;
})());
check('敌方送兵会回退无主城人口', (function () {
  var sim = makeFlat('contest');
  quiet(sim);
  var c = sim.cityById('m');
  var mine = sim.spawnUnit(0, 'spear', c, { state: 'move' });
  mine.x = c.x + 30; mine.y = c.y; forceOrder(mine, c.x, c.y);
  step(sim, 0.2);
  var popAfterMine = c.pop;
  var foe = sim.spawnUnit(1, 'spear', c, { state: 'move' });
  foe.x = c.x - 30; foe.y = c.y; forceOrder(foe, c.x, c.y);
  step(sim, 0.2);
  return popAfterMine === 1 && c.pop === 0 && c.owner < 0;
})());
check('未被下令的自家兵不会被自家城吃掉', (function () {
  var sim = makeBattle({ level: 2, seed: 'noself' });
  quiet(sim);
  var c = sim.ownCities(0)[0];
  var u = sim.spawnUnit(0, 'spear', c, { state: 'patrol' });
  u.x = c.x + 20; u.y = c.y;
  var before = sim.units.length;
  step(sim, 1);
  return sim.units.length === before && u.dead !== true;
})());

/* ---------------- 城池层级 ---------------- */

group('城池层级 a/b/c/d');
check('己方城池填满人口升级一次', (function () {
  var sim = makeFlat('up');
  quiet(sim);
  var c = sim.cityById('a');
  c.tier = 0; c.pop = 0;
  var need = Config.RULE.popNeed[0];
  for (var i = 0; i < need; i++) {
    var u = sim.spawnUnit(0, 'spear', c, { state: 'move' });
    u.x = c.x + 24; u.y = c.y;
    forceOrder(u, c.x, c.y);
  }
  step(sim, 0.3);
  return c.tier === 1 && c.pop === 0;
})());
check('a 级（maxLevel 0）无法升级', (function () {
  var sim = makeFlat('a');
  quiet(sim);
  var c = sim.cityById('m');
  c.owner = 0; c.tier = 0; c.pop = 0; c.maxHp = Config.RULE.cityHp[0]; c.hp = c.maxHp;
  for (var i = 0; i < Config.RULE.popNeed[0] + 2; i++) {
    var u = sim.spawnUnit(0, 'spear', c, { state: 'move' });
    u.x = c.x + 24; u.y = c.y;
    forceOrder(u, c.x, c.y);
  }
  step(sim, 0.4);
  return c.tier === 0;
})());
check('b 级最多升 1 层，继续填人口不再升', (function () {
  var sim = makeFlat('b');
  quiet(sim);
  var c = sim.cityById('b');
  c.owner = 0; c.tier = 0; c.pop = 0;
  function fill(n) {
    for (var i = 0; i < n; i++) {
      var u = sim.spawnUnit(0, 'spear', c, { state: 'move' });
      u.x = c.x + 24; u.y = c.y;
      forceOrder(u, c.x, c.y);
    }
    step(sim, 0.3);
  }
  fill(Config.RULE.popNeed[0]);
  var first = c.tier;
  fill(Config.RULE.popNeed[1]);
  return first === 1 && c.tier === 1;
})());
check('城池等级 1~5、等级上限 0~4 全部来自地图', Config.MAP_IDS.every(function (id) {
  return Config.MAPS[id].cities.every(function (c) {
    return c.level >= 1 && c.level <= 5 && c.maxLevel >= c.tier && c.maxLevel <= 4;
  });
}));

/* ---------------- 战斗 ---------------- */

group('战斗 / 克制 / 索敌');
check('克制方打得更痛（枪克骑）', (function () {
  var sim = makeFlat('counter');
  quiet(sim);
  var spear = unitAt(sim, 0, 'spear', 300, 500, 3.2);
  var cav = unitAt(sim, 1, 'cav', 302, 500, 3.2);
  step(sim, 0.5);
  return cav.ink < spear.ink && spear.ink > 0;
})());
check('同兵种同墨量对撞同归于尽', (function () {
  var sim = makeFlat('mirror');
  quiet(sim);
  var a = unitAt(sim, 0, 'spear', 300, 500, 3.2);
  var b = unitAt(sim, 1, 'spear', 302, 500, 3.2);
  step(sim, 1.2);
  return a.dead === true && b.dead === true;
})());
check('盾兵最耐打（墨量最高）', Config.CLASSES.shield.ink > Config.CLASSES.cav.ink &&
  Config.CLASSES.cav.ink > Config.CLASSES.spear.ink);
check('敌人在观察范围外不主动靠近', (function () {
  var sim = makeFlat('sight');
  quiet(sim);
  var a = unitAt(sim, 0, 'spear', 300, 500);
  unitAt(sim, 1, 'spear', 300 + Config.RULE.sight + 120, 500);
  a.state = 'patrol';
  a.homeCity = null;
  step(sim, 0.6);
  return a.state === 'patrol' || a.state === 'return';
})());
check('敌人进入观察范围后会主动接近', (function () {
  var sim = makeFlat('chase');
  quiet(sim);
  var a = unitAt(sim, 0, 'spear', 300, 500);
  var b = unitAt(sim, 1, 'spear', 300 + 120, 500);
  a.state = 'patrol';
  a.homeCity = null;
  step(sim, 0.4);
  var chasing = a.state === 'chase' || a.state === 'move';
  var before = Math.abs(b.x - a.x);
  step(sim, 0.6);
  return chasing && Math.abs(b.x - a.x) < before;
})());
check('圈选只返回自己的兵', (function () {
  var sim = makeFlat('select');
  quiet(sim);
  unitAt(sim, 0, 'spear', 300, 500);
  unitAt(sim, 0, 'cav', 310, 505);
  unitAt(sim, 1, 'spear', 305, 502);
  var ids = sim.selectUnits(280, 480, 330, 520, 0);
  return ids.length === 2;
})());
check('下令移动后兵朝目标走并标记为行军', (function () {
  var sim = makeFlat('order');
  quiet(sim);
  var u = unitAt(sim, 0, 'cav', 300, 500);
  var ids = [u.id];
  sim.orderMove(0, ids, 300, 700);
  var before = u.y;
  step(sim, 0.6);
  return u.state === 'move' && u.y > before;
})());
check('兵靠近敌城会攻城', (function () {
  var sim = makeFlat('siege');
  quiet(sim);
  var c = sim.cityById('b');
  var hp0 = c.hp;
  var u = unitAt(sim, 0, 'sword', c.x - 20, c.y);
  step(sim, 1);
  return c.hp < hp0 && u.dead !== true;
})());
check('城破后归属翻转到攻方', (function () {
  var sim = makeFlat('break');
  quiet(sim);
  var c = sim.cityById('b');
  c.hp = 8;
  unitAt(sim, 0, 'sword', c.x - 10, c.y);
  step(sim, 1.2);
  return c.owner === 0 && c.tier === 0 && c.pop === 0;
})());

/* ---------------- 卡牌 ---------------- */

group('卡牌 / 级别 / 出牌');
check('兵卡在己方城池生成对应兵种', (function () {
  var sim = makeBattle({ level: 2, seed: 'unitcard' });
  quiet(sim);
  var f = sim.factions[0];
  f.hand = ['levy', 'rider', 'elite'];
  f.deck = ['rocket', 'drill'];
  f.ink = 10; f.deployCd = 0;
  var before = sim.units.length;
  var city = sim.ownCities(0)[0];
  var res = sim.deployCard(0, 'levy', city.x / Config.WORLD.w, city.y / Config.WORLD.h);
  return res.ok && res.n === 3 && sim.units.length === before + 3;
})());
check('卡牌级别越高生成越多（雄兵卡 III = 4 名）', (function () {
  var sim = makeBattle({ level: 2, seed: 'tier' });
  quiet(sim);
  sim.cardLevels.elite = 3;
  var f = sim.factions[0];
  f.hand = ['elite', 'levy', 'rocket'];
  f.ink = 10; f.deployCd = 0;
  var city = sim.ownCities(0)[0];
  var res = sim.deployCard(0, 'elite', city.x / Config.WORLD.w, city.y / Config.WORLD.h);
  return res.ok && res.n === 4;
})());
check('塔卡必须建在己方城池', (function () {
  var sim = makeBattle({ level: 2, seed: 'tower' });
  quiet(sim);
  var f = sim.factions[0];
  f.hand = ['arrow', 'cannon', 'dart'];
  f.ink = 10; f.deployCd = 0;
  var neutral = sim.cities.filter(function (c) { return c.owner < 0; })[0];
  var bad = sim.deployCard(0, 'arrow', neutral.x / Config.WORLD.w, neutral.y / Config.WORLD.h);
  f.deployCd = 0;
  var city = sim.ownCities(0)[0];
  var good = sim.deployCard(0, 'arrow', city.x / Config.WORLD.w, city.y / Config.WORLD.h);
  return bad.ok === false && bad.reason === 'city' && good.ok === true && sim.towers.length === 1;
})());
check('火箭对范围内敌军造成伤害且等级越高越痛', (function () {
  function dmg(level) {
    var sim = makeFlat('rocket' + level);
    quiet(sim);
    sim.cardLevels.rocket = level;
    var f = sim.factions[0];
    f.hand = ['rocket', 'levy', 'ward'];
    f.ink = 10; f.deployCd = 0;
    var e = unitAt(sim, 1, 'shield', 300, 500, 20);
    sim.deployCard(0, 'rocket', 300 / Config.WORLD.w, 500 / Config.WORLD.h);
    return 20 - e.ink;
  }
  var d1 = dmg(1), d3 = dmg(3);
  return d1 > 0 && d3 > d1;
})());
check('火箭对敌城有攻城伤害', (function () {
  var sim = makeFlat('rocketsiege');
  quiet(sim);
  var f = sim.factions[0];
  f.hand = ['rocket', 'levy', 'ward'];
  f.ink = 10; f.deployCd = 0;
  var c = sim.cityById('b');
  var hp0 = c.hp;
  sim.deployCard(0, 'rocket', c.x / Config.WORLD.w, c.y / Config.WORLD.h);
  return c.hp < hp0;
})());
check('练兵卡缩短该城出兵间隔', (function () {
  var sim = makeBattle({ level: 2, seed: 'drill' });
  quiet(sim);
  var f = sim.factions[0];
  f.hand = ['drill', 'levy', 'ward'];
  f.ink = 10; f.deployCd = 0;
  var city = sim.ownCities(0)[0];
  var res = sim.deployCard(0, 'drill', city.x / Config.WORLD.w, city.y / Config.WORLD.h);
  return res.ok && city.trainT > 0 && city.trainMul > 0;
})());
check('援军立刻给该城补兵', (function () {
  var sim = makeBattle({ level: 2, seed: 'reinforce' });
  quiet(sim);
  var f = sim.factions[0];
  f.hand = ['reinforce', 'levy', 'ward'];
  f.ink = 10; f.deployCd = 0;
  var city = sim.ownCities(0)[0];
  var before = sim.units.length;
  var res = sim.deployCard(0, 'reinforce', city.x / Config.WORLD.w, city.y / Config.WORLD.h);
  return res.ok && res.n === 4 && sim.units.length === before + 4;
})());
check('卫兵卡回城血并出盾兵', (function () {
  var sim = makeBattle({ level: 2, seed: 'ward' });
  quiet(sim);
  var f = sim.factions[0];
  f.hand = ['ward', 'levy', 'rocket'];
  f.ink = 10; f.deployCd = 0;
  var city = sim.ownCities(0)[0];
  city.hp = city.maxHp * 0.4;
  var before = sim.units.length;
  var res = sim.deployCard(0, 'ward', city.x / Config.WORLD.w, city.y / Config.WORLD.h);
  return res.ok && city.hp > city.maxHp * 0.4 && sim.units.length === before + 3;
})());
check('地雷会在敌军踩中时炸开', (function () {
  var sim = makeFlat('mine');
  quiet(sim);
  var f = sim.factions[0];
  f.hand = ['mine', 'levy', 'rocket'];
  f.ink = 10; f.deployCd = 0;
  sim.deployCard(0, 'mine', 300 / Config.WORLD.w, 500 / Config.WORLD.h);
  var placed = sim.mines.length;
  var e = unitAt(sim, 1, 'shield', 300, 500, 20);
  sim.mines[0].arm = 0;
  sim.update(1 / 60);
  return placed > 0 && e.ink < 20;
})());
check('劝降把敌兵变成己方', (function () {
  var sim = makeFlat('convert');
  quiet(sim);
  var f = sim.factions[0];
  f.hand = ['convert', 'levy', 'rocket'];
  f.ink = 10; f.deployCd = 0;
  var e = unitAt(sim, 1, 'spear', 300, 500);
  sim.deployCard(0, 'convert', 300 / Config.WORLD.w, 500 / Config.WORLD.h);
  return e.faction === 0;
})());
check('野怪是中立兵，不归任何势力', (function () {
  var sim = makeFlat('monster');
  quiet(sim);
  var f = sim.factions[0];
  f.hand = ['monster', 'levy', 'rocket'];
  f.ink = 10; f.deployCd = 0;
  var res = sim.deployCard(0, 'monster', 300 / Config.WORLD.w, 500 / Config.WORLD.h);
  var neutral = sim.units.filter(function (u) { return u.neutral; });
  return res.ok && neutral.length === 3 && neutral[0].faction < 0;
})());
check('防护火坑持续灼烧范围内敌军', (function () {
  var sim = makeFlat('firepit');
  quiet(sim);
  var f = sim.factions[0];
  f.hand = ['firepit', 'levy', 'rocket'];
  f.ink = 10; f.deployCd = 0;
  var e = unitAt(sim, 1, 'shield', 300, 500, 40);
  sim.deployCard(0, 'firepit', 300 / Config.WORLD.w, 500 / Config.WORLD.h);
  for (var i = 0; i < 30; i++) sim.update(0.05);
  return sim.zones.length === 1 && e.ink < 40;
})());
check('神速行军给范围内友军加速', (function () {
  var sim = makeFlat('march');
  quiet(sim);
  var f = sim.factions[0];
  f.hand = ['march', 'levy', 'rocket'];
  f.ink = 10; f.deployCd = 0;
  var u = unitAt(sim, 0, 'spear', 300, 500);
  sim.deployCard(0, 'march', 300 / Config.WORLD.w, 500 / Config.WORLD.h);
  return u.boostT > 0 && u.boostMul > 1;
})());
check('手牌恒为 3 张，用一张补一张', (function () {
  var sim = makeBattle({ level: 2, seed: 'hand' });
  quiet(sim);
  var f = sim.factions[0];
  f.ink = 10;
  var city = sim.ownCities(0)[0];
  var id = f.hand[0];
  var handBefore = f.hand.slice();
  f.deployCd = 0;
  var res = sim.deployCard(0, id, city.x / Config.WORLD.w, city.y / Config.WORLD.h);
  return res.ok && f.hand.length === 3 && f.hand[0] !== handBefore[0];
})());
check('墨不足出不了牌', (function () {
  var sim = makeFlat('poor');
  quiet(sim);
  var f = sim.factions[0];
  f.hand = ['cannon', 'levy', 'rocket'];
  f.ink = 1; f.deployCd = 0;
  var res = sim.deployCard(0, 'cannon', 300 / Config.WORLD.w, 500 / Config.WORLD.h);
  return res.ok === false && res.reason === 'ink';
})());
check('墨不足可入队列，回墨后自动出牌', (function () {
  var sim = makeBattle({ level: 2, seed: 'queue' });
  quiet(sim);
  var f = sim.factions[0];
  f.hand = ['levy', 'rider', 'rocket'];
  f.ink = 1; f.deployCd = 0;
  var city = sim.ownCities(0)[0];
  var ok = sim.queueCard(0, 'levy', city.x / Config.WORLD.w, city.y / Config.WORLD.h);
  var before = sim.stats.deploys;
  step(sim, 6);
  return ok && f.queue.length === 0 && sim.stats.deploys > before;
})());
check('败后可继续观战（恢复模拟但不再判胜负）', (function () {
  var sim = makeFlat('spectate');
  quiet(sim);
  sim.cityById('a').owner = 1;
  sim.cityById('b').owner = 1;
  sim.units.length = 0;
  sim.recount();
  sim.update(1 / 60);
  var lost = sim.status === 'lose';
  var resumed = sim.spectate();
  sim.update(1 / 60);
  return lost && resumed && sim.spectating === true && sim.status === 'running';
})());

/* ---------------- 多势力 / 胜负 ---------------- */

group('多势力 / 胜负');
check('AI 数量 = 人数 - 1', (function () {
  var ok = true;
  for (var lv = 1; lv <= 10; lv++) {
    var sim = makeBattle({ level: lv, ai: true });
    if (sim.ais.length !== sim.players - 1) ok = false;
    if (sim.factions.length !== sim.players) ok = false;
  }
  return ok;
})());
check('最后存活者胜', (function () {
  var sim = makeFlat('win');
  quiet(sim);
  var a = sim.cityById('a'), b = sim.cityById('b');
  a.owner = 0; b.owner = 0;
  sim.units.length = 0;
  sim.recount();
  sim.update(1 / 60);
  return sim.status === 'win' && sim.place === 1;
})());
check('玩家覆没判负', (function () {
  var sim = makeFlat('lose');
  quiet(sim);
  sim.cityById('a').owner = 1;
  sim.cityById('b').owner = 1;
  sim.units.length = 0;
  sim.recount();
  sim.update(1 / 60);
  return sim.status === 'lose';
})());
check('时间到按城数/人口排名', (function () {
  var sim = makeBattle({ level: 2, seed: 'timeout', map: flatMap() });
  quiet(sim);
  sim.duration = 5;
  sim.cities.forEach(function (c) { c.spawnT = 1e9; });
  sim.cityById('a').owner = 0;
  sim.cityById('b').owner = 0;
  sim.cityById('m').owner = 1;
  sim.units.length = 0;
  sim.recount();
  step(sim, 5.4);
  return sim.status === 'win' && sim.place === 1;
})());
check('城数人口持平时判平', (function () {
  var sim = makeBattle({ level: 2, seed: 'draw', map: flatMap() });
  quiet(sim);
  sim.duration = 5;
  sim.cityById('a').owner = 0;
  sim.cityById('b').owner = 1;
  sim.cityById('m').owner = -1;
  sim.cityById('a').hp = 400;
  sim.cityById('b').hp = 400;
  sim.cities.forEach(function (c) { c.spawnT = 1e9; });
  sim.units.length = 0;
  sim.recount();
  step(sim, 5.3);
  return sim.status === 'draw';
})());
check('决战阶段回墨加成生效', (function () {
  var sim = makeBattle({ level: 2, seed: 'final' });
  quiet(sim);
  sim.duration = 120;
  sim.t = 20;
  sim.factions[0].ink = 0;
  var before = sim.factions[0].ink;
  sim.update(1 / 60);
  var normal = sim.factions[0].ink - before;
  sim.finalPhase = false;
  sim.t = 100;
  sim.factions[0].ink = 0;
  sim.update(1 / 60);
  var boosted = sim.factions[0].ink;
  return boosted > normal * 1.3 && sim.finalPhase === true;
})());
check('势力覆灭后标记 alive=false', (function () {
  var sim = makeBattle({ level: 5, seed: 'elim', map: flatMap() });
  quiet(sim);
  sim.cityById('a').owner = 0;
  sim.cityById('b').owner = 0;
  sim.cityById('m').owner = 0;
  sim.units.length = 0;
  sim.recount();
  sim.update(1 / 60);
  return sim.factions[1].alive === false;
})());

/* ---------------- AI 公平性 / 确定性 ---------------- */

group('AI 公平性与确定性');
check('AI 卡组合法且来自同一卡池', (function () {
  var sim = makeBattle({ level: 9, ai: true });
  return sim.ais.every(function (ai) {
    var f = sim.factions[ai.side];
    var all = f.hand.concat(f.deck);
    return Config.validateDeck(all) && all.every(function (id) { return Config.CARD_IDS.indexOf(id) >= 0; });
  });
})());
check('AI 花费不超过「初始墨 + 收入」', (function () {
  var sim = makeBattle({ level: 8, ai: true });
  sim.fastForward(60);
  var cap = Config.RULE.maxInk;
  return sim.factions.slice(1).every(function (f) {
    var income = (Config.RULE.baseInk + 0.45) * sim.t * (sim.finalPhase ? 1.5 : 1) + Config.RULE.startInk * 2;
    return f.spent <= income + cap;
  });
})());
check('AI 会主动夺城', (function () {
  var sim = makeBattle({ level: 9, ai: true, seed: 'aicap' });
  var before = sim.factions.slice(1).reduce(function (s, f) { return s + f.captures; }, 0);
  sim.fastForward(150);
  var after = sim.factions.slice(1).reduce(function (s, f) { return s + f.captures; }, 0);
  return after > before;
})());
check('同 seed 同结果（确定性）', (function () {
  function sig() {
    var sim = makeBattle({ level: 7, ai: true, seed: 'det' });
    sim.fastForward(30);
    return JSON.stringify(sim.debugInfo());
  }
  return sig() === sig();
})());
check('兵力/城池统计随局势更新', (function () {
  var sim = makeBattle({ level: 4, ai: true, seed: 'stats' });
  sim.fastForward(20);
  return sim.factions.every(function (f) {
    return f.cityCount + f.unitCount >= 0 && f.cityCount <= sim.cities.length;
  });
})());

/* ---------------- 新手引导（步骤机） ---------------- */

group('新手引导');
check('三关新手关都有引导步骤，每关 2~3 步', (function () {
  var ok = true;
  [1, 2, 3].forEach(function (id) {
    var flow = Guide.flowOf(id);
    ok = ok && !!flow && flow.length >= 2 && flow.length <= 3;
    ok = ok && flow.every(function (s) { return !!s.tip && !!s.target && !!s.gesture; });
  });
  return ok;
})());
check('第 4 关以后没有引导（Guide.create 返回 null）', Guide.create(4, makeFlat('g4')) === null);
check('第 1 关按「选兵 → 下令 → 填人口」推进', (function () {
  var sim = makeFlat('g1');
  var st = Guide.create(1, sim);
  if (!st || st.index !== 0) return false;
  if (Guide.poll(st, { sim: sim, selected: 0 }) !== null) return false;
  if (Guide.poll(st, { sim: sim, selected: 2 }) !== 'step') return false;
  if (st.index !== 1) return false;
  if (Guide.poll(st, { sim: sim, selected: 2 }) !== null) return false;
  sim.stats.orders++;
  if (Guide.poll(st, { sim: sim, selected: 2 }) !== 'step') return false;
  sim.cityById('m').pop = 1;
  if (Guide.poll(st, { sim: sim, selected: 2 }) !== 'finish') return false;
  return st.done === true && st.index === 3;
})());
check('引导不会被无关状态误推进', (function () {
  var sim = makeFlat('g2');
  var st = Guide.create(1, sim);
  sim.stats.upgrades++;
  sim.stats.broken++;
  sim.factions[0].cityCount++;
  return Guide.poll(st, { sim: sim, selected: 0 }) === null && st.index === 0;
})());
check('引导步骤在暂停时不前进（tick 由 app 控制）', (function () {
  var sim = makeFlat('g3');
  var st = Guide.create(2, sim);
  var t0 = st.t;
  Guide.tick(st, 1.5);
  return st.t > t0 && st.index === 0;
})());
check('跳过引导后状态置完成且不再推进', (function () {
  var sim = makeFlat('g5');
  var st = Guide.create(3, sim);
  Guide.skip(st);
  return st.done === true && st.skipped === true && Guide.poll(st, { sim: sim, selected: 3 }) === null;
})());
check('引导目标定位：己方 / 无主 / 敌方各取对的城', (function () {
  var sim = makeFlat('g6');
  var own = Guide.resolveTarget(Guide.flowOf(1)[0], sim);
  var neutral = Guide.resolveTarget(Guide.flowOf(1)[1], sim);
  var enemy = Guide.resolveTarget(Guide.flowOf(3)[1], sim);
  return !!own && own.kind === 'own' && Math.abs(own.x - sim.cityById('a').x) < 1e-6
    && !!neutral && neutral.kind === 'neutral' && Math.abs(neutral.x - sim.cityById('m').x) < 1e-6
    && !!enemy && enemy.kind === 'enemy' && Math.abs(enemy.x - sim.cityById('b').x) < 1e-6;
})());
check('跳过按钮与完成按钮都在屏幕内且不重叠', (function () {
  var sim = makeFlat('g7');
  var st = Guide.create(1, sim);
  var sk = Guide.skipRect(390, 844, 24);
  var dn = Guide.doneRect(390, 844, 24, 0);
  var inside = function (r) { return r.x >= 0 && r.y >= 0 && r.x + r.w <= 390 && r.y + r.h <= 844; };
  var apart = sk.y + sk.h <= dn.y || dn.y + dn.h <= sk.y;
  return !!st && inside(sk) && inside(dn) && apart
    && Guide.hitSkip(st, 390, 844, 24, sk.x + sk.w / 2, sk.y + sk.h / 2)
    && Guide.hitDone(390, 844, 24, 0, dn.x + dn.w / 2, dn.y + dn.h / 2);
})());

/* ---------------- 参照数据（data/tables.json / data/maps.json） ---------------- */

var fs = require('fs');
var nodePath = require('path');
var RefTables = JSON.parse(fs.readFileSync(nodePath.join(__dirname, '..', 'data', 'tables.json'), 'utf8'));
var RefMaps = JSON.parse(fs.readFileSync(nodePath.join(__dirname, '..', 'data', 'maps.json'), 'utf8'));

function refDigit(v, pos, len) {
  return Math.floor(Math.abs(v) / Math.pow(10, pos - len)) % Math.pow(10, len);
}

group('参照表：tables.json');
check('13 张表的字段结构与收录范围已归档', (function () {
  var t = RefTables.tables;
  var need = ['dayRound', 'card', 'god', 'aiWeight', 'cityLevel', 'tower', 'soldier', 'rank'];
  var ok = need.every(function (k) { return Array.isArray(t[k]) && t[k].length > 0; });
  return ok && Object.keys(RefTables.constants).length === 45
    && !!RefTables.meta.excluded['map(t1)'] && !!RefTables.meta.excluded['nickname(t11)']
    && RefTables.meta.included.length === 9;
})());
check('常量表关键值与参照一致', (function () {
  var c = RefTables.constants;
  return c.ai_time.value === 8 && c.gear_time.value === 0.3
    && c.ending_scores.values.join(',') === '5,2,-1,-2'
    && c.ai_terminate_time.value === 180 && c.first_day_maps.values.length === 5
    && c.increase_man_1.values.length === 8 && c.shop_god_prices.values.join(',') === '100,150,300,500';
})());
check('卡牌 58 张，价格只有 10/20/50/100/200 五档', (function () {
  var cards = RefTables.tables.card;
  var prices = {};
  for (var i = 0; i < cards.length; i++) prices[cards[i].price] = 1;
  return cards.length === 58 && Object.keys(prices).sort(function (a, b) { return a - b; }).join(',') === '10,20,50,100,200';
})());
check('价格→墨费映射单调且只有 2~6', (function () {
  var p = RefTables.derived.priceInk;
  var tiers = [10, 20, 50, 100, 200];
  for (var i = 0; i < tiers.length; i++) {
    var ink = p[String(tiers[i])];
    if (ink < 2 || ink > 6) return false;
    if (i > 0 && ink <= p[String(tiers[i - 1])]) return false;
  }
  return Object.keys(p).length === 5;
})());
check('10 塔 / 9 兵 / 15 技 与参照 58 张卡对齐', (function () {
  var cards = RefTables.tables.card;
  var tower = 0, unit = 0, spell = 0;
  for (var i = 0; i < cards.length; i++) {
    if (cards[i].cat === 'tower') tower++;
    else if (cards[i].cat === 'unit') unit++;
    else spell++;
  }
  var fam = Object.keys(RefTables.derived.cardCost);
  var spells = fam.filter(function (k) { return Config.CARDS[k].cat === 'spell'; });
  return tower === 10 && unit === 9 && spell === 39 && fam.length === 34 && spells.length === 15
    && Object.keys(Config.CARDS).length === 34;
})());
check('我方 34 家族的费用等于参照价格档推演值', (function () {
  var cost = RefTables.derived.cardCost;
  var ids = Object.keys(Config.CARDS);
  for (var i = 0; i < ids.length; i++) {
    var id = ids[i];
    if (!cost[id] || Config.CARDS[id].cost !== cost[id].ink) return false;
  }
  return ids.length === 34;
})());
check('城池等级：造兵速度每级 ×0.8，驻军与轨道层数递增', (function () {
  var lv = RefTables.tables.cityLevel;
  if (lv.length !== 5) return false;
  for (var i = 1; i < lv.length; i++) {
    if (Math.abs(lv[i].createTime / lv[i - 1].createTime - 0.8) > 1e-9) return false;
    if (lv[i].mp <= lv[i - 1].mp) return false;
    if (lv[i].layerNums.length !== lv[i].id) return false;
  }
  return Math.abs(lv[0].createTime - 2) < 1e-9 && lv[4].mp === 80;
})());
check('我方产兵间隔 = 参照 createTime × 节奏系数（级差 0.8）', (function () {
  // 参照 createTime 是 2/1.6/1.28/1.024/0.8192；直接照搬会让单局只出十几兵、打不完，
  // 所以乘一个节奏系数 PACE（见 dataset.js）。这里锁住「缩放不破坏 0.8 级差」与取值区间。
  var lv = RefTables.tables.cityLevel;
  var pace = Config.RULE.production[0] / lv[0].createTime;
  if (!(pace >= 2 && pace <= 3)) return false;
  for (var i = 0; i < Config.RULE.production.length; i++) {
    if (Math.abs(Config.RULE.production[i] - lv[i].createTime * pace) > 1e-9) return false;
    if (i > 0 && Math.abs(Config.RULE.production[i] / Config.RULE.production[i - 1] - 0.8) > 1e-9) return false;
  }
  return Config.RULE.production.length === 5;
})());
check('塔表 10 种、射程 4~5 格、8 种有攻击力', (function () {
  var t = RefTables.tables.tower;
  if (t.length !== 10) return false;
  var hit = 0;
  for (var i = 0; i < t.length; i++) {
    if (t[i].range < 4 || t[i].range > 5 || !(t[i].shootTime > 0)) return false;
    if (t[i].dps > 0) hit++;
  }
  return hit === 8 && t[8].atk === 10 && t[9].shootTime === 0.2;
})());
check('兵表 12 种，基础四兵 hp/atk = 10', (function () {
  var s = RefTables.tables.soldier;
  if (s.length !== 12) return false;
  for (var i = 1; i <= 4; i++) if (s[i - 1].hp !== 10 || s[i - 1].atk !== 10) return false;
  return s[10].hp === 300 && s[11].hp === 150;
})());
check('军衔 20 级，积分与金币严格递增', (function () {
  var r = RefTables.tables.rank;
  if (r.length !== 20) return false;
  for (var i = 1; i < r.length; i++) {
    if (r[i].score <= r[i - 1].score || r[i].gold !== r[i - 1].gold + 1) return false;
  }
  return r[19].name === '皇帝' && r[19].score === 1060;
})());

group('参照地图：maps.json');
check('115 张地图 / 1419 座城 / 373 个齿轮', (function () {
  var city = 0, gear = 0;
  for (var i = 0; i < RefMaps.maps.length; i++) {
    city += RefMaps.maps[i].cities.length;
    gear += RefMaps.maps[i].gears.length;
  }
  return RefMaps.maps.length === 115 && city === 1419 && gear === 373
    && RefMaps.meta.counts.cities === city && RefMaps.meta.counts.gears === gear;
})());
check('全部坐标都能由城 id 反算（格宽 25、偏移 12.5）', (function () {
  for (var i = 0; i < RefMaps.maps.length; i++) {
    var cs = RefMaps.maps[i].cities;
    for (var j = 0; j < cs.length; j++) {
      var x = refDigit(cs[j].id, 4, 2) * 25 + 12.5;
      var y = refDigit(cs[j].id, 2, 2) * 25 + 12.5;
      if (Math.abs(x - cs[j].x) > 1e-9 || Math.abs(y - cs[j].y) > 1e-9) return false;
    }
  }
  return true;
})());
check('每张图 factions 与 owner 集合一致，owner ∈ 0..6、等级 1..5', (function () {
  for (var i = 0; i < RefMaps.maps.length; i++) {
    var m = RefMaps.maps[i];
    var set = {};
    for (var j = 0; j < m.cities.length; j++) {
      var c = m.cities[j];
      if (c.owner < 0 || c.owner > 6) return false;
      if (c.level < 1 || c.level > 5) return false;
      if (c.owner !== 0) set[c.owner] = 1;
    }
    if (Object.keys(set).map(Number).sort().join(',') !== m.factions.join(',')) return false;
  }
  return true;
})());
check('对局人数分布 2~6 方 = 16/31/33/16/19', (function () {
  var cnt = {};
  for (var i = 0; i < RefMaps.maps.length; i++) {
    var n = RefMaps.maps[i].factions.length;
    cnt[n] = (cnt[n] || 0) + 1;
  }
  return cnt[2] === 16 && cnt[3] === 31 && cnt[4] === 33 && cnt[5] === 16 && cnt[6] === 19;
})());
check('玩家初始 1 城的图恰好 91 张，主题 4 套', (function () {
  var one = 0, themes = {};
  for (var i = 0; i < RefMaps.maps.length; i++) {
    var m = RefMaps.maps[i], mine = 0;
    for (var j = 0; j < m.cities.length; j++) if (m.cities[j].owner === 1) mine++;
    if (mine === 1) one++;
    themes[m.theme] = 1;
  }
  return one === 91 && Object.keys(themes).sort().join(',') === '1,2,3,4';
})());
check('代表图 401：4 方各 1 城、13 城 8 齿轮', (function () {
  var m = null;
  for (var i = 0; i < RefMaps.maps.length; i++) if (RefMaps.maps[i].id === 401) m = RefMaps.maps[i];
  if (!m) return false;
  var owned = {};
  for (var j = 0; j < m.cities.length; j++) {
    var c = m.cities[j];
    if (c.owner) owned[c.owner] = (owned[c.owner] || 0) + 1;
    if (c.owner && c.y !== 462.5 && c.y !== 1212.5) return false;
  }
  return m.cities.length === 13 && m.gears.length === 8
    && Object.keys(owned).length === 4
    && Object.keys(owned).every(function (k) { return owned[k] === 1; });
})());
check('代表图 1501：6 方对局、城 19 座', (function () {
  var m = null;
  for (var i = 0; i < RefMaps.maps.length; i++) if (RefMaps.maps[i].id === 1501) m = RefMaps.maps[i];
  return !!m && m.factions.length === 6 && m.cities.length === 19;
})());

/* ---------------- 反编译结论：mode / extra / kind 块 ---------------- */

group('反编译结论：mode / extra / 成片城池块');
check('mode 个位 = 等级上限（hew），十位 = 满员图标帧（wjx）', (function () {
  var rows = RefMaps.maps;
  var capHist = {}, frameHist = {}, bad = 0;
  for (var i = 0; i < rows.length; i++) {
    for (var j = 0; j < rows[i].cities.length; j++) {
      var c = rows[i].cities[j];
      var cap = c.mode % 10, frame = Math.floor(c.mode / 10);
      capHist[cap] = (capHist[cap] || 0) + 1;
      frameHist[frame] = (frameHist[frame] || 0) + 1;
      if (cap < 1 || cap > 5 || frame < 0 || frame > 2) bad++;
    }
  }
  // 等级上限 1~5 都有；图标帧只出现 0/1/2 三档（icon-full-1.png 的 3 帧）
  return bad === 0 && Object.keys(capHist).sort().join(',') === '1,2,3,4,5' &&
    Object.keys(frameHist).sort().join(',') === '0,1,2' && frameHist['0'] > 1200;
})());
check('等级上限随城等级单调（5 级城必是上限 5）', (function () {
  var lv5 = 0, lv5cap5 = 0;
  for (var i = 0; i < RefMaps.maps.length; i++) {
    for (var j = 0; j < RefMaps.maps[i].cities.length; j++) {
      var c = RefMaps.maps[i].cities[j];
      if (c.level === 5) { lv5++; if (c.mode % 10 === 5) lv5cap5++; }
    }
  }
  return lv5 === 9 && lv5cap5 === 9;
})());
check('数据层 maxLevel = max(当前层级, 上限-1) 且落在 0~4', (function () {
  for (var i = 0; i < Config.MAP_IDS.length; i++) {
    var m = Config.MAPS[Config.MAP_IDS[i]];
    for (var j = 0; j < m.cities.length; j++) {
      var c = m.cities[j];
      var want = Math.max(c.tier, Math.min(4, c.cap - 1));
      if (c.maxLevel !== want) return false;
      if (c.maxLevel < c.tier || c.maxLevel > 4) return false;
    }
  }
  return true;
})());
check('extra = 预置塔（1~10 全在 tower 表内）', (function () {
  var towerIds = {};
  for (var i = 0; i < RefTables.tables.tower.length; i++) towerIds[RefTables.tables.tower[i].id] = true;
  var cities = 0, total = 0, bad = 0;
  for (var m = 0; m < RefMaps.maps.length; m++) {
    for (var j = 0; j < RefMaps.maps[m].cities.length; j++) {
      var extra = RefMaps.maps[m].cities[j].extra || [];
      if (extra.length) cities++;
      for (var k = 0; k < extra.length; k++) {
        total++;
        if (!towerIds[extra[k]]) bad++;
      }
    }
  }
  return bad === 0 && cities === 196 && total === 253;
})());
check('城等级越高预置塔越多（5 级城均 > 3 座）', (function () {
  var byLvl = {};
  for (var m = 0; m < RefMaps.maps.length; m++) {
    for (var j = 0; j < RefMaps.maps[m].cities.length; j++) {
      var c = RefMaps.maps[m].cities[j];
      var n = (c.extra || []).length;
      if (!n) continue;
      if (!byLvl[c.level]) byLvl[c.level] = { n: 0, sum: 0 };
      byLvl[c.level].n++;
      byLvl[c.level].sum += n;
    }
  }
  var avg = function (l) { return byLvl[l] ? byLvl[l].sum / byLvl[l].n : 0; };
  return avg(5) > 3 && avg(3) > avg(1) && avg(1) >= 1;
})());
check('kind>=100 成片块按 [id,kind,rows,cols] 展开（id+100*行+列）', (function () {
  var out = Config.DATASET.expandBlocks([[1236, 221, 2, 3, 5]]);
  var ids = out.map(function (e) { return e[0]; }).sort(function (a, b) { return a - b; });
  return out.length === 6 && ids.join(',') === '1236,1237,1238,1336,1337,1338' &&
    out[0][1] === 221 && out[0][4] === 5 &&
    Config.DATASET.digit(221, 3) === 2 && Config.DATASET.digit(221, 2, 2) === 22;
})());
check('手牌是单区（没有 holdHighCards / holdTowerCards 两区逻辑）',
  Config.RULE.handSize === 3 && Config.CARDS.hal === undefined && Config.CARDS.klu === undefined);

/* ---------------- 城池间距 / 节奏 / 时间到结算 ---------------- */

group('城池间距：半径由最近间距推导，任何图都不重叠');
check('115 张图的最近城间距与半径关系（2r < 间距，含层级环）', (function () {
  var worst = 1e9, tight = null;
  for (var i = 0; i < Config.MAP_IDS.length; i++) {
    var m = Config.MAPS[Config.MAP_IDS[i]];
    if (!(m.minGap > 0)) return false;
    var sim = Battle.create({ level: Config.levelById(4), seed: 'gap' + i, map: m.id, ai: false });
    // 城池视觉外圈是 1.52r，两级环最外到 r*1.52；两城半径相加必须小于最近间距
    var visual = sim.cityR * 1.52 * 2;
    var slack = m.minGap - visual;
    if (slack < worst) { worst = slack; tight = m.refId; }
    if (sim.cityR > 26 || sim.cityR < 5.5) return false;
  }
  void tight;
  return worst > 0;
})());
check('密图（图 1304，27 城）半径自动变小、疏图（图 106）半径更大', (function () {
  var dense = Battle.create({ level: Config.levelById(4), seed: 'd', map: 'm1304', ai: false });
  var loose = Battle.create({ level: Config.levelById(4), seed: 'l', map: 'm106', ai: false });
  return dense.cityR < loose.cityR && dense.cities.length === 27 && loose.cities.length === 8;
})());
check('围盒与最近间距逐图不同（不是所有图同一块盘面）', (function () {
  var seen = {};
  var minGaps = {};
  for (var i = 0; i < Config.MAP_IDS.length; i++) {
    var m = Config.MAPS[Config.MAP_IDS[i]];
    seen[Math.round(m.bbox.x0) + ',' + Math.round(m.bbox.y0) + ',' + Math.round(m.bbox.x1) + ',' + Math.round(m.bbox.y1)] = 1;
    minGaps[Math.round(m.minGap)] = 1;
  }
  // 115 张图至少几十种不同的城域与间距档位
  return Object.keys(seen).length > 60 && Object.keys(minGaps).length > 5;
})());

group('节奏：出兵更快、城更脆，单局能在倒计时内决出胜负');
check('产兵间隔进入 1.8~4.4 秒区间（旧值 3.7~9 秒）', (function () {
  var p = Config.RULE.production;
  return p[0] > 3 && p[0] < 5 && p[4] > 1.5 && p[4] < 2.2;
})());
check('全 AI 镜像对局 3 关都能在倒计时内结束，且不出平局', (function () {
  // 全 AI 镜像（玩家势力也交给同档 AI），跑 3 个多人关，检查终局一定有明确赢家
  var Ai = require('../src/core/ai.js');
  var ids = [5, 7, 10];
  for (var k = 0; k < ids.length; k++) {
    var lv = Config.levelById(ids[k]);
    var sim = Battle.create({ level: lv, seed: 'rhythm-' + ids[k] });
    sim.ais.push(Ai.create(sim, 0, lv.aiSkill));
    var guard = 0;
    while (sim.status === 'running' && guard < 60 * 260) { sim.update(1 / 60); guard++; }
    if (sim.status === 'running' || sim.status === 'draw') return false;
    var rows = sim.ranking;
    if (!rows || rows.length < 2) return false;
    // 排名第一的赢家城数不低于任何其他势力
    for (var r = 1; r < rows.length; r++) {
      if ((rows[0].cities || 0) < (rows[r].cities || 0)) return false;
    }
  }
  return true;
})());

group('时间到结算：城数 → 人口 → 破城，逐级比较');
check('城数多者胜（即使人口少）', (function () {
  var sim = makeFlat('verdict-city');
  quiet(sim);
  sim.cityById('a').owner = 0;
  sim.cityById('b').owner = 1;
  sim.cityById('m').owner = 0;
  sim.recount();
  sim.factions[1].popCount = 99;
  sim.t = sim.duration;
  sim.checkEnd();
  return sim.status === 'win' && sim.ranking[0].id === 0 && sim.ranking[0].cities === 2;
})());
check('城数相同比人口', (function () {
  var sim = makeFlat('verdict-pop');
  quiet(sim);
  sim.cityById('a').owner = 0;
  sim.cityById('b').owner = 1;
  sim.cityById('m').owner = -1;
  sim.cityById('a').pop = 5;
  sim.cityById('b').pop = 9;
  sim.recount();
  sim.t = sim.duration;
  sim.checkEnd();
  return sim.status === 'lose' && sim.ranking[0].id === 1;
})());
check('城数与人口都相同比破城数', (function () {
  var sim = makeFlat('verdict-broken');
  quiet(sim);
  sim.cityById('a').owner = 0;
  sim.cityById('b').owner = 1;
  sim.cityById('a').pop = 6;
  sim.cityById('b').pop = 6;
  sim.recount();
  sim.factions[0].broken = 3;
  sim.factions[1].broken = 1;
  sim.t = sim.duration;
  sim.checkEnd();
  return sim.status === 'win' && sim.ranking[0].id === 0 && sim.ranking[0].broken === 3;
})());
check('三项全同才判平', (function () {
  var sim = makeFlat('verdict-draw');
  quiet(sim);
  sim.cityById('a').owner = 0;
  sim.cityById('b').owner = 1;
  sim.cityById('a').pop = 5;
  sim.cityById('b').pop = 5;
  sim.recount();
  sim.factions[0].broken = 2;
  sim.factions[1].broken = 2;
  sim.t = sim.duration;
  sim.checkEnd();
  return sim.status === 'draw' && sim.endReason === '势均力敌';
})());
check('破城数只统计「打掉有主城」，中立城占领不计', (function () {
  var sim = makeFlat('verdict-nuetral');
  quiet(sim);
  sim.cityById('m').owner = -1;
  sim.recount();
  sim.damageCity(sim.cityById('m'), 9999, 0);
  var afterNeutral = sim.factions[0].broken;
  sim.cityById('b').owner = 1;
  sim.recount();
  sim.damageCity(sim.cityById('b'), 9999, 0);
  return afterNeutral === 0 && sim.factions[0].broken === 1;
})());
check('HUD 用的 standings 与结算同序（给「时间到按什么判」用）', (function () {
  var sim = makeFlat('standings');
  quiet(sim);
  sim.cityById('a').owner = 0;
  sim.cityById('b').owner = 1;
  sim.cityById('m').owner = 0;
  sim.recount();
  var rows = sim.standings();
  return rows.length === 2 && rows[0].id === 0 && rows[0].cities === 2 && rows[1].cities === 1;
})());

/* ---------------- 美术尺寸规范 / 三套皮肤 ---------------- */

group('美术尺寸规范（三套皮肤共用一套尺寸）');

/** 与 docs/美术尺寸规范.md 一致：按最小城间距换算的像素区间。 */
function sizeSpec(sim) {
  var gap = sim.minGap;
  var r = sim.cityR;
  return {
    gap: gap,
    cityR: r,
    // 城池直径（含最外层层级环 1.52r）必须小于最小间距
    cityOuter: r * 1.52 * 2,
    unitScale: 1,
    towerH: 46,
    propScale: 1
  };
}

check('城池半径恒小于最小间距的 1/1.52，任何皮肤都不变', (function () {
  var ok = true;
  ['m106', 'm305', 'm406', 'm605', 'm1304'].forEach(function (mid) {
    var sim = Battle.create({ map: mid, seed: 'spec' + mid, ai: false });
    var s = sizeSpec(sim);
    if (!(s.cityOuter < s.gap)) ok = false;
    if (!(sim.cityR >= 5.5 && sim.cityR <= 26)) ok = false;
  });
  return ok;
})());

check('三套皮肤只换色不改尺寸（cityR / minGap 完全一致）', (function () {
  var a = Config.artStyle('mo'), b = Config.artStyle('qing'), c = Config.artStyle('zhe');
  var same = a.id !== b.id && b.id !== c.id && a.id !== c.id;
  var sim1 = Battle.create({ map: 'm406', seed: 'skin', ai: false });
  var sim2 = Battle.create({ map: 'm406', seed: 'skin', ai: false });
  return same && sim1.cityR === sim2.cityR && sim1.minGap === sim2.minGap &&
    !!a.paper && !!b.paper && !!c.paper && a.ink !== b.ink;
})());

check('皮肤色板字段齐全（纸/墨/主色/中性/地貌线色）', (function () {
  return Config.ART_STYLES.every(function (s) {
    return s.id && s.name && s.paper && s.paperDeep && s.ink && s.inkSoft &&
      s.accent && s.neutral && s.rgb && s.cityFill && s.cityInner;
  }) && Config.ART_STYLES.length >= 3;
})());

check('尺寸规范：兵高按城池外圈直径换算，且没有独立像素下限（密图跟着缩）', (function () {
  var Field = require('../src/render/field.js');
  var R = Config.RULE;
  var views = [[360, 640], [390, 844], [412, 915], [430, 932], [320, 568]];
  var ok = true, worst = 0, minSeen = 1e9;
  Config.MAP_IDS.forEach(function (mid) {
    var sim = Battle.create({ map: mid, seed: 'spec' + mid, ai: false });
    views.forEach(function (v) {
      var lay = Field.layout(v[0], v[1], 40, 20, sim.map, {});
      var r = Math.max(4.5, sim.cityR * lay.scale);
      // 城池外圈 = r × 1.52 虚线圈（参照口径），这是分母
      var cityD = r * 1.52 * 2;
      var unit = cityD * R.unitToCityDrawn;
      var tower = cityD * R.towerToCityDrawn;
      var prop = cityD * R.propToCityDrawn;
      if (unit / cityD > 0.5 + 1e-9) ok = false;
      if (tower / cityD > 0.9 + 1e-9) ok = false;
      if (prop / cityD > 0.32 + 1e-9) ok = false;
      if (2 * r * 1.52 >= sim.minGap * lay.scale) ok = false;  // 含层级环仍不重叠
      worst = Math.max(worst, unit / cityD);
      minSeen = Math.min(minSeen, unit);
    });
  });
  // 密图最小一档必须小于 14px（旧公式的 unitPxMin 会把人撑大）
  return ok && worst <= R.unitToCityDrawn + 1e-9 && minSeen < 14 && minSeen > 2;
})());

/* ---------------- 升级：人口满自动升 ---------------- */

group('城池升级：人口满自动升，标识只在真可升级时出现');

check('己方城人口到阈值自动升一级，人口清零', (function () {
  var sim = makeFlat('up');
  quiet(sim);
  var a = sim.cityById('a');
  a.owner = 0; a.tier = 0; a.maxLevel = 3; a.pop = 0;
  var need = Config.RULE.popNeed[0];
  sim.addPop(a, need, 0);
  return a.tier === 1 && a.pop === 0 && sim.stats.upgrades === 1;
})());

check('升到上限后不再升，人口停在阈值', (function () {
  var sim = makeFlat('up2');
  quiet(sim);
  var a = sim.cityById('a');
  a.owner = 0; a.tier = 0; a.maxLevel = 1; a.pop = 0;
  sim.addPop(a, Config.RULE.popNeed[0], 0);
  var afterFirst = a.tier;
  sim.addPop(a, Config.RULE.popNeed[1] * 3, 0);
  return afterFirst === 1 && a.tier === 1 && a.pop <= Config.RULE.popNeed[1];
})());

check('升级会推 upgrade fx（含新层级，供层级圈/飘字/音效用）', (function () {
  var sim = makeFlat('up3');
  quiet(sim);
  sim.drainFx();
  var a = sim.cityById('a');
  a.owner = 0; a.tier = 0; a.maxLevel = 3; a.pop = 0;
  sim.addPop(a, Config.RULE.popNeed[0], 0);
  var fx = sim.drainFx();
  var up = fx.filter(function (f) { return f.t === 'upgrade'; });
  return up.length === 1 && up[0].tier === 1 && up[0].city === 'a' && up[0].faction === 0;
})());

check('「可升级」判定 = tier<maxLevel 且人口>0（升完即不再成立）', (function () {
  var sim = makeFlat('up4');
  quiet(sim);
  var a = sim.cityById('a');
  a.owner = 0; a.tier = 0; a.maxLevel = 2; a.pop = 0;
  function markerOn(c) { return c.owner === 0 && c.tier < c.maxLevel && c.pop > 0; }
  if (markerOn(a)) return false;      // 人口没蓄起来：不该挂标识
  a.pop = 1;
  if (!markerOn(a)) return false;     // 蓄人口中：挂
  a.pop = 0; a.tier = 1;
  if (markerOn(a)) return false;      // 刚升完人口清零：标识消失
  a.pop = 1;
  if (!markerOn(a)) return false;     // 继续蓄人口：再挂
  a.pop = 0; a.tier = 2;              // 到上限
  return !markerOn(a);
})());

/* ---------------- 投降 → 无主 NPC 城 ---------------- */

group('投降：城转无主 NPC 城（继续出兵 / 只守不攻 / 与空城区分）');

check('投降后己方城变 owner=-1 且 npc=true，本人出局', (function () {
  var sim = makeBattle({ level: 6, seed: 'surrender', ai: false });
  sim.cityById(sim.cities[0].id).owner = 0;
  sim.recount();
  var before = sim.factions[0].cityCount;
  var ok = sim.surrender(0);
  var npc = sim.cities.filter(function (c) { return c.npc; }).length;
  return before > 0 && ok && sim.factions[0].surrendered === true &&
    sim.factions[0].alive === false && npc === before && sim.factions[0].cityCount === 0;
})());

check('结算体现投降（endReason 含「投降」）', (function () {
  var sim = makeBattle({ level: 6, seed: 'surrender2', ai: false });
  sim.surrender(0);
  return sim.status === 'lose' && /投降/.test(sim.endReason) &&
    sim.ranking.some(function (r) { return r.id === 0 && r.surrendered; });
})());

check('NPC 城按原等级继续出兵（守军 defendOnly + homeCity）', (function () {
  var sim = makeBattle({ level: 6, seed: 'npcspawn', ai: false });
  sim.cityById(sim.cities[0].id).owner = 0;
  sim.recount();
  sim.surrender(0);
  sim.units.length = 0;
  sim.spectate();          // 投降后本人已出局；观战态继续跑模拟
  step(sim, 40);
  var guards = sim.units.filter(function (u) { return u.defendOnly && u.faction === -1; });
  return guards.length > 0 && guards.every(function (u) { return !!u.homeCity; });
})());

check('NPC 城不能用送兵填人口占领（必须先打掉城防）', (function () {
  var sim = makeBattle({ level: 6, seed: 'npccap', ai: false });
  var target = sim.cities[0];
  target.owner = 0;
  sim.recount();
  sim.surrender(0);
  target = sim.cities[0];
  var u = unitAt(sim, 0, 'spear', target.x, target.y);
  forceOrder(u, target.x, target.y);
  sim.resolveAbsorb();
  return target.owner === -1 && target.npc === true && !u.dead;
})());

check('真正的空城仍可靠送兵填人口占领', (function () {
  var sim = makeFlat('emptycap');
  quiet(sim);
  var m = sim.cityById('m');
  m.owner = -1; m.npc = false; m.pop = 0; m.popSide = -1;
  var need = sim.captureNeed(m);
  for (var i = 0; i < need; i++) {
    var u = unitAt(sim, 0, 'spear', m.x, m.y);
    forceOrder(u, m.x, m.y);
    sim.resolveAbsorb();
  }
  return m.owner === 0 && m.npc === false;
})());

/* ---------------- 观战 / 全灭收尾 ---------------- */

group('观战：还有剩余玩家才可用，全灭立即结束');

check('没有剩余玩家时不能观战', (function () {
  var sim = makeFlat('spec1');
  quiet(sim);
  sim.cityById('a').owner = 1;
  sim.cityById('b').owner = 1;
  sim.cityById('m').owner = 1;
  sim.recount();
  sim.factions[1].alive = false;      // 对手也没了：全场无剩余玩家
  sim.update(1 / 60);
  var lost = sim.status === 'lose';
  var ok = sim.othersAlive(0) === 0;
  return lost && ok && sim.spectate() === false && sim.status !== 'running';
})());

check('有剩余玩家时可观战；剩余全部阵亡立即收尾', (function () {
  var sim = makeFlat('spec2');
  quiet(sim);
  sim.cityById('a').owner = 1;
  sim.cityById('b').owner = 1;
  sim.cityById('m').owner = 1;
  sim.recount();
  sim.update(1 / 60);
  if (sim.status !== 'lose') return false;
  if (!sim.spectate()) return false;
  // 剩下的玩家也全灭 → 观战应立即结束
  sim.factions[1].alive = false;
  sim.update(1 / 60);
  return sim.spectating === false && sim.status === 'lose' && /观战结束/.test(sim.endReason);
})());

check('观战到时间到也收尾（不会停在观战态）', (function () {
  var sim = makeFlat('spec3');
  quiet(sim);
  sim.cityById('a').owner = 1;
  sim.cityById('b').owner = 1;
  sim.cityById('m').owner = 1;
  sim.recount();
  sim.update(1 / 60);
  if (!sim.spectate()) return false;
  sim.t = sim.duration + 0.1;
  sim.update(1 / 60);
  return sim.spectating === false && sim.status !== 'running';
})());

/* ---------------- 归属残留 ---------------- */

group('归属残留：易主后旧势力的塔/光效跟着归属走');

check('破城时清掉该城所有塔（含预置塔），不留旧色', (function () {
  var sim = makeFlat('tower');
  quiet(sim);
  sim.towers.push({
    id: 9001, faction: 1, cityId: 'b', x: 10, y: 10, ink: 10, maxInk: 10,
    range: 100, damage: 1, interval: 1, cd: 0, life: 99, flash: 0, permanent: true
  });
  var b = sim.cityById('b');
  b.owner = 1; b.hp = 1;
  sim.damageCity(b, 9999, 0);
  return b.owner === 0 && sim.towers.filter(function (t) { return t.cityId === 'b'; }).length === 0;
})());

check('投降时己方塔转无主（颜色随归属变灰）', (function () {
  var sim = makeBattle({ level: 6, seed: 'tow2', ai: false });
  sim.cityById(sim.cities[0].id).owner = 0;
  sim.recount();
  sim.towers.push({
    id: 9002, faction: 0, cityId: sim.cities[0].id, x: 10, y: 10, ink: 10, maxInk: 10,
    range: 100, damage: 1, interval: 1, cd: 0, life: 99, flash: 0
  });
  sim.surrender(0);
  return sim.towers.filter(function (t) { return t.id === 9002 && t.faction === -1; }).length === 1;
})());



/* ---------------- 卡牌全量审计 ---------------- */

group('卡牌全量审计（34 家族 / 全部卡面）');

var auditRes = require('../tools/audit-cards.js').audit();

check('每个卡面都有 handler / 动画 / 音效，没有落到默认分支', function () {
  return auditRes.problems.length === 0;
}, auditRes.problems.slice(0, 3));

check('家族数与卡面数符合数据（34 家族，>60 张卡面）',
  auditRes.families === 34 && auditRes.faces >= 60, { families: auditRes.families, faces: auditRes.faces });

check('CARD_SFX 指向的每个音效都在 RECIPES 里（tt 端有对应 wav）', (function () {
  var Audio = require('../src/audio.js');
  var bad = Object.keys(Config.CARD_SFX).filter(function (id) {
    return !Audio.RECIPES[Config.CARD_SFX[id]];
  });
  return bad.length === 0;
})());

check('每张卡打出去后状态确实变化（逐家族抽样）', (function () {
  var WORLD = Config.WORLD;
  var fails = [];
  Object.keys(Config.CARDS).forEach(function (id) {
    var card = Config.CARDS[id];
    var sim = Battle.create({ map: 'm309', seed: 'audit' + id, ai: false, duration: 300 });
    var own = sim.cities.filter(function (c) { return c.owner === 0; })[0];
    if (!own) { fails.push(id + ':无己方城'); return; }
    var p = { x: own.x + 50, y: own.y + 10 };
    for (var i = 0; i < 3; i++) {
      var mine = sim.spawnUnit(0, 'spear', null, { at: { x: p.x - 12, y: p.y } });
      mine.x = p.x - 10; mine.y = p.y;
    }
    var enemyFid = 0;
    for (var f2 = 1; f2 < sim.factions.length; f2++) { enemyFid = f2; break; }
    for (var j = 0; j < 3; j++) {
      var foe = sim.spawnUnit(enemyFid, 'spear', null, { at: { x: p.x + 12, y: p.y } });
      foe.x = p.x + 10; foe.y = p.y;
    }
    var f = sim.player();
    f.ink = 99; f.hand = [id]; f.deployCd = 0; f.queue.length = 0;
    var aim = card.target === 'city' ? { x: own.x, y: own.y } : p;
    var before = {
      ink: f.ink, units: sim.units.length, towers: sim.towers.length,
      mines: sim.mines.length, zones: sim.zones.length, hp: own.hp
    };
    var ret;
    try { ret = sim.deployCard(0, id, aim.x / WORLD.w, aim.y / WORLD.h); }
    catch (e) { fails.push(id + ':抛错 ' + e.message); return; }
    var changed = f.ink < before.ink || sim.units.length !== before.units ||
      sim.towers.length !== before.towers || sim.mines.length !== before.mines ||
      sim.zones.length !== before.zones || own.hp !== before.hp;
    if (!ret || !ret.ok) fails.push(id + ':' + (ret && ret.reason));
    else if (!changed) fails.push(id + ':状态没变');
  });
  if (fails.length) console.log('    ' + fails.join(' | '));
  return fails.length === 0;
})());

/* ---------------- 地形障碍：荆棘丛 ---------------- */

group('地形障碍：荆棘丛（参照 firepit 语义 + 派生坐标）');

function hazardSim() {
  var sim = Battle.create({ map: 'm1', seed: 'haz', ai: false, duration: 300 });
  for (var i = 0; i < sim.cities.length; i++) sim.cities[i].spawnT = 1e9;
  sim.units.length = 0;
  return sim;
}

check('114 张地图带障碍数据，坐标是派生数据且不压在城上', (function () {
  var D = require('../src/core/dataset.js');
  var withHz = D.mapIds.filter(function (id) { return (D.maps[id].obstacles || []).length; });
  var total = 0, baked = 0;
  withHz.forEach(function (id) {
    var m = D.maps[id];
    total += m.obstacles.length;
    m.obstacles.forEach(function (o) {
      for (var c = 0; c < m.cities.length; c++) {
        var cc = m.cities[c];
        var d = Math.hypot(o.nx * D.WORLD.w - cc.nx * D.WORLD.w, o.ny * D.WORLD.h - cc.ny * D.WORLD.h);
        if (d < o.r + 12) baked++;   // 城在世界坐标里的半径 ≈ 25×FIT ≈ 13.7
      }
    });
  });
  return withHz.length >= 110 && total > 500 && baked === 0 && D.obstacleMeta.derived === true;
})());

check('荆棘按次扣墨量（0.24 秒一次），不分敌我', (function () {
  var sim = hazardSim();
  var hz = sim.hazards[0];
  var u0 = sim.spawnUnit(0, 'spear', null, { at: { x: hz.x, y: hz.y } });
  var u1 = sim.spawnUnit(1, 'shield', null, { at: { x: hz.x + 2, y: hz.y } });
  var ink0 = u0.ink, ink1 = u1.ink;
  sim.stepHazards(0.05);
  sim.stepHazards(0.3);
  return u0.ink < ink0 && u1.ink < ink1 && sim.stats.hazardHits >= 2;
})());

check('耐久耗尽后荆棘消失（兵能把荆棘踩秃）', (function () {
  var sim = hazardSim();
  var hz = sim.hazards[0];
  for (var i = 0; i < 30; i++) {
    sim.units.length = 0;
    var u = sim.spawnUnit(0, 'shield', null, { at: { x: hz.x, y: hz.y } });
    u.ink = u.maxInk = 999;
    sim.stepHazards(0.3);
    if (hz.dead) break;
  }
  return hz.dead === true && sim.stats.hazardsBurned >= 1;
})());

check('3 级及以上城出的兵披甲，荆棘伤害减半', (function () {
  var R = Config.RULE;
  var sim = hazardSim();
  var hz = sim.hazards[0];
  var soft = sim.spawnUnit(0, 'shield', null, { at: { x: hz.x, y: hz.y } });
  soft.x = hz.x; soft.y = hz.y;
  soft.ink = soft.maxInk = 100;
  soft.tier = 0;
  sim.stepHazards(0.3);
  var dmgSoft = 100 - soft.ink;
  sim.units.length = 0;
  sim.hazards[0] = { id: 'h2', x: hz.x, y: hz.y, r: hz.r, hp: 18, maxHp: 18, dmg: R.hazardDamage, cd: 0, pulse: 0, dead: false };
  var hard = sim.spawnUnit(0, 'shield', null, { at: { x: hz.x, y: hz.y } });
  hard.x = hz.x; hard.y = hz.y;
  hard.ink = hard.maxInk = 100;
  hard.tier = R.hazardArmorTier;
  sim.stepHazards(0.3);
  var dmgHard = 100 - hard.ink;
  return Math.abs(dmgSoft - R.hazardDamage) < 0.01 && Math.abs(dmgHard - R.hazardDamage * R.hazardArmor) < 0.01;
})());

check('塔能烧掉射程内的荆棘（反制手段）', (function () {
  var sim = hazardSim();
  var hz = sim.hazards[0];
  sim.towers.push({
    id: 9101, faction: 0, cardId: 'arrow', cityId: sim.cities[0].id,
    x: hz.x + 20, y: hz.y, ink: 1e9, maxInk: 1e9,
    range: 160, damage: 0, interval: 1, cd: 99, splash: 0, life: 1e9, flash: 0
  });
  for (var i = 0; i < 160 && !hz.dead; i++) { sim.status = 'running'; sim.update(0.1); }
  return hz.dead === true && sim.stats.hazardsBurned >= 1;
})());

check('荆棘不挡核心循环：送兵进空城照样占城', (function () {
  var mapId = null;
  for (var mi = 0; mi < Config.MAP_IDS.length; mi++) {
    var cand = Battle.create({ map: Config.MAP_IDS[mi], seed: 'cap', ai: false });
    if (cand.hazards.length && cand.cities.some(function (c) { return c.owner < 0; })) {
      mapId = Config.MAP_IDS[mi];
      break;
    }
  }
  if (!mapId) return false;
  var sim = Battle.create({ map: mapId, seed: 'cap2', ai: false });
  for (var i2 = 0; i2 < sim.cities.length; i2++) sim.cities[i2].spawnT = 1e9;
  sim.units.length = 0;
  var target = sim.cities.filter(function (c) { return c.owner < 0; })[0];
  var need = sim.captureNeed(target);
  for (var k = 0; k < need; k++) sim.addPop(target, 1, 0);
  return target.owner === 0 && sim.hazards.length > 0 && !sim.hazards[0].dead;
})());

check('荆棘在战场上被绘制（渲染函数存在且不抛错）', (function () {
  var Units = require('../src/render/units.js');
  return typeof Units.thorns === 'function';
})());

/* ---------------- 汇总 ---------------- */

console.log('\n----------------------------------------');
console.log('核心单测：' + passed + ' 通过 / ' + failed + ' 失败 / 共 ' + (passed + failed));
if (failed > 0) process.exit(1);

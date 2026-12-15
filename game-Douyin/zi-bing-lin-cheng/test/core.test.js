/**
 * 核心规则单测：字形数据、骨架动作、兵种数值、合成、关卡表、战斗循环、存档。
 * 运行：node test/core.test.js
 */
'use strict';

var Glyphs = require('../src/core/glyphs.js');
var Rig = require('../src/core/rig.js');
var Units = require('../src/core/units.js');
var Levels = require('../src/core/levels.js');
var Battle = require('../src/core/battle.js');
var Boons = require('../src/core/boons.js');
var AdState = require('../src/core/ad-state.js');
var Save = require('../src/core/save.js');
var Sim = require('../tools/sim-campaign.js');

var passed = 0;
var failed = 0;
var cases = [];

function test(name, fn) {
  cases.push({ name: name, fn: fn });
}

function run() {
  for (var i = 0; i < cases.length; i++) {
    try {
      cases[i].fn();
      passed++;
      console.log('  ✓ ' + cases[i].name);
    } catch (error) {
      failed++;
      console.log('  ✗ ' + cases[i].name + '\n      ' + (error && error.message));
    }
  }
  console.log('\n核心单测：' + passed + ' 通过 / ' + failed + ' 失败');
  if (failed) process.exit(1);
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg || '断言失败');
}

function near(a, b, eps) {
  return Math.abs(a - b) <= (eps || 1e-6);
}

function unitNear(battle, side, x, lane, key, tier) {
  var u = battle.spawnUnit(side, key || 'zu', tier || 1, lane || 0, x);
  u.state = 'walk';
  u.age = 1;
  return u;
}

// ---------------- 字形 ----------------

test('每个兵种字都有笔画数据，且字与键一致', function () {
  assert(Glyphs.ORDER.length >= 12, '字形数量不足：' + Glyphs.ORDER.length);
  Glyphs.each(function (glyph, name) {
    assert(glyph, '缺少字形 ' + name);
    assert(glyph.char === name, '字不一致：' + glyph.char);
    assert(glyph.strokes.length >= 2, name + ' 笔画过少');
    assert(glyph.role && glyph.note, name + ' 缺少描述');
  });
});

test('每个字都由「头 / 躯干 / 腿」组成，不是随手涂的线', function () {
  Glyphs.each(function (glyph, name) {
    var prep = Rig.prepare(glyph);
    var parts = {};
    prep.strokes.forEach(function (s) { parts[s.part] = true; });
    assert(parts.head || parts.helm, name + ' 没有头部笔画');
    assert(parts.torso, name + ' 没有躯干笔画');
    assert(parts.legL || parts.legR, name + ' 没有腿部笔画');
    assert(parts.armL || parts.armR || parts.torso, name + ' 没有手臂笔画');
  });
});

test('笔画宽度与字格范围合理（毛笔宽度 3~9，点落在 -5~105）', function () {
  Glyphs.each(function (glyph, name) {
    glyph.strokes.forEach(function (s) {
      assert(s.w >= 3 && s.w <= 9, name + ' 笔宽越界：' + s.w);
      assert(s.p.length >= 2, name + ' 笔画少于 2 个点');
      s.p.forEach(function (pt) {
        assert(pt[0] >= -5 && pt[0] <= 105 && pt[1] >= -5 && pt[1] <= 105, name + ' 字格越界 ' + pt);
      });
    });
  });
});

// ---------------- 骨架动作 ----------------

test('站立姿势有呼吸：不同时间点角度不同', function () {
  var a = Rig.pose('idle', 0, {});
  var b = Rig.pose('idle', 0.75, {});
  assert(!near(a.torso, b.torso, 0.05), '躯干没有呼吸起伏');
  assert(!near(a.head, b.head, 0.05), '头部没有微晃');
});

test('走路是迈步：左右腿反相摆动，且有上下起伏', function () {
  var a = Rig.pose('walk', 0.2, {});
  var b = Rig.pose('walk', 0.2 + Math.PI / 2.7, {});
  assert(Math.abs(a.legL - a.legR) > 20, '两条腿没有分开摆');
  assert(a.legL * b.legL <= 0.01 || Math.abs(a.legL - b.legL) > 15, '腿部没有周期性摆动');
  var c = Rig.pose('walk', 0.55, {});
  assert(Math.abs(a.bob - c.bob) > 0.4, '走路没有起伏');
});

test('攻击有前冲与挥砍：中段位移和手臂角度明显变化', function () {
  var wind = Rig.pose('attack', 0, { prog: 0.2, style: 'slash' });
  var hit = Rig.pose('attack', 0, { prog: 0.5, style: 'slash' });
  assert(hit.ox > wind.ox + 3, '攻击没有前冲');
  assert(Math.abs(hit.armR - wind.armR) > 40, '手臂没有挥动');
});

test('不同攻击风格动作不同（砍 / 劈 / 突刺 / 开弓）', function () {
  var slash = Rig.pose('attack', 0, { prog: 0.5, style: 'slash' });
  var slam = Rig.pose('attack', 0, { prog: 0.5, style: 'slam' });
  var draw = Rig.pose('attack', 0, { prog: 0.5, style: 'draw' });
  var thrust = Rig.pose('attack', 0, { prog: 0.5, style: 'thrust' });
  assert(Math.abs(slash.armR - slam.armR) > 10, '劈砍与横挥应有区别');
  assert(Math.abs(draw.armL - slash.armL) > 20, '开弓姿势不同');
  assert(Math.abs(thrust.armR - slash.armR) > 10, '突刺不同');
});

test('死亡会倒并且散架，最终淡出', function () {
  var mid = Rig.pose('die', 0, { prog: 0.5 });
  var end = Rig.pose('die', 0, { prog: 1 });
  assert(mid.lean > 30, '没有倒下');
  assert(end.scatter > 0.9, '没有散架');
  assert(end.alpha < 0.6, '没有淡出');
});

test('字形解算确定：同样输入两次输出完全一致', function () {
  var glyph = Glyphs.get('兵');
  var pose = Rig.pose('walk', 1.23, {});
  var a = JSON.stringify(Rig.apply(glyph, pose));
  var b = JSON.stringify(Rig.apply(glyph, pose));
  assert(a === b, '解算结果不确定');
});

test('出场按笔画逐个写出来（reveal 控制笔画数）', function () {
  var glyph = Glyphs.get('卒');
  var full = Rig.apply(glyph, Rig.pose('spawn', 0, { prog: 1 }));
  var half = Rig.apply(glyph, Rig.pose('spawn', 0, { prog: 0.4 }));
  assert(full.length === glyph.strokes.length, '完整出场笔画数不对');
  assert(half.length < full.length, '出场过程没有逐笔显形');
});

// ---------------- 兵种与合成 ----------------

test('升阶数值单调变强', function () {
  var t1 = Units.stats('zu', 1, 0, null);
  var t2 = Units.stats('zu', 2, 0, null);
  var t3 = Units.stats('zu', 3, 0, null);
  assert(t2.hp > t1.hp && t3.hp > t2.hp, '生命没有随阶提升');
  assert(t2.atk > t1.atk && t3.atk > t2.atk, '攻击没有随阶提升');
  assert(t2.size > t1.size, '体型没有变大');
  assert(t1.glyph === '卒' && t2.glyph === '士' && t3.glyph === '兵', '换字链不对');
});

test('墨升级提升攻血', function () {
  var a = Units.stats('dao', 1, 0, null);
  var b = Units.stats('dao', 1, 3, null);
  assert(b.atk > a.atk * 1.3 && b.hp > a.hp * 1.3, '升级加成不明显');
});

test('合成到顶阶后不再换字', function () {
  var max = Units.maxTier('gong');
  assert(max === 2, '弓手应为二阶链');
  assert(Units.mergeResult('gong', 2).upgraded === false, '顶阶不应再升');
  assert(Units.mergeResult('gong', 1).tier === 2, '一阶应升二阶');
});

test('将军光环提升全军', function () {
  var plain = Units.stats('zu', 1, 0, null);
  var buffed = Units.stats('zu', 1, 0, Units.def('jiang').aura);
  assert(buffed.atk > plain.atk && buffed.hp > plain.hp, '光环没有加成');
});

// ---------------- 关卡表 ----------------

test('16 关，编号连续、有难度曲线', function () {
  assert(Levels.count() === 16, '关卡数应为 16');
  var prevHp = 0;
  Levels.LEVELS.forEach(function (lv, i) {
    assert(lv.id === i + 1, '关卡编号不连续');
    assert(lv.name && lv.brief && lv.tip, '关卡缺少文案');
    assert(lv.enemy.baseHp > prevHp, '敌方主城血量没有递增');
    prevHp = lv.enemy.baseHp;
    assert(lv.unlock.indexOf('zu') >= 0, '每关都应能用步卒');
    assert(lv.forts.every(function (f) { return f.x > 100 && f.x < 900; }), '关隘位置越界');
    if (lv.forts.length > 1) {
      assert(lv.forts[0].x < lv.forts[1].x, '双关隘顺序不对');
    }
    lv.enemy.pool.forEach(function (k) { assert(Units.def(k), '未知兵种 ' + k); });
  });
});

test('兵种按关卡逐步解锁', function () {
  assert(Levels.get(1).unlock.indexOf('gong') < 0, '第一关不该有弓手');
  assert(Levels.get(3).unlock.indexOf('gong') >= 0, '第三关应解锁弓手');
  assert(Levels.get(3).unlock.indexOf('chi') < 0, '斥候不该太早出现');
  assert(Levels.get(4).unlock.indexOf('chi') >= 0, '第四关应解锁斥候');
  assert(Levels.get(5).unlock.indexOf('jiang') < 0, '将军不该太早出现');
  assert(Levels.get(6).unlock.indexOf('jiang') >= 0, '第六关应解锁将军');
});

// ---------------- 战斗 ----------------

function fresh(levelId, seed) {
  var b = new Battle();
  b.reset(Levels.get(levelId || 1), seed === undefined ? 7 : seed);
  return b;
}

test('开局：双方主城血量来自关卡配置', function () {
  var b = fresh(1);
  assert(b.sides.player.baseHp === Levels.get(1).base.hp, '我方主城血量不对');
  assert(b.sides.enemy.baseHp === Levels.get(1).enemy.baseHp, '敌方主城血量不对');
  assert(b.status === 'playing');
});

test('兵符不足时不能出兵', function () {
  var b = fresh(1);
  b.sides.player.supply = 0;
  assert(b.deploy('zu', 0) === false, '没兵符也出兵了');
});

test('出兵消耗兵符并进入兵道', function () {
  var b = fresh(1);
  b.sides.player.supply = 6;
  assert(b.deploy('zu', 1) === true, '出兵失败');
  assert(near(b.sides.player.supply, 5), '兵符没有扣除');
  var u = b.units[0];
  assert(u.side === 'player' && u.lane === 1 && u.glyph === '卒', '出兵位置不对');
});

test('同字同阶相撞会自动合成高一阶（卒 → 士）', function () {
  var b = fresh(1);
  unitNear(b, 'player', 400, 0, 'zu', 1);
  unitNear(b, 'player', 410, 0, 'zu', 1);
  var events = [];
  for (var i = 0; i < 60; i++) events = events.concat(b.update(1 / 60));
  var merged = events.filter(function (e) { return e.type === 'merge'; });
  assert(merged.length >= 1, '没有发生合成');
  var highTier = b.units.filter(function (u) { return u.tier === 2; });
  assert(highTier.length === 1, '应留下一个二阶兵');
  assert(highTier[0].glyph === '士', '二阶应换字为士');
});

test('不同兵种不会合成', function () {
  var b = fresh(1);
  unitNear(b, 'player', 400, 0, 'zu', 1);
  unitNear(b, 'player', 404, 0, 'dao', 1);
  for (var i = 0; i < 30; i++) b.update(1 / 60);
  assert(b.units.length === 2, '不该合成');
});

test('关隘可以被打下来，占城后归我方', function () {
  var b = fresh(2);
  b.forts[0].hp = 12;
  unitNear(b, 'player', 430, 1, 'dao', 1);
  var captured = false;
  for (var i = 0; i < 180 && !captured; i++) {
    b.update(1 / 60);
    captured = b.forts[0].owner === 'player';
  }
  assert(captured, '没能占下关隘');
  assert(b.sides.player.supplyRate > Levels.get(2).supply.rate, '占城没有提升兵符产出');
});

test('敌我墨水相消：撞上就互相掉血直到一方散架', function () {
  var b = fresh(1);
  var a = unitNear(b, 'player', 480, 1, 'zu', 1);
  var c = unitNear(b, 'enemy', 500, 1, 'zu', 1);
  var before = a.hp + c.hp;
  for (var i = 0; i < 120; i++) b.update(1 / 60);
  var after = (a.dead ? 0 : a.hp) + (c.dead ? 0 : c.hp);
  assert(after < before, '互砍没有掉血');
});

test('破敌主城即胜利', function () {
  var b = fresh(1);
  b.sides.enemy.baseHp = 6;
  unitNear(b, 'player', 880, 1, 'dao', 1);
  var ev = [];
  for (var i = 0; i < 240 && b.status === 'playing'; i++) ev = ev.concat(b.update(1 / 60));
  assert(b.status === 'win', '没有判胜');
  assert(ev.some(function (e) { return e.type === 'win'; }), '没有发出胜利事件');
});

test('我方主城被破即失败', function () {
  var b = fresh(1);
  b.sides.player.baseHp = 6;
  unitNear(b, 'enemy', 120, 2, 'dao', 1);
  for (var i = 0; i < 240 && b.status === 'playing'; i++) b.update(1 / 60);
  assert(b.status === 'lose', '没有判负');
});

test('墨升级会立刻补强已上场的同兵种', function () {
  var b = fresh(1);
  b.sides.player.ink = 30;
  var u = unitNear(b, 'player', 300, 0, 'zu', 1);
  var atkBefore = u.atk;
  assert(b.upgrade('zu') === true, '升级失败');
  assert(u.atk > atkBefore, '场上单位没有被补强');
  assert(b.sides.player.ink < 30, '没有扣墨');
});

test('擂鼓消耗 8 墨并进入冷却', function () {
  var b = fresh(1);
  b.sides.player.ink = 20;
  assert(b.skill() === true, '战法没放出来');
  assert(near(b.sides.player.ink, 12), '墨没扣对');
  assert(b.sides.player.buff > 5, '没有攻击增益');
  assert(b.skill() === false, '冷却中不该能再放');
});

test('敌军 AI 会持续出兵，且阶级随时间提升', function () {
  var b = fresh(6, 3);
  for (var i = 0; i < 60 * 40; i++) b.update(1 / 60);
  assert(b.units.filter(function (u) { return u.side === 'enemy'; }).length > 0, '敌军没有出兵');
  assert(b.enemyTier() >= 2, '敌军阶级没有提升');
});

test('同一 seed 战局完全可复现', function () {
  function play() {
    var b = fresh(5, 42);
    for (var i = 0; i < 60 * 25; i++) {
      if (i % 30 === 0) b.deploy('zu', i % 3);
      b.update(1 / 60);
    }
    return JSON.stringify({
      t: b.time,
      u: b.units.length,
      p: Math.round(b.sides.player.baseHp),
      e: Math.round(b.sides.enemy.baseHp),
      f: b.forts.map(function (f) { return f.owner; })
    });
  }
  assert(play() === play(), '不同 seed 结果不一致');
});

test('同屏友军不会挤成一个人（保持身位）', function () {
  var b = fresh(1);
  for (var i = 0; i < 5; i++) unitNear(b, 'player', 200 + i * 95, 0, 'zu', 1);
  for (var k = 0; k < 120; k++) b.update(1 / 60);
  var xs = b.units.filter(function (u) { return u.side === 'player' && u.lane === 0 && !u.dead; })
    .map(function (u) { return u.x; }).sort(function (a, c) { return a - c; });
  for (var j = 1; j < xs.length; j++) {
    assert(xs[j] - xs[j - 1] > 40, '两个兵贴在一起了：' + (xs[j] - xs[j - 1]).toFixed(1));
  }
});

// ---------------- 词条 ----------------

test('词条三选一：同种子结果一致、三个不重复、第一关不出', function () {
  var a = Boons.offer(5, 42).map(function (x) { return x.key; }).join(',');
  var b = Boons.offer(5, 42).map(function (x) { return x.key; }).join(',');
  assert(a === b, '同种子抽到的词条不一致');
  var list = Boons.offer(5, 42);
  assert(list.length === 3, '应给 3 个词条');
  var set = {};
  list.forEach(function (x) { set[x.key] = true; });
  assert(Object.keys(set).length === 3, '词条重复了');
  assert(Boons.offer(1, 1).length === 0, '第一关是新手引导，不出词条');
});

test('词条进战斗：攻击 / 生命 / 主城血量按词条加成', function () {
  var plain = new Battle(); plain.reset(Levels.get(3), 9, null);
  var edge = new Battle(); edge.reset(Levels.get(3), 9, 'edge');
  var wall = new Battle(); wall.reset(Levels.get(3), 9, 'wall');
  var u1 = plain.spawnUnit('player', 'dao', 1, 0, 300);
  var u2 = edge.spawnUnit('player', 'dao', 1, 0, 300);
  var u3 = wall.spawnUnit('player', 'dao', 1, 0, 300);
  assert(u2.atk > u1.atk, '锋锐没有加攻');
  assert(u3.maxHp > u1.maxHp, '坚壁没有加血');
  var rampart = new Battle(); rampart.reset(Levels.get(3), 9, 'rampart');
  assert(rampart.sides.player.baseMaxHp > plain.sides.player.baseMaxHp, '固垒没有加主城血量');
});

test('「破关」词条与斥候都加快拆关', function () {
  assert(Units.stats('chi', 1).fortMul > 1, '斥候没有拆关加成');
  var b = new Battle(); b.reset(Levels.get(4), 3, 'ram');
  var plain = new Battle(); plain.reset(Levels.get(4), 3, null);
  b.forts[0].hp = 999999;
  plain.forts[0].hp = 999999;
  var u = b.spawnUnit('player', 'zu', 1, 1, b.forts[0].x - 30);
  var u2 = plain.spawnUnit('player', 'zu', 1, 1, plain.forts[0].x - 30);
  u.state = 'walk'; u.age = 1;
  u2.state = 'walk'; u2.age = 1;
  for (var i = 0; i < 40; i++) { b.update(1 / 60); plain.update(1 / 60); }
  assert(b.forts[0].hp < plain.forts[0].hp, '破关词条没有提高拆关伤害');
});

test('占城会回复友军生命并积累士气', function () {
  var b = fresh(2);
  var u = unitNear(b, 'player', 430, 1, 'dao', 1);
  u.hp = Math.round(u.maxHp * 0.4);
  b.forts[0].hp = 6;
  for (var i = 0; i < 240 && b.forts[0].owner !== 'player'; i++) b.update(1 / 60);
  assert(b.forts[0].owner === 'player', '没有占下关隘');
  assert(u.hp > Math.round(u.maxHp * 0.4), '占城没有回血');
  assert(b.sides.player.captures === 1, '没有累计占城次数');
});

// ---------------- 广告频控 ----------------

test('广告频控：冷却 / 次数上限 / 连续失败退避', function () {
  var st = AdState.create();
  assert(AdState.canShow(st, 'offline_supply', 0).ok, '首次应可展示');
  AdState.markShown(st, 'offline_supply', 10);
  assert(AdState.canShow(st, 'offline_supply', 20).reason === 'cooldown', '冷却没生效');
  assert(AdState.canShow(st, 'offline_supply', 120).ok, '冷却结束后应恢复');
  var st2 = AdState.create();
  for (var i = 0; i < AdState.SLOTS.offline_supply.sessionMax; i++) {
    AdState.markShown(st2, 'offline_supply', i * 200);
  }
  assert(AdState.canShow(st2, 'offline_supply', 99999).reason === 'cap', '次数上限没生效');
  var st3 = AdState.create();
  AdState.markFail(st3, 'battle_supply', 0);
  AdState.markFail(st3, 'battle_supply', 1);
  assert(AdState.canShow(st3, 'battle_supply', 5).reason === 'backoff', '连续失败没有退避');
  assert(AdState.canShow(st3, 'battle_supply', AdState.FAIL_BACKOFF + 10).ok, '退避到期应恢复');
});

// ---------------- 存档 ----------------

test('存档默认值、读写、v1 旧档迁移与坏档兜底', function () {
  var store = {};
  var storage = {
    get: function (k) { return store[k] === undefined ? null : store[k]; },
    set: function (k, v) { store[k] = v; }
  };
  var d = Save.load(storage);
  assert(d.cleared === 0 && Array.isArray(d.stars), '默认档不对');
  assert(d.tutorialDone === false && d.skinTrial === 0 && d.bonus && d.bonus.supply === 0, 'v2 默认字段不对');
  Save.save(storage, {
    cleared: 5, stars: [3, 2, 1], muted: true, totalKills: 9,
    tutorialDone: true, skinTrial: 2, bonus: { supply: 4, ink: 5 }
  });
  var back = Save.load(storage);
  assert(back.cleared === 5 && back.stars[0] === 3 && back.muted === true, '读档不一致');
  assert(back.tutorialDone === true && back.skinTrial === 2 && back.bonus.ink === 5, 'v2 字段丢失');
  // v1 旧档：没有新字段，读出来补默认值
  storage.set(Save.KEY, JSON.stringify({ version: 1, cleared: 2, stars: [3] }));
  var old = Save.load(storage);
  assert(old.cleared === 2 && old.stars[0] === 3, 'v1 旧档读不出来');
  assert(old.tutorialDone === false && old.skinTrial === 0 && old.bonus.supply === 0, 'v1 没有补默认字段');
  storage.set(Save.KEY, '{坏档');
  var broken = Save.load(storage);
  assert(broken.cleared === 0, '坏档没有兜底');
});

// ---------------- 战役平衡 ----------------

test('机器人能打通全部 16 关', function () {
  var fails = [];
  Levels.LEVELS.forEach(function (lv) {
    var r = Sim.runLevel(lv, { seed: 11 });
    if (r.status !== 'win') fails.push(lv.id + ':' + r.status);
  });
  assert(fails.length === 0, '有关卡打不过：' + fails.join(','));
});

test('放水（完全不出兵）基本必输，说明关卡不是挂机', function () {
  var lost = 0;
  Levels.LEVELS.forEach(function (lv) {
    var r = Sim.runLevel(lv, { seed: 11, idle: true });
    if (r.status === 'lose') lost++;
  });
  assert(lost >= 8, '放水也赢的关太多，仅 ' + lost + ' 关判负');
});

test('关卡时长落在 25~150 秒区间', function () {
  Levels.LEVELS.forEach(function (lv) {
    var r = Sim.runLevel(lv, { seed: 11 });
    assert(r.time >= 25 && r.time <= 150, 'L' + lv.id + ' 时长异常 ' + r.time.toFixed(1) + 's');
  });
});

run();

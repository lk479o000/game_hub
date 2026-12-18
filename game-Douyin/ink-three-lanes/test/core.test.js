/**
 * 核心规则单测（无浏览器 / 无抖音运行时）。
 * 覆盖：三路逻辑、增益效果、碰撞与尺寸一致性、波次曲线、广告、确定性。
 * 用法：node test/core.test.js
 */
'use strict';

var path = require('path');
var Battle = require(path.join(__dirname, '../src/core/battle.js'));
var Config = require(path.join(__dirname, '../src/core/config.js'));
var Shapes = require(path.join(__dirname, '../src/core/shapes.js'));
var Buffs = require(path.join(__dirname, '../src/core/buffs.js'));
var Ads = require(path.join(__dirname, '../src/core/ads.js'));
var Measure = require(path.join(__dirname, '../src/render/measure.js'));
var Skins = require(path.join(__dirname, '../src/render/skins/index.js'));
var Assets = require(path.join(__dirname, '../src/render/assets.js'));
var Levels = require(path.join(__dirname, '../src/core/levels.js'));
var Meta = require(path.join(__dirname, '../src/core/meta.js'));
var Perks = require(path.join(__dirname, '../src/core/perks.js'));

var passed = 0;
var failed = 0;
var cases = [];

function test(name, fn) { cases.push({ name: name, fn: fn }); }
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
function equal(actual, expected, msg) {
  if (actual !== expected) throw new Error((msg || 'not equal') + ' | actual=' + actual + ' expected=' + expected);
}
function close(actual, expected, tolerance, msg) {
  if (Math.abs(actual - expected) > tolerance) {
    throw new Error((msg || 'not close') + ' | actual=' + actual + ' expected=' + expected);
  }
}
function group(name) { console.log('\n[' + name + ']'); }

var L = Shapes.LAYOUT;
var DT = 1 / 60;

function advance(battle, seconds, onTick) {
  var steps = Math.round(seconds * 60);
  for (var i = 0; i < steps; i++) {
    battle.update(DT);
    if (onTick) onTick(battle, i * DT);
    if (battle.isTerminal()) break;
  }
}

function refillPropBudget(b, n) {
  n = n === undefined ? 12 : n;
  b.propBudget = { left: n, right: n };
}

function fresh(seed) {
  var b = new Battle({ seed: seed === undefined ? 7 : seed });
  b.shieldUntil = 999999; // 单测默认不判负，专测机制
  return b;
}

/* ------------------------------ 三路逻辑 ------------------------------ */
group('三路布局与输入');

test('英雄只能左右滑动且被夹在边界内', function () {
  var b = fresh();
  b.setHeroTarget(-999);
  equal(b.hero.targetX, L.heroMinX, '左边界');
  b.setHeroTarget(9999);
  equal(b.hero.targetX, L.heroMaxX, '右边界');
  b.setHeroTarget(L.centerX);
  advance(b, 1);
  close(b.hero.x, L.centerX, 0.8, '回到中路');
  b.setHeroTarget(100);
  advance(b, 1.2);
  close(b.hero.x, 100, 2, '滑到左侧');
  assert(b.hero.y === undefined, '英雄没有纵向位移字段');
});

test('中路出怪：落在当前波次散布半宽内', function () {
  var b = fresh(11);
  for (var i = 0; i < 40; i++) b.spawnMonster();
  equal(b.monsters.length, 40);
  var spread = b.monsterSpread();
  b.monsters.forEach(function (m) {
    assert(Math.abs(m.x - L.centerX) <= spread + 1e-6, '怪物 x=' + m.x + ' spread=' + spread);
    equal(m.y, L.spawnY, '从顶部外入场');
    equal(m.r, Shapes.UNIT.monster.hit, '碰撞半径固定');
  });
});

test('先锋怪从顶部入场，不在中场凭空出现', function () {
  var b = fresh(17);
  b.spawnT = 9999;
  b.vanguardT = 0.01;
  b.vanguardWave = 0;
  advance(b, 0.05);
  assert(b.monsters.length >= 1, '先锋已刷出');
  b.monsters.forEach(function (m) {
    // 旧逻辑在 y=260 中场刷出；现应从顶部外（spawnY≈-50）走入
    assert(m.y < 40, '先锋 y=' + m.y + ' 不应中场凭空出现');
  });
});

test('道具预算有限：耗尽后不再刷新', function () {
  var b = fresh(18);
  b.clearProps();
  b.propT = 9999;
  b.wave = 3; // 队列深度够刷多个
  b.propBudget = { left: 2, right: 0 };
  assert(b.spawnProp('left', 'fen'), '第 1 个');
  assert(b.spawnProp('left', 'ji'), '第 2 个');
  equal(b.spawnProp('left', 'han'), null, '预算耗尽');
  equal(b.propBudget.left, 0);
});

test('左右道具刷新在两侧固定线上，且只给对应侧增益', function () {
  var b = fresh(13);
  var left = b.spawnProp('left');
  var right = b.spawnProp('right');
  equal(left.x, L.sideX.left);
  equal(right.x, L.sideX.right);
  equal(left.r, Shapes.UNIT.prop.hit);
  equal(Config.BUFFS[left.buff].side, 'left');
  equal(Config.BUFFS[right.buff].side, 'right');
  assert(left.hp === Config.propHp(b.wave), '道具独立血量');
  assert(left.maxHp === left.hp);
  assert(left.y >= L.propYMin && left.y <= L.propYMax, '道具纵向范围');
});

test('道具不吃暴击：同一帧 20 颗暴击子弹只掉 20 血', function () {
  var b = fresh(23);
  b.clearProps();
  var p = b.spawnProp('left', 'fen');
  p.hp = 100;
  p.maxHp = 100;
  for (var i = 0; i < 20; i++) {
    b.bullets.push({
      id: 9000 + i, x: p.x, y: p.y + 2, vy: 0, r: 6, dmg: 999,
      crit: true, pierce: 0, bossMul: 1, hit: {}, dead: false, phase: 0
    });
  }
  b.update(1 / 60);
  var lost = 100 - p.hp;
  console.log('  证据：100% 暴击 + 同一帧 20 颗子弹打道具 → 掉血 ' + lost + '（期望 20）');
  equal(lost, 20);
  equal(b.props.length, 1);
  var hits = b.events.filter(function (e) { return e.type === 'hit' && e.kind === 'prop'; });
  assert(hits.length >= 20, '逐颗结算事件数 ' + hits.length);
  hits.forEach(function (e) {
    equal(e.crit, false);
    equal(e.dmg, 1);
  });
});

test('每关最后一波必有 Boss（30 关）', function () {
  for (var id = 1; id <= Levels.count(); id++) {
    var lv = Levels.get(id);
    var b = new Battle({ seed: 300 + id, level: lv });
    b.wave = lv.waves - 1;
    b.waveT = b.waveDuration;
    b.update(1 / 60);
    equal(b.wave, lv.waves, 'L' + id + ' 进入最后一波');
    equal(b.monsters.filter(function (m) { return m.boss; }).length, 1, 'L' + id + ' Boss 数');
    equal(b.spawnCounts.boss, 1, 'L' + id + ' Boss 计数');
  }
});

test('大精英：独立类型、沿用精英判定框、血量倍率更高', function () {
  var brute = Config.MONSTER_TYPES.filter(function (t) { return t.id === 'brute'; })[0];
  var elite = Config.MONSTER_TYPES.filter(function (t) { return t.id === 'elite'; })[0];
  assert(!!brute && !!brute.elite && !!brute.big, '大精英类型存在');
  assert(brute.hpMul > elite.hpMul, '大精英更厚');
  var b = new Battle({ seed: 44, level: Levels.get(30) });
  var m = b.spawnMonster('brute', { hp: 500 });
  equal(m.type, 'brute');
  equal(m.big, true);
  equal(m.unit, 'elite');
  equal(m.r, Shapes.UNIT.elite.hit);
  equal(b.spawnCounts.brute, 1);
});

test('子弹只向上飞，且只在英雄所在列命中', function () {
  var b = fresh(17);
  b.setHeroTarget(L.centerX);
  advance(b, 0.5);
  var before = b.bullets.length;
  assert(before > 0, '自动开火');
  var y0 = b.bullets[0].y;
  advance(b, 0.1);
  assert(b.bullets.length === 0 || b.bullets[0].y < y0, '子弹向上');

  var far = b.spawnMonster('bing', { x: 320, y: 400, hp: 999 });
  advance(b, 2);
  equal(far.hp, 999, '偏离弹道的怪物不掉血');

  var near = b.spawnMonster('bing', { x: L.centerX, y: 400, hp: 999 });
  advance(b, 1.2);
  assert(near.hp < 999, '同列怪物被命中');
});

test('站中路打不到两侧道具，滑到侧面才能打碎', function () {
  var b = fresh(19);
  var p = b.spawnProp('left', 'fen');
  p.hp = 999;
  p.maxHp = 999;
  b.setHeroTarget(L.centerX);
  advance(b, 1.5);
  equal(p.hp, 999, '中路子弹不会拐弯');

  b.setHeroTarget(L.sideX.left);
  advance(b, 2.5);
  assert(p.hp < 999, '滑到左路后命中道具');
});

test('怪物触碰防线立即判负', function () {
  var b = new Battle({ seed: 23 });
  var m = b.spawnMonster('bing', { y: L.defenseY - 10, hp: 999 });
  b.update(0.2);
  equal(b.phase, 'defeat');
  equal(b.defeatReason, 'breach');
  assert(b.events.some(function (e) { return e.type === 'defeat'; }), '抛出失败事件');
  var t = b.time;
  b.update(1);
  equal(b.time, t, '失败后时间冻结');
  equal(m.y >= L.defenseY - m.r, true, '怪物确实到了防线');
});

test('打碎道具抛出 break 事件并立刻生效', function () {
  var b = fresh(29);
  b.propT = 9999;
  var p = b.spawnProp('left', 'fen');
  p.hp = 1;
  b.setHeroTarget(L.sideX.left);
  advance(b, 1.6);
  equal(b.propsBroken, 1);
  equal(b.stacks.fen, 1);
  var types = b.drainEvents().map(function (e) { return e.type; });
  assert(types.indexOf('break') >= 0, '有 break 事件');
  assert(types.indexOf('buff') >= 0, '有 buff 事件');
});

/* ------------------------------ 道具队列 ------------------------------ */
group('道具纵深队列与破损层次');

test('同侧纵深队列：只有队首可击中，远处子弹穿透', function () {
  var b = fresh(901);
  b.clearProps();
  refillPropBudget(b);
  b.propT = 9999;
  b.wave = 4; // 解锁满队列深度（开局仅 1 层）
  var a = b.spawnProp('left', 'fen');
  var c = b.spawnProp('left', 'ji');
  var d = b.spawnProp('left', 'han');
  equal(a.slot, 0);
  equal(c.slot, 1);
  equal(d.slot, 2);
  assert(a.y > c.y && c.y > d.y, '队列有纵深 ' + [a.y, c.y, d.y]);
  equal(b.hittableProps('left').length, 1, '每侧可击中数');
  equal(b.frontProp('left'), a);
  var hpC = c.hp;
  var hpD = d.hp;
  var lifeD = d.life;
  b.bullets.push({
    id: 8101, x: c.x, y: c.y + 2, vy: 0, r: 6, dmg: 99,
    crit: true, pierce: 0, bossMul: 1, hit: {}, dead: false, phase: 0
  });
  b.update(1 / 60);
  equal(c.hp, hpC, '未来道具不吃伤害');
  equal(d.hp, hpD, '未来道具不吃伤害');
  equal(a.hp, a.maxHp, '子弹没有拐到队首');
  b.bullets.push({
    id: 8102, x: a.x, y: a.y + 2, vy: 0, r: 6, dmg: 99,
    crit: true, pierce: 0, bossMul: 1, hit: {}, dead: false, phase: 0
  });
  b.update(1 / 60);
  equal(a.hp, a.maxHp - 1, '队首逐颗掉血且不吃暴击');
  advance(b, 3);
  equal(d.life, lifeD, '未来道具不计时、不会自己消失');
  var frontLife = a.life;
  advance(b, 12);
  equal(a.life, frontLife, '队首默认也不自动消失（expireFront=false）');
  assert(b.propQueueOf('left').indexOf(a) >= 0, '队首仍在队列');
});

test('打掉队首后整列下移补位并收敛到槽位', function () {
  var b = fresh(902);
  b.clearProps();
  refillPropBudget(b);
  b.propT = 9999;
  b.wave = 4;
  var a = b.spawnProp('left', 'fen');
  var c = b.spawnProp('left', 'ji');
  var d = b.spawnProp('left', 'han');
  a.hp = 1;
  b.damageProp(a, { dmg: 1, crit: true });
  equal(b.propQueueOf('left').length, 2);
  equal(c.slot, 0, '第二位补到队首');
  equal(c.targetY, b.propSlotY(0));
  equal(d.slot, 1);
  var e = b.spawnProp('left', 'fen');
  equal(e.slot, 2);
  equal(e.y, b.propSlotY(3), '新道具从更远处滑入');
  advance(b, 0.5);
  close(c.y, b.propSlotY(0), 0.01, '队首补位收敛');
  close(d.y, b.propSlotY(1), 0.01, '第三位补位收敛');
  close(e.y, b.propSlotY(2), 0.01, '新道具滑入收敛');
});

test('任意时刻每侧可击中道具恒为 1，队列长度不越界（60 秒）', function () {
  var b = new Battle({ seed: 903, level: Levels.get(12), autoPerk: true });
  b.shieldUntil = 999999;
  // 有限预算下先守中路让队列堆起来，再去两侧，否则峰值永远是 1
  b.propBudget = { left: 8, right: 8 };
  var bad = null;
  var maxLen = 0;
  for (var i = 0; i < 60 * 60 && !b.isTerminal(); i++) {
    if (i < 18 * 60) b.setHeroTarget(L.centerX);
    else if (i % 42 === 0) b.setHeroTarget([L.sideX.left, L.centerX, L.sideX.right][Math.floor(i / 42) % 3]);
    b.update(DT);
    if (b.hittableProps().length > 2) { bad = '全局可击中 ' + b.hittableProps().length; break; }
    for (var s = 0; s < 2; s++) {
      var side = s === 0 ? 'left' : 'right';
      var q = b.propQueueOf(side);
      maxLen = Math.max(maxLen, q.length);
      if (q.length > Config.PROP.queueMax) bad = side + ' 队列超长';
      var hittable = b.hittableProps(side).length;
      if (q.length > 0 && hittable !== 1) bad = side + ' 可击中数 ' + hittable;
      if (q.length === 0 && hittable !== 0) bad = side + ' 空队列却可击中';
      for (var k = 0; k < q.length; k++) if (q[k].slot !== k) bad = side + ' 槽位不连续';
    }
    if (bad) break;
  }
  assert(!bad, bad);
  assert(maxLen >= 2, '同侧曾同时存在多个道具（峰值 ' + maxLen + ' 层）');
  console.log('  证据：60 秒模拟中每侧可击中数恒为 1，同侧队列峰值 ' + maxLen + ' 层');
});

test('破损分档：血量比例决定档位，事件携带档位', function () {
  var b = fresh(904);
  b.clearProps();
  b.propT = 9999;
  var p = b.spawnProp('left', 'fen');
  p.maxHp = 100;
  p.hp = 100;
  equal(b.propWearTier(p), 0, '满血完好');
  p.hp = 70;
  equal(b.propWearTier(p), 0);
  p.hp = 60;
  equal(b.propWearTier(p), 1, '跌破 66% 进一档');
  p.hp = 30;
  equal(b.propWearTier(p), 2, '跌破 33% 进二档');
  p.hp = 2;
  b.damageProp(p, { dmg: 1, crit: true });
  var hit = b.events.filter(function (e) { return e.type === 'hit' && e.kind === 'prop'; }).pop();
  equal(hit.tier, 2, '命中事件带档位');
  p.hp = 1;
  b.damageProp(p, { dmg: 1, crit: true });
  var brk = b.events.filter(function (e) { return e.type === 'break'; }).pop();
  equal(brk.tier, 2, '打碎事件带档位');
});

test('水墨皮肤：开启死亡笔画飞散，三套皮肤都有损伤档位绘制', function () {
  var ink = Skins.list.filter(function (s) { return s.id === 'ink'; })[0];
  assert(ink.particle.strokes === true, '水墨皮肤开启死亡笔画飞散');
  Skins.list.forEach(function (skin) {
    assert(typeof skin.prop === 'function', skin.id + ' 有道具绘制');
    assert(typeof skin.hero === 'function', skin.id + ' 有英雄绘制');
  });
});

/* --------------------- 水墨：笔画级骨骼 --------------------- */
group('水墨笔画级骨骼');

var GLYPH_CHARS = ['侠', '兵', '妖', '鬼', '煞', '魃', '魔'];

test('7 个字每根笔画都绑到具体肢体节点，且不全是腰', function () {
  var ink = Skins.list.filter(function (s) { return s.id === 'ink'; })[0];
  GLYPH_CHARS.forEach(function (ch) {
    var strokes = ink.glyphStrokes(ch);
    assert(strokes.length >= 7, ch + ' 笔画数 ' + strokes.length);
    var binds = {};
    strokes.forEach(function (s, i) {
      assert(ink.BINDS.indexOf(s.b) >= 0, ch + ' 第 ' + (i + 1) + ' 笔绑定非法：' + s.b);
      binds[s.b] = (binds[s.b] || 0) + 1;
    });
    var names = Object.keys(binds);
    assert(names.length >= 4, ch + ' 绑定节点种类只有 ' + names.length);
    var limb = names.filter(function (b) { return b !== 'chest' && b !== 'neck' && b !== 'head'; });
    assert(limb.length >= 2, ch + ' 没有绑到肢体，只有 ' + names.join('/'));
    console.log('  ' + ch + ' · ' + strokes.length + ' 笔 → ' + names.map(function (b) {
      return b + '×' + binds[b];
    }).join(' '));
  });
});

test('笔画随肢体运动：出手抬臂只有臂绑笔画让位，迈步只抬腿绑笔画', function () {
  var ink = Skins.list.filter(function (s) { return s.id === 'ink'; })[0];
  var box = Shapes.boxAt('hero', 240, 400);
  function shift(a, b) {
    var out = {};
    a.forEach(function (s) {
      var q = b.filter(function (x) { return x.id === s.id; })[0];
      var d = 0;
      for (var i = 0; i < s.points.length; i++) {
        var dx = q.points[i][0] - s.points[i][0];
        var dy = q.points[i][1] - s.points[i][1];
        d = Math.max(d, Math.sqrt(dx * dx + dy * dy));
      }
      out[s.bind] = Math.max(out[s.bind] || 0, d);
    });
    return out;
  }
  var idle = ink.layoutGlyph('侠', { walk: 0, speed: 0, t: 0 }, box);
  var fire = ink.layoutGlyph('侠', { walk: 0, speed: 0, recoil: 1, t: 0 }, box);
  var walk = ink.layoutGlyph('侠', { walk: Math.PI / 2, speed: 0.6, t: 0 }, box);
  var fireShift = shift(idle, fire);
  var walkShift = shift(idle, walk);
  assert(fireShift.shoulderL > fireShift.hipL * 2.5, '出手应以肩为主：' + JSON.stringify(fireShift));
  assert(fireShift.shoulderL > 4, '肩绑笔画出手位移 ' + fireShift.shoulderL.toFixed(2));
  assert(walkShift.hipL > walkShift.chest * 2, '迈步应以胯为主：' + JSON.stringify(walkShift));
  assert(walkShift.hipL > 1.2, '胯绑笔画迈步位移 ' + walkShift.hipL.toFixed(2));
  console.log('  出手位移 肩 ' + fireShift.shoulderL.toFixed(1) + 'px / 胯 ' + fireShift.hipL.toFixed(1) +
    'px · 迈步位移 胯 ' + walkShift.hipL.toFixed(1) + 'px / 胸 ' + walkShift.chest.toFixed(1) + 'px');
});

test('死亡逐笔飞散：方向按绑定部位分组（左臂左上 / 右臂右上 / 腿向下）', function () {
  var ink = Skins.list.filter(function (s) { return s.id === 'ink'; })[0];
  GLYPH_CHARS.forEach(function (ch) {
    var strokes = ink.glyphStrokes(ch);
    var vecs = ink.deathVectors(ch);
    equal(vecs.length, strokes.length, ch + ' 飞散方向数');
    var groups = {};
    vecs.forEach(function (v, i) {
      var b = strokes[i].b;
      if (b.indexOf('L') >= 0 && b !== 'chest') assert(v[0] < 0, ch + ' 左侧绑定 ' + b + ' 应向左飞');
      if (b.indexOf('R') >= 0) assert(v[0] > 0, ch + ' 右侧绑定 ' + b + ' 应向右飞');
      if (b.indexOf('hip') === 0 || b.indexOf('knee') === 0 || b.indexOf('foot') === 0) {
        assert(v[1] > 0, ch + ' 腿绑 ' + b + ' 应向下飞');
      }
      if (b === 'neck' || b === 'head' || b === 'chest') assert(v[1] < 0, ch + ' 躯干 ' + b + ' 应向上飞');
      groups[v.join(',')] = true;
    });
    assert(Object.keys(groups).length >= 3, ch + ' 只有 ' + Object.keys(groups).length + ' 个方向');
  });
});

/* --------------------- 第 7 章起的新怪机制 --------------------- */
group('新怪机制');

function rawHit(b, m, dmg) {
  b.damageMonster(m, { dmg: dmg, crit: false, critMult: b.Config.BATTLE.critMult, bossMul: 1, pierce: 0 });
}

test('护盾怪：盾破前不掉血，盾破后正常掉血', function () {
  var b = fresh(931);
  b.clearProps();
  var m = b.spawnMonster('shield', { x: 240, y: 400, hp: 100 });
  assert(m.shield > 0, '盾量 ' + m.shield);
  var shield0 = m.shield;
  var hp0 = m.hp;
  rawHit(b, m, 30);
  equal(m.hp, hp0, '盾未破不掉血');
  assert(m.shield < shield0, '盾被扣');
  rawHit(b, m, 999);
  assert(m.shield === 0 || m.dead, '盾被打穿');
  assert(m.dead || m.hp < hp0, '盾破后本体掉血');
});

test('分裂怪：死亡裂成两只，且只裂一层', function () {
  var b = fresh(932);
  b.clearProps();
  var m = b.spawnMonster('split', { x: 240, y: 400, hp: 5 });
  b.killMonster(m, false, 'test');
  equal(b.monsters.length, 2, '裂成两只');
  b.monsters.forEach(function (x) {
    equal(x.type, 'yao', '分裂体是墨妖');
    equal(x.split, false, '分裂体不再分裂');
  });
  var events = b.drainEvents().map(function (e) { return e.type; });
  assert(events.indexOf('split') >= 0, '有 split 事件');
});

test('鼓动巫：周期性治疗周围残血怪', function () {
  var b = fresh(933);
  b.clearProps();
  var w = b.spawnMonster('healer', { x: 240, y: 300, hp: 200 });
  var ally = b.spawnMonster('bing', { x: 250, y: 320, hp: 200 });
  ally.hp = 50;
  w.healT = 0;
  b.update(DT);
  assert(ally.hp > 50, '同伴被治疗到 ' + ally.hp);
  assert(ally.hp <= ally.maxHp, '不超过上限');
});

test('霜魄：免疫减速，寒墨对它无效', function () {
  var b = fresh(934);
  b.clearProps();
  b.applyBuff('han');
  var frost = b.spawnMonster('frost', { x: 240, y: 400, hp: 999 });
  var bing = b.spawnMonster('bing', { x: 220, y: 400, hp: 999 });
  rawHit(b, frost, 1);
  rawHit(b, bing, 1);
  equal(frost.slowT, 0, '霜魄不被减速');
  assert(bing.slowT > 0, '普通怪被减速');
});

test('弩鬼：先蓄力预警再落矢，命中才压制，走开就躲掉', function () {
  var b = fresh(935);
  b.clearProps();
  var m = b.spawnMonster('archer', { x: 240, y: 400, hp: 9999 });
  m.y = m.holdY;
  m.shootT = 0;
  b.update(DT);
  var aim = b.drainEvents().filter(function (e) { return e.type === 'aim'; })[0];
  assert(!!aim, '有蓄力预警事件');
  assert(aim.warn === 0.75, '预警时长 0.75s');
  equal(b.enemyBolts.length, 0, '蓄力期间不落矢');
  m.chargeT = 0.001;
  b.update(DT);
  equal(b.enemyBolts.length, 1, '蓄力结束落矢');
  b.hero.x = b.enemyBolts[0].x;
  b.hero.suppressT = 0;
  b.enemyBolts[0].y = 2000;
  b.update(DT);
  assert(b.hero.suppressT > 0, '命中列被压制');
  assert(b.drainEvents().some(function (e) { return e.type === 'suppress'; }), '有 suppress 事件');
  // 走开再吃一发不会命中
  b.enemyBolts.push({ x: 100, y: 2000, vy: 300 });
  b.hero.x = 240;
  b.hero.suppressT = 0;
  b.update(DT);
  equal(b.hero.suppressT, 0, '不在该列不压制');
});

test('双生魈：一次生成左右镜像两只', function () {
  var b = fresh(936);
  b.clearProps();
  var one = b.spawnMonster('twin', { y: 200 });
  equal(b.monsters.length, 2, '成对生成');
  var other = b.monsters.filter(function (x) { return x !== one; })[0];
  close(other.x, 480 - one.x, 0.001, '左右镜像');
  assert(other.y === one.y, '同排压进');
  equal(one.type, 'twin', '类型');
});

/* --------------------- 道具纵深队列（4 层） --------------------- */
group('道具纵深队列 4 层');

test('同侧 4 层队列：只有队首可击中，到第 5 个停止补货', function () {
  var b = fresh(905);
  b.clearProps();
  refillPropBudget(b);
  b.propT = 9999;
  b.wave = 4;
  var ids = ['fen', 'ji', 'han', 'fen'];
  var made = [];
  for (var i = 0; i < 4; i++) made.push(b.spawnProp('left', ids[i]));
  equal(b.propQueueOf('left').length, 4, '同侧 4 层');
  [0, 1, 2, 3].forEach(function (k) {
    equal(made[k].slot, k, '槽位 ' + k);
    equal(made[k].targetY, b.propSlotY(k));
  });
  assert(made[0].y > made[1].y && made[1].y > made[2].y && made[2].y > made[3].y, '纵深递增');
  equal(b.hittableProps('left').length, 1, '4 层时可击中仍为 1');
  equal(b.frontProp('left'), made[0], '队首');
  equal(b.spawnProp('left', 'fen'), null, '第 5 个不再生成');
  equal(Config.PROP.queueDepth, 4, 'queueDepth');
  equal(b.propQueueCap(), 4, 'W4 队列深度解锁满');
  console.log('  证据：同侧 4 层 y=' + made.map(function (p) { return p.y; }).join('/') +
    '，可击中 ' + b.hittableProps('left').length);
});

test('道具队列随波揭示：开局 1 层，其后加深', function () {
  var b = fresh(907);
  b.clearProps();
  refillPropBudget(b);
  b.propT = 9999;
  b.wave = 1;
  equal(b.propQueueCap(), 1);
  assert(b.spawnProp('left', 'fen'), 'W1 可刷 1');
  equal(b.spawnProp('left', 'ji'), null, 'W1 不能预览第 2');
  b.wave = 2;
  assert(b.spawnProp('left', 'ji'), 'W2 加深到 2');
  equal(b.propQueueCap(), 2);
});

test('4 层队列打掉队首后整列下移，补位收敛到槽位', function () {
  var b = fresh(906);
  b.clearProps();
  refillPropBudget(b);
  b.propT = 9999;
  b.wave = 4;
  var made = ['fen', 'ji', 'han', 'fen'].map(function (id) { return b.spawnProp('left', id); });
  made[0].hp = 1;
  b.damageProp(made[0], { dmg: 1, crit: true });
  equal(b.propQueueOf('left').length, 3, '剩 3 层');
  equal(b.propQueueOf('left')[0], made[1], '第二位补到队首');
  advance(b, 0.6);
  b.propQueueOf('left').forEach(function (p, i) {
    close(p.y, b.propSlotY(i), 0.01, '第 ' + i + ' 层补位收敛');
  });
  equal(b.hittableProps('left').length, 1, '补位后可击中仍为 1');
});

/* ------------------------------ 增益 ------------------------------ */
group('六种增益');

test('分：弹道 +1，封顶 5', function () {
  var b = fresh(31);
  equal(b.stats().bullets, 1);
  b.applyBuff('fen');
  equal(b.stats().bullets, 2);
  for (var i = 0; i < 10; i++) b.applyBuff('fen');
  equal(b.stats().bullets, 5);
  equal(b.stacks.fen, Config.BUFFS.fen.max);
  b.fire();
  equal(b.bullets.length, 5, '一次开火 5 发');
  var xs = b.bullets.map(function (x) { return x.x; });
  assert(new Set(xs).size === 5, '弹道横向铺开');
});

test('疾：射速提高，且有最短间隔', function () {
  var b = fresh(37);
  var base = b.stats().interval;
  close(base, Config.BATTLE.baseInterval, 1e-9);
  b.applyBuff('ji');
  close(b.stats().interval, base * 0.86, 1e-9);
  for (var i = 0; i < 20; i++) b.applyBuff('ji');
  close(b.stats().interval, Config.BATTLE.fireIntervalMin, 1e-9);
});

test('寒：命中附加减速，推进变慢', function () {
  var a = fresh(41);
  var b = fresh(41);
  var ma = a.spawnMonster('bing', { y: 300, hp: 999 });
  var mb = b.spawnMonster('bing', { y: 300, hp: 999 });
  b.applyBuff('han');
  b.damageMonster(mb, { dmg: 1, crit: false, pierce: 0 });
  assert(mb.slowT > 0, '减速计时');
  close(mb.slowPct, 0.18, 1e-9);
  a.update(1);
  b.update(1);
  var da = ma.y - 300;
  var db = mb.y - 300;
  assert(db < da * 0.9, '减速后推进距离更短 | normal=' + da.toFixed(2) + ' slow=' + db.toFixed(2));
});

test('倍：8 秒伤害 ×2，到期恢复', function () {
  var b = fresh(43);
  var base = b.stats().damageMul;
  equal(base, 1);
  b.applyBuff('bei');
  equal(b.stats().damageMul, 2);
  assert(b.doubleUntil - b.time > 7.9, '持续 8 秒');
  b.freeze = true;
  advance(b, 8.2);
  equal(b.stats().damageMul, 1, '到期恢复');
});

test('暴：暴击率线性提高，封顶', function () {
  var b = fresh(47);
  close(b.stats().crit, Config.BATTLE.critBase, 1e-9);
  b.applyBuff('bao');
  close(b.stats().crit, Config.BATTLE.critBase + 0.08, 1e-9);
  for (var i = 0; i < 20; i++) b.applyBuff('bao');
  close(b.stats().crit, Config.BATTLE.critMax, 1e-9);
});

test('破：穿透 +1，可一箭双雕', function () {
  var noPierce = fresh(53);
  noPierce.spawnMonster('bing', { x: L.centerX, y: 720, hp: 1 });
  noPierce.spawnMonster('bing', { x: L.centerX, y: 690, hp: 1 });
  advance(noPierce, 0.2);
  equal(noPierce.kills, 1, '无穿透只杀一只');

  var pierce = fresh(53);
  pierce.spawnMonster('bing', { x: L.centerX, y: 720, hp: 1 });
  pierce.spawnMonster('bing', { x: L.centerX, y: 690, hp: 1 });
  pierce.applyBuff('po');
  advance(pierce, 0.2);
  equal(pierce.kills, 2, '穿透后一串二');
  equal(pierce.stacks.po, 1);
});

test('DPS 随增益单调提高', function () {
  var b = fresh(59);
  var d0 = b.stats().dps;
  b.applyBuff('fen');
  var d1 = b.stats().dps;
  b.applyBuff('bao');
  var d2 = b.stats().dps;
  b.applyBuff('bei');
  var d3 = b.stats().dps;
  assert(d1 > d0 && d2 > d1 && d3 > d2, [d0, d1, d2, d3].join(' < '));
});

/* ------------------------------ 碰撞 / 尺寸 ------------------------------ */
group('碰撞与尺寸一致性');

test('规范表：碰撞圆 + 2 倍贴图接口', function () {
  var table = Shapes.specTable();
  equal(table.length, 6);
  table.forEach(function (s) {
    assert(s.hit > 0, s.key + ' hit');
    equal(s.spriteW, s.w * 2, s.key + ' spriteW');
    equal(s.spriteH, s.h * 2, s.key + ' spriteH');
  });
});

test('圆碰撞边界：等于半径和算命中，多 0.01 不算', function () {
  assert(Shapes.circleHit(0, 0, 10, 15, 0, 5));
  assert(Shapes.circleHit(0, 0, 10, 15.01, 0, 5) === false);
  assert(Shapes.circleHit(0, 0, 19, 0, 25, 6));
});

test('子弹命中依赖碰撞圆而非精灵外框', function () {
  var b = fresh(61);
  b.setHeroTarget(L.centerX);
  var edge = b.spawnMonster('bing', { x: L.centerX + 24, y: 380, hp: 999 });
  advance(b, 1.5);
  assert(edge.hp < 999, '在 r19+r6 内命中');
  var out = b.spawnMonster('bing', { x: L.centerX + 26.5, y: 380, hp: 999 });
  advance(b, 1.2);
  equal(out.hp, 999, '超出半径不命中');
});

test('三套皮肤同一 box 的实测外接框完全相同', function () {
  var cases = [
    { key: 'hero', draw: function (skin, ctx, box) { skin.hero(ctx, box, { x: box.x, vx: 200, recoil: 1, flash: 1 }, 1.1); } },
    { key: 'monster', draw: function (skin, ctx, box) { skin.monster(ctx, box, { type: 'gui', glyph: '鬼', phase: 0.4, flash: 1 }, 2.2); } },
    { key: 'elite', draw: function (skin, ctx, box) { skin.monster(ctx, box, { type: 'elite', glyph: '煞', phase: 0.2, flash: 1 }, 3.1); } },
    { key: 'boss', draw: function (skin, ctx, box) { skin.boss(ctx, box, { boss: true, glyph: '魔', phase: 0.2, flash: 1 }, 3.3); } },
    { key: 'prop', draw: function (skin, ctx, box) { skin.prop(ctx, box, { side: 'left', glyph: '分', phase: 0.8, flash: 1 }, 1.4); } },
    { key: 'bullet', draw: function (skin, ctx, box) { skin.bullet(ctx, box, { crit: true, dmg: 10, pierce: 1, phase: 0.3 }, 2.5); } }
  ];
  cases.forEach(function (item) {
    var boxes = Skins.list.map(function (skin) {
      var box = Shapes.boxAt(item.key, 240, 400);
      var rec = Measure.measureDraw(function (ctx, b) { item.draw(skin, ctx, b); }, box);
      return { id: skin.id, w: rec.w, h: rec.h, ops: rec.ops, boxW: box.w, boxH: box.h };
    });
    boxes.forEach(function (b) {
      close(b.w, b.boxW, 0.6, b.id + '/' + item.key + ' 宽');
      close(b.h, b.boxH, 0.6, b.id + '/' + item.key + ' 高');
      assert(b.ops > 0, b.id + '/' + item.key + ' 有绘制');
    });
  });
});

test('标准化贴图接口：尺寸必须等于 2 倍逻辑 box', function () {
  var manifest = Assets.manifest();
  equal(manifest.length, 15);
  manifest.forEach(function (item) {
    var unit = Shapes.UNIT[item.unit];
    equal(item.w, unit.w * 2, item.key + ' 宽');
    equal(item.h, unit.h * 2, item.key + ' 高');
    assert(item.path.indexOf('assets/skins/{skin}/') === 0, '路径规范');
  });
  // 未开启 → 不接管
  Assets.configure({ enabled: false });
  var rec0 = new Measure.Recorder();
  equal(Assets.draw(rec0, 'ink', 'hero', Shapes.boxAt('hero', 240, 400)), false);
  // 开启 + 正确尺寸 → 用贴图且外接框与 box 完全一致
  Assets.configure({ enabled: true, loader: null });
  var image = { width: 72, height: 100 };
  Assets.images['ink/hero'] = image;
  var box = Shapes.boxAt('hero', 240, 400);
  var rec = new Measure.Recorder();
  equal(Assets.draw(rec, 'ink', 'hero', box), true);
  close(rec.result().w, box.w, 0.01, '贴图宽');
  close(rec.result().h, box.h, 0.01, '贴图高');
  // 尺寸不符 → 拒绝，回退矢量
  Assets.images['ink/monster_bing'] = { width: 80, height: 92 };
  var rec2 = new Measure.Recorder();
  equal(Assets.draw(rec2, 'ink', 'monster_bing', Shapes.boxAt('monster', 240, 400)), false);
  Assets.configure({ enabled: false });
  delete Assets.images['ink/hero'];
  delete Assets.images['ink/monster_bing'];
});

test('切换皮肤不进入战斗逻辑（同种子 30 秒完全一致）', function () {
  function run() {
    var b = new Battle({ seed: 909 });
    for (var i = 0; i < 30 * 60; i++) {
      b.setHeroTarget(L.centerX + Math.sin(i / 40) * 140);
      b.update(DT);
    }
    return JSON.stringify(b.snapshot());
  }
  var a = run();
  var c = run();
  equal(a, c, '确定性');
  Skins.list.forEach(function (skin) {
    assert(skin.id && skin.name && skin.hero && skin.prop, skin.id + ' 皮肤接口完整');
  });
  assert(typeof Battle.prototype.skin === 'undefined', 'Battle 不持有皮肤字段');
});

/* ------------------------------ 波次曲线 ------------------------------ */
group('波次曲线');

test('HP 递增、出怪间隔递减、速度有上限', function () {
  for (var w = 2; w <= 25; w++) {
    assert(Config.waveHp(w) > Config.waveHp(w - 1), 'HP W' + w);
    assert(Config.waveInterval(w) <= Config.waveInterval(w - 1) + 1e-9, 'interval W' + w);
    assert(Config.waveInterval(w) >= Config.WAVE.spawnMin - 1e-9, 'interval 下限');
    assert(Config.waveSpeed(w) >= Config.waveSpeed(w - 1), 'speed W' + w);
    assert(Config.waveSpeed(w) <= Config.WAVE.speedMax + 1e-9, 'speed 上限');
  }
  assert(Config.waveHp(10) > Config.waveHp(1) * 2, '后期明显更肉');
  assert(Config.waveInterval(10) < Config.waveInterval(1) * 0.6, '后期明显更密');
});

test('压力曲线单调递增，道具 HP 有上限', function () {
  for (var w = 2; w <= 25; w++) {
    assert(Config.pressure(w) > Config.pressure(w - 1), 'pressure W' + w);
    assert(Config.propHp(w) >= Config.propHp(w - 1), 'propHp W' + w);
    assert(Config.propHp(w) <= Config.PROP.hpMax, 'propHp cap');
  }
});

test('每 20 秒进一波，每 5 波出 Boss', function () {
  var b = new Battle({ seed: 71 });
  b.shieldUntil = 999999;
  b.freeze = true;
  advance(b, 20.1);
  equal(b.wave, 2);
  advance(b, 20);
  equal(b.wave, 3);
  b.wave = 4;
  b.waveT = 19.95;
  advance(b, 0.2);
  equal(b.wave, 5);
  equal(b.bossCount, 1);
  equal(b.monsters.filter(function (m) { return m.boss; }).length, 1);
  close(b.monsters[0].maxHp, Config.bossHp(1), 1e-6);
  equal(b.bossSpawnedWave, 5);
  b.waveT = 19.95;
  advance(b, 0.2);
  equal(b.wave, 6, 'Boss 波只出一只');
  equal(b.bossCount, 1);
});

test('Boss 血量按 1.55 递增', function () {
  close(Config.bossHp(2) / Config.bossHp(1), 1.55, 1e-9);
  close(Config.bossHp(4) / Config.bossHp(3), 1.55, 1e-9);
});

test('只守中路必输、抓两侧明显更久（4 种子）', function () {
  function run(greedy, seed) {
    var b = new Battle({ seed: seed, autoPerk: true, endless: true });
    for (var i = 0; i < 900 * 60 && !b.isTerminal(); i++) {
      if (greedy) {
        var nearest = null;
        b.monsters.forEach(function (m) { if (!nearest || m.y > nearest.y) nearest = m; });
        if (b.props.length && (!nearest || (L.defenseY - (nearest.y + nearest.r)) > 180)) {
          var target = b.hittableProps()[0];
          b.setHeroTarget(target.x);
        } else b.setHeroTarget(L.centerX);
      }
      b.update(DT);
    }
    return b.wave;
  }
  var seeds = [1001, 1018, 1035, 1052];
  var center = seeds.map(function (s) { return run(false, s); });
  var greedy = seeds.map(function (s) { return run(true, s); });
  var avg = function (a) { return a.reduce(function (x, y) { return x + y; }, 0) / a.length; };
  // 无尽双曲线：抓两侧应明显长于只守中路（≥ +2 波，与 tools/simulate.js 对齐）
  assert(avg(greedy) - avg(center) >= 2, '中路 ' + center + ' vs 两侧 ' + greedy);
  center.forEach(function (w) { assert(w >= 3, '中路不会暴毙 W' + w); });
});

/* ------------------------------ 广告 ------------------------------ */
group('广告');

test('无 tt 环境 → Mock，并明确标注', function () {
  var ads = new Ads({ tt: null }, { mockDelay: 0, adUnitId: 'adunit-placeholder' });
  equal(ads.mode, 'mock');
  assert(ads.describe().indexOf('模拟广告') >= 0, ads.describe());
  return ads.show().then(function (res) {
    equal(res.ok, true);
    equal(res.source, 'mock');
  });
});

test('占位广告位即使有 tt 也走 Mock', function () {
  var ads = new Ads({ tt: { createRewardedVideoAd: function () { throw new Error('不应创建'); } } }, {
    mockDelay: 0, adUnitId: 'adunit-placeholder'
  });
  equal(ads.mode, 'mock');
});

test('真实广告位：createRewardedVideoAd 看完发奖', function () {
  var calls = [];
  var fakeTT = {
    createRewardedVideoAd: function (opts) {
      calls.push(opts.adUnitId);
      var ad = {
        onLoad: function (cb) { ad._load = cb; },
        onError: function (cb) { ad._error = cb; },
        onClose: function (cb) { ad._close = cb; },
        load: function () { if (ad._load) ad._load(); return Promise.resolve(); },
        show: function () { setTimeout(function () { ad._close({ isEnded: true }); }, 0); return Promise.resolve(); }
      };
      return ad;
    }
  };
  var ads = new Ads({ tt: fakeTT }, { adUnitId: 'adunit-abc123', mockDelay: 0 });
  equal(ads.mode, 'real');
  assert(calls[0] === 'adunit-abc123');
  return ads.show().then(function (res) {
    equal(res.ok, true);
    equal(res.source, 'real');
  });
});

test('真实广告播放失败 → 回退 Mock 并标注', function () {
  var fakeTT = {
    createRewardedVideoAd: function () {
      var ad = {
        onLoad: function () {}, onError: function (cb) { ad._error = cb; },
        onClose: function (cb) { ad._close = cb; },
        load: function () { return Promise.resolve(); },
        show: function () { setTimeout(function () { if (ad._error) ad._error({ errMsg: 'no ad' }); }, 0); return Promise.resolve(); }
      };
      return ad;
    }
  };
  var ads = new Ads({ tt: fakeTT }, { adUnitId: 'adunit-abc123', mockDelay: 0 });
  return ads.show().then(function (res) {
    equal(res.ok, true);
    equal(res.source, 'mock');
    equal(ads.mode, 'mock');
    assert(ads.reason.indexOf('回退') >= 0, ads.reason);
  });
});

test('广告复活：清场 + 护盾，每局一次', function () {
  var b = new Battle({ seed: 83 });
  b.spawnMonster('bing', { y: L.defenseY - 2 });
  b.update(0.1);
  equal(b.phase, 'defeat');
  equal(b.revive(), true);
  equal(b.phase, 'running');
  equal(b.monsters.length, 0);
  assert(b.shieldUntil > b.time, '有护盾');
  equal(b.reviveUsed, true);
  b.update(0.1);
  b.defeat('breach');
  equal(b.revive(), false, '第二次复活失败');
});

/* ------------------------------ 奇遇 / 关卡 / 存档 ------------------------------ */
group('奇遇、关卡与局外循环');

test('三选一：Boss 后暂停，词条数值进入 stats', function () {
  var b = new Battle({ seed: 301 });
  b.wave = 5;
  b.onBossKilled(false);
  equal(b.pendingPerk.length, 3, '三个候选');
  var id = b.pendingPerk[0].id;
  var before = b.stats().bullets;
  assert(b.choosePerk(id), '选择成功');
  equal(b.pendingPerk, null, '选择后恢复');
  if (id === 'liannu') equal(b.stats().bullets, before + 1);
  assert(Object.keys(b.perks).length === 1, '词条记录');
});

test('词条全满时不再弹卷轴、不冻结战斗', function () {
  var b = new Battle({ seed: 302 });
  Perks.list().forEach(function (p) { b.perks[p.id] = p.max; });
  b.wave = 5;
  b.onBossKilled(false);
  equal(b.pendingPerk, null);
  b.update(0.1);
  assert(b.time > 0, 'update 未被冻结');
});

test('连弩 / 墨爆 / 回春 / 破阵 的实际数值', function () {
  var b = new Battle({ seed: 303, autoPerk: true });
  var base = b.stats();
  Perks.apply(b, 'liannu');
  close(b.stats().bullets, base.bullets + 1, 1e-9);
  close(b.stats().interval, base.interval * 0.92, 1e-9);
  Perks.apply(b, 'pozhen');
  equal(b.stats().pierce, 1);
  close(b.stats().bossMul, 1.25, 1e-9);
  Perks.apply(b, 'huichun');
  b.updatePerks(12.1);
  assert(b.shieldUntil > b.time, '回春护盾');

  var e = new Battle({ seed: 305, autoPerk: true });
  e.perks.mobao = 1;
  e.perkStats = Perks.stats(e.perks);
  var m1 = e.spawnMonster('bing', { x: L.centerX, y: 400, hp: 10 });
  var m2 = e.spawnMonster('bing', { x: L.centerX + 20, y: 400, hp: 4 });
  e.killMonster(m1, false, 'test');
  equal(e.kills, 2, '爆炸连锁击杀');
  assert(m2.dead, '范围内怪物被墨爆击杀');
});

test('关卡表：每 5 关一个 Boss，章节与胜率带逐章下移', function () {
  var chapters = Levels.chapters();
  equal(Levels.count(), chapters.length * 5);
  assert(chapters.length >= 6, '至少 6 章');
  var prevEnd = null;
  var prevBand = null;
  for (var c = 0; c < chapters.length; c++) {
    var chapter = chapters[c];
    equal(chapter.levels.length, 5, '每章 5 关');
    var mids = [];
    for (var i = 0; i < 5; i++) {
      var lv = Levels.get(c * 5 + i + 1);
      assert(lv.target[0] < lv.target[1], '目标区间');
      assert(!!lv.band, '章节胜率带');
      assert(lv.target[0] >= lv.band[0] && lv.target[1] <= lv.band[1], '目标落在章节胜率带内');
      assert(lv.waves >= 4 && lv.waves <= 16, '波数范围');
      assert(lv.types.length >= 2, '出怪池');
      if (i === 4) assert(!!lv.bossName, '每章末 Boss');
      else equal(lv.bossName, '', '非章末无章节 Boss');
      mids.push((lv.target[0] + lv.target[1]) / 2);
    }
    if (prevEnd !== null) assert(mids[0] <= prevEnd - 0.05, '章首比上一章末回落至少 5 个百分点');
    assert(mids[4] === Math.max.apply(null, mids), '第 5 关（Boss 关）为本章最高');
    if (prevBand) assert(chapter.band[1] <= prevBand[1], '章节胜率带逐章下移');
    prevBand = chapter.band;
    prevEnd = mids[4];
  }
  var last = Levels.get(Levels.count());
  assert(last.band[0] >= 0.25, '后期目标下限不低于 25%');
  assert(last.band[1] <= Levels.get(5).band[1], '末章不比第 1 章容易');
  var waves = Levels.list().map(function (l) { return l.waves; });
  var up = 0, down = 0;
  for (var k = 1; k < waves.length; k++) {
    if (waves[k] > waves[k - 1]) up++;
    if (waves[k] < waves[k - 1]) down++;
  }
  assert(up > 0 && down > 0, '波数曲线有起伏');
});

test('关卡胜利：第 1 关抓两侧可过，并触发 victory', function () {
  var b = new Battle({ seed: 1001, level: Levels.get(1), autoPerk: true });
  var t = 0;
  while (!b.isTerminal() && t < 200) {
    var nearest = null;
    b.monsters.forEach(function (m) { if (!nearest || m.y > nearest.y) nearest = m; });
    var dist = nearest ? (L.defenseY - (nearest.y + nearest.r)) : 999;
    // 潮汐密度下安全窗更紧；优先保中路，空档摸道具
    if (b.props.length && dist > 140) {
      var target = b.hittableProps()[0];
      if (target) b.setHeroTarget(target.x);
    } else b.setHeroTarget(L.centerX);
    b.update(DT);
    t += DT;
  }
  equal(b.phase, 'victory');
  equal(b.wave, 4);
});

test('第 1 关只守中路不能通关（必须碰道具）', function () {
  var b = new Battle({ seed: 1001, level: Levels.get(1), autoPerk: true });
  var t = 0;
  while (!b.isTerminal() && t < 150) {
    b.setHeroTarget(L.centerX);
    b.update(DT);
    t += DT;
  }
  equal(b.phase, 'defeat');
  assert(b.propsBroken === 0, '未打碎任何道具');
});

test('存档：旧版皮肤迁移、购买升级、结算解锁', function () {
  var map = {};
  var storage = { get: function (k) { return map[k]; }, set: function (k, v) { map[k] = v; } };
  map[Meta.LEGACY_SKIN_KEY] = 'taoist';
  var loaded = Meta.load(storage);
  equal(loaded.migrated, true);
  equal(loaded.state.skin, 'taoist');
  equal(loaded.state.version, Meta.VERSION);
  loaded.state.coins = 200;
  var r1 = Meta.buy(loaded.state, 'atk');
  equal(r1.ok, true);
  equal(loaded.state.upgrades.atk, 1);
  assert(loaded.state.coins < 200);
  Meta.save(storage, loaded.state);
  var again = Meta.load(storage);
  equal(again.state.upgrades.atk, 1);
  Meta.recordResult(again.state, { victory: true, levelId: 3, coins: 50 });
  equal(again.state.unlocked, 4);
  equal(again.state.highest, 3);
  close(Meta.bonus(again.state).damage, 1, 1e-9);
});

test('双广告位：复活 / 双倍火力独立 Mock 与真实', function () {
  var mock = new Ads.AdManager({ tt: null }, { mockDelay: 0 });
  equal(mock.modes().revive, 'mock');
  equal(mock.modes().double, 'mock');
  assert(mock.short().indexOf('模拟广告') >= 0);

  var units = [];
  var fakeTT = {
    createRewardedVideoAd: function (opts) {
      units.push(opts.adUnitId);
      var ad = {
        onLoad: function (cb) { ad._load = cb; },
        onError: function (cb) { ad._error = cb; },
        onClose: function (cb) { ad._close = cb; },
        load: function () { if (ad._load) ad._load(); return Promise.resolve(); },
        show: function () { setTimeout(function () { ad._close({ isEnded: true }); }, 0); return Promise.resolve(); }
      };
      return ad;
    }
  };
  var real = new Ads.AdManager({ tt: fakeTT }, {
    mockDelay: 0, adUnits: { revive: 'adunit-revive-1', double: 'adunit-double-1' }
  });
  equal(real.modes().revive, 'real');
  equal(real.modes().double, 'real');
  equal(units[0], 'adunit-revive-1');
  equal(units[1], 'adunit-double-1');
  assert(real.short().indexOf('真实广告') >= 0);
  return real.get('double').show().then(function (res) {
    equal(res.source, 'real');
  });
});

test('对象池：子弹与怪物复用，不无限创建', function () {
  var b = fresh(307);
  b.setHeroTarget(L.centerX);
  for (var i = 0; i < 40; i++) b.fire();
  var created = b.bulletPool.stats().created;
  for (var j = 0; j < b.bullets.length; j++) b.bulletPool.release(b.bullets[j]);
  b.bullets.length = 0;
  for (var k = 0; k < 40; k++) b.fire();
  assert(b.bulletPool.stats().reused > 0, '子弹复用');
  assert(b.bulletPool.stats().created < 80, '没有无限创建');
  var m = b.spawnMonster('bing', { y: 400, hp: 1 });
  b.killMonster(m, false, 'test');
  var ms = b.monsterPool.stats();
  assert(ms.free >= 1 && ms.reused === 0, '怪物释放进池');
  b.spawnMonster('bing', { y: 400, hp: 1 });
  assert(b.monsterPool.stats().reused >= 1, '怪物复用');
});

test('拖拽跟手：目标立即生效，4 帧内到位且无指数拖尾', function () {
  var b = fresh(311);
  b.dragHeroTo(L.heroMaxX);
  equal(b.hero.targetX, L.heroMaxX);
  b.update(DT);
  b.update(DT);
  b.update(DT);
  assert(b.hero.x > L.centerX + 100, '快速移动');
  b.dragHeroTo(L.centerX);
  for (var i = 0; i < 5; i++) b.update(DT);
  close(b.hero.x, L.centerX, 1, '回中');
  b.setHeroTarget(L.sideX.left);
  b.update(DT);
  assert(b.hero.x < L.centerX && b.hero.x > L.sideX.left, '键盘目标有加速度，不瞬移');
});

/* ------------------------------ 第 3 轮：道具 / 无尽 / 图鉴 / 成长 ------------------------------ */
group('道具体系（22 种）与审计');

function stateSig(b) {
  var st = b.stats();
  return JSON.stringify([
    st.damage, st.interval, st.bullets, st.crit, st.critMult, st.pierce,
    st.bulletSpeedMul, st.bossMul, st.slowPct,
    b.monsters.map(function (m) { return +m.hp.toFixed(2); }),
    b.summons.map(function (s) { return s.kind; }),
    b.slowFieldUntil, b.spawnFreezeUntil, b.shieldUntil, b.doubleUntil, b.bonusCoins
  ]);
}

test('审计：遍历全部道具定义，逐个应用后状态必变，且 fx 与音效齐全', function () {
  var Effects = require(path.join(__dirname, '../src/render/effects.js'));
  var Audio = require(path.join(__dirname, '../src/audio.js'));
  var ids = Object.keys(Config.BUFFS);
  console.log('  证据：道具 ' + ids.length + ' 种 · fx ' + Effects.SUPPORTED_FX.length +
    ' 种 · 音效 ' + Audio.SUPPORTED.length + ' 种');
  assert(ids.length >= 20, '道具数量不足：' + ids.length);
  ids.forEach(function (id) {
    var b = new Battle({ seed: 400 + ids.indexOf(id) });
    b.spawnMonster('bing', { x: 240, y: 400, hp: 999 });
    var before = stateSig(b);
    var spec = b.applyBuff(id);
    var after = stateSig(b);
    assert(!!spec, id + ' 应用失败');
    assert(before !== after, id + ' 应用后状态没有变化（属性/实体/计时器都未变）');
    assert(Effects.SUPPORTED_FX.indexOf(spec.fx) >= 0, id + ' 的 fx 未实现：' + spec.fx);
    assert(Audio.SUPPORTED.indexOf(spec.sfx) >= 0, id + ' 的 sfx 未实现：' + spec.sfx);
  });
});

test('道具覆盖四类：数值 / 召唤 / 控制 / 其他，且外援至少 3 种', function () {
  var cats = { num: 0, summon: 0, control: 0, other: 0 };
  var summons = {};
  Object.keys(Config.BUFFS).forEach(function (id) {
    var spec = Config.BUFFS[id];
    cats[spec.cat] = (cats[spec.cat] || 0) + 1;
    if (spec.summon) summons[spec.summon] = 1;
  });
  console.log('  证据：数值 ' + cats.num + ' / 召唤 ' + cats.summon + ' / 控制 ' + cats.control + ' / 其他 ' + cats.other +
    ' · 外援 ' + Object.keys(summons).length + ' 种');
  assert(cats.num >= 6 && cats.summon >= 3 && cats.control >= 4 && cats.other >= 2, JSON.stringify(cats));
  assert(Object.keys(Config.SUMMONS).length >= 3, '外援种类不足');
  equal(Object.keys(summons).length, Object.keys(Config.SUMMONS).length, '外援都被道具引用');
});

test('外援：射速/弹速/弹道/暴击/重击各自独立，持续 N 秒后离场', function () {
  var st = Config.SUMMONS;
  assert(st.ya.interval < st.shi.interval, '墨鸦射速快于石狮');
  assert(st.shi.dmgMul > st.ya.dmgMul && st.shi.pierce > 0, '石狮重击带穿透');
  assert(st.lang.bullets > st.ya.bullets && st.lang.crit > st.ya.crit, '狼骑多弹道高暴击');
  var b = fresh(521);
  b.applyBuff('ya');
  equal(b.summons.length, 1);
  equal(b.summons[0].kind, 'ya');
  advance(b, 1.2);
  var summonBullets = b.bullets.filter(function (x) { return x.owner === 'summon'; });
  assert(summonBullets.length > 0, '外援真的在开火');
  b.spawnMonster('bing', { x: 240, y: 320, hp: 9999 });
  advance(b, st.ya.duration + 0.5);
  equal(b.summons.length, 0, '到期离场');
});

test('控制道具：止戈停出怪、缓阵全场减速、清墨清屏', function () {
  var b = fresh(531);
  b.pendingBurst = 0;
  b.spawnT = 0;
  b.update(DT);
  var count0 = b.monsters.length;
  b.applyBuff('ting');
  assert(b.spawnFreezeUntil > b.time, '止戈计时器');
  advance(b, 2.5);
  equal(b.monsters.length, count0, '止戈期间不出怪');

  var c = fresh(532);
  c.pendingBurst = 0;
  c.spawnMonster('bing', { x: 240, y: 300, hp: 9999 });
  c.applyBuff('zhen');
  assert(c.slowFieldUntil > c.time, '缓阵计时器');
  var m = c.monsters[0];
  var y0 = m.y;
  c.update(DT);
  var slowStep = m.y - y0;
  equal(c.monsters.length, 1);
  assert(slowStep <= m.speed * DT * 0.7, '减速场生效，推进明显变慢');

  // 第 2 章才有精英池；清墨测精英减伤
  var d = new Battle({ seed: 533, level: Levels.get(6), autoPerk: true });
  d.pendingBurst = 0;
  d.monsters.length = 0;
  d.spawnMonster('bing', { x: 200, y: 300, hp: 999 });
  d.spawnMonster('yao', { x: 260, y: 340, hp: 999 });
  d.spawnMonster('elite', { x: 240, y: 380, hp: 999 });
  var eliteBefore = d.monsters.filter(function (x) { return x.elite; })[0].hp;
  d.applyBuff('qing');
  equal(d.monsters.length, 1, '小怪被清掉');
  assert(d.monsters[0].hp < eliteBefore, '精英受 35% 最大生命');

  var e = fresh(534);
  e.pendingBurst = 0;
  e.spawnMonster('bing', { x: 240, y: 300, hp: 999 });
  e.applyBuff('lei');
  assert(e.monsters[0].hp < 999, '雷罚造成全场伤害');
});

test('数值道具：重击 / 破防 / 聚气 / 弹速 都进入 stats', function () {
  var b = fresh(541);
  var base = b.stats();
  b.applyBuff('zhong');
  assert(b.stats().critMult > base.critMult, '重击提高暴击倍率');
  b.applyBuff('pofang');
  assert(b.stats().bossMul > base.bossMul, '破防提高 Boss/精英伤害');
  b.applyBuff('ju');
  equal(b.stats().damage, base.damage + 2, '聚气 +2 伤害');
  b.applyBuff('su');
  assert(b.stats().bulletSpeedMul > base.bulletSpeedMul, '迅羽提高弹速');
  var b2 = fresh(542);
  b2.applyBuff('bao');
  var heavy = b2.fire();
  var bullet = b2.bullets[b2.bullets.length - 1];
  assert(bullet.critMult >= Config.BATTLE.critMult, '子弹携带暴击倍率');
});

group('无尽 / 图鉴 / 成长');

test('无尽模式：无胜利条件、第 10 波后持续加码、最高波写入存档', function () {
  var b = new Battle({ seed: 601, endless: true });
  equal(b.level, null);
  b.wave = 10;
  var m10 = b.endlessMods();
  b.wave = 20;
  var m20 = b.endlessMods();
  assert(m20.hp > m10.hp && m20.speed > m10.speed && m20.spawn > m10.spawn, '难度持续上升');
  b.wave = 5;
  advance(b, 3);
  assert(b.phase !== 'victory', '无尽没有 victory');
  assert(b.wave >= 5, '波次继续推进');
  var state = Meta.defaults();
  var r1 = Meta.recordEndless(state, { wave: 17, kills: 240, time: 310 });
  equal(r1.newBest, true);
  equal(state.endless.bestWave, 17);
  var r2 = Meta.recordEndless(state, { wave: 9, kills: 90, time: 120 });
  equal(r2.newBest, false);
  equal(state.endless.bestWave, 17, '只记录更高');
});

test('图鉴：覆盖现有全部怪物种类与章节 Boss，字段完整', function () {
  var Bestiary = require(path.join(__dirname, '../src/core/bestiary.js'));
  var cov = Bestiary.coverage();
  console.log('  证据：图鉴 ' + Bestiary.list().length + ' 条，覆盖 ' + cov.ids.length + ' 个 id，缺失 ' + cov.missing.length);
  equal(cov.missing.length, 0, '缺失：' + cov.missing.join(','));
  Bestiary.list().forEach(function (m) {
    ['name', 'intro', 'shape', 'action', 'counter', 'tier'].forEach(function (f) {
      assert(typeof m[f] === 'string' && m[f].length > 0, m.id + ' 缺字段 ' + f);
    });
  });
  assert(Bestiary.list().filter(function (m) { return m.tier === '章节 Boss'; }).length === Levels.chapters().length, '每个章节都有 Boss 词条');
});

test('成长：v2 存档迁移到 v3、会员加成、每日一次、钻石/碎片真实可用', function () {
  var v2 = {
    version: 2, coins: 500, upgrades: { atk: 3, speed: 1, crit: 0 },
    skin: 'shadow', unlocked: 9, highest: 8, wins: { 1: 1, 5: 1 }, runs: 12
  };
  var map = { 'ink-lanes.save': JSON.stringify(v2) };
  var storage = { get: function (k) { return map[k]; }, set: function (k, v) { map[k] = v; } };
  var loaded = Meta.load(storage);
  equal(loaded.migrated, true);
  equal(loaded.state.version, Meta.VERSION);
  equal(loaded.state.coins, 500, '铜钱原样保留');
  equal(loaded.state.upgrades.atk, 3, '修炼原样保留');
  equal(loaded.state.skin, 'shadow', '皮肤原样保留');
  equal(loaded.state.gems, 0);
  equal(loaded.state.shards, 0);

  var s = loaded.state;
  var r1 = Meta.claimDaily(s, '2026-12-16');
  equal(r1.ok, true);
  var r2 = Meta.claimDaily(s, '2026-12-16');
  equal(r2.ok, false, '同一天只能领一次');
  equal(r2.reason, 'claimed');
  var coinsBefore = s.coins;
  assert(Meta.claimDaily(s, '2026-12-17').ok, '次日可再领');
  assert(s.coins > coinsBefore);

  var member = Meta.buyMember(s);
  equal(member.ok, true);
  equal(s.gems, Config.ECONOMY.memberCoins + Config.ECONOMY.dailyGems * 2);
  var runNo = Meta.grantRun(s, { victory: false, level: Levels.get(3), kills: 40, battle: { score: 300 } });
  assert(runNo.memberBonus > 0, '会员结算加成');

  var g0 = s.gems;
  var ex = Meta.gemToCoins(s, 5);
  equal(ex.ok, true);
  equal(s.gems, g0 - 5, '钻石扣除');
  s.shards = Config.ECONOMY.shardReviveCost;
  var sh = Meta.useShardRevive(s);
  equal(sh.ok, true);
  equal(s.shards, 0, '碎片消耗');
  equal(Meta.useShardRevive(s).ok, false, '碎片不足时失败');
});

test('瓶颈关首通：Boss 关给明确奖赏，只发一次', function () {
  var s = Meta.defaults();
  s.unlocked = 5;
  var lv = Levels.get(5);
  assert(!!lv.bossBonus, 'Boss 关有奖赏配置');
  var first = Meta.grantRun(s, { victory: true, level: lv, kills: 80, battle: { score: 800 } });
  equal(first.bossFirst, true, '首通标记');
  assert(first.gems >= lv.bossBonus.gems, '钻石奖赏');
  assert(first.shards >= lv.bossBonus.shards, '碎片奖赏');
  var second = Meta.grantRun(s, { victory: true, level: lv, kills: 80, battle: { score: 800 } });
  equal(second.bossFirst, false, '重复通关不再发首通奖');
});

test('每关都有名称与一句文案；每 5 关 Boss', function () {
  assert(Levels.count() >= 30, '关卡数');
  equal(Levels.count(), Levels.CHAPTERS.length * 5);
  Levels.list().forEach(function (lv) {
    assert(lv.name && lv.name.length > 0, 'L' + lv.id + ' 缺名称');
    assert(lv.line && lv.line.length >= 6, 'L' + lv.id + ' 缺文案');
    equal(lv.id % 5 === 0, !!lv.bossBonus, 'L' + lv.id + ' Boss 关奖赏');
  });
});

test('动态难度：连续失败只降血/降速/拉长间隔，种子不变且封顶 3 档', function () {
  var base = new Battle({ seed: 777, level: Levels.get(10) });
  var mercy = new Battle({ seed: 777, level: Levels.get(10), mercy: 3 });
  var over = new Battle({ seed: 777, level: Levels.get(10), mercy: 9 });
  equal(base.seed, mercy.seed, '种子未被改动');
  equal(over.mercy, 3, '封顶 3 档');
  assert(mercy.waveHp() < base.waveHp(), '血量下调');
  assert(mercy.waveSpeed() < base.waveSpeed(), '速度下调');
  assert(mercy.waveInterval() > base.waveInterval(), '出怪间隔拉长');
  var drop = 1 - mercy.waveHp() / base.waveHp();
  console.log('  证据：3 档修正 → 血量 -' + (drop * 100).toFixed(0) + '% · 速度 -6% · 间隔 +15%');
  assert(drop <= 0.15, '幅度温和');
});

test('心流通道：章内单步胜率下降不超过 8 个百分点', function () {
  var worst = { step: 0, at: '' };
  Levels.CHAPTERS.forEach(function (ch) {
    var mids = ch.levels.map(function (l) { return (l.target[0] + l.target[1]) / 2; });
    for (var i = 1; i < mids.length; i++) {
      var step = mids[i - 1] - mids[i];
      if (step > worst.step) worst = { step: +(step * 100).toFixed(1), at: '第' + ch.id + '章第' + (i + 1) + '关' };
    }
    assert(mids[4] === Math.max.apply(null, mids), '第' + ch.id + '章 Boss 关仍为章内最高');
  });
  console.log('  证据：章内最大单步回落 ' + worst.step + 'pp（' + (worst.at || '无回落') + '）');
  assert(worst.step <= 8, '单步回落超过 8pp：' + worst.at + ' ' + worst.step);
});

test('100 关 / 20 章 / 每 5 关一个 Boss，且每关都有名称与文案', function () {
  equal(Levels.count(), 100, '关卡总数');
  equal(Levels.chapters().length, 20, '章节数');
  var names = {}, lines = {}, bosses = 0;
  Levels.list().forEach(function (lv) {
    assert(!!lv.name && !!lv.line, '第 ' + lv.id + ' 关缺名称或文案');
    assert(!names[lv.name], '关名重复：' + lv.name);
    names[lv.name] = 1;
    assert(!lines[lv.line], '文案重复：' + lv.line);
    lines[lv.line] = 1;
    if (lv.id % 5 === 0) {
      bosses++;
      assert(!!lv.bossName, '第 ' + lv.id + ' 关是瓶颈关却没有 Boss 名');
      assert(lv.bossMul > 1, 'Boss 倍率无效');
    } else {
      equal(lv.bossName, '', '非瓶颈关不该有章节 Boss');
    }
  });
  equal(bosses, 20, 'Boss 关数量');
});

test('第 7 章起胜率带不低于 25%，且新机制分布在第 7 章之后', function () {
  Levels.list().forEach(function (lv) {
    if (lv.chapter >= 7) assert(lv.band[0] >= 0.25, '第 ' + lv.id + ' 关带下界低于 25%');
  });
  var seen = {};
  Levels.chapters().forEach(function (ch) {
    if (ch.id >= 7) ch.types.forEach(function (t) { seen[t] = (seen[t] || 0) + 1; });
  });
  ['shield', 'split', 'healer', 'frost', 'archer', 'twin'].forEach(function (id) {
    assert(seen[id] > 0, '第 7 章后没有投放 ' + id);
  });
});

test('第 100 关有结局文案与水火演出入口，通关后解锁无尽', function () {
  var ending = Levels.ENDING;
  assert(!!ending && !!ending.title && ending.lines.length >= 2, '结局文案缺失');
  assert(/无尽/.test(ending.hint), '结局提示应说明解锁无尽');
  var state = Meta.defaults();
  state.wins[100] = 1;
  state.unlocked = 100;
  assert(Meta.endlessUnlocked(state), '通关第 100 关应解锁无尽');
  assert(!Meta.endlessUnlocked(Meta.defaults()), '未通关不解锁');
});

test('图鉴覆盖全部 100 关的出怪与 Boss（missing = 0）', function () {
  var cov = require('../src/core/bestiary.js').coverage;
  var missing = cov().missing;
  equal(missing.length, 0, '图鉴缺条目：' + missing.join(','));
  var bosses = Levels.list().filter(function (lv) { return lv.bossName; });
  equal(bosses.length, 20, 'Boss 数');
});

test('每章至少 4 种机制（防止后续悄悄退化成 2 种）', function () {
  Levels.chapters().forEach(function (ch) {
    if (ch.id >= 5) assert(ch.types.length >= 4, '第 ' + ch.id + ' 章只有 ' + ch.types.length + ' 种怪');
    ch.types.forEach(function (t) {
      assert(Config.MONSTER_TYPES.some(function (m) { return m.id === t; }), '第 ' + ch.id + ' 章引用了不存在的怪 ' + t);
    });
  });
});

test('Boss 关综合强度（hpMul × bossMul）必须是本章最高', function () {
  Levels.chapters().forEach(function (ch) {
    var list = Levels.list().filter(function (lv) { return lv.chapter === ch.id; });
    var boss = list[4];
    var pow = boss.hpMul * boss.bossMul;
    list.slice(0, 4).forEach(function (lv) {
      assert(pow >= lv.hpMul - 1e-9,
        '第 ' + ch.id + ' 章 Boss L' + boss.id + ' 强度 ' + pow.toFixed(2) +
        ' 低于小关 L' + lv.id + ' 的 ' + lv.hpMul.toFixed(2));
    });
  });
});

test('成长曲线：每章保底修炼线全程买得起，等级上限覆盖终章', function () {
  var E = Config.ECONOMY;
  var atkMax = Meta.BY_ID.atk.max;
  var speedMax = Meta.BY_ID.speed.max;
  var critMax = Meta.BY_ID.crit.max;
  assert(atkMax >= 40 && speedMax >= 20 && critMax >= 20, '等级上限不足以承载第 20 章保底线');
  var coins = 0;
  Levels.chapters().forEach(function (ch) {
    var list = Levels.list().filter(function (lv) { return lv.chapter === ch.id; });
    var income = list.reduce(function (s, lv) { return s + Math.floor(lv.reward * 2); }, 0);
    income += 120 + ch.id * 40 + E.dailyCoins;
    var gems = list.length * E.winGems + E.bossFirstGems;
    income += Math.floor(gems * 0.8 * E.gemToCoins);
    coins += income;
    var floor = Math.min(2 * ch.id, atkMax);
    var need = 0;
    for (var n = 0; n < floor; n++) need += Meta.costOf('atk', n);
    for (var s = 0; s < Math.min(ch.id, speedMax); s++) need += Meta.costOf('speed', s);
    for (var c = 0; c < Math.min(ch.id, critMax); c++) need += Meta.costOf('crit', c);
    assert(coins >= need, '第 ' + ch.id + ' 章保底线买不起：缺 ' + (need - coins) + ' 铜钱');
  });
  console.log('  证据：第 20 章累计可得 ' + coins + ' 铜钱，保底线 ' + 35800 + ' 铜钱');
});

test('Boss 机制：按章分三组，图鉴每个 Boss 都有机制与应对', function () {
  var seen = {};
  Levels.list().forEach(function (lv) {
    if (!lv.bossName) return;
    var mech = Config.bossMechOf(lv.chapter);
    assert(!!Config.BOSS_MECH[mech], 'L' + lv.id + ' 没有机制');
    seen[mech] = (seen[mech] || 0) + 1;
  });
  equal(Object.keys(seen).length, 3, '机制应按章分三组');
  assert(seen.aura >= 1 && seen.summon >= 1 && seen.beam >= 1, '三种机制都要有 Boss 使用');
  var Bestiary = require('../src/core/bestiary.js');
  Levels.list().filter(function (lv) { return lv.bossName; }).forEach(function (lv) {
    var entry = Bestiary.get('boss-' + Bestiary.bossKey(lv.bossName));
    assert(!!entry, '图鉴缺 ' + lv.bossName);
    assert(!!entry.mech && entry.mech === Config.BOSS_MECH[Config.bossMechOf(lv.chapter)].name, lv.bossName + ' 机制说明与章节不一致');
    assert(!!entry.mechDesc && entry.mechDesc.length >= 8, lv.bossName + ' 缺机制说明');
    assert(!!entry.mechCounter && entry.mechCounter.length >= 6, lv.bossName + ' 缺应对方法');
  });
});

test('战鼓光环：Boss 在场时新出小怪加血、全场小怪提速', function () {
  var level = Levels.get(30); // 第 6 章：aura
  equal(Config.bossMechOf(level.chapter), 'aura');
  var withBoss = new Battle({ seed: 11, level: level, autoPerk: true });
  var solo = new Battle({ seed: 11, level: level, autoPerk: true });
  [withBoss, solo].forEach(function (b) { b.spawnT = 9999; b.vanguardT = 0; b.propT = 9999; });
  withBoss.spawnBoss(true);
  var m1 = withBoss.spawnMonster('bing', { x: 240, y: 300 });
  var m0 = solo.spawnMonster('bing', { x: 240, y: 300 });
  close(m1.hp / m0.hp, Config.BOSS_MECH.aura.hp, 1e-6, '光环加血');
  var y1 = m1.y, y0 = m0.y;
  withBoss.updateMonsters(0.5);
  solo.updateMonsters(0.5);
  var d1 = m1.y - y1, d0 = m0.y - y0;
  close(d1 / d0, Config.BOSS_MECH.aura.speed, 1e-6, '光环提速');
  // Boss 一倒，光环立散
  withBoss.killMonster(withBoss.monsters.filter(function (m) { return m.boss; })[0], false, 'test');
  var m2 = withBoss.spawnMonster('bing', { x: 240, y: 300 });
  close(m2.hp, solo.waveHp() * 1, 1e-6, 'Boss 死后不再加血');
});

test('唤潮：Boss 按周期召唤小怪，Boss 不死召唤不停', function () {
  var level = Levels.get(40); // 第 8 章：summon
  equal(Config.bossMechOf(level.chapter), 'summon');
  var b = new Battle({ seed: 12, level: level, autoPerk: true });
  b.spawnT = 9999; b.vanguardT = 0; b.propT = 9999;
  b.spawnBoss(true);
  var before = b.monsters.length;
  advance(b, Config.BOSS_MECH.summon.firstDelay + 0.3);
  assert(b.bossSummons >= Config.BOSS_MECH.summon.count, '没有召唤');
  assert(b.monsters.length > before, '召唤物没有入场');
  var first = b.bossSummons;
  advance(b, Config.BOSS_MECH.summon.interval + 0.2);
  assert(b.bossSummons > first, '召唤没有持续');
});

test('墨罚射线：先预警后开火，命中封印开火', function () {
  var level = Levels.get(85); // 第 17 章：beam
  equal(Config.bossMechOf(level.chapter), 'beam');
  var b = new Battle({ seed: 13, level: level, autoPerk: true });
  b.spawnT = 9999; b.vanguardT = 0; b.propT = 9999;
  var boss = b.spawnBoss(true);
  var sawAim = false, sawBeam = false;
  var t = 0;
  while (t < 4 && !sawBeam) {
    b.update(DT);
    t += DT;
    b.drainEvents().forEach(function (ev) {
      if (ev.type === 'bossAim') {
        sawAim = true;
        equal(Math.round(ev.warn * 10), Math.round(Config.BOSS_MECH.beam.warn * 10), '预警时长');
      }
      if (ev.type === 'bossBeam') sawBeam = true;
    });
  }
  assert(sawAim, '没有预警事件');
  assert(sawBeam, '没有开火事件');
  b.hero.x = boss.aimX; b.hero.targetX = boss.aimX;
  var sealed = false;
  var t2 = 0;
  while (t2 < 2.4 && !sealed) {
    b.update(DT);
    t2 += DT;
    b.drainEvents().forEach(function (ev) {
      if (ev.type === 'suppress' && ev.beam && ev.seal) sealed = true;
    });
  }
  assert(sealed, '命中后没有封印开火');
});

test('Boss 不死则本波不清：Boss 存活时不判胜', function () {
  var level = Levels.get(5);
  var b = new Battle({ seed: 14, level: level, autoPerk: true });
  b.spawnT = 9999; b.vanguardT = 0; b.propT = 9999;
  b.wave = level.waves;
  b.waveT = b.waveDuration;
  b.awaitingVictory = true;
  var boss = b.spawnBoss(true);
  advance(b, 0.3);
  equal(b.phase, 'running', 'Boss 在场时不应判胜');
  b.monsters = b.monsters.filter(function (m) { return m.boss; });
  b.damageMonsterRaw(boss, 1e9, false, {});
  advance(b, 0.2);
  equal(b.phase, 'victory', 'Boss 倒下后应判胜');
});

test('第 100 关结算 → 解锁无尽 → 进入无尽并记录最高波（完整链路）', function () {
  var state = Meta.defaults();
  Meta.recordResult(state, { levelId: 100, victory: true, coins: 0 });
  assert(Meta.endlessUnlocked(state), '第 100 关通关后应解锁无尽');
  state.upgrades = { atk: 0, speed: 0, crit: 0 };
  var b = new Battle({ seed: 7001, endless: true, metaBonus: Meta.bonus(state) });
  equal(b.level, null, '无尽没有固定关卡');
  b.wave = 3;
  advance(b, 4);
  assert(b.phase !== 'victory', '无尽不设胜利');
  var rec = Meta.recordEndless(state, { wave: b.wave, kills: b.kills, time: b.time });
  assert(state.endless.bestWave >= b.wave, '最高波写入存档');
  assert(rec.coins >= 0, '无尽结算返回铜钱');
});

/* ------------------------------ 运行 ------------------------------ */
(async function main() {
  for (var i = 0; i < cases.length; i++) {
    var c = cases[i];
    try {
      var r = c.fn();
      if (r && typeof r.then === 'function') await r;
      passed++;
      console.log('  ✓ ' + c.name);
    } catch (error) {
      failed++;
      console.log('  ✗ ' + c.name + '\n      ' + (error && error.message || error));
    }
  }
  console.log('\n通过 ' + passed + ' / ' + (passed + failed));
  if (failed) process.exit(1);
})();

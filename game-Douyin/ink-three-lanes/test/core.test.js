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

test('中路出怪：全部落在中线 ±14 内', function () {
  var b = fresh(11);
  for (var i = 0; i < 40; i++) b.spawnMonster();
  equal(b.monsters.length, 40);
  b.monsters.forEach(function (m) {
    assert(Math.abs(m.x - L.centerX) <= L.centerSpread + 1e-6, '怪物 x=' + m.x);
    equal(m.y, L.spawnY, '从顶部外入场');
    equal(m.r, Shapes.UNIT.monster.hit, '碰撞半径固定');
  });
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
  b.propT = 9999;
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
});

test('打掉队首后整列下移补位并收敛到槽位', function () {
  var b = fresh(902);
  b.clearProps();
  b.propT = 9999;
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
  var bad = null;
  var maxLen = 0;
  for (var i = 0; i < 60 * 60 && !b.isTerminal(); i++) {
    if (i % 42 === 0) b.setHeroTarget([L.sideX.left, L.centerX, L.sideX.right][Math.floor(i / 42) % 3]);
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
    var b = new Battle({ seed: seed, autoPerk: true });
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

test('30 关 / 6 章，Boss 与目标胜率曲线有起伏', function () {
  equal(Levels.count(), 30);
  equal(Levels.chapters().length, 6);
  var prevEnd = null;
  var prevBand = null;
  for (var c = 0; c < 6; c++) {
    var chapter = Levels.chapters()[c];
    equal(chapter.levels.length, 5, '每章 5 关');
    var mids = [];
    for (var i = 0; i < 5; i++) {
      var lv = Levels.get(c * 5 + i + 1);
      assert(lv.target[0] < lv.target[1], '目标区间');
      assert(!!lv.band, '章节胜率带');
      assert(lv.target[0] >= lv.band[0] && lv.target[1] <= lv.band[1], '目标落在章节胜率带内');
      assert(lv.waves >= 4 && lv.waves <= 14, '波数范围');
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
  var last = Levels.get(30);
  assert(last.band[1] <= 0.50, '第 6 章最难');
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
  while (!b.isTerminal() && t < 150) {
    var nearest = null;
    b.monsters.forEach(function (m) { if (!nearest || m.y > nearest.y) nearest = m; });
    var safe = !nearest || (L.defenseY - (nearest.y + nearest.r)) > 180;
    if (b.props.length && safe) {
      var target = b.hittableProps()[0];
      b.setHeroTarget(target.x);
    } else b.setHeroTarget(L.centerX);
    b.update(DT);
    t += DT;
  }
  equal(b.phase, 'victory');
  equal(b.wave, 4);
});

test('存档：旧版皮肤迁移、购买升级、结算解锁', function () {
  var map = {};
  var storage = { get: function (k) { return map[k]; }, set: function (k, v) { map[k] = v; } };
  map[Meta.LEGACY_SKIN_KEY] = 'taoist';
  var loaded = Meta.load(storage);
  equal(loaded.migrated, true);
  equal(loaded.state.skin, 'taoist');
  equal(loaded.state.version, 2);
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

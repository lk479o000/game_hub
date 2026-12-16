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
  equal(table.length, 5);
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
  equal(manifest.length, 10);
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
    var b = new Battle({ seed: seed });
    for (var i = 0; i < 900 * 60 && !b.isTerminal(); i++) {
      if (greedy) {
        var nearest = null;
        b.monsters.forEach(function (m) { if (!nearest || m.y > nearest.y) nearest = m; });
        if (b.props.length && (!nearest || nearest.y < 400)) {
          var target = b.props[0];
          b.props.forEach(function (p) { if (p.life > target.life) target = p; });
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

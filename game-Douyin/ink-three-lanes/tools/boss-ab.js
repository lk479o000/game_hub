/**
 * Boss 机制 A/B：同一关、同一种子集，跑「机制开 / 机制关」与「优先 Boss / 先清小怪」两种打法。
 *
 * 用途：
 *   1) 证明 Boss 机制真实决定胜负（机制开关胜率差 ≥ 8pp）；
 *   2) 证明存在取舍（两种打法胜率不同，且机制越强差距越大）。
 *
 * 用法：node tools/boss-ab.js [每关种子数] [关卡范围] [输出 json]
 *   node tools/boss-ab.js 240 5-100 /tmp/boss-ab.json
 */
'use strict';

var fs = require('fs');
var path = require('path');
var Battle = require(path.join(__dirname, '../src/core/battle.js'));
var Levels = require(path.join(__dirname, '../src/core/levels.js'));
var Meta = require(path.join(__dirname, '../src/core/meta.js'));
var Config = require(path.join(__dirname, '../src/core/config.js'));
var Layout = require(path.join(__dirname, '../src/core/shapes.js')).LAYOUT;

var DT = 1 / 60;
var CAP = 400;
var PRIORITY = ['liannu', 'mobao', 'huichun', 'pozhen', 'zhuomo', 'jifeng', 'jinzhong'];

var SEEDS = Number(process.argv[2] || 240);
var range = (process.argv[3] || '5-100').split('-');
var FROM = Number(range[0]) || 5;
var TO = Number(range[1]) || 100;
var OUT = process.argv[4] || '';
var META_SHIFT = Number(process.argv[5] || 0);

function seedAt(id, i) {
  var x = (id * 977 + (i + 1) * 2654435761 + 12345) >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d);
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b);
  x ^= x >>> 16;
  return x >>> 0;
}

function choose(b) {
  if (!b.pendingPerk) return;
  var id = b.pendingPerk[0].id;
  for (var i = 0; i < PRIORITY.length; i++) {
    if (b.pendingPerk.some(function (p) { return p.id === PRIORITY[i]; })) { id = PRIORITY[i]; break; }
  }
  b.choosePerk(id);
}

function nearest(b, skipBoss) {
  var best = null;
  for (var i = 0; i < b.monsters.length; i++) {
    var m = b.monsters[i];
    if (!m || m.dead) continue;
    if (skipBoss && m.boss) continue;
    if (!best || m.y > best.y) best = m;
  }
  return best;
}

/** 满操作：安全时吃道具，危险时侧道拦截 */
function play(b, policy) {
  choose(b);
  if (b.pendingPerk) return;
  var boss = b.liveBoss ? b.liveBoss() : null;
  var m = nearest(b, false);
  var mNoBoss = nearest(b, true);
  var gap = m ? (Layout.defenseY - (m.y + m.r)) : 999;
  // 保命优先：任何怪贴到防线 150px 内先拦
  if (m && gap < 150) {
    b.setHeroTarget(m.x);
    return;
  }
  // 安全时吃道具（两种打法都吃，保证只比较「先打谁」）
  if (policy === 'minionFirst' && boss && mNoBoss) {
    b.setHeroTarget(mNoBoss.x);
    return;
  }
  if (b.props.length && gap > 220) {
    b.setHeroTarget(b.hittableProps()[0].x);
    return;
  }
  if (policy === 'bossFirst' && boss) {
    b.setHeroTarget(boss.x);
    return;
  }
  if (policy === 'minionFirst' && mNoBoss) {
    b.setHeroTarget(mNoBoss.x);
    return;
  }
  if (m && gap < 300 && Math.abs(m.x - Layout.centerX) > 45) {
    b.setHeroTarget(m.x);
    return;
  }
  b.setHeroTarget(Layout.centerX);
}

function run(level, seed, opts) {
  var b = new Battle({
    seed: seed, level: level, autoPerk: false,
    bossMech: opts.bossMech !== false,
    metaBonus: Meta.bonus({ upgrades: {
      atk: Math.max(1, level.chapter * 2 + META_SHIFT),
      speed: Math.max(1, level.chapter + META_SHIFT),
      crit: Math.max(1, level.chapter + META_SHIFT)
    } })
  });
  var t = 0;
  while (!b.isTerminal() && t < CAP) {
    play(b, opts.policy || 'standard');
    b.update(DT);
    t += DT;
  }
  return { win: b.phase === 'victory', seen: !!b.chapterBossSpawned };
}

function measure(level, opts) {
  var wins = 0;
  var seen = 0;
  var seenWins = 0;
  for (var i = 0; i < SEEDS; i++) {
    var r = run(level, seedAt(level.id, i), opts);
    if (r.win) wins++;
    if (r.seen) {
      seen++;
      if (r.win) seenWins++;
    }
  }
  return { wr: wins / SEEDS, seen: seen / SEEDS, wrBoss: seen ? seenWins / seen : 0 };
}

var rows = [];
for (var id = FROM; id <= TO; id++) {
  var lv = Levels.get(id);
  if (!lv.bossName) continue;
  var on = measure(lv, { bossMech: true, policy: 'standard' });
  var off = measure(lv, { bossMech: false, policy: 'standard' });
  var bossFirst = measure(lv, { bossMech: true, policy: 'bossFirst' });
  var minionFirst = measure(lv, { bossMech: true, policy: 'minionFirst' });
  var row = {
    id: id, chapter: lv.chapter, name: lv.name, boss: lv.bossName,
    mech: Config.bossMechOf(lv.chapter),
    on: +on.wr.toFixed(3), off: +off.wr.toFixed(3), diff: +((on.wr - off.wr) * 100).toFixed(1),
    reach: +on.seen.toFixed(3),
    bossOn: +on.wrBoss.toFixed(3), bossOff: +off.wrBoss.toFixed(3),
    bossDiff: +((on.wrBoss - off.wrBoss) * 100).toFixed(1),
    bossFirst: +bossFirst.wr.toFixed(3), minionFirst: +minionFirst.wr.toFixed(3),
    policyDiff: +((bossFirst.wr - minionFirst.wr) * 100).toFixed(1)
  };
  rows.push(row);
  console.log('L' + id + ' ' + lv.bossName + ' [' + row.mech + '] 开 ' + Math.round(on.wr * 100) +
    '% / 关 ' + Math.round(off.wr * 100) + '% → 差 ' + row.diff + 'pp · Boss 阶段 ' + Math.round(on.wrBoss * 100) +
    '%/' + Math.round(off.wrBoss * 100) + '% → 差 ' + row.bossDiff + 'pp · 优Boss ' + Math.round(bossFirst.wr * 100) +
    '% / 清怪 ' + Math.round(minionFirst.wr * 100) + '% → 差 ' + row.policyDiff + 'pp');
}
if (OUT) fs.writeFileSync(OUT, JSON.stringify({ seeds: SEEDS, rows: rows }, null, 2));
console.log('\n[BOSS_AB_JSON]');
console.log(JSON.stringify(rows));

/**
 * 数值模拟：用两只脚本机器人跑固定种子，检查「只顾中路会输、会抓两侧才活得久」。
 * 用法：node tools/simulate.js [局数]
 */
'use strict';

var path = require('path');
var Battle = require(path.join(__dirname, '../src/core/battle.js'));
var Config = require(path.join(__dirname, '../src/core/config.js'));
var Layout = require(path.join(__dirname, '../src/core/shapes.js')).LAYOUT;

var DT = 1 / 60;

function nearestMonster(battle) {
  var best = null;
  for (var i = 0; i < battle.monsters.length; i++) {
    var m = battle.monsters[i];
    if (!best || m.y > best.y) best = m;
  }
  return best;
}

function run(bot, seed, limit) {
  var battle = new Battle({ seed: seed, autoPerk: true });
  var elapsed = 0;
  var heroic = 0;
  while (!battle.isTerminal() && elapsed < (limit || 900)) {
    bot(battle);
    battle.update(DT);
    elapsed += DT;
    if (battle.hero.x !== Layout.centerX) heroic += DT;
  }
  return {
    seed: seed,
    wave: battle.wave,
    time: +battle.time.toFixed(1),
    kills: battle.kills,
    props: battle.propsBroken,
    stacks: Object.assign({}, battle.stacks),
    score: battle.score,
    sideTime: +heroic.toFixed(1)
  };
}

var bots = {
  center: function () { /* 永远站中路 */ },
  greedy: function (b) {
    var m = nearestMonster(b);
    var safe = !m || (Layout.defenseY - (m.y + m.r)) > 180;
    if (b.props.length && safe) {
      var target = b.props[0];
      for (var i = 1; i < b.props.length; i++) {
        if (b.props[i].life > target.life) target = b.props[i];
      }
      b.setHeroTarget(target.x);
    } else {
      b.setHeroTarget(Layout.centerX);
    }
  }
};

function summarize(name, rows) {
  var waves = rows.map(function (r) { return r.wave; });
  var times = rows.map(function (r) { return r.time; });
  var props = rows.map(function (r) { return r.props; });
  var avg = function (list) { return list.reduce(function (a, b) { return a + b; }, 0) / list.length; };
  var max = function (list) { return Math.max.apply(null, list); };
  var min = function (list) { return Math.min.apply(null, list); };
  console.log('\n[' + name + '] 局数=' + rows.length);
  console.log('  波次  平均 ' + avg(waves).toFixed(1) + ' / 最低 ' + min(waves) + ' / 最高 ' + max(waves));
  console.log('  存活  平均 ' + avg(times).toFixed(1) + 's / 最长 ' + max(times) + 's');
  console.log('  道具  平均 ' + avg(props).toFixed(1) + ' 个');
  console.log('  技能  ' + JSON.stringify(rows[rows.length - 1].stacks));
  return { avgWave: avg(waves), avgTime: avg(times), avgProps: avg(props), maxWave: max(waves) };
}

var count = Number(process.argv[2] || 24);
var seeds = [];
for (var i = 0; i < count; i++) seeds.push(1000 + i * 17);

var centerRows = seeds.map(function (s) { return run(bots.center, s); });
var greedyRows = seeds.map(function (s) { return run(bots.greedy, s); });

var center = summarize('只守中路', centerRows);
var greedy = summarize('抓两侧安全窗', greedyRows);

console.log('\n波次曲线（HP / 间隔 / 速度 / 压力）');
for (var w = 1; w <= 15; w++) {
  console.log('  W' + (w < 10 ? ' ' : '') + w +
    '  HP ' + Config.waveHp(w).toFixed(1).padStart(7) +
    '  间隔 ' + Config.waveInterval(w).toFixed(2) +
    '  速度 ' + Config.waveSpeed(w).toFixed(1) +
    '  压力 ' + Config.pressure(w).toFixed(1) + ' HP/s' +
    '  道具HP ' + Config.propHp(w).toFixed(0));
}

console.log('\n结论：只守中路平均 W' + center.avgWave.toFixed(1) +
  '，抓两侧平均 W' + greedy.avgWave.toFixed(1) +
  '（+W' + (greedy.avgWave - center.avgWave).toFixed(1) + '）');

var ok = greedy.avgWave - center.avgWave >= 2.5;
console.log(ok ? '✓ 两侧收益显著' : '✗ 两侧收益不足，需要调参');
process.exit(ok ? 0 : 1);

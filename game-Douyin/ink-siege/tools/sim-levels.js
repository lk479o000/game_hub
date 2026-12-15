/**
 * 数值/节奏体检：让 AI 互打（同一套经济与卡池；前两关敌方只守不攻），
 * 输出每关的平均时长、破城率、占点数。
 * 用途：改数值后看曲线是否还合理，不作为 CI 断言（E2E 与单测才是门槛）。
 * 运行：node tools/sim-levels.js [局数]
 */
'use strict';

var Config = require('../src/core/config.js');
var Battle = require('../src/core/battle.js');

var games = Number(process.argv[2] || 4);

function run(levelId, seed, skill) {
  var sim = Battle.create({
    level: Config.levelById(levelId),
    seed: 'sim-' + levelId + '-' + seed,
    blueAi: skill
  });
  sim.ai.skill = skill; // 镜像对局：双方同一“脑力”
  var guard = 0;
  while (sim.status === 'running' && guard < 60 * 260) {
    sim.update(1 / 60);
    guard++;
  }
  return {
    status: sim.status,
    t: sim.t,
    blueHp: Math.round(sim.sides.blue.coreHp),
    redHp: Math.round(sim.sides.red.coreHp),
    nodes: sim.sides.blue.nodeCount + ':' + sim.sides.red.nodeCount,
    captures: sim.stats.captures,
    kills: sim.stats.annihilated,
    skills: sim.stats.skills,
    combos: sim.stats.combos,
    summons: sim.stats.summons
  };
}

console.log('关卡数值体检（AI 镜像对局，每关 ' + games + ' 局）\n');
console.log(' 关  关名             AI  城门HP  时长(s)      结果              据点   歼敌   技/携/召');
console.log(' ──────────────────────────────────────────────────────────────────────────────────────');

var totalTime = 0;
for (var i = 0; i < Config.LEVELS.length; i++) {
  var lv = Config.LEVELS[i];
  var times = [];
  var wins = 0, losses = 0, draws = 0, kills = 0, nodes = '0:0';
  var skills = 0, combos = 0, summons = 0;
  for (var s = 1; s <= games; s++) {
    var r = run(lv.id, s, lv.aiSkill);
    times.push(r.t);
    if (r.status === 'win') wins++;
    else if (r.status === 'lose') losses++;
    else draws++;
    kills += r.kills;
    skills += r.skills;
    combos += r.combos;
    summons += r.summons;
    nodes = r.nodes;
  }
  var avg = times.reduce(function (a, b) { return a + b; }, 0) / times.length;
  totalTime += avg;
  console.log(
    ' ' + String(lv.id).padStart(2) + '  ' + lv.name.padEnd(14, ' ') +
    String(lv.aiSkill).padStart(3) + String(lv.coreHp).padStart(7) +
    avg.toFixed(1).padStart(8) +
    ('   胜' + wins + ' 负' + losses + ' 平' + draws).padEnd(18) +
    nodes.padStart(6) + String(Math.round(kills / games)).padStart(6) +
    (Math.round(skills / games) + '/' + Math.round(combos / games) + '/' + Math.round(summons / games)).padStart(9)
  );
}
console.log('\n平均一局 ' + (totalTime / Config.LEVELS.length).toFixed(1) + ' 秒；目标区间 60~200 秒。');
console.log('提示：AI 镜像对局会互相抵消，真人靠克制与时机应更快破城。');

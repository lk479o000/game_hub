/**
 * 数值/节奏体检：所有势力都由 AI 托管互打（同一套经济、卡池与城池规则），
 * 输出每关的平均时长、名次、占城/升级/破城次数。
 * 用途：改数值后看多人局节奏是否合理，不作为 CI 断言（单测与 E2E 才是门槛）。
 * 运行：node tools/sim-levels.js [局数]
 */
'use strict';

var Config = require('../src/core/config.js');
var Battle = require('../src/core/battle.js');
var Ai = require('../src/core/ai.js');

var games = Number(process.argv[2] || 3);

function run(levelId, seed, skill) {
  var sim = Battle.create({
    level: Config.levelById(levelId),
    seed: 'sim-' + levelId + '-' + seed
  });
  // 镜像对局：玩家势力也交给同档 AI，避免“一方不动”造成的偏差
  sim.ais.push(Ai.create(sim, 0, skill));
  var guard = 0;
  while (sim.status === 'running' && guard < 60 * 260) {
    sim.update(1 / 60);
    guard++;
  }
  var me = sim.factions[0];
  return {
    status: sim.status,
    place: sim.place,
    t: sim.t,
    players: sim.players,
    map: sim.map.name,
    cities: me.cityCount,
    totalCities: sim.cities.length,
    captures: sim.stats.captures,
    upgrades: sim.stats.upgrades,
    broken: sim.stats.broken,
    kills: sim.stats.annihilated,
    skills: sim.stats.skills
  };
}

console.log('关卡数值体检（全 AI 镜像对局，每关 ' + games + ' 局）\n');
console.log(' 关  关名            人数  地图          时长(s)   胜/负/平   我方城   占/升/破   歼敌  技');
console.log(' ────────────────────────────────────────────────────────────────────────────────────');

var totalTime = 0;
for (var i = 0; i < Config.LEVELS.length; i++) {
  var lv = Config.LEVELS[i];
  var times = [];
  var wins = 0, losses = 0, draws = 0, kills = 0, skills = 0, caps = 0, ups = 0, brk = 0, cities = 0;
  for (var s = 1; s <= games; s++) {
    var r = run(lv.id, s, lv.aiSkill);
    times.push(r.t);
    if (r.status === 'win') wins++;
    else if (r.status === 'lose') losses++;
    else draws++;
    kills += r.kills;
    skills += r.skills;
    caps += r.captures;
    ups += r.upgrades;
    brk += r.broken;
    cities += r.cities;
  }
  var avg = times.reduce(function (a, b) { return a + b; }, 0) / times.length;
  totalTime += avg;
  console.log(
    ' ' + String(lv.id).padStart(2) + '  ' + lv.name.padEnd(14, ' ') +
    String(lv.players).padStart(4) + '  ' + String(run(lv.id, 99, lv.aiSkill).map).padEnd(13, ' ') +
    avg.toFixed(1).padStart(8) +
    ('   胜' + wins + ' 负' + losses + ' 平' + draws).padEnd(12) +
    (cities / games).toFixed(1).padStart(7) +
    (Math.round(caps / games) + '/' + Math.round(ups / games) + '/' + Math.round(brk / games)).padStart(11) +
    String(Math.round(kills / games)).padStart(7) +
    String(Math.round(skills / games)).padStart(4)
  );
}
console.log('\n平均一局 ' + (totalTime / Config.LEVELS.length).toFixed(1) + ' 秒；目标区间 60~200 秒。');
console.log('提示：全 AI 镜像会互相牵制，真人靠圈选下令与兵种克制通常更快占城。');

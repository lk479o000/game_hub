/**
 * 战役数值模拟：用确定性机器人从第 1 关开始连打 15 关，
 * 输出每关通关时长、拍扁金币、星级与难度估值，用于 README 曲线表。
 *
 * 用法：node tools/sim-campaign.js [--seed=1] [--skill=high|mid|low] [--json]
 * 机器人策略：贪心买最便宜的可买升级 + 固定节奏手动重掌，模拟真实玩家。
 */
'use strict';

var path = require('path');
var Game = require(path.join(__dirname, '..', 'src', 'core', 'game.js'));
var Levels = require(path.join(__dirname, '..', 'src', 'core', 'levels.js'));
var Economy = require(path.join(__dirname, '..', 'src', 'core', 'economy.js'));

var SKILLS = {
  high: { manual: 0.4, buy: 0.35, label: '熟练' },
  mid: { manual: 0.75, buy: 0.5, label: '普通' },
  low: { manual: 1.3, buy: 0.8, label: '休闲' },
  idle: { manual: Infinity, buy: 0.6, label: '纯放置' }
};

function parseArgs(argv) {
  var out = { seed: 20261215, skill: 'high', json: false };
  for (var i = 2; i < argv.length; i++) {
    var a = argv[i];
    if (a.indexOf('--seed=') === 0) out.seed = Number(a.slice(7)) || 1;
    else if (a.indexOf('--skill=') === 0) out.skill = a.slice(8);
    else if (a === '--json') out.json = true;
  }
  return out;
}

// 选目标：Boss 进打击区就集火；否则优先前排，其次周围扎堆（重掌半径内人最多）
function bestTarget(game) {
  var MANUAL = game.cfg.manual;
  var boss = game.boss;
  if (boss && boss.z <= game.cfg.palm.strikeZ) return boss;
  var best = null;
  var bestScore = -Infinity;
  for (var i = 0; i < game.villagers.length; i++) {
    var v = game.villagers[i];
    var score = 0;
    for (var j = 0; j < game.villagers.length; j++) {
      var o = game.villagers[j];
      var dx = (o.x - v.x) / MANUAL.heavyRadiusX;
      var dz = (o.z - v.z) / MANUAL.heavyRadiusZ;
      if (dx * dx + dz * dz <= 1) score += 1;
    }
    score -= v.z * 0.35;
    if (score > bestScore) {
      bestScore = score;
      best = v;
    }
  }
  return best;
}

function runCampaign(seed, skillName) {
  var skill = SKILLS[skillName] || SKILLS.high;
  var game = new Game({ seed: seed });
  // 跳过开场演出：直接确保第 1 关可打
  var rows = [];
  var nextBuy = 0;
  var nextManual = 0;
  var keys = Economy.ORDER;

  for (var index = 0; index < Levels.count; index++) {
    var result = game.startLevel(index);
    if (!result.ok) {
      rows.push({ id: index + 1, cleared: false, reason: result.reason });
      break;
    }
    game.drainEvents();
    var guard = 0;
    while (game.levelState === 'playing' && guard < 60 * 200) {
      game.step(1 / 60);
      guard++;
      if (game.time >= nextBuy) {
        nextBuy = game.time + skill.buy;
        var bestKey = null;
        var bestCost = Infinity;
        for (var k = 0; k < keys.length; k++) {
          var price = game.costOf(keys[k]);
          if (isFinite(price) && game.gold >= price && price < bestCost) {
            bestCost = price;
            bestKey = keys[k];
          }
        }
        if (bestKey) game.buy(bestKey);
      }
      if (skill.manual !== Infinity && game.time >= nextManual) {
        nextManual = game.time + skill.manual;
        if (game.manualEnergy >= game.cfg.manual.heavyCost) {
          var t = bestTarget(game);
          if (t) game.manualSlap(t.x, t.z, 2);
          else game.manualSlap(0, 2.2, 2);
        }
      }
    }
    var lv = Levels.get(index);
    rows.push({
      id: lv.id,
      name: lv.name,
      kind: lv.kind,
      chapter: lv.chapter,
      timeLimit: lv.time,
      target: game.goalTarget(),
      difficulty: Levels.difficulty(index),
      cleared: game.levelState === 'cleared',
      time: Number(game.levelTime.toFixed(1)),
      killGold: game.levelGold,
      stars: game.levelState === 'cleared' ? game.lastClear.stars : 0,
      reward: game.levelState === 'cleared' ? game.lastClear.reward : 0,
      rate: game.levelTime > 0 ? Math.round(game.levelGold / game.levelTime) : 0,
      combo: game.levelBestCombo
    });
    if (game.levelState !== 'cleared') break;
  }
  var cleared = rows.filter(function (r) { return r.cleared; }).length;
  var stars = rows.reduce(function (s, r) { return s + (r.stars || 0); }, 0);
  return { seed: seed, skill: skillName, cleared: cleared, stars: stars, rows: rows };
}

function fmt(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function main() {
  var args = parseArgs(process.argv);
  var run = runCampaign(args.seed, args.skill);
  if (args.json) {
    console.log(JSON.stringify(run, null, 2));
    return;
  }
  var skill = SKILLS[args.skill] || SKILLS.high;
  console.log('巴掌风暴 · 15 关数值模拟（种子 ' + args.seed + ' / ' + skill.label + '玩家）');
  console.log('');
  console.log('关卡  类型    目标              限时  通关   星级  拍扁金币   金币/秒  难度');
  console.log('----  ------  ----------------  ----  -----  ----  ---------  -------  ----');
  for (var i = 0; i < run.rows.length; i++) {
    var r = run.rows[i];
    var goalText = r.kind === 'boss' ? ('BOSS ' + (Levels.get(i).boss ? Levels.get(i).boss.hp : ''))
      : (Levels.get(i).goal.type === 'gold' ? ('金币 ' + fmt(r.target)) : ('拍扁 ' + fmt(r.target)));
    console.log(
      String(r.id).padEnd(6) +
      (r.kind === 'boss' ? 'BOSS  ' : (r.kind === 'challenge' ? '限时  ' : '常规  ')) +
      goalText.padEnd(18) +
      String(r.timeLimit + 's').padEnd(6) +
      ((r.cleared ? r.time + 's' : '失败').padEnd(7)) +
      ((r.stars ? r.stars + '★' : '-').padEnd(6)) +
      fmt(r.killGold).padEnd(11) +
      String(r.rate).padEnd(9) +
      r.difficulty
    );
  }
  console.log('');
  console.log('通关：' + run.cleared + '/' + Levels.count + '　星星：' + run.stars + '/45');
}

if (require.main === module) main();

module.exports = { runCampaign: runCampaign, SKILLS: SKILLS };

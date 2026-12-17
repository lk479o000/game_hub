/**
 * 战役数值模拟：用确定性机器人从第 1 关开始连打 60 关，
 * 输出每关通关时长、拍扁金币、星级与难度估值，用于 README 曲线表。
 *
 * 用法：node tools/sim-campaign.js [--seed=1] [--skill=high|mid|low] [--json]
 * 机器人策略：贪心买最便宜的可买升级 + 固定节奏手动重掌；区域关优先拍高亮区。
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

// 选目标：Boss 进打击区就集火；区域关只在计分区内找；否则优先扎堆 + 靠前
function bestTarget(game) {
  var MANUAL = game.cfg.manual;
  var boss = game.boss;
  if (boss && boss.z <= game.cfg.palm.strikeZ) return boss;
  var best = null;
  var bestScore = -Infinity;
  for (var i = 0; i < game.villagers.length; i++) {
    var v = game.villagers[i];
    if (game.zone && !game.inZone(v.x, v.z)) continue;
    var score = 0;
    for (var j = 0; j < game.villagers.length; j++) {
      var o = game.villagers[j];
      if (game.zone && !game.inZone(o.x, o.z)) continue;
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

function runCampaign(seed, skillName, existingGame) {
  var skill = SKILLS[skillName] || SKILLS.high;
  var game = existingGame || new Game({ seed: seed });
  var goldBefore = game.stats.totalGold;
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
    var killsAtStart = game.stats.kills;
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
          else if (game.zone) {
            game.manualSlap((game.zone.xMin + game.zone.xMax) / 2, 2.2, 2);
          } else game.manualSlap(0, 2.2, 2);
        }
      }
    }
    var lv = Levels.get(index);
    var failReason = '';
    for (var ei = 0; ei < game.events.length; ei++) {
      if (game.events[ei].type === 'levelFail') failReason = game.events[ei].reason;
    }
    rows.push({
      id: lv.id,
      name: lv.name,
      kind: lv.kind,
      goalType: lv.goal.type,
      chapter: lv.chapter,
      timeLimit: lv.time,
      target: game.goalTarget(),
      difficulty: Levels.difficulty(index),
      cleared: game.levelState === 'cleared',
      time: Number(game.levelTime.toFixed(1)),
      killGold: game.levelGold,
      kills: game.stats.kills - killsAtStart,
      stars: game.levelState === 'cleared' ? game.lastClear.stars : 0,
      reward: game.levelState === 'cleared' ? game.lastClear.reward : 0,
      rate: game.levelTime > 0 ? Math.round(game.levelGold / game.levelTime) : 0,
      combo: game.levelBestCombo,
      reason: failReason
    });
    if (game.levelState !== 'cleared') break;
  }
  var cleared = rows.filter(function (r) { return r.cleared; }).length;
  var stars = rows.reduce(function (s, r) { return s + (r.stars || 0); }, 0);
  var totalTime = rows.reduce(function (s, r) { return s + (r.cleared ? r.time : 0); }, 0);
  var totalGold = game.stats.totalGold - goldBefore;
  return {
    seed: seed, skill: skillName, cleared: cleared, stars: stars,
    totalTime: totalTime, totalGold: totalGold, gold: game.gold,
    upgrades: game.upgrades, rows: rows, game: game
  };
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
  console.log('巴掌风暴 · 60 关数值模拟（种子 ' + args.seed + ' / ' + skill.label + '玩家）');
  console.log('');
  console.log('关卡  章  类型    目标                     限时  通关    星级  拍扁金币   金币/秒  难度');
  console.log('----  --  ------  -----------------------  ----  ------  ----  ---------  -------  ----');
  for (var i = 0; i < run.rows.length; i++) {
    var r = run.rows[i];
    var goalText;
    if (r.goalType === 'boss') goalText = 'BOSS ' + (Levels.get(i).boss ? Levels.get(i).boss.hp : '');
    else if (r.goalType === 'bossShield') {
      var bs = Levels.get(i).boss || {};
      goalText = '盾 ' + (bs.shield || 0) + ' + 血 ' + (bs.hp || 0);
    } else if (r.goalType === 'protect') goalText = '护 ' + Levels.get(i).goal.guardHp + ' 血 · 拍 ' + fmt(r.target);
    else if (r.goalType === 'zone') goalText = '区内拍 ' + fmt(r.target);
    else if (r.goalType === 'combo') goalText = '连击 ' + fmt(r.target);
    else goalText = '拍扁 ' + fmt(r.target);
    var kindLabel = {
      normal: '常规  ', timed: '限时  ', guard: '守护  ', zone: '区域  ', combo: '连击  ',
      boss: 'BOSS  '
    }[r.kind] || '常规  ';
    console.log(
      String(r.id).padEnd(6) +
      String(r.chapter).padEnd(4) +
      kindLabel +
      goalText.padEnd(24) +
      String(r.timeLimit + 's').padEnd(6) +
      ((r.cleared ? r.time + 's' : '失败 ' + (r.reason || '')).padEnd(8)) +
      ((r.stars ? r.stars + '★' : '-').padEnd(6)) +
      fmt(r.killGold).padEnd(11) +
      String(r.rate).padEnd(9) +
      r.difficulty
    );
  }
  console.log('');
  console.log('通关：' + run.cleared + '/' + Levels.count + '　星星：' + run.stars + '/180　总时长：' +
    run.totalTime.toFixed(1) + 's（' + (run.totalTime / 60).toFixed(1) + ' 分钟）');
}

if (require.main === module) main();

module.exports = { runCampaign: runCampaign, SKILLS: SKILLS, Game: Game };

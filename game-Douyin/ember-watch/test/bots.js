/**
 * 机器人平衡模拟：3 种策略 × 多个种子 × 6 关，输出胜率 / 通关时间 / 篝火剩余 /
 * 金币花费 / 符印使用 / 失败波次，用来定位难度尖峰（尤其第 6 关）。
 *
 * 用法：
 *   node test/bots.js                # 全量报告（3 策略 × 6 关 × 12 种子）
 *   node test/bots.js --seeds 30     # 加大样本
 *   node test/bots.js --level 5      # 只看第 6 关
 *   node test/bots.js --json         # 机器可读
 */
'use strict';

var path = require('path');
var Config = require(path.join(__dirname, '../src/core/config.js'));
var Sigils = require(path.join(__dirname, '../src/core/sigils.js'));
var Battle = require(path.join(__dirname, '../src/core/battle.js'));

var STEP_DT = 1 / 30;
var BOT_INTERVAL = 0.4;

/** 关卡可用池里挑一套「进攻向」携带：优先矛/火/霜，再补弓 */
function offensiveLoadout(level) {
  var prefer = ['spear', 'flame', 'frost', 'bow', 'haste', 'herb'];
  var out = [];
  for (var i = 0; i < prefer.length && out.length < level.countLimit; i++) {
    if (level.pool.indexOf(prefer[i]) < 0) continue;
    out.push(prefer[i]);
    if (uniqueCount(out) >= level.typeLimit) {
      // 种类到上限后只重复已有种类
      var loop = 0;
      while (out.length < level.countLimit && loop < 12) {
        out.push(out[out.length % uniqueCount(out)]);
        loop++;
      }
      break;
    }
  }
  while (out.length < Math.min(level.countLimit, level.pool.length)) {
    out.push(level.pool[out.length % level.pool.length]);
  }
  return out.slice(0, level.countLimit);
}

function uniqueCount(list) {
  var seen = {};
  var n = 0;
  for (var i = 0; i < list.length; i++) {
    if (seen[list[i]]) continue;
    seen[list[i]] = true;
    n++;
  }
  return n;
}

function firstEmpty(battle) {
  for (var i = 0; i < 9; i++) {
    if (battle.board.isEmpty(i)) return i;
  }
  return -1;
}

function buyIfPossible(battle, wanted) {
  var free = firstEmpty(battle);
  if (free < 0) return false;
  if (battle.coins < battle.buyCost()) return false;
  var res = battle.buy(free);
  if (res.ok && wanted) wanted(res.type);
  return res.ok;
}

function mergeOnce(battle, sameTypeFirst) {
  var pairs = battle.board.mergeablePairs();
  if (!pairs.length) return false;
  var best = pairs[0];
  var bestLevel = -1;
  for (var i = 0; i < pairs.length; i++) {
    var a = battle.board.at(pairs[i][0]);
    var score = a.level * 10 + (sameTypeFirst ? 1 : 0);
    if (score > bestLevel) {
      bestLevel = score;
      best = pairs[i];
    }
  }
  return battle.merge(best[0], best[1]).ok;
}

/**
 * 3 种策略：
 * - balanced：有钱就买、优先合成高等级，号角在 5 只以上或耐久 60% 以下
 * - merge-first：先合成再买，号角更保守（4 只 / 75%）
 * - dps-focus：进攻向携带，优先同种合成堆高阶，号角最激进（3 只 / 80%）
 */
var STRATEGIES = {
  balanced: {
    name: 'balanced',
    loadout: function (level) { return Sigils.defaultLoadout(level); },
    tick: function (battle) {
      mergeOnce(battle, false);
      buyIfPossible(battle);
      if (battle.hornCooldown <= 0
        && (battle.enemies.length >= 5 || battle.baseHp <= battle.maxHp * 0.6)) {
        battle.useHorn();
      }
    }
  },
  'merge-first': {
    name: 'merge-first',
    loadout: function (level) { return Sigils.defaultLoadout(level); },
    tick: function (battle) {
      var merged = mergeOnce(battle, true);
      if (!merged) buyIfPossible(battle);
      else if (battle.board.items().length < 3) buyIfPossible(battle);
      if (battle.hornCooldown <= 0
        && (battle.enemies.length >= 4 || battle.baseHp <= battle.maxHp * 0.75)) {
        battle.useHorn();
      }
    }
  },
  'dps-focus': {
    name: 'dps-focus',
    loadout: offensiveLoadout,
    tick: function (battle) {
      mergeOnce(battle, true);
      buyIfPossible(battle);
      if (battle.hornCooldown <= 0
        && (battle.enemies.length >= 3 || battle.baseHp <= battle.maxHp * 0.8)) {
        battle.useHorn();
      }
    }
  },
  // 手生玩家：只买不合成、号角拖延到最后 → 作为难度下限参考
  casual: {
    name: 'casual',
    loadout: function (level) { return Sigils.defaultLoadout(level); },
    tick: function (battle) {
      buyIfPossible(battle);
      if (battle.hornCooldown <= 0 && battle.baseHp <= battle.maxHp * 0.5) {
        battle.useHorn();
      }
    }
  }
};

function runOne(strategyName, levelIndex, seed, maxSeconds) {
  var strategy = STRATEGIES[strategyName];
  if (!strategy) throw new Error('unknown strategy ' + strategyName);
  var level = Config.LEVELS[levelIndex];
  var loadout = strategy.loadout(level);
  var battle = new Battle({ seed: seed, levelIndex: levelIndex, loadout: loadout });
  var timer = 0;
  var failWave = 0;
  var hpByWave = [];

  while (!battle.isTerminal() && battle.elapsed < (maxSeconds || 240)) {
    timer += STEP_DT;
    if (timer >= BOT_INTERVAL) {
      timer = 0;
      strategy.tick(battle);
    }
    var waveBefore = battle.wave;
    battle.update(STEP_DT);
    if (battle.wave !== waveBefore) {
      hpByWave.push({ wave: waveBefore, hp: battle.baseHp });
    }
    if (battle.isTerminal() && battle.state === 'defeat') failWave = battle.wave;
  }

  var summary = battle.getSummary();
  summary.loadout = loadout;
  summary.items = battle.board.items().map(function (entry) {
    return entry.item.type + 'L' + entry.item.level;
  });
  summary.bought = battle.bought;
  summary.spent = battle.spent;
  summary.failWave = failWave;
  summary.heroBuffTime = battle.heroBuffTimer;
  summary.hpByWave = hpByWave;
  return summary;
}

function percentile(list, q) {
  if (!list.length) return 0;
  var sorted = list.slice().sort(function (a, b) { return a - b; });
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))];
}

function avg(list) {
  if (!list.length) return 0;
  var sum = 0;
  for (var i = 0; i < list.length; i++) sum += list[i];
  return sum / list.length;
}

function report(options) {
  options = options || {};
  var seeds = [];
  var seedCount = options.seeds || 12;
  for (var s = 0; s < seedCount; s++) seeds.push(1000 + s * 7919);
  var levels = options.level === undefined
    ? Config.LEVELS.map(function (_, i) { return i; })
    : [options.level];
  var names = options.strategies || Object.keys(STRATEGIES);
  var rows = [];

  levels.forEach(function (levelIndex) {
    names.forEach(function (name) {
      var results = seeds.map(function (seed) {
        return runOne(name, levelIndex, seed, options.maxSeconds);
      });
      var wins = results.filter(function (r) { return r.victory; });
      var times = wins.map(function (r) { return r.elapsed; });
      var hps = wins.map(function (r) { return r.baseHp; });
      var failWaves = {};
      results.forEach(function (r) {
        if (r.victory) return;
        failWaves[r.failWave] = (failWaves[r.failWave] || 0) + 1;
      });
      var itemCount = {};
      results.forEach(function (r) {
        r.items.forEach(function (id) {
          var type = id.split('L')[0];
          itemCount[type] = (itemCount[type] || 0) + 1;
        });
      });
      rows.push({
        level: levelIndex + 1,
        levelName: Config.LEVELS[levelIndex].name,
        strategy: name,
        games: results.length,
        winRate: +(wins.length / results.length).toFixed(2),
        avgTime: +avg(times).toFixed(1),
        p90Time: +percentile(times, 0.9).toFixed(1),
        avgHp: +avg(hps).toFixed(0),
        avgSpent: +avg(results.map(function (r) { return r.spent; })).toFixed(0),
        avgBought: +avg(results.map(function (r) {
          var n = 0;
          for (var k in r.bought) n += r.bought[k];
          return n;
        })).toFixed(1),
        avgLevel: +avg(results.map(function (r) {
          if (!r.items.length) return 0;
          var sum = 0;
          r.items.forEach(function (id) { sum += parseInt(id.split('L')[1], 10); });
          return sum / r.items.length;
        })).toFixed(2),
        failures: failWaves,
        items: itemCount
      });
    });
  });

  return rows;
}

function printReport(rows) {
  var pad = function (value, width) {
    var text = String(value);
    while (text.length < width) text += ' ';
    return text;
  };
  console.log('关卡  策略        胜率   通关均时  P90    剩余耐久 花费 购买 均阶  失败波次');
  rows.forEach(function (r) {
    var fails = Object.keys(r.failures).length
      ? Object.keys(r.failures).map(function (w) { return w + '波×' + r.failures[w]; }).join(' ')
      : '-';
    console.log(pad('L' + r.level, 6) + pad(r.strategy, 12)
      + pad((r.winRate * 100).toFixed(0) + '%', 7)
      + pad(r.avgTime ? r.avgTime + 's' : '-', 9)
      + pad(r.p90Time ? r.p90Time + 's' : '-', 7)
      + pad(r.avgHp, 9) + pad(r.avgSpent, 5) + pad(r.avgBought, 5)
      + pad(r.avgLevel, 6) + fails);
  });
}

function main() {
  var args = process.argv.slice(2);
  var options = {};
  args.forEach(function (arg, i) {
    if (arg === '--seeds') options.seeds = parseInt(args[i + 1], 10) || 12;
    else if (arg === '--level') options.level = parseInt(args[i + 1], 10) - 1;
    else if (arg === '--json') options.json = true;
  });
  var rows = report(options);
  if (options.json) {
    console.log(JSON.stringify(rows, null, 2));
    return;
  }
  printReport(rows);
}

if (require.main === module) main();

module.exports = { report: report, runOne: runOne, STRATEGIES: STRATEGIES, printReport: printReport };

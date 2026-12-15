/**
 * 机器人平衡模拟：6 种打法 × 多个种子 × 6 关。
 * 机器人在准备阶段从商店买符印、放到合法空格、合成，然后自己点「立即开战」；
 * 战斗/波间商店不再关闭，机器人会继续花金币（有空格就放，格子满了就叠同种 1 阶）。
 * 输出胜率 / 通关时间（模拟秒与真实秒）/ 篝火剩余 / 金币花费 / 符印使用 / 失败波次。
 *
 * 用法：
 *   node test/bots.js                # 全量报告（6 策略 × 12 关 × 12 种子）
 *   node test/bots.js --seeds 24     # 加大样本
 *   node test/bots.js --level 6      # 只看第 6 关
 *   node test/bots.js --legacy       # 关闭「战斗中购买」（对比旧版行为）
 *   node test/bots.js --talents 3    # 带上局外天赋（0–3 级全分支）
 *   node test/bots.js --no-affix    # 关掉精英词缀（对比词缀带来的难度）
 *   node test/bots.js --json         # 机器可读
 */
'use strict';

var path = require('path');
var Config = require(path.join(__dirname, '../src/core/config.js'));
var Sigils = require(path.join(__dirname, '../src/core/sigils.js'));
var Battle = require(path.join(__dirname, '../src/core/battle.js'));

var STEP_DT = 1 / 30;
var BOT_INTERVAL = 0.4;
// 每局模拟时长上限（模拟秒）。游戏本身没有总时长上限，这里只是防死循环；
// v2.13 整体放慢后，后期关卡会长到 200 秒以上，所以上限从 240 提到 320。
var MAX_SECONDS = 320;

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

/** 按偏好顺序从本关池里挑一套携带（种类上限内），不足数量用偏好里可重复的补 */
function loadoutFor(level, prefer) {
  var out = [];
  for (var i = 0; i < prefer.length; i++) {
    if (level.pool.indexOf(prefer[i]) < 0) continue;
    if (out.indexOf(prefer[i]) >= 0) continue;
    out.push(prefer[i]);
    if (uniqueCount(out) >= level.typeLimit) break;
  }
  var cursor = 0;
  while (out.length < Math.min(level.countLimit, level.pool.length + 4) && out.length < level.countLimit) {
    out.push(out[cursor % out.length]);
    cursor++;
    if (cursor > 24) break;
  }
  return out.slice(0, level.countLimit);
}

function emptyCells(battle) {
  var out = [];
  for (var i = 0; i < battle.layout.placeable.length; i++) {
    if (battle.board.isEmpty(battle.layout.placeable[i])) out.push(battle.layout.placeable[i]);
  }
  return out;
}

/**
 * 买一枚：有空格就放。
 * 「买下即合成」只用于战斗阶段（本轮新增的购买方式）；准备阶段保持旧规则，
 * 让前后对比只反映「战斗中能不能买」，而不是把存钱习惯也改掉。
 */
function buyType(battle, type, allowMerge) {
  if (!type) return false;
  if (battle.buyBlockReason(type)) return false;
  if (battle.coins < Config.priceOf(type)) return false;
  var cell = battle.firstEmptyCell();
  if (cell < 0) {
    if (allowMerge === false || battle.state === 'prep') return false;
    cell = battle.mergeTargetFor(type);
  }
  if (cell < 0) return false;
  return battle.buy(type, cell).ok;
}

/**
 * 挑一枚要买的符印：先补齐场上没有的种类，再按策略偏好补数量。
 * 这样「单体流」也不会一根筋只买矛，而是会带上霜纹/月光草这类解。
 */
function pickAffordable(battle, prefer) {
  var counts = {};
  var items = battle.board.items();
  for (var k = 0; k < items.length; k++) {
    var type = items[k].item.type;
    counts[type] = (counts[type] || 0) + 1;
  }
  var best = null;
  var bestScore = 1e9;
  for (var i = 0; i < prefer.length; i++) {
    var candidate = prefer[i];
    if (battle.shopTypes.indexOf(candidate) < 0) continue;
    if (battle.buyBlockReason(candidate)) continue;
    if (battle.coins < Config.priceOf(candidate)) continue;
    var score = (counts[candidate] || 0) * 10 + i;
    if (score < bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  return best;
}

function boardCap(battle) {
  return battle.boardCap();
}

/** 手生玩家：在能买的符印里随手点一个（不看阵容搭配，也不合成） */
function pickCheapest(battle) {
  var pool = [];
  for (var i = 0; i < battle.shopTypes.length; i++) {
    var type = battle.shopTypes[i];
    if (battle.buyBlockReason(type)) continue;
    if (battle.coins < Config.priceOf(type)) continue;
    pool.push(type);
  }
  if (!pool.length) return null;
  // 用战斗内确定性 rng，保证同种子可复现
  return pool[battle.rng.int(pool.length)];
}

/** 只有格子铺满时才合成：先保证场上有足够多的符印，而不是把 8 枚合成为 1 枚 */
function canMergeNow(battle) {
  return battle.board.items().length >= boardCap(battle);
}

function mergeOnce(battle) {
  var pairs = battle.board.mergeablePairs();
  if (!pairs.length) return false;
  var best = pairs[0];
  var bestLevel = -1;
  for (var i = 0; i < pairs.length; i++) {
    var item = battle.board.at(pairs[i][0]);
    var score = item.level * 10;
    if (score > bestLevel) {
      bestLevel = score;
      best = pairs[i];
    }
  }
  return battle.merge(best[0], best[1]).ok;
}

/**
 * 5 种打法（差异体现在「买什么」而不是「数值」）：
 * - aoe      群伤：优先火种 + 霜纹，火环清群怪，尽量合成火种
 * - single   单体：优先守夜矛 + 月牙弓，堆高等级单体爆发
 * - support  控制/治疗：霜纹 + 月光草 + 疾行铃，靠减速与修复续航
 * - balanced 均衡：按本关池顺序各买一枚，再合成
 * - casual   手生：只买最便宜的、不合成、马上开波
 */
var STRATEGIES = {
  aoe: {
    name: 'aoe',
    prefer: ['flame', 'frost', 'herb', 'haste', 'spear'],
    merge: true,
    waitTicks: 3,
    loadout: function (level) { return loadoutFor(level, this.prefer); }
  },
  single: {
    name: 'single',
    prefer: ['spear', 'bow', 'herb', 'haste', 'frost'],
    merge: true,
    waitTicks: 3,
    loadout: function (level) { return loadoutFor(level, this.prefer); }
  },
  /**
   * 纯单体：只带守夜矛 + 月牙弓（不带火种/霜纹这类范围符印，也不带月光草），
   * 用来验证「没有群伤能不能过」。带月光草的老 single 在护送机制下有治疗冗余，
   * 会把一个输出位浪费掉，所以两者分开统计。
   */
  pure: {
    name: 'pure',
    prefer: ['spear', 'bow'],
    merge: true,
    waitTicks: 3,
    loadout: function (level) {
      var out = [];
      var picks = ['spear', 'bow'];
      var i = 0;
      while (out.length < level.countLimit && i < 24) {
        var type = picks[i % picks.length];
        if (level.pool.indexOf(type) < 0) { i++; continue; }
        var used = {};
        for (var k = 0; k < out.length; k++) used[out[k]] = true;
        used[type] = true;
        if (Object.keys(used).length > level.typeLimit) break;
        out.push(type);
        i++;
      }
      return out;
    }
  },
  support: {
    name: 'support',
    prefer: ['frost', 'herb', 'haste', 'spear', 'bow', 'flame'],
    merge: true,
    waitTicks: 3,
    loadout: function (level) { return loadoutFor(level, this.prefer); }
  },
  balanced: {
    name: 'balanced',
    prefer: null,
    merge: true,
    waitTicks: 3,
    loadout: function (level) { return Sigils.defaultLoadout(level); }
  },
  casual: {
    name: 'casual',
    // 手生：会按推荐买、但从不合成、也不等钱生钱，马上开波
    prefer: ['spear', 'bow', 'frost', 'flame', 'herb', 'haste'],
    merge: false,
    waitTicks: 0,
    loadout: function (level) { return Sigils.defaultLoadout(level); }
  }
};

function strategyPrefer(strategy, battle) {
  if (strategy.prefer) {
    return strategy.prefer.filter(function (type) {
      return battle.shopTypes.indexOf(type) >= 0;
    });
  }
  return battle.shopTypes.slice();
}

function tickStrategy(strategy, battle, options) {
  options = options || {};
  if (battle.isTerminal()) return;
  if (battle.state === 'prep') {
    // 祭坛优先：L7/L9 的第一枚放在祭坛格上直接 2 阶（机器人也会这么做）
    if (battle.altarIndex >= 0 && !battle.altarUsed
      && battle.board.isEmpty(battle.altarIndex)) {
      var altarType = strategy.cheapest
        ? pickCheapest(battle)
        : pickAffordable(battle, strategyPrefer(strategy, battle));
      if (altarType && battle.coins >= Config.priceOf(altarType)) {
        battle.buy(altarType, battle.altarIndex);
      }
    }
    // 准备阶段：反复「合成 → 买 → 放」，直到钱花不出去或格子满了
    var acted = false;
    var guard = 0;
    while (guard < 16) {
      guard++;
      if (strategy.merge && canMergeNow(battle) && mergeOnce(battle)) {
        acted = true;
        continue;
      }
      var prefer = strategyPrefer(strategy, battle);
      var picked = strategy.cheapest ? pickCheapest(battle) : pickAffordable(battle, prefer);
      if (picked && buyType(battle, picked, strategy.merge)) { acted = true; continue; }
      break;
    }
    battle._botIdle = acted ? 0 : (battle._botIdle || 0) + 1;
    var full = battle.board.items().length >= boardCap(battle);
    var settled = !acted && battle._botIdle > strategy.waitTicks;
    if (full || settled) {
      battle._botIdle = 0;
      battle.startWave();
    }
  } else {
    if (strategy.merge && canMergeNow(battle)) mergeOnce(battle);
    // 战斗中也继续买：有空格就放，格子满了就叠同种 1 阶（取消购买限制后的主要花币口）
    if (options.liveBuy !== false && strategy.liveBuy !== false) {
      var preferLive = strategyPrefer(strategy, battle);
      var livePick = strategy.cheapest ? pickCheapest(battle) : pickAffordable(battle, preferLive);
      if (livePick) buyType(battle, livePick, strategy.merge);
    }
  }

  if (battle.hornCooldown <= 0
    && (battle.enemies.length >= 4 || battle.baseHp <= battle.maxHp * 0.7)) {
    battle.useHorn();
  }

  // 战场补给：第 1 波后金币的唯一消耗口。熟练打法会把余烬花在修补/疾风上，
  // 手生打法（casual）不会用——这也是两种玩家的真实差距之一。
  if (strategy.useSupplies !== false && battle.state !== 'prep' && !battle.isTerminal()) {
    if (battle.baseHp <= battle.maxHp * 0.55 && battle.supplyState('repair').ok) {
      battle.useSupply('repair');
    }
    var threat = battle.enemies.length >= 5 || !!battle.boss();
    if (threat && battle.supplyState('sprint').ok) battle.useSupply('sprint');
  }
}

function runOne(strategyName, levelIndex, seed, maxSeconds, options) {
  options = options || {};
  var strategy = STRATEGIES[strategyName];
  if (!strategy) throw new Error('unknown strategy ' + strategyName);
  var level = Config.LEVELS[levelIndex];
  var loadout = strategy.loadout(level);
  var battle = new Battle({ seed: seed, levelIndex: levelIndex, loadout: loadout,
    talents: options.talents, affixes: options.affixes });
  var timer = 0;
  var failWave = 0;
  var intermissions = 0;
  var lastState = battle.state;

  while (!battle.isTerminal() && battle.elapsed < (maxSeconds || MAX_SECONDS)) {
    timer += STEP_DT;
    if (timer >= BOT_INTERVAL) {
      timer = 0;
      tickStrategy(strategy, battle, options);
    }
    if (battle.state === 'intermission' && lastState !== 'intermission') intermissions++;
    lastState = battle.state;
    battle.update(STEP_DT);
    if (battle.isTerminal() && battle.state === 'defeat') failWave = battle.wave;
  }

  var summary = battle.getSummary();
  summary.loadout = loadout;
  summary.shopTypes = battle.shopTypes.slice();
  summary.items = battle.board.items().map(function (entry) {
    return entry.item.type + 'L' + entry.item.level;
  });
  summary.failWave = failWave;
  summary.intermissions = intermissions;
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
        return runOne(name, levelIndex, seed, options.maxSeconds, options);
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
        layout: Config.LEVELS[levelIndex].layout,
        strategy: name,
        games: results.length,
        winRate: +(wins.length / results.length).toFixed(2),
        avgTime: +avg(times).toFixed(1),
        avgReal: +(avg(times) / Config.TIME_SCALE).toFixed(1),
        p90Time: +percentile(times, 0.9).toFixed(1),
        avgHp: +avg(hps).toFixed(0),
        avgSpent: +avg(results.map(function (r) { return r.spent; })).toFixed(0),
        avgRefunded: +avg(results.map(function (r) { return r.refunded; })).toFixed(0),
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
  console.log('关卡  布局    策略        胜率   模拟均时 真实均时 P90    剩余耐久 花费 返还 购买 均阶  失败波次');
  rows.forEach(function (r) {
    var fails = Object.keys(r.failures).length
      ? Object.keys(r.failures).map(function (w) { return w + '波×' + r.failures[w]; }).join(' ')
      : '-';
    console.log(pad('L' + r.level, 6) + pad(r.layout, 8) + pad(r.strategy, 12)
      + pad((r.winRate * 100).toFixed(0) + '%', 7)
      + pad(r.avgTime ? r.avgTime + 's' : '-', 9)
      + pad(r.avgReal ? r.avgReal + 's' : '-', 9)
      + pad(r.p90Time ? r.p90Time + 's' : '-', 7)
      + pad(r.avgHp, 9) + pad(r.avgSpent, 5) + pad(r.avgRefunded, 5)
      + pad(r.avgBought, 5) + pad(r.avgLevel, 6) + fails);
  });
}

function main() {
  var args = process.argv.slice(2);
  var options = {};
  args.forEach(function (arg, i) {
    if (arg === '--seeds') options.seeds = parseInt(args[i + 1], 10) || 12;
    else if (arg === '--level') options.level = parseInt(args[i + 1], 10) - 1;
    else if (arg === '--json') options.json = true;
    else if (arg === '--legacy') options.liveBuy = false;
    else if (arg === '--no-affix') options.affixes = false;
    else if (arg === '--talents') {
      // 全分支统一等级，便于对比「无天赋 / 中配 / 满配」
      var lv = Math.max(0, Math.min(3, parseInt(args[i + 1], 10) || 0));
      options.talents = { patrol: lv, ember: lv, vigil: lv, sigil: lv };
    }
  });
  var rows = report(options);
  if (options.json) {
    console.log(JSON.stringify(rows, null, 2));
    return;
  }
  printReport(rows);
}

if (require.main === module) main();

module.exports = {
  report: report, runOne: runOne, STRATEGIES: STRATEGIES,
  printReport: printReport, tickStrategy: tickStrategy
};

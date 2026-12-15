/**
 * 局外成长：每日挑战与成就。
 *
 * 目标：
 * - 每日挑战全网同种子（同一天同一份牌序），每天只记最佳成绩、首次完成给星币；
 * - 成就是纯本地里程碑，解锁后写入存档，结算与首页都能看到；
 * - 所有计算都是纯函数，便于 Node 下直接做回归测试。
 */
'use strict';

var cfg = require('./config/gameConfig');

var ACHIEVEMENTS = [
  { id: 'first_win', name: '初尝胜果', desc: '赢下第一局' },
  { id: 'combo3', name: '三连叠击', desc: '单局叠击达到 ×3' },
  { id: 'combo5', name: '叠击大师', desc: '单局叠击达到 ×5' },
  { id: 'score15', name: '露点专家', desc: '单局露出 15 个圆点' },
  { id: 'daily_done', name: '每日打卡', desc: '完成一次每日挑战' },
  { id: 'daily_streak3', name: '三日不辍', desc: '每日挑战连续打卡 3 天' },
  { id: 'matches10', name: '十局老手', desc: '累计完成 10 局' },
  { id: 'star300', name: '星币收藏家', desc: '累计获得 300 星币' },
];

function pad2(value) {
  return value < 10 ? '0' + value : String(value);
}

/** 本地日期键：YYYYMMDD（与设备时区一致，跨天即换题） */
function dateKey(nowMs) {
  var d = new Date(typeof nowMs === 'number' ? nowMs : Date.now());
  return String(d.getFullYear()) + pad2(d.getMonth() + 1) + pad2(d.getDate());
}

/** 字符串哈希 → 稳定的每日种子 */
function dailySeed(key) {
  var text = String(key);
  var hash = 2166136261;
  for (var i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function keyToNumber(key) {
  var text = String(key || '');
  return text.length === 8 ? parseInt(text, 10) : 0;
}

/** 两个日期键相差天数（无法解析时返回 -1） */
function dayGap(fromKey, toKey) {
  var from = keyToNumber(fromKey);
  var to = keyToNumber(toKey);
  if (!from || !to) return -1;
  var a = new Date(Math.floor(from / 10000), (Math.floor(from / 100) % 100) - 1, from % 100);
  var b = new Date(Math.floor(to / 10000), (Math.floor(to / 100) % 100) - 1, to % 100);
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

function emptyDaily() {
  return { key: '', best: 0, plays: 0, rewarded: false, tier: 0 };
}

/** 当日最佳露点对应的段位（返回段位与在该段位中的序号，0 表示未达铜牌） */
function dailyTier(score) {
  var tiers = cfg.DAILY_TIERS || [];
  var best = null;
  var index = 0;
  for (var i = 0; i < tiers.length; i += 1) {
    if (score >= tiers[i].min) {
      best = tiers[i];
      index = i + 1;
    }
  }
  return { tier: best, index: index, next: tiers[index] || null };
}

/** 首页/结算展示用的每日挑战状态 */
function dailyView(profile, nowMs) {
  var key = dateKey(nowMs);
  var daily = profile && profile.daily ? profile.daily : emptyDaily();
  var sameDay = daily.key === key;
  var gap = dayGap(daily.key, key);
  var bestScore = sameDay ? daily.best || 0 : 0;
  var info = dailyTier(bestScore);
  return {
    key: key,
    seed: dailySeed(key),
    plays: sameDay ? daily.plays || 0 : 0,
    best: bestScore,
    rewarded: sameDay ? !!daily.rewarded : false,
    done: sameDay ? (daily.plays || 0) > 0 : false,
    streak: profile && profile.streak ? profile.streak.count || 0 : 0,
    carried: !sameDay && gap === 1,
    tierName: info.tier ? info.tier.name : '',
    tierMin: info.tier ? info.tier.min : 0,
    nextMin: info.next ? info.next.min : info.tier ? info.tier.min : (cfg.DAILY_TIERS[0] ? cfg.DAILY_TIERS[0].min : 0),
    nextName: info.next ? info.next.name : info.tier ? info.tier.name : (cfg.DAILY_TIERS[0] ? cfg.DAILY_TIERS[0].name : ''),
  };
}

function achievementContext(profile, summary) {
  return {
    won: !!summary.won,
    bestCombo: summary.bestCombo || 0,
    score: summary.score || 0,
    matches: profile.matches,
    starCoins: profile.starCoins,
    dailyDone: (profile.daily && profile.daily.plays) > 0,
    streak: profile.streak ? profile.streak.count || 0 : 0,
  };
}

function conditionMet(id, context) {
  switch (id) {
    case 'first_win':
      return context.won;
    case 'combo3':
      return context.bestCombo >= 3;
    case 'combo5':
      return context.bestCombo >= 5;
    case 'score15':
      return context.score >= 15;
    case 'daily_done':
      return context.dailyDone;
    case 'daily_streak3':
      return context.streak >= 3;
    case 'matches10':
      return context.matches >= 10;
    case 'star300':
      return context.starCoins >= 300;
    default:
      return false;
  }
}

/**
 * 记录一局结果：更新星币/最佳/局数、每日挑战与成就。
 * opts: { score, bestCombo, won, mode, reward, now }
 * 返回 { profile, unlocked: [...], daily: {rewarded, best, improved} | null }
 */
function recordMatch(profile, opts) {
  var options = opts || {};
  var now = options.now || Date.now();
  var next = Object.assign({}, profile);
  next.achievements = Object.assign({}, profile.achievements || {});
  next.daily = Object.assign(emptyDaily(), profile.daily || {});
  next.streak = Object.assign({ count: 0, lastKey: '' }, profile.streak || {});

  next.matches = (profile.matches || 0) + 1;
  next.bestScore = Math.max(profile.bestScore || 0, options.score || 0);
  next.bestCombo = Math.max(profile.bestCombo || 0, options.bestCombo || 0);

  var reward = Math.max(0, Math.round(options.reward || 0));
  var dailyReport = null;

  if (options.mode === 'daily') {
    var key = dateKey(now);
    var daily = next.daily;
    if (daily.key !== key) {
      daily.key = key;
      daily.best = 0;
      daily.plays = 0;
      daily.rewarded = false;
      daily.tier = 0;
    }
    var improved = (options.score || 0) > (daily.best || 0);
    daily.plays = (daily.plays || 0) + 1;
    daily.best = Math.max(daily.best || 0, options.score || 0);
    if (!daily.rewarded) {
      daily.rewarded = true;
      reward += cfg.DAILY_REWARD;
    }
    // 段位奖励：当日最佳跨过铜/银/金时补发一次，避免反复刷同日
    var tierInfo = dailyTier(daily.best);
    var tierBonus = 0;
    if (tierInfo.index > (daily.tier || 0)) {
      var earnedTier = cfg.DAILY_TIERS[tierInfo.index - 1];
      tierBonus = earnedTier ? earnedTier.bonus : 0;
      daily.tier = tierInfo.index;
      reward += tierBonus;
    }
    // 连续打卡：昨天玩过则 +1，否则重置为 1；达到 3 / 7 天补发里程碑奖励
    var gap = dayGap(next.streak.lastKey, key);
    next.streak.count = gap === 1 ? (next.streak.count || 0) + 1 : 1;
    next.streak.lastKey = key;
    var streakBonus = cfg.DAILY_STREAK_REWARDS[next.streak.count] || 0;
    reward += streakBonus;
    dailyReport = {
      rewarded: true,
      best: daily.best,
      improved: improved,
      streak: next.streak.count,
      tierName: tierInfo.tier ? tierInfo.tier.name : '',
      tierBonus: tierBonus,
      streakBonus: streakBonus,
    };
  }

  next.starCoins = (profile.starCoins || 0) + reward;

  var unlocked = [];
  var context = achievementContext(next, options);
  ACHIEVEMENTS.forEach(function (item) {
    if (next.achievements[item.id]) return;
    if (conditionMet(item.id, context)) {
      next.achievements[item.id] = now;
      unlocked.push(item);
    }
  });

  return { profile: next, unlocked: unlocked, daily: dailyReport, reward: reward };
}

function achievementList(profile) {
  var owned = (profile && profile.achievements) || {};
  return ACHIEVEMENTS.map(function (item) {
    return { id: item.id, name: item.name, desc: item.desc, unlockedAt: owned[item.id] || 0 };
  });
}

function unlockedCount(profile) {
  var owned = (profile && profile.achievements) || {};
  return ACHIEVEMENTS.filter(function (item) {
    return !!owned[item.id];
  }).length;
}

module.exports = {
  ACHIEVEMENTS: ACHIEVEMENTS,
  dateKey: dateKey,
  dailySeed: dailySeed,
  dailyView: dailyView,
  recordMatch: recordMatch,
  achievementList: achievementList,
  unlockedCount: unlockedCount,
};

/** 局外成长回归：每日挑战种子/打卡/连击、成就解锁条件 */
'use strict';

var assert = require('assert');
var meta = require('../src/meta');
var cfg = require('../src/config/gameConfig');

var baseProfile = {
  starCoins: 0,
  bestScore: 0,
  matches: 0,
  lastInterstitialAt: 0,
  bestCombo: 0,
  onboardingDone: true,
  daily: { key: '', best: 0, plays: 0, rewarded: false },
  streak: { count: 0, lastKey: '' },
  achievements: {},
};

// 1. 每日键与种子：同一天稳定，不同天不同
var day1 = new Date(2026, 11, 15, 10, 0, 0).getTime();
var day2 = new Date(2026, 11, 16, 10, 0, 0).getTime();
assert.strictEqual(meta.dateKey(day1), '20261215');
assert.strictEqual(meta.dateKey(day2), '20261216');
assert.strictEqual(meta.dailySeed('20261215'), meta.dailySeed('20261215'), '同一天种子必须一致');
assert.notStrictEqual(meta.dailySeed('20261215'), meta.dailySeed('20261216'), '跨天应换种子');

// 2. 普通对局：星币/最佳/局数/成就
var first = meta.recordMatch(Object.assign({}, baseProfile), {
  score: 16,
  bestCombo: 3,
  won: true,
  mode: 'classic',
  reward: 21,
  now: day1,
});
assert.strictEqual(first.profile.matches, 1);
assert.strictEqual(first.profile.starCoins, 21);
assert.strictEqual(first.profile.bestScore, 16);
assert.strictEqual(first.profile.bestCombo, 3);
var ids = first.unlocked.map(function (a) { return a.id; });
['first_win', 'combo3', 'score15'].forEach(function (id) {
  assert.ok(ids.indexOf(id) >= 0, '应解锁 ' + id);
});
assert.strictEqual(first.daily, null, '普通模式不产生每日战报');

// 3. 重复对局不会重复解锁同一成就
var second = meta.recordMatch(first.profile, {
  score: 5,
  bestCombo: 1,
  won: false,
  mode: 'classic',
  reward: 11,
  now: day1,
});
assert.deepStrictEqual(second.unlocked, [], '成就只解锁一次');
assert.strictEqual(second.profile.matches, 2);
assert.strictEqual(second.profile.starCoins, 32);

// 4. 每日挑战：首次完成给额外星币 + 段位奖励 + 打卡天数
var daily = meta.recordMatch(first.profile, {
  score: 12,
  bestCombo: 2,
  won: false,
  mode: 'daily',
  reward: 14,
  now: day1,
});
assert.ok(daily.daily, '应返回每日战报');
assert.strictEqual(daily.profile.daily.key, '20261215');
assert.strictEqual(daily.profile.daily.plays, 1);
assert.strictEqual(daily.profile.daily.best, 12);
assert.strictEqual(daily.profile.daily.rewarded, true);
assert.strictEqual(daily.profile.starCoins, first.profile.starCoins + 14 + cfg.DAILY_REWARD + 45, '12 点应拿到银牌 +45');
assert.strictEqual(daily.profile.streak.count, 1, '首日打卡记为 1 天');
assert.strictEqual(daily.daily.tierName, '银牌');
assert.strictEqual(daily.daily.tierBonus, 45);

// 5. 同一天再挑战：不再给每日基础奖励，但刷新最佳并补发更高段位
var replay = meta.recordMatch(daily.profile, {
  score: 18,
  bestCombo: 2,
  won: true,
  mode: 'daily',
  reward: 18,
  now: day1,
});
assert.strictEqual(replay.profile.daily.plays, 2);
assert.strictEqual(replay.profile.daily.best, 18, '同一天只记最佳成绩');
assert.strictEqual(replay.profile.starCoins, daily.profile.starCoins + 18 + 80, '跨到金牌补发 +80，但不重复给首胜 60');
assert.strictEqual(replay.daily.tierName, '金牌');

// 6. 次日继续挑战：连续天数 +1、每日成绩重置、给铜牌奖励
var nextDay = meta.recordMatch(replay.profile, {
  score: 9,
  bestCombo: 1,
  won: false,
  mode: 'daily',
  reward: 13,
  now: day2,
});
assert.strictEqual(nextDay.profile.daily.key, '20261216');
assert.strictEqual(nextDay.profile.daily.plays, 1, '跨天重新计数');
assert.strictEqual(nextDay.profile.streak.count, 2, '连续两天应 +1');
assert.strictEqual(nextDay.profile.starCoins, replay.profile.starCoins + 13 + cfg.DAILY_REWARD + 20, '9 点铜牌 +20');

// 7. 断签后连续天数重置
var afterGap = meta.recordMatch(nextDay.profile, {
  score: 7,
  bestCombo: 0,
  won: false,
  mode: 'daily',
  reward: 12,
  now: new Date(2026, 11, 19, 9, 0, 0).getTime(),
});
assert.strictEqual(afterGap.profile.streak.count, 1, '断签后连续天数重置');
assert.strictEqual(afterGap.daily.tierName, '', '7 点未达铜牌');

// 7b. 连签第 3 天里程碑奖励 + 成就
var streakProfile = Object.assign({}, nextDay.profile, {
  streak: { count: 2, lastKey: '20261216' },
});
var streak3 = meta.recordMatch(streakProfile, {
  score: 10,
  bestCombo: 1,
  won: false,
  mode: 'daily',
  reward: 13,
  now: new Date(2026, 11, 17, 9, 0, 0).getTime(),
});
assert.strictEqual(streak3.profile.streak.count, 3);
assert.strictEqual(streak3.daily.streakBonus, cfg.DAILY_STREAK_REWARDS[3], '第 3 天应发连签里程碑');
assert.ok(
  streak3.unlocked.some(function (item) { return item.id === 'daily_streak3'; }),
  '连签 3 天应解锁成就',
);

// 8. 每日视图
var view = meta.dailyView(first.profile, day1);
assert.strictEqual(view.key, '20261215');
assert.strictEqual(view.done, false, '未玩过当日挑战时 done 为 false');
assert.strictEqual(view.seed, meta.dailySeed('20261215'));

// 9. 成就列表与解锁计数
assert.strictEqual(meta.achievementList(first.profile).length, meta.ACHIEVEMENTS.length);
assert.strictEqual(meta.unlockedCount(first.profile), first.unlocked.length);

console.log('[meta] PASS');

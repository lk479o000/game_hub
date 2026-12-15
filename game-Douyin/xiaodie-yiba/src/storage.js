/** 本地存档：星币、最佳露点、局数、新手引导状态（与旧版 key 保持一致，升级不丢档） */
'use strict';

var STORAGE_KEY = 'xiaodie-yiba.profile.v1';

var DEFAULT_PROFILE = {
  starCoins: 0,
  bestScore: 0,
  matches: 0,
  lastInterstitialAt: 0,
  bestCombo: 0,
  onboardingDone: false,
  daily: { key: '', best: 0, plays: 0, rewarded: false, tier: 0 },
  streak: { count: 0, lastKey: '' },
  achievements: {},
};

function normalize(raw) {
  var daily = raw.daily && typeof raw.daily === 'object' ? raw.daily : {};
  var streak = raw.streak && typeof raw.streak === 'object' ? raw.streak : {};
  var achievements = raw.achievements && typeof raw.achievements === 'object' ? raw.achievements : {};
  var cleanAchievements = {};
  Object.keys(achievements).forEach(function (id) {
    if (typeof achievements[id] === 'number') cleanAchievements[id] = achievements[id];
  });
  return {
    starCoins: Number(raw.starCoins) || 0,
    bestScore: Number(raw.bestScore) || 0,
    matches: Number(raw.matches) || 0,
    lastInterstitialAt: Number(raw.lastInterstitialAt) || 0,
    bestCombo: Number(raw.bestCombo) || 0,
    onboardingDone: raw.onboardingDone === true,
    daily: {
      key: typeof daily.key === 'string' ? daily.key : '',
      best: Number(daily.best) || 0,
      plays: Number(daily.plays) || 0,
      rewarded: daily.rewarded === true,
      tier: Number(daily.tier) || 0,
    },
    streak: {
      count: Number(streak.count) || 0,
      lastKey: typeof streak.lastKey === 'string' ? streak.lastKey : '',
    },
    achievements: cleanAchievements,
  };
}

function loadProfile(platform) {
  try {
    var raw = platform.getStorage(STORAGE_KEY);
    if (raw && typeof raw === 'object') return normalize(raw);
  } catch (err) {
    console.warn('[storage] load failed', err);
  }
  return normalize(DEFAULT_PROFILE);
}

function saveProfile(platform, profile) {
  try {
    platform.setStorage(STORAGE_KEY, profile);
  } catch (err) {
    console.warn('[storage] save failed', err);
  }
}

module.exports = { STORAGE_KEY: STORAGE_KEY, loadProfile: loadProfile, saveProfile: saveProfile };

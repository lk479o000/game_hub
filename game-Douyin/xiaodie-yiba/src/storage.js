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
};

function normalize(raw) {
  return {
    starCoins: Number(raw.starCoins) || 0,
    bestScore: Number(raw.bestScore) || 0,
    matches: Number(raw.matches) || 0,
    lastInterstitialAt: Number(raw.lastInterstitialAt) || 0,
    bestCombo: Number(raw.bestCombo) || 0,
    onboardingDone: raw.onboardingDone === true,
  };
}

function loadProfile(platform) {
  try {
    var raw = platform.getStorage(STORAGE_KEY);
    if (raw && typeof raw === 'object') return normalize(raw);
  } catch (err) {
    console.warn('[storage] load failed', err);
  }
  return {
    starCoins: DEFAULT_PROFILE.starCoins,
    bestScore: DEFAULT_PROFILE.bestScore,
    matches: DEFAULT_PROFILE.matches,
    lastInterstitialAt: DEFAULT_PROFILE.lastInterstitialAt,
    bestCombo: DEFAULT_PROFILE.bestCombo,
    onboardingDone: DEFAULT_PROFILE.onboardingDone,
  };
}

function saveProfile(platform, profile) {
  try {
    platform.setStorage(STORAGE_KEY, profile);
  } catch (err) {
    console.warn('[storage] save failed', err);
  }
}

module.exports = { STORAGE_KEY: STORAGE_KEY, loadProfile: loadProfile, saveProfile: saveProfile };
